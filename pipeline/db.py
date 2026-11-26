"""
Database tracking layer using SQLite.
Prevents duplicate article processing using SHA-256 URL hashing and tracks
publishing IDs for WordPress, Facebook, and YouTube.
"""

import hashlib
import json
import logging
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Optional, Tuple
from urllib.parse import urlparse, urlunparse

logger = logging.getLogger(__name__)


def clean_url(raw_url: str) -> str:
    """
    Normalizes a URL by stripping tracking parameters (utm_*, ref, etc.)
    and trailing slashes so duplicate articles are reliably caught.
    """
    if not raw_url:
        return ""
    parsed = urlparse(raw_url.strip())
    # Strip common query tracking parameters
    query_parts = []
    if parsed.query:
        for param in parsed.query.split("&"):
            key = param.split("=")[0].lower()
            if not key.startswith("utm_") and key not in ("ref", "fbclid", "gclid", "source"):
                query_parts.append(param)

    cleaned = urlunparse((
        parsed.scheme.lower(),
        parsed.netloc.lower(),
        parsed.path.rstrip("/"),
        parsed.params,
        "&".join(query_parts),
        ""  # strip fragment
    ))
    return cleaned


def hash_url(url: str) -> str:
    """Generates a consistent 16-character SHA-256 hash for filenames and database indexing."""
    cleaned = clean_url(url)
    return hashlib.sha256(cleaned.encode("utf-8")).hexdigest()[:16]


class NewsDatabase:
    """Manages SQLite persistence for processed news articles."""

    def __init__(self, db_path: Path):
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.init_db()

    def get_connection(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path), timeout=15)
        conn.row_factory = sqlite3.Row
        return conn

    def init_db(self) -> None:
        """Initializes tables and indexes."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS processed_articles (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    url_hash TEXT UNIQUE NOT NULL,
                    url TEXT NOT NULL,
                    source TEXT,
                    original_title TEXT,
                    rewritten_title TEXT,
                    status TEXT NOT NULL, -- 'SUCCESS', 'FAILED', 'DRY_RUN', 'PENDING'
                    wp_post_id TEXT,
                    fb_post_id TEXT,
                    yt_video_id TEXT,
                    output_files TEXT, -- JSON map of saved artifact paths
                    error_message TEXT,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                );
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_articles_url_hash ON processed_articles(url_hash);")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_articles_status ON processed_articles(status);")

            # Routine Posts Tracking (Morning sunrise, Evening sunset, Weather, National days)
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS daily_routines_tracked (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    routine_date TEXT NOT NULL, -- YYYY-MM-DD
                    routine_type TEXT NOT NULL, -- 'morning', 'weather', 'evening', 'night', 'national'
                    fb_post_id TEXT,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE(routine_date, routine_type)
                );
            """)
            conn.commit()
            logger.info("Initialized SQLite news & routine tracking database at %s", self.db_path)

    def is_processed(self, raw_url: str) -> bool:
        """Checks if an article has already been processed successfully or is pending."""
        u_hash = hash_url(raw_url)
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                "SELECT status FROM processed_articles WHERE url_hash = ?",
                (u_hash,)
            )
            row = cursor.fetchone()
            if row:
                status = row["status"]
                # If it previously succeeded or ran in dry-run, consider it already handled
                return status in ("SUCCESS", "DRY_RUN", "PROCESSING")
            return False

    def start_processing(self, raw_url: str, source: str, original_title: str) -> str:
        """Records initial processing entry and returns url_hash."""
        u_hash = hash_url(raw_url)
        cleaned = clean_url(raw_url)
        now = datetime.utcnow().isoformat()
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                INSERT INTO processed_articles (url_hash, url, source, original_title, status, created_at, updated_at)
                VALUES (?, ?, ?, ?, 'PROCESSING', ?, ?)
                ON CONFLICT(url_hash) DO UPDATE SET
                    status = 'PROCESSING',
                    updated_at = excluded.updated_at;
            """, (u_hash, cleaned, source, original_title, now, now))
            conn.commit()
        return u_hash

    def mark_completed(
        self,
        url_hash: str,
        rewritten_title: str,
        status: str = "SUCCESS",
        wp_post_id: Optional[str] = None,
        fb_post_id: Optional[str] = None,
        yt_video_id: Optional[str] = None,
        output_files: Optional[Dict[str, str]] = None,
        error_message: Optional[str] = None
    ) -> None:
        """Updates record with publication results and generated artifact paths."""
        now = datetime.utcnow().isoformat()
        files_json = json.dumps(output_files or {}, ensure_ascii=False)
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                UPDATE processed_articles
                SET rewritten_title = ?,
                    status = ?,
                    wp_post_id = ?,
                    fb_post_id = ?,
                    yt_video_id = ?,
                    output_files = ?,
                    error_message = ?,
                    updated_at = ?
                WHERE url_hash = ?;
            """, (
                rewritten_title,
                status,
                wp_post_id,
                fb_post_id,
                yt_video_id,
                files_json,
                error_message,
                now,
                url_hash
            ))
            conn.commit()

    def get_stats(self) -> Dict[str, int]:
        """Returns summary counts of processed articles."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT status, COUNT(*) as count FROM processed_articles GROUP BY status;")
            rows = cursor.fetchall()
            stats = {row["status"]: row["count"] for row in rows}
            cursor.execute("SELECT COUNT(*) as total FROM processed_articles;")
            stats["TOTAL"] = cursor.fetchone()["total"]
            return stats

    def get_recent_articles(self, limit: int = 15) -> List[Dict]:
        """Returns the most recent processed articles."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT id, url_hash, url, source, original_title, rewritten_title,
                       status, wp_post_id, fb_post_id, yt_video_id, output_files,
                       error_message, created_at, updated_at
                FROM processed_articles
                ORDER BY id DESC
                LIMIT ?;
            """, (limit,))
            rows = cursor.fetchall()
            results = []
            for r in rows:
                item = dict(r)
                if item.get("output_files"):
                    try:
                        item["output_files"] = json.loads(item["output_files"])
                    except Exception:
                        pass
                results.append(item)
            return results

    def is_routine_posted(self, routine_date: str, routine_type: str) -> bool:
        """Checks if a daily routine (morning, weather, sunset, etc.) has already been published today."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                "SELECT id FROM daily_routines_tracked WHERE routine_date = ? AND routine_type = ?;",
                (routine_date, routine_type)
            )
            return cursor.fetchone() is not None

    def record_routine_posted(self, routine_date: str, routine_type: str, fb_post_id: str = "") -> None:
        """Records a successful routine post to prevent duplicate posts on the same date."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                INSERT OR REPLACE INTO daily_routines_tracked (routine_date, routine_type, fb_post_id)
                VALUES (?, ?, ?);
            """, (routine_date, routine_type, fb_post_id))
            conn.commit()
            logger.info("Recorded daily routine in SQLite: %s on %s (FB ID: %s)", routine_type, routine_date, fb_post_id)
