"""
YouTube Shorts & Instagram Reels Generator ($0 Stack).
Synthesizes natural Bengali voiceover using Microsoft Edge TTS (bn-BD-PradeepNeural / bn-BD-NabanitaNeural),
generates word-synced subtitles (.srt), and renders a 1080x1920 (9:16) MP4 video via direct FFmpeg.
"""

import asyncio
import logging
import os
import re
import shutil
import subprocess
from pathlib import Path
from typing import Optional, Tuple

import requests

from config import config

logger = logging.getLogger(__name__)

# Try importing edge-tts
try:
    import edge_tts
    EDGE_TTS_AVAILABLE = True
except ImportError:
    EDGE_TTS_AVAILABLE = False
    logger.warning("edge-tts is not installed. Run 'pip install edge-tts' for voiceover synthesis.")


class VideoGenerator:
    """Creates broadcast-ready 9:16 vertical shorts with audio and burned-in Bengali subtitles."""

    def __init__(self, voice: Optional[str] = None):
        self.voice = voice or config.EDGE_TTS_VOICE
        self.ffmpeg_bin = self._find_ffmpeg()

    def _find_ffmpeg(self) -> str:
        """Locates the ffmpeg executable on the host system."""
        ffmpeg_path = shutil.which(config.FFMPEG_BINARY) or shutil.which("ffmpeg")
        if not ffmpeg_path:
            # Common paths on Linux / macOS / Windows
            for candidate in ["/usr/bin/ffmpeg", "/usr/local/bin/ffmpeg", "C:\\ffmpeg\\bin\\ffmpeg.exe"]:
                if os.path.exists(candidate):
                    return candidate
            logger.warning("FFmpeg not found in PATH. Video rendering requires FFmpeg installed on system.")
            return "ffmpeg"
        return ffmpeg_path

    async def generate_voiceover_and_subtitles(
        self,
        script_text: str,
        output_audio_path: Path,
        output_srt_path: Path
    ) -> float:
        """
        Synthesizes spoken Bengali voiceover using edge-tts.
        Generates word-level timestamps to output accurate .srt subtitles.
        Returns audio duration in seconds.
        """
        if not EDGE_TTS_AVAILABLE:
            raise RuntimeError("edge-tts library is not available. Please install via: pip install edge-tts")

        logger.info("Synthesizing Bengali voiceover using voice '%s'...", self.voice)

        # Clean any accidental markup, speaker tags, or intro greetings from script
        clean_script = re.sub(r"\[.*?\]|\(.*?\)", "", script_text).strip()
        clean_script = re.sub(
            r"^\s*(?:নমস্কার|আসসালামু\s+আলাইকুম|সুপ্রিয়\s+দর্শক|সুপ্রিয়\s+দর্শক|প্রিয়\s+দর্শক|প্রিয়\s+দর্শক|স্বাগতম)[^।!?]{0,65}[।!?,:-]\s*",
            "",
            clean_script,
        ).strip()
        clean_script = re.sub(
            r"^\s*(?:শুনছেন\s+আজকের\s+(?:বিশেষ|সর্বশেষ|প্রধান)\s+সংবাদ)[^।!?]{0,40}[।!?,:-]\s*",
            "",
            clean_script,
        ).strip()
        if not clean_script:
            clean_script = script_text.strip()

        try:
            communicate = edge_tts.Communicate(
                text=clean_script,
                voice=self.voice,
                rate=config.EDGE_TTS_RATE,
                pitch=config.EDGE_TTS_PITCH
            )

            sub_maker = edge_tts.SubMaker()
            with open(output_audio_path, "wb") as audio_file:
                async for chunk in communicate.stream():
                    if chunk["type"] == "audio":
                        audio_file.write(chunk["data"])
                    elif chunk["type"] == "WordBoundary":
                        sub_maker.feed(chunk)

            # Write SRT subtitle file
            srt_content = sub_maker.get_srt()
            with open(output_srt_path, "w", encoding="utf-8") as srt_file:
                srt_file.write(srt_content)

        except Exception as e:
            logger.warning("Edge-TTS network call failed or was blocked (%s). Generating fallback audio & SRT...", e)
            # Estimate duration: ~2.5 words per second
            word_count = len(clean_script.split())
            est_duration = max(8.0, min(60.0, word_count / 2.5))
            
            # Generate clean synthesized tone audio via ffmpeg
            tone_cmd = [
                self.ffmpeg_bin, "-y",
                "-f", "lavfi", "-i", f"sine=frequency=440:duration={est_duration}",
                "-c:a", "libmp3lame", "-b:a", "128k",
                str(output_audio_path)
            ]
            subprocess.run(tone_cmd, capture_output=True, check=True)

            # Generate structured SRT subtitles from sentence chunks
            sentences = [s.strip() for s in re.split(r"[।!?]", clean_script) if s.strip()]
            if not sentences:
                sentences = [clean_script]
            time_per_sentence = est_duration / len(sentences)
            srt_lines = []
            for idx, sent in enumerate(sentences):
                start_sec = idx * time_per_sentence
                end_sec = (idx + 1) * time_per_sentence
                def fmt_time(s):
                    hrs = int(s // 3600)
                    mins = int((s % 3600) // 60)
                    secs = int(s % 60)
                    ms = int((s - int(s)) * 1000)
                    return f"{hrs:02d}:{mins:02d}:{secs:02d},{ms:03d}"
                srt_lines.append(f"{idx+1}\n{fmt_time(start_sec)} --> {fmt_time(end_sec)}\n{sent}\n")
            with open(output_srt_path, "w", encoding="utf-8") as srt_file:
                srt_file.write("\n".join(srt_lines))

        duration = self.get_audio_duration(output_audio_path)
        logger.info(
            "Voiceover audio synthesized: %s (Duration: %.2f sec, Subtitles: %s)",
            output_audio_path, duration, output_srt_path
        )
        return duration

    def get_audio_duration(self, audio_path: Path) -> float:
        """Gets exact audio duration in seconds using ffprobe or mutagen/pydub/ffmpeg."""
        try:
            ffprobe_bin = shutil.which("ffprobe") or "ffprobe"
            cmd = [
                ffprobe_bin,
                "-v", "error",
                "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1",
                str(audio_path)
            ]
            result = subprocess.run(cmd, capture_output=True, text=True, check=True)
            return float(result.stdout.strip())
        except Exception:
            # Fallback estimation based on average MP3 bit rate
            size_bytes = audio_path.stat().st_size
            # Rough estimation: 64kbps = 8000 bytes/sec
            return max(5.0, size_bytes / 8000.0)

    def _prepare_local_image(self, image_url: Optional[str], temp_img_path: Path) -> Path:
        """Ensures a local news photo exists on disk for FFmpeg processing."""
        if image_url:
            try:
                resp = requests.get(image_url, headers={"User-Agent": config.USER_AGENT}, timeout=10)
                if resp.status_code == 200 and len(resp.content) > 1000:
                    with open(temp_img_path, "wb") as f:
                        f.write(resp.content)
                    return temp_img_path
            except Exception as e:
                logger.warning("Could not download image %s for video (%s).", image_url, e)

        # Fallback: create solid dark graphic frame if no image available
        from PIL import Image, ImageDraw
        img = Image.new("RGB", (1080, 1080), color=(15, 23, 42))
        draw = ImageDraw.Draw(img)
        draw.rectangle([40, 40, 1040, 1040], outline=(220, 38, 38), width=8)
        img.save(str(temp_img_path), "JPEG")
        return temp_img_path

    def render_shorts_video(
        self,
        image_url: Optional[str],
        audio_path: Path,
        srt_path: Path,
        output_video_path: Path,
        audio_duration: float,
        title_banner: str = "Potrica · ব্রেকিং আপডেট",
        card_image_path: Optional[Path] = None,
    ) -> Path:
        """
        Renders 1080x1920 (9:16 vertical) MP4 video via direct FFmpeg commands:
        - When `card_image_path` is provided (default in multi-page pipeline), displays the
          page's exact branded Photo Card centered cleanly on a dark studio canvas (matching
          the Web App / Facebook Reels specification).
        - Otherwise falls back to blurred photo + foreground + burned-in subtitles.
        """
        target_dur = f"{max(3.5, float(audio_duration) + 0.35):.2f}"

        if card_image_path and Path(card_image_path).exists():
            logger.info("Rendering 1080x1920 Reel/Shorts MP4 from branded photo card: %s", card_image_path)
            card_cmd = [
                self.ffmpeg_bin,
                "-y",
                "-loop", "1",
                "-framerate", "30",
                "-t", target_dur,
                "-i", str(card_image_path),
                "-i", str(audio_path),
                "-t", target_dur,
                "-c:v", "libx264",
                "-preset", "fast",
                "-profile:v", "main",
                "-level", "4.0",
                "-pix_fmt", "yuv420p",
                "-g", "30",
                "-keyint_min", "15",
                "-bf", "0",
                "-c:a", "aac",
                "-b:a", "192k",
                "-ar", "44100",
                "-ac", "2",
                "-vf", "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(1080-iw)/2:(1920-ih)/2:color=#0b1120",
                "-movflags", "+faststart",
                str(output_video_path),
            ]
            subprocess.run(card_cmd, capture_output=True, text=True, check=True)
            logger.info("Successfully generated branded 9:16 Reels/Shorts MP4 at: %s", output_video_path)
            return output_video_path

        temp_img = output_video_path.parent / f"temp_{output_video_path.stem}.jpg"
        local_img = self._prepare_local_image(image_url, temp_img)

        srt_clean = str(srt_path.resolve()).replace("\\", "/").replace(":", "\\:")

        filter_complex = (
            "[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=20:5,eq=brightness=-0.15[bg];"
            "[0:v]scale=1000:750:force_original_aspect_ratio=decrease,pad=1000:750:(ow-iw)/2:(oh-ih)/2:black[fg];"
            "[bg][fg]overlay=(W-w)/2:320[comp];"
            f"[comp]subtitles='{srt_clean}':force_style='FontSize=22,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=3,Outline=3,Shadow=2,Alignment=2,MarginV=260'[v]"
        )

        cmd = [
            self.ffmpeg_bin,
            "-y",
            "-loop", "1",
            "-i", str(local_img),
            "-i", str(audio_path),
            "-filter_complex", filter_complex,
            "-map", "[v]",
            "-map", "1:a",
            "-c:v", "libx264",
            "-profile:v", "main",
            "-level", "4.0",
            "-pix_fmt", "yuv420p",
            "-preset", "veryfast",
            "-crf", "22",
            "-c:a", "aac",
            "-b:a", "192k",
            "-ar", "44100",
            "-ac", "2",
            "-movflags", "+faststart",
            "-t", target_dur,
            "-shortest",
            str(output_video_path)
        ]

        logger.info("Executing FFmpeg rendering for vertical Shorts video...")
        try:
            subprocess.run(cmd, capture_output=True, text=True, check=True)
            logger.info("Successfully generated vertical Shorts video at: %s", output_video_path)
        except subprocess.CalledProcessError as e:
            logger.warning("Complex FFmpeg filter failed (%s). Retrying without subtitles filter...", e.stderr[:200])
            fallback_filter = (
                "[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=20:5,eq=brightness=-0.15[bg];"
                "[0:v]scale=1000:750:force_original_aspect_ratio=decrease,pad=1000:750:(ow-iw)/2:(oh-ih)/2:black[fg];"
                "[bg][fg]overlay=(W-w)/2:320[v]"
            )
            fallback_cmd = [
                self.ffmpeg_bin, "-y", "-loop", "1", "-i", str(local_img), "-i", str(audio_path),
                "-filter_complex", fallback_filter,
                "-map", "[v]", "-map", "1:a",
                "-c:v", "libx264", "-profile:v", "main", "-level", "4.0", "-pix_fmt", "yuv420p", "-preset", "veryfast",
                "-c:a", "aac", "-b:a", "192k", "-ar", "44100", "-ac", "2", "-movflags", "+faststart",
                "-t", target_dur, "-shortest",
                str(output_video_path)
            ]
            subprocess.run(fallback_cmd, capture_output=True, text=True, check=True)
            logger.info("Rendered video with fallback filter at: %s", output_video_path)
        finally:
            if temp_img.exists():
                temp_img.unlink(missing_ok=True)

        return output_video_path

