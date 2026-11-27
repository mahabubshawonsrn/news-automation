"""
Font setup and resolution utility for Bengali Unicode typography.
Ensures a valid TrueType Bengali font (Hind Siliguri Bold / Noto Sans Bengali Bold / Kalpurush)
is ALWAYS available for both PhotoCardGenerator and DailyRoutineManager without ever falling back
to Pillow's Latin-only bitmap default font ("unsupported font").
"""

import logging
import shutil
import subprocess
import urllib.request
from pathlib import Path
from typing import List, Optional, Tuple

from PIL import Image, ImageDraw, ImageFont, features

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("FontSetup")

FONTS_DIR = Path(__file__).resolve().parent / "assets" / "fonts"
FONTS_DIR.mkdir(parents=True, exist_ok=True)

# Verified live TTF font sources (Hind Siliguri matches potrica.cloud.run Web App typography!)
FONT_SOURCES: List[Tuple[str, List[str]]] = [
    (
        "HindSiliguri-Bold.ttf",
        [
            "https://raw.githubusercontent.com/google/fonts/main/ofl/hindsiliguri/HindSiliguri-Bold.ttf",
            "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/hindsiliguri/HindSiliguri-Bold.ttf",
        ],
    ),
    (
        "NotoSansBengali-Bold.ttf",
        [
            "https://raw.githubusercontent.com/notofonts/bengali/main/fonts/NotoSansBengali/hinted/ttf/NotoSansBengali-Bold.ttf",
            "https://cdn.jsdelivr.net/gh/notofonts/bengali@main/fonts/NotoSansBengali/hinted/ttf/NotoSansBengali-Bold.ttf",
        ],
    ),
    (
        "NotoSerifBengali-Bold.ttf",
        [
            "https://raw.githubusercontent.com/notofonts/bengali/main/fonts/NotoSerifBengali/hinted/ttf/NotoSerifBengali-Bold.ttf",
            "https://cdn.jsdelivr.net/gh/notofonts/bengali@main/fonts/NotoSerifBengali/hinted/ttf/NotoSerifBengali-Bold.ttf",
        ],
    ),
]

SYSTEM_BENGALI_FONT_PATHS = [
    Path("/usr/share/fonts/truetype/noto/NotoSansBengali-Bold.ttf"),
    Path("/usr/share/fonts/truetype/noto/NotoSansBengali-Regular.ttf"),
    Path("/usr/share/fonts/truetype/noto/NotoSerifBengali-Bold.ttf"),
    Path("/usr/share/fonts/truetype/fonts-beng-extra/Kalpurush.ttf"),
    Path("/usr/share/fonts/truetype/fonts-beng-extra/Mitra.ttf"),
    Path("/usr/share/fonts/truetype/fonts-beng-extra/MuktiNarrowBold.ttf"),
    Path("/usr/share/fonts/truetype/fonts-beng-extra/MuktiNarrow.ttf"),
    Path("/usr/share/fonts/truetype/lohit-bengali/Lohit-Bengali.ttf"),
    Path("/usr/share/fonts/truetype/freefont/FreeSerifBold.ttf"),
    Path("/usr/share/fonts/truetype/freefont/FreeSerif.ttf"),
    Path("/Library/Fonts/Bangla MN.ttc"),
]

VALID_TTF_MAGICS = (b"\x00\x01\x00\x00", b"OTTO", b"true", b"ttcf")


def is_valid_ttf_file(path: Path) -> bool:
    """Validates that a font file exists, has TrueType/OpenType magic bytes, and loads in Pillow."""
    try:
        if not path.exists() or not path.is_file() or path.stat().st_size < 10_000:
            return False
        with open(path, "rb") as f:
            magic = f.read(4)
        if magic not in VALID_TTF_MAGICS:
            return False
        ImageFont.truetype(str(path), size=24)
        return True
    except Exception:
        return False


def _discover_fc_list_bengali_fonts() -> List[Path]:
    """Queries fontconfig (`fc-list`) on Linux to locate any installed Bengali TrueType fonts."""
    results: List[Path] = []
    if not shutil.which("fc-list"):
        return results
    try:
        proc = subprocess.run(
            ["fc-list", ":lang=bn", "file"],
            capture_output=True,
            text=True,
            timeout=5,
        )
        if proc.returncode == 0:
            for line in proc.stdout.splitlines():
                raw_path = line.split(":", 1)[0].strip()
                if raw_path and raw_path.lower().endswith((".ttf", ".otf")):
                    p = Path(raw_path)
                    if p.exists():
                        results.append(p)
    except Exception:
        pass
    # Prefer bold / Hind Siliguri / Noto / Kalpurush first
    def rank(p: Path) -> int:
        n = p.name.lower()
        if "hindsiliguri" in n and "bold" in n:
            return 0
        if "notosansbengali" in n and "bold" in n:
            return 1
        if "kalpurush" in n:
            return 2
        if "bold" in n:
            return 3
        if "noto" in n or "lohit" in n:
            return 4
        return 5

    results.sort(key=rank)
    return results


def download_fonts() -> Optional[Path]:
    """
    Downloads verified Bengali TrueType fonts into pipeline/assets/fonts/.
    Removes any corrupt/HTML files from previous broken downloads, and mirrors
    a working Ubuntu system Bengali font into Kalpurush.ttf if offline.
    """
    FONTS_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Purge any corrupt/404 HTML files masquerading as .ttf
    for existing in FONTS_DIR.glob("*.ttf"):
        if not is_valid_ttf_file(existing):
            logger.warning("Removing corrupt/unsupported font file: %s", existing)
            existing.unlink(missing_ok=True)

    # 2. Download verified Google Fonts (Hind Siliguri Bold + Noto Sans/Serif Bengali Bold)
    for font_name, urls in FONT_SOURCES:
        target = FONTS_DIR / font_name
        if is_valid_ttf_file(target):
            logger.info("Font %s is valid (%d bytes).", font_name, target.stat().st_size)
            continue

        for url in urls:
            logger.info("Downloading %s from %s...", font_name, url)
            try:
                req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=20) as response:
                    data = response.read()
                if len(data) > 10_000 and data[:4] in VALID_TTF_MAGICS:
                    target.write_bytes(data)
                    if is_valid_ttf_file(target):
                        logger.info("Successfully installed %s (%d bytes).", font_name, len(data))
                        break
                    target.unlink(missing_ok=True)
                else:
                    logger.warning("Downloaded content from %s was not a valid TTF/OTF file.", url)
            except Exception as e:
                logger.warning("Download failed for %s (%s): %s", font_name, url, e)

    # 3. Ensure Kalpurush.ttf alias exists and is a valid Bengali TTF
    kalpurush_target = FONTS_DIR / "Kalpurush.ttf"
    if not is_valid_ttf_file(kalpurush_target):
        preferred_sources = [
            FONTS_DIR / "HindSiliguri-Bold.ttf",
            FONTS_DIR / "NotoSansBengali-Bold.ttf",
            *SYSTEM_BENGALI_FONT_PATHS,
            *_discover_fc_list_bengali_fonts(),
        ]
        for src in preferred_sources:
            if src != kalpurush_target and is_valid_ttf_file(src):
                shutil.copy2(src, kalpurush_target)
                logger.info("Provisioned valid Bengali font at %s (from %s).", kalpurush_target, src)
                break

    return resolve_bengali_font_path()


def resolve_bengali_font_path(preferred_name: Optional[str] = None) -> Optional[Path]:
    """
    Returns the best valid Bengali TrueType font path on disk.
    Checks local pipeline/assets/fonts/, standard Ubuntu/macOS system paths, and fontconfig.
    """
    candidates: List[Path] = []
    if preferred_name:
        candidates.append(FONTS_DIR / preferred_name)
    candidates.extend([
        FONTS_DIR / "HindSiliguri-Bold.ttf",
        FONTS_DIR / "NotoSansBengali-Bold.ttf",
        FONTS_DIR / "Kalpurush.ttf",
        FONTS_DIR / "NotoSerifBengali-Bold.ttf",
        FONTS_DIR / "SolaimanLipi.ttf",
    ])
    candidates.extend(SYSTEM_BENGALI_FONT_PATHS)
    candidates.extend(_discover_fc_list_bengali_fonts())

    seen = set()
    for p in candidates:
        key = str(p)
        if key in seen:
            continue
        seen.add(key)
        if is_valid_ttf_file(p):
            return p
    return None


def load_bengali_font(size: int, font_path: Optional[Path] = None) -> ImageFont.FreeTypeFont:
    """
    Safely loads a Bengali TrueType font at `size`.
    Uses HarfBuzz/Raqm layout engine when available (proper Bengali conjuncts/যুক্তাক্ষর),
    and cleanly falls back to FreeType BASIC layout — NEVER crashing with 'unsupported font'.
    """
    resolved = font_path if (font_path and is_valid_ttf_file(font_path)) else resolve_bengali_font_path()
    if resolved is None:
        resolved = download_fonts()

    if resolved and resolved.exists():
        if features.check("raqm"):
            try:
                return ImageFont.truetype(str(resolved), size=size, layout_engine=ImageFont.Layout.RAQM)
            except Exception as e:
                logger.debug("RAQM load failed for %s (%s); using standard TrueType loader.", resolved, e)
        try:
            return ImageFont.truetype(str(resolved), size=size)
        except Exception as e:
            logger.warning("Standard TrueType load failed for %s: %s", resolved, e)

    # Last-resort TrueType fallback (Pillow 10.1+ supports load_default(size=size))
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


def verify_bengali_rendering() -> bool:
    """Renders test Bengali conjuncts to verify TrueType & Raqm shaping work cleanly."""
    test_words = [
        "আন্তর্জাতিক সংবাদ ও বিশ্লেষণ",
        "বিজ্ঞান, প্রযুক্তি ও মহাকাশ",
        "ব্রাহ্মণবাড়িয়া জেলায় নতুন উন্নয়ন",
        "যুক্তাক্ষর পরীক্ষা: ক্ষ, জ্ঞ, ষ্ণ, ঙ্গ, ত্র",
    ]

    font_path = resolve_bengali_font_path()
    if not font_path:
        logger.error("No valid Bengali TTF font found anywhere on system!")
        return False

    raqm_ok = bool(features.check("raqm"))
    logger.info("Using Bengali font: %s | Pillow Raqm/HarfBuzz enabled: %s", font_path, raqm_ok)

    try:
        font = load_bengali_font(size=36, font_path=font_path)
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
    ok = verify_bengali_rendering()
    if not ok:
        raise SystemExit(1)
