"""
Main CLI Orchestrator for the Automated AI News Publishing Pipeline.
Orchestrates Ingestion -> Gemini Generation -> Photo Card -> Shorts Video -> Multi-Platform Distribution.
"""

import argparse
import asyncio
import json
import logging
import sys
import time
from pathlib import Path
from typing import Optional

from config import config
from db import NewsDatabase, hash_url
from distributor import Distributor
from ingestion import NewsIngestion, ScrapedArticle
from content_generator import ContentGenerator, NewsContentPackage
from photocard_generator import PhotoCardGenerator
from video_generator import VideoGenerator

# Configure logging
logging.basicConfig(
    level=getattr(logging, config.LOG_LEVEL.upper(), logging.INFO),
    format="%(asctime)s [%(levelname)s] %(name)s - %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)]
)
logger = logging.getLogger("PipelineRunner")

# Built-in realistic sample Bengali news article for offline testing and verification
SAMPLE_ARTICLE = ScrapedArticle(
    url="https://www.prothomalo.com/technology/ai-revolution-bangladesh-sample-news",
    title="কৃত্রিম বুদ্ধিমত্তা ব্যবহারে বাংলাদেশের তরুণ প্রজন্মের অভূতপূর্ব সাফল্য",
    summary="প্রযুক্তি খাতের বৈশ্বিক প্রতিযোগিতায় নতুন মাইলফলক অর্জন করেছে বাংলাদেশের তরুণ প্রযুক্তিবিদরা।",
    full_text="""
কৃত্রিম বুদ্ধিমত্তা ও অটোমেশনের আন্তর্জাতিক পরিমণ্ডলে অভূতপূর্ব সাফল্য অর্জন করেছে বাংলাদেশি তরুণ গবেষকদের একটি দল। আধুনিক মেশিন লার্নিং অ্যালগরিদম ও ডেটা অ্যানালিটিক্স ব্যবহার করে তারা স্বাস্থ্যসেবা ও কৃষি খাতে সাশ্রয়ী স্বয়ংক্রিয় সমাধান তৈরি করেছেন।

গতকাল এক ভার্চ্যুয়াল সম্মেলনে উদ্ভাবকরা জানান, এই স্বয়ংক্রিয় প্রযুক্তির মাধ্যমে কৃষক সরাসরি নিজের মোবাইল ফোন দিয়ে ফসলের রোগবালাই শনাক্ত করতে পারবেন এবং তাৎক্ষণিক পরামর্শ পাবেন। এতে কৃষি উৎপাদনশীলতা অন্তত বিশ শতাংশ বৃদ্ধি পাওয়ার সম্ভাবনা তৈরি হয়েছে।

প্রযুক্তি বিশেষজ্ঞরা মনে করছেন, চতুর্থ শিল্প বিপ্লবের এই যুগে আন্তর্জাতিক তথ্যপ্রযুক্তি বাজারে বাংলাদেশের তরুণদের এমন নেতৃত্বশীল ভূমিকা দেশের অর্থনীতির জন্য অত্যন্ত ইতিবাচক বার্তা বহন করছে। সরকারের তথ্য ও যোগাযোগ প্রযুক্তি বিভাগ থেকেও এই প্রকল্পকে জাতীয় পর্যায়ে সম্প্রসারণের ঘোষণা দেওয়া হয়েছে।
    """.strip(),
    featured_image_url="https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1200&q=80",
    published_date="Fri, 30 Oct 2026 10:00:00 +0600",
    source="prothomalo.com"
)


class NewsPipeline:
    """End-to-end automated news pipeline orchestrator."""

    def __init__(self, dry_run: Optional[bool] = None, custom_feed: Optional[str] = None):
        if dry_run is not None:
            config.DRY_RUN = dry_run
        if custom_feed:
            config.RSS_FEEDS = [custom_feed]

        self.db = NewsDatabase(config.DATABASE_PATH)
        self.ingestion = NewsIngestion()
        self.ai_generator = ContentGenerator()
        self.card_generator = PhotoCardGenerator()
        self.video_generator = VideoGenerator()
        self.distributor = Distributor(dry_run=config.DRY_RUN)

    async def process_single_article(self, article: ScrapedArticle) -> dict:
        """Runs the complete publishing pipeline for a single article."""
        u_hash = hash_url(article.url)
        logger.info("=" * 60)
        logger.info("START PROCESSING ARTICLE: '%s' [%s]", article.title[:45], u_hash)
        logger.info("Source: %s | URL: %s", article.source, article.url)

        # 1. Deduplication Check
        if self.db.is_processed(article.url):
            logger.info("Article already processed according to SQLite database. Skipping: %s", article.url)
            return {"status": "skipped", "reason": "already_processed", "url_hash": u_hash}

        # Track initial entry in SQLite
        self.db.start_processing(article.url, article.source, article.title)

        output_files = {}

        try:
            # 2. Content Generation via Gemini API
            logger.info("Step 1/5: Calling Gemini API for structured multi-platform rewriting...")
            package: NewsContentPackage = self.ai_generator.generate_package(
                original_title=article.title,
                full_text=article.full_text,
                source_url=article.url
            )

            # Save generated content manifest JSON
            json_manifest_path = config.OUTPUT_DIR / f"{u_hash}_package.json"
            package_data = package.model_dump() if hasattr(package, "model_dump") else package.dict()
            with open(json_manifest_path, "w", encoding="utf-8") as f:
                json.dump(package_data, f, ensure_ascii=False, indent=2)
            output_files["manifest_json"] = str(json_manifest_path)

            # 3. Facebook Photo Card Generation (Pillow Bengali Unicode)
            logger.info("Step 2/5: Rendering Facebook photo card (1200x630 or 1080x1350)...")
            card_filename = f"{u_hash}_photocard.png"
            card_path = self.card_generator.generate_card(
                headline=package.fb_headline,
                category=package.category,
                image_url=article.featured_image_url,
                output_filename=card_filename,
                aspect_ratio=config.PHOTO_CARD_SIZE,
                source_label=article.source or config.BRAND_NAME
            )
            output_files["photo_card"] = str(card_path)

            # 4. YouTube Shorts Voiceover & Subtitles ($0 Edge-TTS)
            logger.info("Step 3/5: Synthesizing Bengali voiceover using Microsoft Edge TTS...")
            audio_path = config.OUTPUT_DIR / f"{u_hash}_voiceover.mp3"
            srt_path = config.OUTPUT_DIR / f"{u_hash}_subtitles.srt"

            duration = await self.video_generator.generate_voiceover_and_subtitles(
                script_text=package.yt_shorts_script,
                output_audio_path=audio_path,
                output_srt_path=srt_path
            )
            output_files["voiceover_audio"] = str(audio_path)
            output_files["subtitles_srt"] = str(srt_path)

            # 5. YouTube Shorts Vertical Video Generation (FFmpeg)
            logger.info("Step 4/5: Rendering 1080x1920 vertical video via FFmpeg...")
            video_path = config.OUTPUT_DIR / f"{u_hash}_shorts.mp4"
            self.video_generator.render_shorts_video(
                image_url=article.featured_image_url,
                audio_path=audio_path,
                srt_path=srt_path,
                output_video_path=video_path,
                audio_duration=duration,
                title_banner=f"{package.category} · {config.BRAND_NAME}"
            )
            output_files["shorts_video"] = str(video_path)

            # 6. Multi-Platform Distribution Layer
            logger.info("Step 5/5: Publishing to WordPress, Facebook & YouTube...")
            wp_res = self.distributor.publish_to_wordpress(
                title=package.seo_title,
                content_html=package.rewritten_html_body,
                excerpt=package.seo_meta_description,
                categories=[package.category],
                tags=package.tags,
                featured_image_path=card_path
            )

            fb_res = self.distributor.publish_to_facebook(
                image_path=card_path,
                caption=f"{package.fb_caption}\n\nবিস্তারিত পড়ুন: {wp_res.get('post_url', article.url)}"
            )

            # Publish vertical video as Facebook Reel
            fb_reel_res = self.distributor.publish_to_facebook_reel(
                video_path=video_path,
                description=f"{package.fb_headline}\n\n{package.yt_shorts_script}\n\n#Reels #FacebookReels #BanglaNews #News\nউৎস: {article.source}"
            )

            yt_res = self.distributor.publish_to_youtube(
                video_path=video_path,
                title=package.yt_shorts_title,
                description=f"{package.yt_shorts_script}\n\n#Shorts #BanglaNews #News\nউৎস: {article.source}",
                tags=package.tags
            )

            # Record in SQLite tracker
            final_status = "DRY_RUN" if config.DRY_RUN else "SUCCESS"
            self.db.mark_completed(
                url_hash=u_hash,
                rewritten_title=package.seo_title,
                status=final_status,
                wp_post_id=wp_res.get("post_id"),
                fb_post_id=fb_res.get("post_id"),
                yt_video_id=yt_res.get("video_id"),
                output_files=output_files
            )

            logger.info("SUCCESSFULLY COMPLETED PIPELINE FOR [%s]", u_hash)
            return {
                "status": "success",
                "url_hash": u_hash,
                "title": package.seo_title,
                "output_files": output_files,
                "wordpress": wp_res,
                "facebook": fb_res,
                "youtube": yt_res
            }

        except Exception as e:
            logger.exception("Pipeline failed for article '%s': %s", article.title[:40], e)
            self.db.mark_completed(
                url_hash=u_hash,
                rewritten_title=article.title,
                status="FAILED",
                error_message=str(e),
                output_files=output_files
            )
            return {"status": "failed", "url_hash": u_hash, "error": str(e)}

    async def run(self, limit: int = 3, use_sample: bool = False) -> None:
        """Fetches latest articles and runs the batch pipeline."""
        logger.info("Starting AutoNews AI Pipeline (Dry Run: %s, Limit: %d)", config.DRY_RUN, limit)

        articles = []
        if use_sample:
            logger.info("Using built-in sample article for verification.")
            articles = [SAMPLE_ARTICLE]
        else:
            articles = self.ingestion.get_latest_articles(limit=limit)

        if not articles:
            logger.warning("No new articles found to process. Exiting.")
            return

        logger.info("Found %d articles to process in this run.", len(articles))
        results = []
        for article in articles:
            res = await self.process_single_article(article)
            results.append(res)

        logger.info("=" * 60)
        logger.info("PIPELINE RUN COMPLETE. Processed: %d articles.", len(results))
        stats = self.db.get_stats()
        logger.info("Database Summary: %s", stats)


def main():
    parser = argparse.ArgumentParser(description="AutoNews AI - Free Automated Bengali News Pipeline")
    parser.add_argument("--dry-run", action="store_true", default=None, help="Run without live API posting")
    parser.add_argument("--live", action="store_true", help="Publish directly to live accounts")
    parser.add_argument("--limit", type=int, default=3, help="Maximum articles to process per run")
    parser.add_argument("--feed", type=str, default=None, help="Custom RSS feed URL to scrape")
    parser.add_argument("--sample", action="store_true", help="Run with built-in sample news article for testing")
    parser.add_argument("--cron", type=int, default=0, help="Run continuously every N minutes")
    args = parser.parse_args()

    dry_run = True
    if args.live:
        dry_run = False
    elif args.dry_run:
        dry_run = True
    else:
        dry_run = config.DRY_RUN

    pipeline = NewsPipeline(dry_run=dry_run, custom_feed=args.feed)

    if args.cron > 0:
        logger.info("Entering continuous cron daemon mode. Running every %d minutes.", args.cron)
        while True:
            try:
                asyncio.run(pipeline.run(limit=args.limit, use_sample=args.sample))
            except Exception as e:
                logger.error("Error during scheduled run: %s", e)
            logger.info("Sleeping for %d minutes...", args.cron)
            time.sleep(args.cron * 60)
    else:
        asyncio.run(pipeline.run(limit=args.limit, use_sample=args.sample))


if __name__ == "__main__":
    main()
