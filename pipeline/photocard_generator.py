"""
Facebook Photo Card Generator.
Creates professional 1200x630 or 1080x1350 news cards using Pillow (PIL).
Renders Bengali Unicode typography with proper complex text shaping (HarfBuzz/Raqm)
so conjuncts (যুক্তাক্ষর) and vowel signs (কার-ফলা) do not break.
"""

import io
import logging
import math
import os
import urllib.request
from pathlib import Path
from typing import Optional, Tuple

try:
    import requests
except ImportError:
    requests = None

from PIL import Image, ImageColor, ImageDraw, ImageEnhance, ImageFilter, ImageFont, ImageOps

from config import config

logger = logging.getLogger(__name__)

# Primary and fallback font URLs for automatic download if not present
KALPURUSH_URL = "https://github.com/googlefonts/noto-fonts/raw/main/hinted/ttf/NotoSansBengali/NotoSansBengali-Bold.ttf"
SOLAIMAN_LIPI_URL = "https://github.com/googlefonts/noto-fonts/raw/main/hinted/ttf/NotoSerifBengali/NotoSerifBengali-Bold.ttf"


class PhotoCardGenerator:
    """Renders broadcast-grade Bengali news photo cards."""

    def __init__(self, font_name: Optional[str] = None):
        self.fonts_dir = config.FONTS_DIR
        self.fonts_dir.mkdir(parents=True, exist_ok=True)
        self.font_path = self._locate_or_download_font(font_name or config.FONT_FILE)

    def _locate_or_download_font(self, font_filename: str) -> Path:
        """Finds a Bengali TTF font on disk, system paths, or downloads it automatically."""
        # 1. Check local assets/fonts directory
        candidate = self.fonts_dir / font_filename
        if candidate.exists() and candidate.stat().st_size > 10000:
            logger.info("Found local Bengali font: %s", candidate)
            return candidate

        # 2. Check standard Linux/Debian system font paths
        system_candidates = [
            Path("/usr/share/fonts/truetype/fonts-beng-extra/Kalpurush.ttf"),
            Path("/usr/share/fonts/truetype/lohit-bengali/Lohit-Bengali.ttf"),
            Path("/usr/share/fonts/truetype/noto/NotoSansBengali-Bold.ttf"),
            Path("/usr/share/fonts/truetype/noto/NotoSansBengali-Regular.ttf"),
            Path("/usr/share/fonts/truetype/freefont/FreeSerif.ttf"),
            Path("/Library/Fonts/Bangla MN.ttc"),  # macOS
            Path("C:/Windows/Fonts/vrinda.ttf"),   # Windows
        ]
        for p in system_candidates:
            if p.exists():
                logger.info("Found system Bengali font: %s", p)
                return p

        # 3. Automatic download if missing ($0 self-healing)
        target = self.fonts_dir / "Kalpurush.ttf"
        logger.info("Bengali font not found locally. Downloading Kalpurush.ttf to %s...", target)
        try:
            req = urllib.request.Request(
                KALPURUSH_URL,
                headers={"User-Agent": "Mozilla/5.0"}
            )
            with urllib.request.urlopen(req, timeout=20) as response, open(target, "wb") as out_file:
                out_file.write(response.read())
            logger.info("Successfully downloaded Kalpurush.ttf (%d bytes)", target.stat().st_size)
            return target
        except Exception as e:
            logger.warning("Failed to download Kalpurush from primary URL (%s). Trying fallback...", e)
            try:
                fallback_target = self.fonts_dir / "SolaimanLipi.ttf"
                req = urllib.request.Request(SOLAIMAN_LIPI_URL, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=20) as response, open(fallback_target, "wb") as out_file:
                    out_file.write(response.read())
                return fallback_target
            except Exception as e2:
                logger.error("Could not download Bengali font: %s. Using default Pillow font.", e2)
                return None

    def _get_font(self, size: int) -> ImageFont.FreeTypeFont:
        """Loads TrueType font with complex script shaping (RAQM) enabled if supported."""
        if not self.font_path or not self.font_path.exists():
            return ImageFont.load_default()

        try:
            return ImageFont.truetype(str(self.font_path), size=size, layout_engine=ImageFont.Layout.RAQM)
        except Exception:
            return ImageFont.truetype(str(self.font_path), size=size)

    def _get_latin_font(self, size: int) -> ImageFont.FreeTypeFont:
        """Loads a clean Latin font for English brand names / domains."""
        candidates = [
            Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
            Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
            Path("/usr/share/fonts/truetype/freefont/FreeSansBold.ttf"),
        ]
        for p in candidates:
            if p.exists():
                return ImageFont.truetype(str(p), size=size)
        return self._get_font(size)

    def _download_image(self, image_url: Optional[str]) -> Image.Image:
        """Downloads the source photo or generates a rich fallback background."""
        if image_url:
            try:
                if requests:
                    headers = {"User-Agent": config.USER_AGENT}
                    resp = requests.get(image_url, headers=headers, timeout=12)
                    if resp.status_code == 200 and len(resp.content) > 1000:
                        img = Image.open(io.BytesIO(resp.content))
                        return img.convert("RGBA")
                else:
                    req = urllib.request.Request(image_url, headers={"User-Agent": config.USER_AGENT})
                    with urllib.request.urlopen(req, timeout=12) as response:
                        content = response.read()
                        if len(content) > 1000:
                            img = Image.open(io.BytesIO(content))
                            return img.convert("RGBA")
            except Exception as e:
                logger.warning("Could not download news image %s (%s). Using fallback canvas.", image_url, e)

        # Fallback: Create deep cinematic dark gradient
        base = Image.new("RGBA", (1200, 630), color=(15, 23, 42, 255))
        draw = ImageDraw.Draw(base)
        for y in range(630):
            r = int(15 + (y / 630) * 15)
            g = int(23 + (y / 630) * 20)
            b = int(42 + (y / 630) * 40)
            draw.line([(0, y), (1200, y)], fill=(r, g, b, 255))
        return base

    def _wrap_bengali_text(self, text: str, font: ImageFont.FreeTypeFont, max_width: int, draw: ImageDraw.ImageDraw) -> list:
        """
        Wraps Bengali text cleanly at whole words.
        Guarantees that conjuncts (যুক্তাক্ষর) and vowel signs are never separated.
        """
        words = text.strip().split()
        lines = []
        current_line = []

        for word in words:
            candidate = " ".join(current_line + [word])
            bbox = draw.textbbox((0, 0), candidate, font=font)
            line_width = bbox[2] - bbox[0]

            if line_width <= max_width:
                current_line.append(word)
            else:
                if current_line:
                    lines.append(" ".join(current_line))
                    current_line = [word]
                else:
                    # Single word exceeds width; preserve intact
                    lines.append(word)
                    current_line = []

        if current_line:
            lines.append(" ".join(current_line))

        return lines

    def generate_card(
        self,
        headline: str,
        category: str,
        image_url: Optional[str],
        output_filename: str,
        aspect_ratio: str = "1200x630",
        source_label: str = "AutoNews Bangla"
    ) -> Path:
        """
        Generates and saves the finished photo card.
        aspect_ratio: '1200x630' (Facebook landscape) or '1080x1350' (portrait 4:5)
        """
        if aspect_ratio == "1080x1350":
            card_w, card_h = 1080, 1350
            font_size = 62
            badge_font_size = 28
            padding_x = 70
            gradient_start_ratio = 0.40  # Start gradient earlier for vertical
        else:
            card_w, card_h = 1200, 630
            font_size = 52
            badge_font_size = 24
            padding_x = 60
            gradient_start_ratio = 0.35

        # 1. Fetch & Fit Source Image
        raw_image = self._download_image(image_url)
        # Smart Center-Crop into card dimensions
        background = ImageOps.fit(raw_image, (card_w, card_h), method=Image.Resampling.LANCZOS)
        background = background.convert("RGBA")

        # Slight contrast boost to make photos pop behind the text
        enhancer = ImageEnhance.Contrast(background)
        background = enhancer.enhance(1.08)

        # 2. Build Smooth Multi-Stop Gradient Scrim (WCAG 4.5:1 legibility)
        gradient_layer = Image.new("RGBA", (card_w, card_h), (0, 0, 0, 0))
        grad_draw = ImageDraw.Draw(gradient_layer)

        # Bottom text scrim: fades from completely transparent at start_y to deep black at bottom
        start_y = int(card_h * gradient_start_ratio)
        total_steps = card_h - start_y
        for step in range(total_steps):
            y = start_y + step
            progress = step / float(total_steps)
            # Quadratic easing for smooth cinematic fade
            alpha = int(255 * math.pow(progress, 1.45))
            grad_draw.line([(0, y), (card_w, y)], fill=(0, 0, 0, min(245, alpha)))

        # Top subtle vignette for category badge and branding
        top_vignette_h = int(card_h * 0.22)
        for y in range(top_vignette_h):
            progress = 1.0 - (y / float(top_vignette_h))
            alpha = int(140 * math.pow(progress, 1.5))
            grad_draw.line([(0, y), (card_w, y)], fill=(0, 0, 0, alpha))

        # Composite background with scrim
        card = Image.alpha_composite(background, gradient_layer)
        draw = ImageDraw.Draw(card)

        # 3. Typography Preparation
        headline_font = self._get_font(font_size)
        badge_font = self._get_font(badge_font_size)
        brand_label = source_label or config.BRAND_NAME
        is_ascii_brand = all(ord(c) < 128 for c in brand_label.replace(" ", ""))
        brand_font = self._get_latin_font(badge_font_size - 4) if is_ascii_brand else self._get_font(badge_font_size - 4)

        # 4. Render Category Badge (Top Left)
        badge_text = category.strip() if category else "ব্রেকিং নিউজ"
        badge_bbox = draw.textbbox((0, 0), badge_text, font=badge_font)
        badge_w = (badge_bbox[2] - badge_bbox[0]) + 32
        badge_h = (badge_bbox[3] - badge_bbox[1]) + 16

        badge_x = padding_x
        badge_y = 40
        # Draw red/crimson badge background with rounded corners
        badge_box = [badge_x, badge_y, badge_x + badge_w, badge_y + badge_h]
        draw.rounded_rectangle(badge_box, radius=6, fill=(220, 38, 38, 240))  # Crimson Red
        draw.text(
            (badge_x + 16, badge_y + 6),
            badge_text,
            font=badge_font,
            fill=(255, 255, 255, 255)
        )

        # 5. Render Brand Name & Watermark (Top Right)
        brand_label = source_label or config.BRAND_NAME
        brand_bbox = draw.textbbox((0, 0), brand_label, font=brand_font)
        brand_w = brand_bbox[2] - brand_bbox[0]
        brand_x = card_w - padding_x - brand_w
        draw.text(
            (brand_x, badge_y + 8),
            brand_label,
            font=brand_font,
            fill=(241, 245, 249, 230)
        )

        # 6. Wrap Headline Text
        max_text_width = card_w - (padding_x * 2)
        wrapped_lines = self._bengali_smart_wrap(headline, headline_font, max_text_width, draw, font_size)

        # 7. Render Headline (Bottom Anchored)
        line_height = int(font_size * 1.35)
        total_text_h = len(wrapped_lines) * line_height
        bottom_margin = 60 if aspect_ratio == "1200x630" else 90
        start_text_y = card_h - bottom_margin - total_text_h

        # Yellow accent kicker bar next to headline
        bar_x = padding_x
        bar_w = 8
        draw.rounded_rectangle(
            [bar_x, start_text_y, bar_x + bar_w, start_text_y + total_text_h - 10],
            radius=4,
            fill=(250, 204, 21, 255)  # Amber Yellow
        )

        text_offset_x = bar_x + bar_w + 20
        curr_y = start_text_y
        for line in wrapped_lines:
            # Subtle drop shadow for crisp readability on any photographic background
            shadow_offset = 3
            draw.text(
                (text_offset_x + shadow_offset, curr_y + shadow_offset),
                line,
                font=headline_font,
                fill=(0, 0, 0, 200)
            )
            # Main white headline text
            draw.text(
                (text_offset_x, curr_y),
                line,
                font=headline_font,
                fill=(255, 255, 255, 255)
            )
            curr_y += line_height

        # 8. Save Output PNG
        out_path = config.OUTPUT_DIR / output_filename
        card = card.convert("RGB")
        card.save(str(out_path), format="PNG", quality=95, optimize=True)
        logger.info("Saved Facebook photo card to: %s (%dx%d)", out_path, card_w, card_h)
        return out_path

    def _bengali_smart_wrap(
        self,
        headline: str,
        font: ImageFont.FreeTypeFont,
        max_width: int,
        draw: ImageDraw.ImageDraw,
        base_size: int
    ) -> list:
        """Wraps headline, scaling down slightly if lines exceed 3."""
        lines = self._wrap_bengali_text(headline, font, max_width, draw)
        # If it wrapped to more than 3 lines, adaptively reduce font size
        if len(lines) > 3 and base_size > 36:
            smaller_font = self._get_font(int(base_size * 0.85))
            lines = self._wrap_bengali_text(headline, smaller_font, max_width, draw)
        return lines
