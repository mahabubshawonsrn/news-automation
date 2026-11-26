"""
Ingestion module for Automated News Pipeline.
Scrapes latest news via RSS feeds (using feedparser) and falls back to
BeautifulSoup for full article text and high-res featured images.
"""

import logging
import re
from dataclasses import dataclass
from typing import List, Optional
from urllib.parse import urljoin, urlparse

import feedparser
import requests
from bs4 import BeautifulSoup

from config import config

logger = logging.getLogger(__name__)


@dataclass
class ScrapedArticle:
    url: str
    title: str
    summary: str
    full_text: str
    featured_image_url: Optional[str]
    published_date: str
    source: str


class NewsIngestion:
    """Handles fetching RSS feeds and extracting clean article bodies & images."""

    def __init__(self, user_agent: Optional[str] = None):
        self.session = requests.Session()
        self.user_agent = user_agent or config.USER_AGENT
        self.session.headers.update({
            "User-Agent": self.user_agent,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
            "Accept-Language": "bn,en-US;q=0.7,en;q=0.3",
        })

    def fetch_feed_entries(self, feed_url: str) -> List[dict]:
        """Parses an RSS or Atom feed and returns entry summaries."""
        logger.info("Fetching RSS feed: %s", feed_url)
        try:
            # First attempt via direct request with session headers
            resp = self.session.get(feed_url, timeout=12)
            resp.raise_for_status()
            parsed = feedparser.parse(resp.content)
        except Exception as e:
            logger.warning("Session fetch failed for %s (%s). Retrying feedparser default.", feed_url, e)
            parsed = feedparser.parse(feed_url)

        entries = parsed.get("entries", [])
        logger.info("Found %d entries in feed %s", len(entries), feed_url)
        return entries

    def scrape_article_page(self, url: str) -> dict:
        """
        Scrapes the full web article using BeautifulSoup.
        Extracts title, clean paragraphs, and high-res featured image.
        """
        logger.info("Scraping full article page: %s", url)
        try:
            resp = self.session.get(url, timeout=15)
            resp.raise_for_status()
            html = resp.text
        except Exception as e:
            logger.error("Failed to fetch article page %s: %s", url, e)
            return {"full_text": "", "image_url": None, "page_title": ""}

        soup = BeautifulSoup(html, "html.parser")

        # 1. Extract Page Title
        page_title = ""
        og_title = soup.find("meta", property="og:title") or soup.find("meta", attrs={"name": "twitter:title"})
        if og_title and og_title.get("content"):
            page_title = og_title["content"].strip()
        elif soup.title:
            page_title = soup.title.get_text().strip()

        # 2. Extract High-Resolution Featured Image
        featured_image = None
        # Try OpenGraph / Twitter tags first (usually the highest resolution curated news image)
        og_image = soup.find("meta", property="og:image") or soup.find("meta", attrs={"name": "twitter:image"})
        if og_image and og_image.get("content"):
            featured_image = og_image["content"].strip()
        else:
            # Fallback to figure / hero image in article
            img_candidate = soup.select_one("article figure img, .featured-image img, .story-element-image img, picture img")
            if img_candidate:
                featured_image = (
                    img_candidate.get("src")
                    or img_candidate.get("data-src")
                    or img_candidate.get("srcset", "").split(" ")[0]
                )

        if featured_image:
            featured_image = urljoin(url, featured_image)
            # Filter out tiny tracking pixels or icons
            if any(ext in featured_image.lower() for ext in [".svg", "icon", "logo", "favicon", "1x1"]):
                featured_image = None

        # 3. Extract Full Article Body Text
        # Target known Bengali news CMS structures (Prothom Alo, Daily Star, BDNews24, standard WP)
        content_selectors = [
            ".story-element-text",
            ".story-content",
            ".story-element",
            ".story-content-wrapper",
            "article .content",
            "article .entry-content",
            "article",
            "[itemprop='articleBody']",
            ".article-details",
            ".news-details-content",
            ".field-name-body",
        ]

        paragraphs = []
        found_container = False
        for selector in content_selectors:
            container = soup.select(selector)
            if container:
                for el in container:
                    for p in el.find_all("p"):
                        text = p.get_text().strip()
                        if self._is_valid_paragraph(text):
                            paragraphs.append(text)
                if paragraphs:
                    found_container = True
                    break

        if not found_container:
            # Generic fallback: gather all <p> in <body> with decent length
            for p in soup.find_all("p"):
                text = p.get_text().strip()
                if self._is_valid_paragraph(text) and len(text) > 30:
                    paragraphs.append(text)

        full_text = "\n\n".join(paragraphs)

        return {
            "page_title": page_title,
            "full_text": full_text,
            "image_url": featured_image,
        }

    def _is_valid_paragraph(self, text: str) -> bool:
        """Filters out ads, disclaimers, and boilerplate navigation snippets."""
        if not text or len(text) < 15:
            return False
        # Filter common Bengali ad / disclaimer patterns
        ignore_phrases = [
            "বিজ্ঞাপন",
            "আরও পড়ুন",
            "সব খবর পেতে",
            "সাবস্ক্রাইব করুন",
            "ছবি:",
            "ফাইল ছবি",
            "কপিরাইট",
            "স্বত্ব সংরক্ষিত",
            "প্রতিবেদনটি তৈরিতে তথ্য সহায়তা",
            "মন্তব্য করুন",
            "শেয়ার করুন",
        ]
        return not any(phrase in text for phrase in ignore_phrases)

    def get_latest_articles(self, limit: int = 3) -> List[ScrapedArticle]:
        """
        Polls configured RSS feeds and returns fully hydrated ScrapedArticle objects.
        """
        articles: List[ScrapedArticle] = []
        seen_urls = set()

        for feed_url in config.RSS_FEEDS:
            if len(articles) >= limit:
                break

            entries = self.fetch_feed_entries(feed_url)
            source_domain = urlparse(feed_url).netloc

            for entry in entries:
                if len(articles) >= limit:
                    break

                link = entry.get("link", "").strip()
                if not link or link in seen_urls:
                    continue
                seen_urls.add(link)

                rss_title = entry.get("title", "").strip()
                rss_summary = entry.get("summary", "").strip()
                published = entry.get("published", "") or entry.get("updated", "")

                # Deep scrape the page for complete text and lead picture
                scraped = self.scrape_article_page(link)
                full_text = scraped["full_text"] or rss_summary
                lead_image = scraped["image_url"]

                # If RSS had an enclosure or media thumbnail, fallback to that
                if not lead_image and "media_content" in entry:
                    for media in entry["media_content"]:
                        if media.get("url"):
                            lead_image = media["url"]
                            break

                # Skip articles that have negligible body content
                if len(full_text.strip()) < 80:
                    logger.warning("Skipping article with sparse content (%d chars): %s", len(full_text), link)
                    continue

                article = ScrapedArticle(
                    url=link,
                    title=scraped["page_title"] or rss_title,
                    summary=rss_summary,
                    full_text=full_text,
                    featured_image_url=lead_image,
                    published_date=published,
                    source=source_domain,
                )
                articles.append(article)
                logger.info("Successfully ingested article: '%s' (%s)", article.title[:40], article.source)

        return articles
