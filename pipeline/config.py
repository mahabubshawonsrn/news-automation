"""
Configuration module for the Automated AI News Publishing Pipeline.
Loads settings from environment variables or .env file with production-ready defaults.
"""

import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import List
try:
    from dotenv import load_dotenv
    # Load .env from project root or pipeline directory
    BASE_DIR = Path(__file__).resolve().parent
    ENV_PATH = BASE_DIR / ".env"
    if not ENV_PATH.exists():
        ENV_PATH = BASE_DIR.parent / ".env"
    load_dotenv(dotenv_path=ENV_PATH)
except ImportError:
    BASE_DIR = Path(__file__).resolve().parent
    ENV_PATH = BASE_DIR / ".env"
    if not ENV_PATH.exists():
        ENV_PATH = BASE_DIR.parent / ".env"
    if ENV_PATH.exists():
        with open(ENV_PATH, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    k, v = line.split("=", 1)
                    k = k.strip()
                    v = v.strip().strip("'\"")
                    if k not in os.environ:
                        os.environ[k] = v


@dataclass
class PipelineConfig:
    # --- Paths ---
    BASE_DIR: Path = BASE_DIR
    DATA_DIR: Path = BASE_DIR / "data"
    OUTPUT_DIR: Path = BASE_DIR / "output"
    ASSETS_DIR: Path = BASE_DIR / "assets"
    FONTS_DIR: Path = BASE_DIR / "assets" / "fonts"
    DATABASE_PATH: Path = BASE_DIR / "data" / "news_pipeline.db"

    # --- Ingestion Settings ---
    RSS_FEEDS: List[str] = field(default_factory=lambda: [
        # Prothom Alo latest feeds (with fallback news sources)
        "https://www.prothomalo.com/feed/",
        "https://bangla.bdnews24.com/?widgetName=rssfeed&widgetId=1150&getXmlFeed=true",
        "https://www.thedailystar.net/bangla/rss.xml",
    ])
    MAX_ARTICLES_PER_RUN: int = int(os.getenv("MAX_ARTICLES_PER_RUN", "3"))
    USER_AGENT: str = os.getenv(
        "SCRAPER_USER_AGENT",
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36"
    )

    # --- Gemini AI Settings ---
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    # Default to gemini-3.8-flash (free tier active model)
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")

    # --- Bengali Voice & Subtitles ($0 Edge-TTS) ---
    # Microsoft Edge Bengali Neural voices:
    # 'bn-BD-PradeepNeural' (Male, natural news broadcast tone)
    # 'bn-BD-NabanitaNeural' (Female, articulate broadcast tone)
    EDGE_TTS_VOICE: str = os.getenv("EDGE_TTS_VOICE", "bn-BD-PradeepNeural")
    EDGE_TTS_RATE: str = os.getenv("EDGE_TTS_RATE", "+0%")
    EDGE_TTS_PITCH: str = os.getenv("EDGE_TTS_PITCH", "+0Hz")

    # --- Photo Card Settings ---
    # Options: '1200x630' (landscape) or '1080x1350' (portrait 4:5 for high FB engagement)
    PHOTO_CARD_SIZE: str = os.getenv("PHOTO_CARD_SIZE", "1200x630")
    PHOTO_CARD_WIDTH: int = 1200
    PHOTO_CARD_HEIGHT: int = 630
    FONT_FILE: str = os.getenv("FONT_FILE", "Kalpurush.ttf")
    FALLBACK_FONT_FILE: str = os.getenv("FALLBACK_FONT_FILE", "SolaimanLipi.ttf")
    BRAND_NAME: str = os.getenv("BRAND_NAME", "Potrica")
    BRAND_TAGLINE: str = os.getenv("BRAND_TAGLINE", "সর্বশেষ সংবাদ ও বিশ্লেষণ")

    # --- Video / Shorts Settings ---
    VIDEO_WIDTH: int = 1080
    VIDEO_HEIGHT: int = 1920
    VIDEO_FPS: int = 30
    FFMPEG_BINARY: str = os.getenv("FFMPEG_BINARY", "ffmpeg")

    # --- Distribution Channels ---
    # WordPress REST API (Application Passwords)
    WP_URL: str = os.getenv("WORDPRESS_URL", "").rstrip("/")
    WP_USERNAME: str = os.getenv("WORDPRESS_USERNAME", "")
    WP_APP_PASSWORD: str = os.getenv("WORDPRESS_APP_PASSWORD", "")
    WP_POST_STATUS: str = os.getenv("WORDPRESS_POST_STATUS", "publish")  # 'publish' or 'draft'

    # Meta / Facebook Graph API
    FB_PAGE_ID: str = os.getenv("FACEBOOK_PAGE_ID", "")
    FB_ACCESS_TOKEN: str = os.getenv("FACEBOOK_ACCESS_TOKEN", "")

    # Go + Node.js / Vercel / Render / Neon DB REST API Webhook
    CUSTOM_API_URL: str = os.getenv("CUSTOM_API_URL", "").rstrip("/")
    CUSTOM_API_SECRET: str = os.getenv("CUSTOM_API_SECRET", "")

    # Open-Meteo Weather Location (Default: Dhaka, Bangladesh)
    WEATHER_LAT: float = float(os.getenv("WEATHER_LAT", "23.8103"))
    WEATHER_LON: float = float(os.getenv("WEATHER_LON", "90.4125"))
    WEATHER_CITY: str = os.getenv("WEATHER_CITY", "ঢাকা")

    # YouTube Data API v3 (Direct OAuth Refresh Token for Headless GitHub Actions)
    YOUTUBE_CLIENT_ID: str = os.getenv("YOUTUBE_CLIENT_ID", "")
    YOUTUBE_CLIENT_SECRET: str = os.getenv("YOUTUBE_CLIENT_SECRET", "")
    YOUTUBE_REFRESH_TOKEN: str = os.getenv("YOUTUBE_REFRESH_TOKEN", "")
    YOUTUBE_CLIENT_SECRETS_FILE: str = os.getenv("YOUTUBE_CLIENT_SECRETS_FILE", "client_secrets.json")
    YOUTUBE_TOKEN_PICKLE: str = os.getenv("YOUTUBE_TOKEN_PICKLE", "token.pickle")
    YOUTUBE_PRIVACY_STATUS: str = os.getenv("YOUTUBE_PRIVACY_STATUS", "public")  # 'public', 'unlisted', 'private'

    # --- Execution Mode ---
    # DRY_RUN = True by default to prevent accidental live posting before verification
    DRY_RUN: bool = os.getenv("DRY_RUN", "true").lower() in ("true", "1", "yes")
    LOG_LEVEL: str = os.getenv("LOG_LEVEL", "INFO")

    def __post_init__(self):
        # Create directories if they do not exist
        self.DATA_DIR.mkdir(parents=True, exist_ok=True)
        self.OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
        self.ASSETS_DIR.mkdir(parents=True, exist_ok=True)
        self.FONTS_DIR.mkdir(parents=True, exist_ok=True)

        if self.PHOTO_CARD_SIZE == "1080x1350":
            self.PHOTO_CARD_WIDTH = 1080
            self.PHOTO_CARD_HEIGHT = 1350
        else:
            self.PHOTO_CARD_WIDTH = 1200
            self.PHOTO_CARD_HEIGHT = 630


# Singleton global config instance
config = PipelineConfig()
