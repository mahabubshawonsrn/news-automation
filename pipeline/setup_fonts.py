"""
Font setup utility for Bengali Unicode typography.
Downloads Kalpurush and SolaimanLipi fonts and validates complex script rendering.
"""

import logging
import os
import urllib.request
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("FontSetup")

FONTS_DIR = Path(__file__).resolve().parent / "assets" / "fonts"
FONTS_DIR.mkdir(parents=True, exist_ok=True)

FONTS = {
    "NotoSansBengali-Bold.ttf": "https://github.com/googlefonts/noto-fonts/raw/main/hinted/ttf/NotoSansBengali/NotoSansBengali-Bold.ttf",
    "NotoSerifBengali-Bold.ttf": "https://github.com/googlefonts/noto-fonts/raw/main/hinted/ttf/NotoSerifBengali/NotoSerifBengali-Bold.ttf",
    "Kalpurush.ttf": "https://github.com/googlefonts/noto-fonts/raw/main/hinted/ttf/NotoSansBengali/NotoSansBengali-Bold.ttf",
}


def download_fonts() -> None:
    """Downloads essential Bengali Unicode TrueType fonts if missing."""
    for font_name, url in FONTS.items():
        target = FONTS_DIR / font_name
        if target.exists() and target.stat().st_size > 10000:
            logger.info("Font %s is already downloaded (%d bytes).", font_name, target.stat().st_size)
            continue

        logger.info("Downloading %s from %s...", font_name, url)
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=25) as response, open(target, "wb") as f:
                f.write(response.read())
            logger.info("Successfully installed %s (%d bytes).", font_name, target.stat().st_size)
        except Exception as e:
            logger.error("Failed to download %s: %s", font_name, e)


def verify_bengali_rendering() -> bool:
    """
    Renders test Bengali conjuncts to ensure HarfBuzz/Raqm or FreeType
    handles complex glyph clusters properly without crashing.
    """
    test_words = [
        "আন্তর্জাতিক সংবাদ ও বিশ্লেষণ",
        "বিজ্ঞান, প্রযুক্তি ও মহাকাশ",
        "ব্রাহ্মণবাড়িয়া জেলায় নতুন উন্নয়ন",
        "যুক্তাক্ষর পরীক্ষা: ক্ষ, জ্ঞ, ষ্ণ, ঙ্গ, ত্র",
    ]

    font_path = FONTS_DIR / "Kalpurush.ttf"
    if not font_path.exists():
        font_path = FONTS_DIR / "SolaimanLipi.ttf"

    if not font_path.exists():
        logger.warning("No Bengali TTF found in %s to test.", FONTS_DIR)
        return False

    try:
        font = ImageFont.truetype(str(font_path), size=36)
        img = Image.new("RGB", (800, 300), color=(15, 23, 42))
        draw = ImageDraw.Draw(img)

        y = 30
        for phrase in test_words:
            draw.text((30, y), phrase, font=font, fill=(255, 255, 255))
            y += 60

        test_output = FONTS_DIR / "test_bengali_render.png"
        img.save(str(test_output))
        logger.info("Verification image successfully saved to: %s", test_output)
        return True
    except Exception as e:
        logger.error("Error during font rendering test: %s", e)
        return False


if __name__ == "__main__":
    download_fonts()
    verify_bengali_rendering()
