"""
Distribution Layer for WordPress, Facebook (Meta Graph API), and YouTube Data API v3.
Supports full live publishing and DRY_RUN mode for testing without posting to live accounts.
"""

import base64
import json
import logging
import mimetypes
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

import requests

from config import config

logger = logging.getLogger(__name__)

# Try importing Google API client for YouTube
try:
    from google.oauth2.credentials import Credentials
    from googleapiclient.discovery import build
    from googleapiclient.http import MediaFileUpload
    GOOGLE_API_AVAILABLE = True
except ImportError:
    GOOGLE_API_AVAILABLE = False
    logger.warning("google-api-python-client not installed. YouTube upload requires google-api-python-client.")


class Distributor:
    """Publishes news content to WordPress, Facebook, and YouTube."""

    def __init__(self, dry_run: Optional[bool] = None):
        self.dry_run = config.DRY_RUN if dry_run is None else dry_run
        if self.dry_run:
            logger.info("Distributor running in DRY_RUN mode. No real API calls will be made.")

    def publish_to_wordpress(
        self,
        title: str,
        content_html: str,
        excerpt: str,
        categories: Optional[List[str]] = None,
        tags: Optional[List[str]] = None,
        featured_image_path: Optional[Path] = None
    ) -> Dict[str, Any]:
        """
        Publishes the full rewritten article to WordPress using the REST API and Application Passwords.
        Endpoint: POST {wp_url}/wp-json/wp/v2/posts
        """
        if self.dry_run:
            logger.info("[DRY_RUN] Simulating WordPress post creation:")
            logger.info("  Title: %s", title)
            logger.info("  Excerpt: %s", excerpt[:80])
            logger.info("  Status: %s", config.WP_POST_STATUS)
            return {
                "status": "dry_run_success",
                "post_id": "wp_dry_run_101",
                "post_url": f"{config.WP_URL or 'https://example-news.com'}/demo-article-slug",
            }

        if not (config.WP_URL and config.WP_USERNAME and config.WP_APP_PASSWORD):
            logger.warning("WordPress credentials not configured. Skipping WordPress publishing.")
            return {"status": "skipped", "reason": "Missing WordPress credentials"}

        # HTTP Basic Auth credentials
        auth_string = f"{config.WP_USERNAME}:{config.WP_APP_PASSWORD}"
        auth_header = f"Basic {base64.b64encode(auth_string.encode()).decode()}"
        headers = {"Authorization": auth_header}

        media_id = None
        # 1. Upload Featured Image to WordPress Media Library if provided
        if featured_image_path and featured_image_path.exists():
            try:
                media_url = f"{config.WP_URL}/wp-json/wp/v2/media"
                file_mime, _ = mimetypes.guess_type(str(featured_image_path))
                media_headers = {
                    "Authorization": auth_header,
                    "Content-Disposition": f'attachment; filename="{featured_image_path.name}"',
                    "Content-Type": file_mime or "image/png",
                }
                with open(featured_image_path, "rb") as f:
                    media_resp = requests.post(media_url, headers=media_headers, data=f.read(), timeout=30)
                if media_resp.status_code in (200, 201):
                    media_id = media_resp.json().get("id")
                    logger.info("Uploaded featured image to WordPress. Media ID: %s", media_id)
                else:
                    logger.warning("WordPress media upload returned status %d: %s", media_resp.status_code, media_resp.text[:120])
            except Exception as e:
                logger.error("Error uploading media to WordPress: %s", e)

        # 2. Create the WordPress Post
        posts_url = f"{config.WP_URL}/wp-json/wp/v2/posts"
        payload = {
            "title": title,
            "content": content_html,
            "excerpt": excerpt,
            "status": config.WP_POST_STATUS,
        }
        if media_id:
            payload["featured_media"] = media_id

        try:
            resp = requests.post(posts_url, headers=headers, json=payload, timeout=25)
            if resp.status_code in (200, 201):
                data = resp.json()
                post_id = str(data.get("id"))
                post_url = data.get("link", "")
                logger.info("Successfully published WordPress post! ID: %s, URL: %s", post_id, post_url)
                return {"status": "success", "post_id": post_id, "post_url": post_url}
            else:
                logger.error("WordPress post failed (HTTP %d): %s", resp.status_code, resp.text)
                return {"status": "failed", "error": resp.text, "status_code": resp.status_code}
        except Exception as e:
            logger.error("Network error posting to WordPress: %s", e)
            return {"status": "error", "error": str(e)}

    def publish_to_facebook(self, image_path: Path, caption: str) -> Dict[str, Any]:
        """
        Publishes the generated Bengali Photo Card to Facebook Page via Meta Graph API.
        Endpoint: POST https://graph.facebook.com/v20.0/{PAGE_ID}/photos
        """
        if self.dry_run:
            logger.info("[DRY_RUN] Simulating Facebook photo post:")
            logger.info("  Image: %s", image_path.name if image_path else "None")
            logger.info("  Caption: %s...", caption[:80].replace("\n", " "))
            return {
                "status": "dry_run_success",
                "post_id": "fb_dry_run_987654321",
                "post_url": "https://facebook.com/AutoNewsBangla/posts/dry_run_demo",
            }

        if not (config.FB_PAGE_ID and config.FB_ACCESS_TOKEN):
            logger.warning("Facebook credentials not configured. Skipping Facebook publishing.")
            return {"status": "skipped", "reason": "Missing Facebook Page ID or Access Token"}

        if not (image_path and image_path.exists()):
            return {"status": "failed", "reason": f"Photo card not found at {image_path}"}

        url = f"https://graph.facebook.com/v20.0/{config.FB_PAGE_ID}/photos"
        data = {
            "caption": caption,
            "access_token": config.FB_ACCESS_TOKEN,
        }

        try:
            with open(image_path, "rb") as img_file:
                files = {"source": img_file}
                resp = requests.post(url, data=data, files=files, timeout=30)

            result = resp.json()
            if resp.status_code == 200 and "id" in result:
                post_id = result["id"]
                fb_url = f"https://www.facebook.com/{config.FB_PAGE_ID}/posts/{result.get('post_id', post_id)}"
                logger.info("Successfully published photo to Facebook! Post ID: %s", post_id)
                return {"status": "success", "post_id": post_id, "post_url": fb_url}
            else:
                logger.error("Facebook API error (HTTP %d): %s", resp.status_code, result)
                return {"status": "failed", "error": result}
        except Exception as e:
            logger.error("Exception publishing to Facebook: %s", e)
            return {"status": "error", "error": str(e)}

    def publish_to_facebook_reel(self, video_path: Path, description: str) -> Dict[str, Any]:
        """
        Publishes the vertical MP4 video as a Facebook Reel using the Meta Video Reels Publishing API.
        Workflow:
        1. Initialize Reel upload session (POST /{PAGE_ID}/video_reels with upload_phase=start)
        2. Upload binary MP4 bytes to upload_url (rupload.facebook.com)
        3. Finish & Publish the Reel (POST /{PAGE_ID}/video_reels with upload_phase=finish)
        """
        if self.dry_run:
            logger.info("[DRY_RUN] Simulating Facebook Reel upload:")
            logger.info("  Video: %s", video_path.name if video_path else "None")
            logger.info("  Description: %s...", description[:80].replace("\n", " "))
            return {
                "status": "dry_run_success",
                "video_id": "fb_reel_dry_run_123456789",
                "video_url": "https://facebook.com/reel/dry_run_demo",
            }

        if not (config.FB_PAGE_ID and config.FB_ACCESS_TOKEN):
            logger.warning("Facebook credentials not configured. Skipping Facebook Reel publishing.")
            return {"status": "skipped", "reason": "Missing Facebook Page ID or Access Token"}

        if not (video_path and video_path.exists()):
            return {"status": "failed", "reason": f"Video file not found at {video_path}"}

        page_id = config.FB_PAGE_ID
        access_token = config.FB_ACCESS_TOKEN

        try:
            # Phase 1: Initialize session
            init_url = f"https://graph.facebook.com/v20.0/{page_id}/video_reels"
            init_payload = {
                "upload_phase": "start",
                "access_token": access_token
            }
            init_res = requests.post(init_url, data=init_payload, timeout=20)
            init_data = init_res.json()

            if not init_data.get("video_id"):
                logger.error("Meta Reel session initialization failed: %s", init_data)
                # Fallback to direct video upload
                fallback_url = f"https://graph.facebook.com/v20.0/{page_id}/videos"
                with open(video_path, "rb") as vid_file:
                    fallback_res = requests.post(
                        fallback_url,
                        data={"description": description, "access_token": access_token},
                        files={"source": vid_file},
                        timeout=120
                    )
                fallback_data = fallback_res.json()
                if "id" in fallback_data:
                    vid_id = fallback_data["id"]
                    return {"status": "success", "video_id": vid_id, "video_url": f"https://www.facebook.com/reel/{vid_id}"}
                return {"status": "failed", "error": fallback_data}

            video_id = init_data["video_id"]
            upload_url = init_data.get("upload_url") or f"https://rupload.facebook.com/video-upload/v20.0/{video_id}"
            video_bytes = video_path.read_bytes()

            # Phase 2: Binary chunk upload
            upload_headers = {
                "Authorization": f"OAuth {access_token}",
                "offset": "0",
                "file_size": str(len(video_bytes)),
                "Content-Type": "application/octet-stream",
            }
            upload_res = requests.post(upload_url, headers=upload_headers, data=video_bytes, timeout=120)
            if upload_res.status_code not in (200, 201):
                logger.error("Meta rupload failed (HTTP %d): %s", upload_res.status_code, upload_res.text)
                return {"status": "failed", "error": f"Upload binary failed: {upload_res.text}"}

            # Phase 3: Finish & publish
            finish_payload = {
                "upload_phase": "finish",
                "access_token": access_token,
                "video_id": video_id,
                "video_state": "PUBLISHED",
                "description": description,
            }
            finish_res = requests.post(init_url, data=finish_payload, timeout=20)
            finish_data = finish_res.json()

            if finish_data.get("success") is True or "id" in finish_data or finish_res.status_code == 200:
                reel_url = f"https://www.facebook.com/reel/{video_id}"
                logger.info("Successfully published Reel to Facebook! Video ID: %s, URL: %s", video_id, reel_url)
                return {"status": "success", "video_id": video_id, "video_url": reel_url}
            else:
                logger.error("Meta finish phase failed: %s", finish_data)
                return {"status": "failed", "error": finish_data}

        except Exception as e:
            logger.error("Exception publishing Reel to Facebook: %s", e)
            return {"status": "error", "error": str(e)}

    def publish_to_youtube(
        self,
        video_path: Path,
        title: str,
        description: str,
        tags: Optional[List[str]] = None
    ) -> Dict[str, Any]:
        """
        Uploads vertical MP4 Shorts video to YouTube using YouTube Data API v3 (videos.insert).
        """
        if self.dry_run:
            logger.info("[DRY_RUN] Simulating YouTube Shorts video upload:")
            logger.info("  Video: %s", video_path.name if video_path else "None")
            logger.info("  Title: %s", title)
            logger.info("  Privacy: %s", config.YOUTUBE_PRIVACY_STATUS)
            return {
                "status": "dry_run_success",
                "video_id": "yt_dry_run_AbCdEf123",
                "video_url": "https://youtu.be/dry_run_sample",
            }

        if not (video_path and video_path.exists()):
            return {"status": "failed", "reason": f"Video file not found at {video_path}"}

        creds = None
        # Option A: Direct OAuth refresh token from environment variables (Perfect for GitHub Actions)
        if config.YOUTUBE_CLIENT_ID and config.YOUTUBE_CLIENT_SECRET and config.YOUTUBE_REFRESH_TOKEN:
            try:
                from google.oauth2.credentials import Credentials
                creds = Credentials(
                    token=None,
                    refresh_token=config.YOUTUBE_REFRESH_TOKEN,
                    token_uri="https://oauth2.googleapis.com/token",
                    client_id=config.YOUTUBE_CLIENT_ID,
                    client_secret=config.YOUTUBE_CLIENT_SECRET,
                )
                logger.info("Initialized YouTube credentials from environment secrets (YOUTUBE_REFRESH_TOKEN)")
            except Exception as e:
                logger.error("Failed to build YouTube credentials from environment: %s", e)

        # Option B: Fallback to token pickle file
        if not creds:
            token_path = Path(config.YOUTUBE_TOKEN_PICKLE)
            if token_path.exists():
                try:
                    import pickle
                    with open(token_path, "rb") as token_file:
                        creds = pickle.load(token_file)
                except Exception as e:
                    logger.error("Error loading token pickle: %s", e)

        if not creds:
            logger.warning("YouTube OAuth credentials not configured (set YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, YOUTUBE_REFRESH_TOKEN). Skipping upload.")
            return {"status": "skipped", "reason": "Missing YouTube OAuth credentials"}

        try:
            youtube = build("youtube", "v3", credentials=creds)

            body = {
                "snippet": {
                    "title": title[:100],  # YouTube title limit
                    "description": description,
                    "tags": tags or ["#Shorts", "#News", "Bengali News"],
                    "categoryId": "25",  # News & Politics
                    "defaultLanguage": "bn",
                    "defaultAudioLanguage": "bn",
                },
                "status": {
                    "privacyStatus": config.YOUTUBE_PRIVACY_STATUS,
                    "selfDeclaredMadeForKids": False,
                },
            }

            media = MediaFileUpload(
                str(video_path),
                mimetype="video/mp4",
                resumable=True,
                chunksize=1024 * 1024 * 5  # 5MB chunks
            )

            request = youtube.videos().insert(
                part="snippet,status",
                body=body,
                media_body=media
            )

            logger.info("Uploading video to YouTube: %s", title)
            response = None
            while response is None:
                status, response = request.next_chunk()
                if status:
                    logger.info("Uploaded %d%% of video to YouTube", int(status.progress() * 100))

            video_id = response.get("id")
            yt_url = f"https://youtu.be/{video_id}"
            logger.info("Successfully uploaded video to YouTube! ID: %s (%s)", video_id, yt_url)
            return {"status": "success", "video_id": video_id, "video_url": yt_url}

        except Exception as e:
            logger.error("Exception uploading video to YouTube: %s", e)
            return {"status": "error", "error": str(e)}

    def publish_to_custom_api(
        self,
        title: str,
        content_html: str,
        excerpt: str,
        category: str,
        tags: List[str],
        source_url: str = "",
        featured_image_url: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Publishes the article to your custom Go + Node.js website hosted on Vercel or Render with Neon DB.
        Sends a standard JSON webhook payload.
        """
        if self.dry_run:
            logger.info("[DRY_RUN] Simulating custom Go/Node.js + Neon DB API publish:")
            logger.info("  Target URL: %s", config.CUSTOM_API_URL or "https://your-site.vercel.app/api/news")
            logger.info("  Title: %s", title)
            return {
                "status": "dry_run_success",
                "post_id": "neon_post_9921",
                "post_url": f"{config.CUSTOM_API_URL or 'https://your-site.vercel.app'}/news/sample-slug",
            }

        if not config.CUSTOM_API_URL:
            logger.warning("CUSTOM_API_URL not set in .env. Skipping Go/Node.js website publishing.")
            return {"status": "skipped", "reason": "CUSTOM_API_URL not configured"}

        headers = {
            "Content-Type": "application/json",
            "User-Agent": "AutoNews-Pipeline/1.0",
        }
        if config.CUSTOM_API_SECRET:
            headers["Authorization"] = f"Bearer {config.CUSTOM_API_SECRET}"

        payload = {
            "title": title,
            "content": content_html,
            "summary": excerpt,
            "category": category,
            "tags": tags,
            "featured_image": featured_image_url or "",
            "source_url": source_url,
            "published_at": datetime.utcnow().isoformat() + "Z",
        }

        try:
            logger.info("Sending news article to custom website API: %s", config.CUSTOM_API_URL)
            resp = requests.post(config.CUSTOM_API_URL, json=payload, headers=headers, timeout=20)
            if resp.status_code in (200, 201):
                data = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
                logger.info("Successfully published to custom website (HTTP %d)", resp.status_code)
                return {
                    "status": "success",
                    "post_id": data.get("id") or data.get("post_id") or "neon_id_ok",
                    "post_url": data.get("url") or config.CUSTOM_API_URL,
                }
            else:
                logger.error("Custom API returned HTTP %d: %s", resp.status_code, resp.text[:200])
                return {"status": "failed", "status_code": resp.status_code, "error": resp.text}
        except Exception as e:
            logger.error("Exception sending to custom API: %s", e)
            return {"status": "error", "error": str(e)}

    def publish_daily_routine(self, post_type: str = "morning") -> Dict[str, Any]:
        """
        Generates routine content (morning/sunset/weather/national day) + scenic card
        and publishes it automatically to Facebook Page.
        """
        from daily_routine import DailyRoutineManager
        routine = DailyRoutineManager(lat=config.WEATHER_LAT, lon=config.WEATHER_LON, city_name=config.WEATHER_CITY)
        content = routine.generate_routine_content(post_type=post_type)

        card_filename = f"routine_{post_type}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.png"
        card_path = routine.render_routine_card(
            headline=content["headline"],
            badge=content["badge"],
            subtext=content["subtext"],
            theme=content["theme"],
            output_filename=card_filename
        )

        fb_result = self.publish_to_facebook(image_path=card_path, caption=content["caption"])
        return {
            "status": "success",
            "type": post_type,
            "card_path": str(card_path),
            "content": content,
            "facebook": fb_result,
        }
