"""
Broadcast-Grade Bengali News Photo Card Generator (Synced with Web App PhotoCardStudio).
Supports all 7 customizable frame styles, custom page logos (local path, URL, or base64 data URI),
custom color themes, Bengali calendar dates (Asia/Dhaka), and multi-aspect ratios.
"""

import base64
import io
import logging
import math
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

try:
    import requests
except ImportError:
    requests = None

from PIL import Image, ImageColor, ImageDraw, ImageEnhance, ImageFont, ImageOps

from config import config

logger = logging.getLogger(__name__)

from setup_fonts import download_fonts, load_bengali_font, resolve_bengali_font_path

BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"]
BN_MONTHS = [
    "জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন",
    "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর",
]


def format_bengali_date_dhaka() -> str:
    """Formats current Bangladesh (UTC+6) date into clean Bengali (e.g., '২৬ নভেম্বর ২০২৬')."""
    dhaka_now = datetime.now(timezone(timedelta(hours=6)))
    day = "".join(BN_DIGITS[int(d)] for d in str(dhaka_now.day))
    month = BN_MONTHS[dhaka_now.month - 1]
    year = "".join(BN_DIGITS[int(d)] for d in str(dhaka_now.year))
    return f"{day} {month} {year}"


def parse_hex_rgba(hex_str: str, alpha: int = 255, fallback: Tuple[int, int, int] = (11, 20, 34)) -> Tuple[int, int, int, int]:
    try:
        rgb = ImageColor.getrgb(hex_str)
        return (rgb[0], rgb[1], rgb[2], alpha)
    except Exception:
        return (fallback[0], fallback[1], fallback[2], alpha)


class PhotoCardGenerator:
    """Renders multi-newspage branded Bengali news photo cards matching PhotoCardStudio."""

    def __init__(self, font_name: Optional[str] = None):
        self.fonts_dir = config.FONTS_DIR
        self.fonts_dir.mkdir(parents=True, exist_ok=True)
        self.font_path = self._locate_or_download_font(font_name or config.FONT_FILE)

    def _locate_or_download_font(self, font_filename: str) -> Optional[Path]:
        resolved = resolve_bengali_font_path(font_filename)
        if resolved:
            return resolved
        return download_fonts()

    def _get_font(self, size: int) -> ImageFont.FreeTypeFont:
        return load_bengali_font(size=size, font_path=self.font_path)

    def _get_latin_font(self, size: int) -> ImageFont.FreeTypeFont:
        candidates = [
            Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
            Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
            Path("/usr/share/fonts/truetype/freefont/FreeSansBold.ttf"),
        ]
        for p in candidates:
            if p.exists():
                return ImageFont.truetype(str(p), size=size)
        return self._get_font(size)

    def _pick_font(self, text: str, size: int) -> ImageFont.FreeTypeFont:
        is_ascii = all(ord(c) < 128 for c in (text or "").replace(" ", ""))
        return self._get_latin_font(size) if is_ascii else self._get_font(size)

    def _load_logo(self, logo_source: Optional[str]) -> Optional[Image.Image]:
        """Loads logo from base64 data URI, repo-relative/local path, or HTTP(S) URL."""
        if not logo_source:
            return None
        src = logo_source.strip()
        try:
            if src.startswith("data:image") and "," in src:
                b64 = src.split(",", 1)[1]
                return Image.open(io.BytesIO(base64.b64decode(b64))).convert("RGBA")

            if src.startswith("http://") or src.startswith("https://"):
                if requests:
                    resp = requests.get(src, headers={"User-Agent": config.USER_AGENT}, timeout=10)
                    if resp.status_code == 200 and len(resp.content) > 100:
                        return Image.open(io.BytesIO(resp.content)).convert("RGBA")
                else:
                    req = urllib.request.Request(src, headers={"User-Agent": config.USER_AGENT})
                    with urllib.request.urlopen(req, timeout=10) as r:
                        return Image.open(io.BytesIO(r.read())).convert("RGBA")

            # Resolve local/repo-relative paths (e.g., '/assets/aistudio/...' or 'public/assets/...')
            clean_rel = src.lstrip("/")
            repo_root = config.BASE_DIR.parent
            candidates = [
                Path(src),
                config.BASE_DIR / clean_rel,
                repo_root / clean_rel,
                repo_root / "public" / clean_rel,
            ]
            for path_cand in candidates:
                if path_cand.exists() and path_cand.is_file():
                    return Image.open(path_cand).convert("RGBA")
        except Exception as e:
            logger.warning("Could not load custom logo '%s': %s", src[:60], e)
        return None

    @staticmethod
    def _strip_image_overlay_params(image_url: str) -> str:
        """Removes publisher overlay/watermark CDN params (e.g., Prothom Alo ogImage/overlay)."""
        try:
            from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

            parsed = urlparse(image_url.strip())
            if not parsed.query:
                return image_url
            blocked = {
                "overlay", "overlay_position", "overlay_width_pct", "overlay_height_pct",
                "overlay_width", "overlay_height", "overlay_x", "overlay_y",
                "ogimage", "watermark", "wm", "mark", "mark64", "markalign",
                "markpad", "markscale", "markw", "markh", "markalpha", "blend", "blend64",
            }
            pairs = parse_qsl(parsed.query, keep_blank_values=True)
            had_overlay = any(k.lower() in blocked or k.lower().startswith("overlay") for k, _ in pairs)
            if not had_overlay:
                return image_url
            cleaned = [
                (k, v)
                for k, v in pairs
                if k.lower() not in blocked
                and not k.lower().startswith("overlay")
                and k.lower() not in ("ar", "mode")
            ]
            return urlunparse(parsed._replace(query=urlencode(cleaned)))
        except Exception:
            return image_url

    @staticmethod
    def _trim_bottom_publisher_banner(img: Image.Image) -> Image.Image:
        """
        Detects and crops baked-in white publisher footer strips (e.g., Prothom Alo's
        bottom 10-16% white banner with red sun logo) without affecting normal photos.
        """
        try:
            w, h = img.size
            if w < 200 or h < 200:
                return img
            rgb = img.convert("RGB")
            px = rgb.load()
            step_x = max(1, w // 120)
            max_scan = int(h * 0.22)
            min_banner = max(18, int(h * 0.05))

            def row_white_ratio(y: int) -> float:
                total = 0
                white = 0
                for x in range(0, w, step_x):
                    r, g, b = px[x, y]
                    total += 1
                    if r >= 232 and g >= 232 and b >= 232:
                        white += 1
                return white / float(max(1, total))

            # Must start with a bright white footer strip at the very bottom
            if row_white_ratio(h - 1) < 0.62 or row_white_ratio(h - 4) < 0.62:
                return img

            banner_rows = 0
            for offset in range(1, max_scan + 1):
                y = h - offset
                if row_white_ratio(y) >= 0.62:
                    banner_rows = offset
                else:
                    # Allow up to 2 thin divider lines inside the banner, then stop
                    if offset + 3 <= max_scan and row_white_ratio(y - 3) >= 0.72:
                        banner_rows = offset
                        continue
                    break

            if banner_rows < min_banner or banner_rows >= int(h * 0.21):
                return img

            # Confirm the photograph immediately above the banner is NOT solid white (avoid cropping snowy scenes)
            above_y = max(0, h - banner_rows - 8)
            if row_white_ratio(above_y) > 0.75:
                return img

            crop_h = max(int(h * 0.75), h - banner_rows - 4)
            logger.info("Trimmed baked-in bottom publisher watermark strip (%d px) from news image.", h - crop_h)
            return img.crop((0, 0, w, crop_h))
        except Exception:
            return img

    def _download_image(self, image_url: Optional[str], width: int, height: int) -> Image.Image:
        if image_url:
            clean_url = self._strip_image_overlay_params(image_url)
            try:
                if requests:
                    resp = requests.get(clean_url, headers={"User-Agent": config.USER_AGENT}, timeout=12)
                    if resp.status_code == 200 and len(resp.content) > 1000:
                        return self._trim_bottom_publisher_banner(Image.open(io.BytesIO(resp.content)).convert("RGBA"))
                else:
                    req = urllib.request.Request(clean_url, headers={"User-Agent": config.USER_AGENT})
                    with urllib.request.urlopen(req, timeout=12) as response:
                        content = response.read()
                        if len(content) > 1000:
                            return self._trim_bottom_publisher_banner(Image.open(io.BytesIO(content)).convert("RGBA"))
            except Exception as e:
                logger.warning("Could not download news image %s (%s). Using fallback canvas.", clean_url, e)

        base = Image.new("RGBA", (width, height), color=(15, 23, 42, 255))
        draw = ImageDraw.Draw(base)
        for y in range(height):
            prog = y / float(max(1, height))
            draw.line([(0, y), (width, y)], fill=(int(15 + prog * 15), int(23 + prog * 22), int(42 + prog * 36), 255))
        return base

    def _wrap_text(self, text: str, font: ImageFont.FreeTypeFont, max_width: int, draw: ImageDraw.ImageDraw) -> List[str]:
        words = (text or "").strip().split()
        if not words:
            return []
        lines: List[str] = []
        current: List[str] = []
        for word in words:
            candidate = " ".join(current + [word])
            bbox = draw.textbbox((0, 0), candidate, font=font)
            if (bbox[2] - bbox[0]) <= max_width or not current:
                current.append(word)
            else:
                lines.append(" ".join(current))
                current = [word]
        if current:
            lines.append(" ".join(current))
        return lines

    def _smart_wrap(self, text: str, base_size: int, max_width: int, draw: ImageDraw.ImageDraw, max_lines: int = 3):
        size = base_size
        font = self._get_font(size)
        lines = self._wrap_text(text, font, max_width, draw)
        while len(lines) > max_lines and size > 30:
            size = int(size * 0.88)
            font = self._get_font(size)
            lines = self._wrap_text(text, font, max_width, draw)
        return lines[:max_lines + 1], font, size

    def _paste_logo_badge(
        self,
        canvas: Image.Image,
        logo_img: Optional[Image.Image],
        brand_name: str,
        x: int,
        y: int,
        size: int,
        logo_shape: str = "rounded",
        transparent_bg: bool = False,
        fallback_bg: Tuple[int, int, int, int] = (30, 41, 59, 255),
    ) -> None:
        radius = size // 2 if logo_shape == "circle" else (2 if logo_shape == "square" else max(8, int(size * 0.16)))
        badge = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        b_draw = ImageDraw.Draw(badge)

        if logo_img:
            if not transparent_bg:
                b_draw.rounded_rectangle([0, 0, size, size], radius=radius, fill=(248, 250, 252, 255))
            pad = 0 if transparent_bg else max(4, int(size * 0.08))
            inner = max(1, size - pad * 2)
            fitted = ImageOps.contain(logo_img, (inner, inner), method=Image.Resampling.LANCZOS)
            ox = pad + (inner - fitted.width) // 2
            oy = pad + (inner - fitted.height) // 2
            badge.alpha_composite(fitted, (ox, oy))

            # Mask corners cleanly
            mask = Image.new("L", (size, size), 0)
            ImageDraw.Draw(mask).rounded_rectangle([0, 0, size, size], radius=radius, fill=255)
            clipped = Image.new("RGBA", (size, size), (0, 0, 0, 0))
            clipped.paste(badge, (0, 0), mask)
            canvas.alpha_composite(clipped, (x, y))
        else:
            b_draw.rounded_rectangle([0, 0, size, size], radius=radius, fill=fallback_bg)
            initial = (brand_name or "P").strip()[0].upper()
            f = self._pick_font(initial, int(size * 0.48))
            tb = b_draw.textbbox((0, 0), initial, font=f)
            tw, th = tb[2] - tb[0], tb[3] - tb[1]
            b_draw.text(((size - tw) // 2, (size - th) // 2 - 2), initial, font=f, fill=(255, 255, 255, 255))
            canvas.alpha_composite(badge, (x, y))

    def _draw_footer_strip(
        self,
        draw: ImageDraw.ImageDraw,
        width: int,
        height: int,
        bar_h: int,
        bg_rgba: Tuple[int, int, int, int],
        accent_rgba: Tuple[int, int, int, int],
        brand_name: str,
        tagline: str,
        website_label: str,
    ) -> None:
        y = height - bar_h
        draw.rectangle([0, y, width, height], fill=bg_rgba)
        draw.rectangle([0, y, width, y + 4], fill=accent_rgba)
        pad_x = int(width * 0.045)
        left_text = f"{brand_name}  ·  {tagline}" if tagline else brand_name
        left_font = self._pick_font(left_text, 22)
        lb = draw.textbbox((0, 0), left_text, font=left_font)
        draw.text((pad_x, y + (bar_h - (lb[3] - lb[1])) // 2 - 1), left_text, font=left_font, fill=(241, 245, 249, 245))

        if website_label:
            right_font = self._pick_font(website_label, 21)
            rb = draw.textbbox((0, 0), website_label, font=right_font)
            rw, rh = rb[2] - rb[0], rb[3] - rb[1]
            draw.text((width - pad_x - rw, y + (bar_h - rh) // 2 - 1), website_label, font=right_font, fill=(226, 232, 240, 235))

    def generate_card(
        self,
        headline: str,
        category: str,
        image_url: Optional[str],
        output_filename: str,
        aspect_ratio: Optional[str] = None,
        source_label: Optional[str] = None,
        page_profile: Optional[Dict[str, Any]] = None,
    ) -> Path:
        """
        Generates and saves the finished branded Bengali news photo card using the page's exact design.
        Matches the web app's PhotoCardStudio layouts (default: potrica_header 1080x1180).
        """
        page = page_profile or {}
        design = page.get("designConfig") or {}

        brand_name = (page.get("name") or source_label or config.BRAND_NAME or "Potrica").strip()
        tagline = (page.get("tagline") or config.BRAND_TAGLINE or "সত্য ও বস্তুনিষ্ঠ সংবাদ").strip()
        website_label = (page.get("websiteLabel") or "potrica.com").strip()
        logo_url = page.get("logoUrl") or "public/assets/aistudio/image_77ccc39f.png"
        frame_style = (page.get("defaultFrameStyle") or config.PHOTO_CARD_STYLE or "potrica_header").strip()
        ratio = aspect_ratio or design.get("aspectRatio") or config.PHOTO_CARD_SIZE or "1080x1180"

        header_bg = parse_hex_rgba(design.get("headerBgColor", "#0b1422"), 255, (11, 20, 34))
        accent_bg = parse_hex_rgba(design.get("accentColor", "#dc2626"), 255, (220, 38, 38))
        card_bg = parse_hex_rgba(design.get("cardBgColor", "#ffffff"), 255, (255, 255, 255))
        headline_color = parse_hex_rgba(design.get("headlineColor", "#0f172a"), 255, (15, 23, 42))

        headline_scale = float(design.get("headlineScale", 1.0) or 1.0)
        show_brand_text = bool(design.get("showBrandText", True))
        show_date = bool(design.get("showDate", True))
        show_category = bool(design.get("showCategory", True))
        show_footer = bool(design.get("showWebsiteFooter", True))
        logo_shape = str(design.get("logoShape", "rounded"))
        logo_transparent = bool(design.get("logoBgTransparent", False))

        if ratio == "1200x630":
            card_w, card_h = 1200, 630
        elif ratio == "1080x1350":
            card_w, card_h = 1080, 1350
        elif ratio == "1080x1080":
            card_w, card_h = 1080, 1080
        else:
            card_w, card_h = 1080, 1180

        raw_image = self._download_image(image_url, card_w, card_h)
        logo_img = self._load_logo(logo_url)
        date_bn = format_bengali_date_dhaka()
        cat_text = (category or "সর্বশেষ সংবাদ").strip()
        pad_x = int(card_w * 0.045)
        footer_h = 56 if show_footer else 0

        # Style A: Cinematic Dark Scrim OR Broadcast Studio (full-bleed photo with dark bottom overlay)
        if frame_style in ("potrica_cinematic", "potrica_broadcast"):
            card = ImageOps.fit(raw_image, (card_w, card_h), method=Image.Resampling.LANCZOS).convert("RGBA")
            card = ImageEnhance.Contrast(card).enhance(1.06)
            scrim = Image.new("RGBA", (card_w, card_h), (0, 0, 0, 0))
            s_draw = ImageDraw.Draw(scrim)
            start_y = int(card_h * 0.38)
            for y in range(start_y, card_h):
                prog = (y - start_y) / float(max(1, card_h - start_y))
                alpha = min(245, int(250 * math.pow(prog, 1.35)))
                s_draw.line([(0, y), (card_w, y)], fill=(header_bg[0], header_bg[1], header_bg[2], alpha))
            top_h = int(card_h * 0.22)
            for y in range(top_h):
                prog = 1.0 - (y / float(max(1, top_h)))
                s_draw.line([(0, y), (card_w, y)], fill=(0, 0, 0, int(150 * prog)))
            card = Image.alpha_composite(card, scrim)
            draw = ImageDraw.Draw(card)

            # Top header row: Logo + Brand on left, Date/Category on right
            logo_sz = 64
            self._paste_logo_badge(card, logo_img, brand_name, pad_x, 34, logo_sz, logo_shape, logo_transparent, accent_bg)
            if show_brand_text:
                bf = self._pick_font(brand_name, 30)
                draw.text((pad_x + logo_sz + 16, 48), brand_name, font=bf, fill=(255, 255, 255, 250))
            if show_date:
                df = self._get_font(22)
                db = draw.textbbox((0, 0), date_bn, font=df)
                draw.text((card_w - pad_x - (db[2] - db[0]), 52), date_bn, font=df, fill=(241, 245, 249, 235))

            base_fsize = int((56 if card_h >= 1000 else 48) * headline_scale)
            lines, h_font, h_size = self._smart_wrap(headline, base_fsize, card_w - pad_x * 2 - 28, draw, max_lines=3)
            line_h = int(h_size * 1.34)
            total_h = len(lines) * line_h
            text_y = card_h - footer_h - 48 - total_h

            if show_category:
                cf = self._get_font(23)
                cb = draw.textbbox((0, 0), cat_text, font=cf)
                cw = (cb[2] - cb[0]) + 32
                ch = (cb[3] - cb[1]) + 14
                draw.rounded_rectangle([pad_x, text_y - ch - 18, pad_x + cw, text_y - 18], radius=6, fill=accent_bg)
                draw.text((pad_x + 16, text_y - ch - 13), cat_text, font=cf, fill=(255, 255, 255, 255))

            draw.rounded_rectangle([pad_x, text_y + 4, pad_x + 9, text_y + total_h - 8], radius=4, fill=accent_bg)
            cy = text_y
            for line in lines:
                draw.text((pad_x + 26 + 2, cy + 2), line, font=h_font, fill=(0, 0, 0, 210))
                draw.text((pad_x + 26, cy), line, font=h_font, fill=(255, 255, 255, 255))
                cy += line_h

            if show_footer:
                self._draw_footer_strip(draw, card_w, card_h, footer_h, header_bg, accent_bg, brand_name, tagline, website_label)

        # Style B: Modern Magazine Split (Top Photo + Floating Brand Pill + Clean Lower Headline Card)
        elif frame_style == "potrica_magazine":
            card = Image.new("RGBA", (card_w, card_h), card_bg)
            photo_h = int((card_h - footer_h) * 0.62)
            photo = ImageOps.fit(raw_image, (card_w, photo_h), method=Image.Resampling.LANCZOS).convert("RGBA")
            card.alpha_composite(photo, (0, 0))
            draw = ImageDraw.Draw(card)

            # Accent separator & floating brand badge
            draw.rectangle([0, photo_h - 4, card_w, photo_h + 4], fill=accent_bg)
            logo_sz = 72
            self._paste_logo_badge(card, logo_img, brand_name, pad_x, photo_h - logo_sz // 2, logo_sz, logo_shape, logo_transparent, header_bg)

            meta_x = pad_x + logo_sz + 18
            if show_brand_text:
                bf = self._pick_font(brand_name, 28)
                draw.text((meta_x, photo_h + 12), brand_name, font=bf, fill=headline_color)
            if show_date:
                df = self._get_font(22)
                db = draw.textbbox((0, 0), date_bn, font=df)
                draw.text((card_w - pad_x - (db[2] - db[0]), photo_h + 16), date_bn, font=df, fill=(100, 116, 139, 255))

            if show_category:
                cf = self._get_font(22)
                cb = draw.textbbox((0, 0), cat_text, font=cf)
                cw = (cb[2] - cb[0]) + 28
                ch = (cb[3] - cb[1]) + 12
                draw.rounded_rectangle([pad_x, 28, pad_x + cw, 28 + ch], radius=6, fill=accent_bg)
                draw.text((pad_x + 14, 33), cat_text, font=cf, fill=(255, 255, 255, 255))

            base_fsize = int((52 if card_h >= 1000 else 42) * headline_scale)
            lines, h_font, h_size = self._smart_wrap(headline, base_fsize, card_w - pad_x * 2, draw, max_lines=3)
            line_h = int(h_size * 1.32)
            panel_top = photo_h + 58
            panel_h = (card_h - footer_h) - panel_top
            total_h = len(lines) * line_h
            cy = panel_top + max(10, (panel_h - total_h) // 2)
            for line in lines:
                draw.text((pad_x, cy), line, font=h_font, fill=headline_color)
                cy += line_h

            if show_footer:
                self._draw_footer_strip(draw, card_w, card_h, footer_h, header_bg, accent_bg, brand_name, tagline, website_label)

        # Style C: Bold Split Poster (Colored Top Headline Block + Framed Lower Photo)
        elif frame_style == "bold_split":
            card = Image.new("RGBA", (card_w, card_h), header_bg)
            draw = ImageDraw.Draw(card)
            header_h = int((card_h - footer_h) * 0.42)
            logo_sz = 62
            self._paste_logo_badge(card, logo_img, brand_name, pad_x, 28, logo_sz, logo_shape, logo_transparent, accent_bg)
            if show_brand_text:
                bf = self._pick_font(brand_name, 28)
                draw.text((pad_x + logo_sz + 16, 40), brand_name, font=bf, fill=(255, 255, 255, 250))
            if show_date:
                df = self._get_font(22)
                db = draw.textbbox((0, 0), date_bn, font=df)
                draw.text((card_w - pad_x - (db[2] - db[0]), 44), date_bn, font=df, fill=(203, 213, 225, 240))

            base_fsize = int((52 if card_h >= 1000 else 42) * headline_scale)
            lines, h_font, h_size = self._smart_wrap(headline, base_fsize, card_w - pad_x * 2, draw, max_lines=3)
            line_h = int(h_size * 1.32)
            cy = 112 + max(8, (header_h - 125 - len(lines) * line_h) // 2)
            for line in lines:
                draw.text((pad_x, cy), line, font=h_font, fill=(255, 255, 255, 255))
                cy += line_h

            photo_y = header_h
            photo_h = max(120, card_h - footer_h - photo_y)
            draw.rectangle([0, photo_y - 5, card_w, photo_y], fill=accent_bg)
            photo = ImageOps.fit(raw_image, (card_w, photo_h), method=Image.Resampling.LANCZOS).convert("RGBA")
            card.alpha_composite(photo, (0, photo_y))
            draw = ImageDraw.Draw(card)
            if show_footer:
                self._draw_footer_strip(draw, card_w, card_h, footer_h, header_bg, accent_bg, brand_name, tagline, website_label)

        # Style D (DEFAULT): Potrica Editorial Header Bar (`potrica_header`, `classic_print`, `quote_spotlight`)
        # Dark top brand header with Logo + Brand + Date -> Clean Headline Panel -> Crisp Bottom Photo -> Footer Strip
        else:
            card = Image.new("RGBA", (card_w, card_h), card_bg)
            draw = ImageDraw.Draw(card)

            # 1. Editorial Header Bar
            top_bar_h = 110 if card_h >= 900 else 84
            draw.rectangle([0, 0, card_w, top_bar_h], fill=header_bg)
            draw.rectangle([0, top_bar_h - 5, card_w, top_bar_h], fill=accent_bg)

            logo_sz = 68 if card_h >= 900 else 54
            logo_y = (top_bar_h - 5 - logo_sz) // 2
            self._paste_logo_badge(card, logo_img, brand_name, pad_x, logo_y, logo_sz, logo_shape, logo_transparent, accent_bg)

            if show_brand_text:
                bf = self._pick_font(brand_name, 34 if card_h >= 900 else 28)
                bb = draw.textbbox((0, 0), brand_name, font=bf)
                draw.text(
                    (pad_x + logo_sz + 18, (top_bar_h - 5 - (bb[3] - bb[1])) // 2 - 2),
                    brand_name,
                    font=bf,
                    fill=(255, 255, 255, 255),
                )

            # Right side: Category pill + Bengali Date
            right_x = card_w - pad_x
            if show_date:
                df = self._get_font(22 if card_h >= 900 else 19)
                db = draw.textbbox((0, 0), date_bn, font=df)
                dw, dh = db[2] - db[0], db[3] - db[1]
                draw.text((right_x - dw, (top_bar_h - 5 - dh) // 2 - 1), date_bn, font=df, fill=(226, 232, 240, 240))
                right_x -= dw + 20

            if show_category:
                cf = self._get_font(21 if card_h >= 900 else 18)
                cb = draw.textbbox((0, 0), cat_text, font=cf)
                cw = (cb[2] - cb[0]) + 26
                ch = (cb[3] - cb[1]) + 12
                cy_pill = (top_bar_h - 5 - ch) // 2
                draw.rounded_rectangle([right_x - cw, cy_pill, right_x, cy_pill + ch], radius=6, fill=accent_bg)
                draw.text((right_x - cw + 13, cy_pill + 4), cat_text, font=cf, fill=(255, 255, 255, 255))

            # 2. Clean White/Themed Headline Panel
            base_fsize = int((54 if card_h >= 900 else 42) * headline_scale)
            lines, h_font, h_size = self._smart_wrap(headline, base_fsize, card_w - pad_x * 2 - 16, draw, max_lines=3)
            line_h = int(h_size * 1.35)
            text_block_h = len(lines) * line_h
            panel_pad_y = 32 if card_h >= 900 else 20
            headline_panel_h = max(int(card_h * 0.22), text_block_h + panel_pad_y * 2)
            headline_panel_h = min(headline_panel_h, int(card_h * 0.34))

            panel_y = top_bar_h
            draw.rectangle([0, panel_y, card_w, panel_y + headline_panel_h], fill=card_bg)

            # Accent vertical bar on left of headline (classic editorial polish)
            text_start_y = panel_y + max(12, (headline_panel_h - text_block_h) // 2)
            draw.rounded_rectangle(
                [pad_x, text_start_y + 4, pad_x + 8, text_start_y + text_block_h - 8],
                radius=4,
                fill=accent_bg,
            )
            cy = text_start_y
            for line in lines:
                draw.text((pad_x + 24, cy), line, font=h_font, fill=headline_color)
                cy += line_h

            # 3. Crisp News Photo Area
            photo_y = panel_y + headline_panel_h
            photo_h = max(160, card_h - footer_h - photo_y)
            photo = ImageOps.fit(raw_image, (card_w, photo_h), method=Image.Resampling.LANCZOS).convert("RGBA")
            photo = ImageEnhance.Contrast(photo).enhance(1.05)
            card.alpha_composite(photo, (0, photo_y))
            draw = ImageDraw.Draw(card)

            # Subtle divider between headline panel & photo
            draw.rectangle([0, photo_y, card_w, photo_y + 3], fill=(226, 232, 240, 220))

            # 4. Editorial Footer Strip
            if show_footer:
                self._draw_footer_strip(draw, card_w, card_h, footer_h, header_bg, accent_bg, brand_name, tagline, website_label)

        out_path = config.OUTPUT_DIR / output_filename
        card.convert("RGB").save(str(out_path), format="PNG", quality=95, optimize=True)
        logger.info("Saved branded photo card [%s/%s] to: %s (%dx%d)", brand_name, frame_style, out_path, card_w, card_h)
        return out_path
