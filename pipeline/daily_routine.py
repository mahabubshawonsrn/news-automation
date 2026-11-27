"""
Daily Routine & Auto-Poster for Facebook Page:
1. Good Morning (শুভ সকাল) with Sunrise time (সূর্যোদয়)
2. Daily Weather & Temperature Bulletin (আজকের আবহাওয়া)
3. Good Evening (শুভ সন্ধ্যা) with Sunset time (সূর্যাস্ত)
4. Good Night (শুভ রাত্রি)
5. Bangladesh National Days & Festivals (বিশেষ দিবস)

100% Free: Uses Open-Meteo weather API ($0, no key) and Pillow for photo cards.
"""

import json
import logging
import math
import os
import re
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, Optional, Tuple

from PIL import Image, ImageDraw, ImageEnhance, ImageFont

from config import config

logger = logging.getLogger(__name__)

# Bangladesh Standard Time (Asia/Dhaka = UTC+6) so GitHub Actions (UTC) posts at exact BD hours
BD_TZ = timezone(timedelta(hours=6))


def now_bd() -> datetime:
    """Returns current datetime in Bangladesh Standard Time (UTC+6)."""
    return datetime.now(BD_TZ)

# Bengali numeral mapping
BN_DIGITS = {
    '0': '০', '1': '১', '2': '২', '3': '৩', '4': '৪',
    '5': '৫', '6': '৬', '7': '৭', '8': '৮', '9': '৯',
    ':': ':', '.': '.', '-': '-',
}

# WMO Weather code translation into authentic Bengali
WEATHER_CODES = {
    0: "পরিষ্কার ও রোদেলা",
    1: "বেশিরভাগ পরিষ্কার",
    2: "আংশিক মেঘলা",
    3: "মেঘলা আকাশ",
    45: "কুয়াশাচ্ছন্ন",
    48: "ঘন কুয়াশা",
    51: "হালকা গুঁড়ি গুঁড়ি বৃষ্টি",
    53: "মাঝারি গুঁড়ি বৃষ্টি",
    55: "ভারী গুঁড়ি বৃষ্টি",
    61: "হালকা বৃষ্টিপাত",
    63: "মাঝারি বৃষ্টিপাত",
    65: "ভারী বর্ষণ",
    80: "হালকা পশলা বৃষ্টি",
    81: "বজ্রসহ বৃষ্টি",
    82: "প্রবল বজ্রঝড়",
    95: "বজ্রঝড় ও দমকা হাওয়া",
}

# Major Bangladesh National Days & Cultural Festivals (month-day)
NATIONAL_DAYS = {
    "02-21": {
        "title": "মহান শহীদ দিবস ও আন্তর্জাতিক মাতৃভাষা দিবস",
        "badge": "একুশে ফেব্রুয়ারি",
        "tagline": "রক্তে রাঙানো একুশে ফেব্রুয়ারি, আমি কি ভুলিতে পারি",
        "theme": "flag",
    },
    "03-17": {
        "title": "জাতীয় শিশু দিবস",
        "badge": "শিশু দিবস",
        "tagline": "শিশুর সুন্দর ভবিষ্যৎ নিশ্চিত করাই আমাদের অঙ্গীকার",
        "theme": "festive",
    },
    "03-26": {
        "title": "মহান স্বাধীনতা ও জাতীয় দিবস",
        "badge": "স্বাধীনতা দিবস",
        "tagline": "রক্তস্নাত ২৬শে মার্চ: বিনম্র শ্রদ্ধা সকল বীর মুক্তিযোদ্ধাদের",
        "theme": "flag",
    },
    "04-14": {
        "title": "শুভ পহেলা বৈশাখ - শুভ নববর্ষ",
        "badge": "পহেলা বৈশাখ",
        "tagline": "মুছে যাক গ্লানি, ঘুচে যাক জরা—নতুন বছর বয়ে আনুক আনন্দধারা",
        "theme": "festive",
    },
    "05-01": {
        "title": "মহান মে দিবস - আন্তর্জাতিক শ্রমিক দিবস",
        "badge": "মে দিবস",
        "tagline": "শ্রমের মর্যাদা ও শ্রমজীবী মানুষের অধিকার প্রতিষ্ঠায় অঙ্গীকার",
        "theme": "patriotic",
    },
    "08-15": {
        "title": "জাতীয় শোক দিবস",
        "badge": "শোক দিবস",
        "tagline": "বিনম্র শ্রদ্ধায় জাতির সূর্যসন্তানদের স্মরণ",
        "theme": "solemn",
    },
    "12-14": {
        "title": "শহীদ বুদ্ধিজীবী দিবস",
        "badge": "১৪ই ডিসেম্বর",
        "tagline": "জাতির শ্রেষ্ঠ সন্তানদের প্রতি বিনম্র শ্রদ্ধাঞ্জলি",
        "theme": "solemn",
    },
    "12-16": {
        "title": "মহান বিজয় দিবস",
        "badge": "বিজয় দিবস",
        "tagline": "১৬ই ডিসেম্বর: বীর বাঙালির অনন্য অহংকার ও বিজয়ের গৌরবগাঁথা",
        "theme": "flag",
    },
}


def to_bengali_num(number_str: Any) -> str:
    """Converts English digits into Bengali digits."""
    s = str(number_str)
    return "".join(BN_DIGITS.get(ch, ch) for ch in s)


def format_iso_time_to_bn(iso_str: str) -> str:
    """Parses '2026-11-01T06:04' into 'সকাল ৬:০৪' or 'বিকাল ৫:২২'."""
    try:
        dt = datetime.fromisoformat(iso_str)
        hour = dt.hour
        minute = dt.minute
        period = "ভোর" if hour < 6 else "সকাল" if hour < 12 else "দুপুর" if hour < 16 else "বিকাল" if hour < 18 else "সন্ধ্যা" if hour < 20 else "রাত"
        display_hour = hour if hour <= 12 else hour - 12
        if display_hour == 0:
            display_hour = 12
        return f"{period} {to_bengali_num(display_hour)}:{to_bengali_num(f'{minute:02d}')}"
    except Exception:
        return to_bengali_num(iso_str[-5:])


class DailyRoutineManager:
    """Manages weather data, routine greeting posts, and Facebook card generation."""

    def __init__(self, lat: float = 23.8103, lon: float = 90.4125, city_name: str = "ঢাকা"):
        self.lat = lat
        self.lon = lon
        self.city_name = city_name
        self.fonts_dir = config.FONTS_DIR

    def fetch_weather_and_sun_times(self) -> Dict[str, Any]:
        """
        Fetches current weather and today's sunrise/sunset times from Open-Meteo API.
        100% Free, zero registration, zero API key required.
        """
        url = (
            f"https://api.open-meteo.com/v1/forecast?latitude={self.lat}&longitude={self.lon}"
            f"&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m"
            f"&daily=sunrise,sunset,temperature_2m_max,temperature_2m_min,precipitation_probability_max"
            f"&timezone=Asia%2FDhaka"
        )
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "AutoNews-Pipeline/1.0"})
            with urllib.request.urlopen(req, timeout=10) as response:
                data = json.loads(response.read().decode("utf-8"))

            current = data.get("current", {})
            daily = data.get("daily", {})

            weather_code = current.get("weather_code", 0)
            condition_bn = WEATHER_CODES.get(weather_code, "স্বাভাবিক আবহাওয়া")

            sunrise_iso = daily.get("sunrise", [""])[0]
            sunset_iso = daily.get("sunset", [""])[0]

            temp_now = round(current.get("temperature_2m", 25))
            temp_max = round(daily.get("temperature_2m_max", [30])[0])
            temp_min = round(daily.get("temperature_2m_min", [22])[0])
            humidity = current.get("relative_humidity_2m", 60)
            wind_speed = round(current.get("wind_speed_10m", 8))

            return {
                "city": self.city_name,
                "temp_now": temp_now,
                "temp_now_bn": to_bengali_num(temp_now),
                "temp_max_bn": to_bengali_num(temp_max),
                "temp_min_bn": to_bengali_num(temp_min),
                "humidity_bn": to_bengali_num(humidity),
                "wind_speed_bn": to_bengali_num(wind_speed),
                "condition_bn": condition_bn,
                "sunrise_bn": format_iso_time_to_bn(sunrise_iso),
                "sunset_bn": format_iso_time_to_bn(sunset_iso),
                "raw_sunrise": sunrise_iso,
                "raw_sunset": sunset_iso,
            }
        except Exception as e:
            logger.warning("Could not fetch Open-Meteo weather: %s. Using default fallback.", e)
            return {
                "city": self.city_name,
                "temp_now": 26,
                "temp_now_bn": "২৬",
                "temp_max_bn": "৩১",
                "temp_min_bn": "২৩",
                "humidity_bn": "৬৫",
                "wind_speed_bn": "১০",
                "condition_bn": "পরিষ্কার ও রোদেলা",
                "sunrise_bn": "ভোর ৫:৫৮",
                "sunset_bn": "বিকাল ৫:২১",
                "raw_sunrise": "",
                "raw_sunset": "",
            }

    def check_national_day(self, target_date: Optional[datetime] = None) -> Optional[Dict[str, str]]:
        """Checks if today (Bangladesh time) is a recognized National Day or cultural festival."""
        now = target_date or now_bd()
        month_day = now.strftime("%m-%d")
        return NATIONAL_DAYS.get(month_day)

    def generate_routine_content(self, post_type: str = "morning", city: str = "ঢাকা") -> Dict[str, Any]:
        """
        Generates full social media content and card metadata for:
        - 'morning': শুভ সকাল ও আজকের সূর্যোদয়
        - 'weather': আজকের সার্বিক আবহাওয়া বুলেটিন
        - 'evening': শুভ সন্ধ্যা ও আজকের সূর্যাস্ত
        - 'night': শুভ রাত্রি ও শান্তির বার্তা
        - 'national': বিশেষ জাতীয় দিবস
        """
        if city:
            self.city_name = city
        if post_type == "national_day":
            post_type = "national"

        weather = self.fetch_weather_and_sun_times()
        today = now_bd()
        today_date_bn = to_bengali_num(today.strftime("%d-%m-%Y"))
        nat_day = self.check_national_day(today)

        if post_type == "national":
            if not nat_day:
                # Fallback to general Bangladesh patriotic greeting
                nat_day = {
                    "title": "শুভকামনা বাংলাদেশ",
                    "badge": "আমাদের বাংলাদেশ",
                    "tagline": "সবুজে শ্যামলে ঘেরা রূপসী বাংলার প্রতিটি প্রান্তে ছড়িয়ে পড়ুক ঐক্য ও সম্প্রীতি",
                    "theme": "flag",
                }
            card_title = nat_day["title"]
            card_sub = nat_day["tagline"]
            caption = (
                f"🇧🇩 {nat_day['title']} 🇧🇩\n\n"
                f"{nat_day['tagline']}। এই ঐতিহাসিক দিনে সকল বীর শহীদ ও আত্মত্যাগীদের প্রতি গভীর শ্রদ্ধা ও বিনম্র ভালোবাসা।\n\n"
                f"আসুন আমরা ঐক্যবদ্ধ হয়ে সুন্দর, সমৃদ্ধ ও মানবিক বাংলাদেশ গড়ে তুলি।\n\n"
                f"#{nat_day['badge'].replace(' ', '')} #Bangladesh #NationalDay #AutoNews"
            )
            theme = nat_day.get("theme", "flag")
            return {
                "type": "national",
                "headline": card_title,
                "badge": nat_day["badge"],
                "subtext": card_sub,
                "caption": caption,
                "theme": theme,
                "weather": weather,
            }

        if post_type == "morning":
            headline = f"শুভ সকাল · সূর্যোদয় {weather['sunrise_bn']}"
            subtext = f"আজকের তাপমাত্রা {weather['temp_now_bn']}° সে. ({weather['condition_bn']}) · দিনটি শুভ হোক"
            caption = (
                f"🌅 শুভ সকাল! নতুন দিনের স্নিগ্ধ আলোয় আপনার প্রতিটি মুহূর্ত ভরে উঠুক অনাবিল আনন্দে।\n\n"
                f"📍 আজকের দিনপঞ্জি ও আবহাওয়া বার্তা ({weather['city']}):\n"
                f"☀️ সূর্যোদয়: {weather['sunrise_bn']}\n"
                f"🌇 সূর্যাস্ত: {weather['sunset_bn']}\n"
                f"🌡️ বর্তমান তাপমাত্রা: {weather['temp_now_bn']}° সে. ({weather['condition_bn']})\n"
                f"🌡️ সর্বোচ্চ: {weather['temp_max_bn']}° সে. | সর্বনিম্ন: {weather['temp_min_bn']}° সে.\n"
                f"💧 আর্দ্রতা: {weather['humidity_bn']}%\n\n"
                f"একটি ইতিবাচক দৃষ্টিভঙ্গি নিয়ে শুরু করুন আজকের দিনটি। ভালো থাকুন, সুস্থ থাকুন! 🌸\n"
                f"#GoodMorning #ShuvoSokal #Sunrise #WeatherUpdate #Bangladesh #AutoNews"
            )
            return {
                "type": "morning",
                "headline": headline,
                "badge": "শুভ সকাল",
                "subtext": subtext,
                "caption": caption,
                "theme": "morning",
                "weather": weather,
            }

        elif post_type == "weather":
            headline = f"আজকের আবহাওয়া: {weather['condition_bn']}"
            subtext = f"তাপমাত্রা {weather['temp_min_bn']}° থেকে {weather['temp_max_bn']}° সে. · আর্দ্রতা {weather['humidity_bn']}%"
            caption = (
                f"🌦️ আজকের আবহাওয়া আপডেট ({weather['city']} ও আশেপাশের এলাকা):\n\n"
                f"• আকাশ ও আবহাওয়া: {weather['condition_bn']}\n"
                f"• সর্বোচ্চ তাপমাত্রা: {weather['temp_max_bn']}° সেলসিয়াস\n"
                f"• সর্বনিম্ন তাপমাত্রা: {weather['temp_min_bn']}° সেলসিয়াস\n"
                f"• বাতাসের আর্দ্রতা: {weather['humidity_bn']}%\n"
                f"• বাতাসের গতিবেগ: {weather['wind_speed_bn']} কিমি/ঘণ্টা\n"
                f"• সূর্যাস্তের সময়: {weather['sunset_bn']}\n\n"
                f"প্রয়োজনীয় প্রস্তুতি নিয়ে নিরাপদে গন্তব্যে পৌঁছান। সবার দিনটি আনন্দময় হোক! ☔☀️\n"
                f"#WeatherUpdate #BangladeshWeather #DhakaWeather #AutoNews"
            )
            return {
                "type": "weather",
                "headline": headline,
                "badge": "আবহাওয়া বার্তা",
                "subtext": subtext,
                "caption": caption,
                "theme": "weather",
                "weather": weather,
            }

        elif post_type == "evening":
            headline = f"শুভ সন্ধ্যা · সূর্যাস্ত {weather['sunset_bn']}"
            subtext = f"দিনের ক্লান্তির শেষে আপনজনের সান্নিধ্যে কাটুক স্নিগ্ধ সময়"
            caption = (
                f"🌇 শুভ সন্ধ্যা! গোধূলির রক্তিম আভায় বিদায় নিল আরেকটি কর্মমুখর দিন।\n\n"
                f"📍 আজকের সূর্যাস্তের সময়: {weather['sunset_bn']} ({weather['city']})\n"
                f"সন্ধ্যার নির্মল বাতাস আপনার সারাদিনের ক্লান্তি দূর করে দিক। পরিবার ও আপনজনদের সাথে সুন্দর কিছু সময় কাটান।\n\n"
                f"সবার প্রতি রইল শুভকামনা ও শুভ সন্ধ্যা! ☕🌆\n"
                f"#GoodEvening #ShuvoSondha #Sunset #Bangladesh #AutoNews"
            )
            return {
                "type": "evening",
                "headline": headline,
                "badge": "শুভ সন্ধ্যা",
                "subtext": subtext,
                "caption": caption,
                "theme": "evening",
                "weather": weather,
            }

        else:  # 'night'
            headline = "শুভ রাত্রি · শান্তির ঘুমে কাটুক রাত"
            subtext = "আজকের সব ব্যস্ততা ভুলে প্রশান্তির বিশ্রামে প্রস্তুতি নিন"
            caption = (
                f"🌙 শুভ রাত্রি! সারাদিনের সব ব্যস্ততা আর কোলাহল পেছনে ফেলে এবার প্রশান্তির ঘুমে ডুব দেওয়ার সময়।\n\n"
                f"আগামীকাল যেন নিয়ে আসে নতুন উদ্যম ও নতুন সাফল্যের বার্তা। নিজেকে সময় দিন, মনকে শান্ত রাখুন।\n\n"
                f"সবার জন্য শুভ ও শান্তিময় রাত্রি! 🌌✨\n"
                f"#GoodNight #ShuvoRatri #Peace #SweetDreams #AutoNews"
            )
            return {
                "type": "night",
                "headline": headline,
                "badge": "শুভ রাত্রি",
                "subtext": subtext,
                "caption": caption,
                "theme": "night",
                "weather": weather,
            }

    def render_routine_card(
        self,
        headline_or_data: Any = None,
        headline: str = "",
        badge: str = "",
        subtext: str = "",
        theme: str = "morning",
        output_filename: str = "routine_card.png",
        width: int = 1200,
        height: int = 630,
        page_profile: Optional[Dict[str, Any]] = None,
    ) -> Path:
        """
        Creates a scenic photo card for Morning/Sunset/Weather/National Day
        using Pillow with harmonious gradient backgrounds, page branding/logo, and unbroken Bengali text.
        Accepts either a post_data dict or individual keyword/positional arguments.
        """
        if isinstance(headline_or_data, dict):
            headline = headline_or_data.get("headline", "")
            badge = headline_or_data.get("badge", "")
            subtext = headline_or_data.get("subtext", "")
            theme = headline_or_data.get("theme", "morning")
        elif headline_or_data is not None and not headline:
            headline = str(headline_or_data)

        config.OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
        img = Image.new("RGBA", (width, height))
        draw = ImageDraw.Draw(img)

        # 1. Generate Theme-Specific Gradient Background
        if theme == "morning":
            # Golden Amber Sunrise to Twilight Navy
            for y in range(height):
                prog = y / height
                r = int(245 * (1 - prog) + 15 * prog)
                g = int(158 * (1 - prog) + 23 * prog)
                b = int(11 * (1 - prog) + 42 * prog)
                draw.line([(0, y), (width, y)], fill=(r, g, b, 255))
        elif theme == "evening":
            # Twilight Purple to Crimson Sunset
            for y in range(height):
                prog = y / height
                r = int(225 * (1 - prog) + 30 * prog)
                g = int(29 * (1 - prog) + 27 * prog)
                b = int(72 * (1 - prog) + 75 * prog)
                draw.line([(0, y), (width, y)], fill=(r, g, b, 255))
        elif theme == "weather":
            # Clean Sky Blue to Deep Indigo
            for y in range(height):
                prog = y / height
                r = int(14 * (1 - prog) + 15 * prog)
                g = int(165 * (1 - prog) + 23 * prog)
                b = int(233 * (1 - prog) + 42 * prog)
                draw.line([(0, y), (width, y)], fill=(r, g, b, 255))
        elif theme == "flag":
            # Bangladesh Bottle Green with Crimson Sun accent
            for y in range(height):
                prog = y / height
                r = int(0 * (1 - prog) + 5 * prog)
                g = int(106 * (1 - prog) + 40 * prog)
                b = int(78 * (1 - prog) + 30 * prog)
                draw.line([(0, y), (width, y)], fill=(r, g, b, 255))
            # Draw Crimson Sun disk in background
            sun_radius = 180
            sun_center = (int(width * 0.75), int(height * 0.45))
            draw.ellipse(
                [sun_center[0] - sun_radius, sun_center[1] - sun_radius,
                 sun_center[0] + sun_radius, sun_center[1] + sun_radius],
                fill=(244, 42, 65, 230)
            )
        else:  # Night
            # Deep Midnight Blue & Starry Glow
            for y in range(height):
                prog = y / height
                r = int(10 * (1 - prog) + 2 * prog)
                g = int(15 * (1 - prog) + 6 * prog)
                b = int(35 * (1 - prog) + 18 * prog)
                draw.line([(0, y), (width, y)], fill=(r, g, b, 255))

        # 2. Dark Vignette Scrim for text readability
        scrim = Image.new("RGBA", (width, height), (0, 0, 0, 0))
        scrim_draw = ImageDraw.Draw(scrim)
        for y in range(int(height * 0.4), height):
            prog = (y - height * 0.4) / (height * 0.6)
            alpha = int(220 * math.pow(prog, 1.3))
            scrim_draw.line([(0, y), (width, y)], fill=(0, 0, 0, alpha))
        img = Image.alpha_composite(img, scrim)
        draw = ImageDraw.Draw(img)

        # 3. Load Validated Bengali TrueType Fonts (Hind Siliguri / Noto Sans Bengali / Kalpurush + Raqm)
        from setup_fonts import load_bengali_font

        head_font = load_bengali_font(50)
        sub_font = load_bengali_font(28)
        badge_font = load_bengali_font(24)

        def wrap_lines(text: str, font_obj: Any, max_w: int) -> list:
            words = (text or "").strip().split()
            if not words:
                return []
            lines, cur = [], []
            for w in words:
                cand = " ".join(cur + [w])
                bb = draw.textbbox((0, 0), cand, font=font_obj)
                if (bb[2] - bb[0]) <= max_w or not cur:
                    cur.append(w)
                else:
                    lines.append(" ".join(cur))
                    cur = [w]
            if cur:
                lines.append(" ".join(cur))
            return lines

        # 4. Draw Category / Routine Badge (Top Left) + Page Branding/Logo (Top Right)
        brand_name = (page_profile or {}).get("name") or config.BRAND_NAME
        accent_hex = ((page_profile or {}).get("designConfig") or {}).get("accentColor", "#dc2626")
        try:
            hex_clean = accent_hex.lstrip("#")
            accent_rgb = tuple(int(hex_clean[i:i+2], 16) for i in (0, 2, 4))
        except Exception:
            accent_rgb = (220, 38, 38)

        badge_bbox = draw.textbbox((0, 0), badge, font=badge_font)
        badge_w = (badge_bbox[2] - badge_bbox[0]) + 36
        badge_h = (badge_bbox[3] - badge_bbox[1]) + 20
        draw.rounded_rectangle([60, 45, 60 + badge_w, 45 + badge_h], radius=8, fill=(*accent_rgb, 240))
        draw.text((78, 52), badge, font=badge_font, fill=(255, 255, 255))

        # Brand Logo + Name (Top Right)
        logo_drawn = False
        logo_url = (page_profile or {}).get("logoUrl", "")
        if logo_url:
            try:
                from photocard_generator import PhotoCardGenerator
                logo_img = PhotoCardGenerator()._load_logo(logo_url)
                if logo_img is not None:
                    logo_size = 54
                    logo_resized = logo_img.resize((logo_size, logo_size), Image.Resampling.LANCZOS)
                    name_bbox = draw.textbbox((0, 0), brand_name, font=badge_font)
                    name_w = name_bbox[2] - name_bbox[0]
                    rx = width - 60 - name_w
                    lx = rx - logo_size - 14
                    draw.rounded_rectangle(
                        [lx - 4, 40, lx + logo_size + 4, 40 + logo_size + 8],
                        radius=10,
                        fill=(255, 255, 255, 235),
                    )
                    img.paste(logo_resized, (lx, 44), logo_resized)
                    draw = ImageDraw.Draw(img)
                    draw.text((rx, 54), brand_name, font=badge_font, fill=(255, 255, 255, 240))
                    logo_drawn = True
            except Exception:
                pass

        if not logo_drawn:
            name_bbox = draw.textbbox((0, 0), brand_name, font=badge_font)
            name_w = name_bbox[2] - name_bbox[0]
            draw.text((width - 60 - name_w, 52), brand_name, font=badge_font, fill=(255, 255, 255, 235))

        # 5. Wrapped Kicker, Headline & Subtext (Bottom Left)
        max_text_w = width - 160
        head_lines = wrap_lines(headline, head_font, max_text_w)
        if len(head_lines) > 2:
            head_font = load_bengali_font(40)
            head_lines = wrap_lines(headline, head_font, max_text_w)[:3]
        sub_lines = wrap_lines(subtext, sub_font, max_text_w)[:2]

        head_lh = 62 if len(head_lines) <= 2 else 50
        sub_lh = 38
        block_h = len(head_lines) * head_lh + 14 + len(sub_lines) * sub_lh
        start_y = max(160, height - block_h - 60)

        draw.rounded_rectangle([60, start_y, 68, start_y + block_h], radius=4, fill=(250, 204, 21, 255))

        cur_y = start_y
        for line in head_lines:
            draw.text((90, cur_y + 2), line, font=head_font, fill=(0, 0, 0, 220))
            draw.text((88, cur_y), line, font=head_font, fill=(255, 255, 255, 255))
            cur_y += head_lh

        cur_y += 10
        for line in sub_lines:
            draw.text((88, cur_y), line, font=sub_font, fill=(226, 232, 240, 245))
            cur_y += sub_lh

        # 6. Save image
        out_path = config.OUTPUT_DIR / output_filename
        img = img.convert("RGB")
        img.save(str(out_path), format="PNG", quality=95)
        logger.info("Saved daily routine card: %s", out_path)
        return out_path


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="AutoNews AI - Daily Routine & Weather Publisher for Facebook")
    parser.add_argument(
        "--routine",
        choices=["morning", "weather", "evening", "night", "national_day", "auto"],
        default="auto",
        help="Type of routine post (or 'auto' to detect by current Bangladesh hour / national holiday)",
    )
    parser.add_argument(
        "--auto",
        action="store_true",
        help="Shortcut for --routine auto (auto-detects routine by Bangladesh time Asia/Dhaka)",
    )
    parser.add_argument("--city", default=config.WEATHER_CITY or "ঢাকা", help="City name in Bangladesh (default: ঢাকা)")
    parser.add_argument("--dry-run", action="store_true", help="Generate card and caption without posting to Facebook")
    parser.add_argument("--post", action="store_true", help="Post to Facebook Page(s) live via Graph API")
    parser.add_argument("--force", action="store_true", help="Post even if this routine was already published today")

    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")

    from db import NewsDatabase
    from distributor import Distributor

    db = NewsDatabase(config.DATABASE_PATH)
    generator = DailyRoutineManager(
        lat=config.WEATHER_LAT,
        lon=config.WEATHER_LON,
        city_name=args.city,
    )

    bd_now = now_bd()

    # Determine routine if --auto or --routine auto
    routine_type = "auto" if args.auto else args.routine
    if routine_type == "auto":
        nat = generator.check_national_day(bd_now)
        if nat:
            routine_type = "national_day"
        else:
            hr = bd_now.hour
            if 5 <= hr < 11:
                routine_type = "morning"
            elif 11 <= hr < 16:
                routine_type = "weather"
            elif 16 <= hr < 21:
                routine_type = "evening"
            else:
                routine_type = "night"

    today_str = bd_now.strftime("%Y-%m-%d")
    pages = config.load_news_pages()

    # Resolve effective dry-run: honor explicit --dry-run, DRY_RUN env var, or missing --post
    env_dry_run = os.getenv("DRY_RUN")
    if args.dry_run:
        effective_dry_run = True
    elif env_dry_run is not None:
        effective_dry_run = env_dry_run.strip().lower() in ("true", "1", "yes")
    else:
        effective_dry_run = not args.post

    post_data = generator.generate_routine_content(routine_type, city=args.city)
    distributor = Distributor(dry_run=effective_dry_run)

    print("\n" + "=" * 60)
    print(f"✨ Daily Routine ({bd_now.strftime('%Y-%m-%d %H:%M')} BDT): {post_data['badge']} [{routine_type}]")
    print(f"📰 Target Pages: {len(pages)} | Mode: {'DRY_RUN' if effective_dry_run else 'LIVE'}")
    print("=" * 60)

    for idx, page in enumerate(pages):
        page_id_key = page.get("id") or f"page_{idx + 1}"
        routine_db_key = f"{routine_type}:{page_id_key}"

        already_posted = db.is_routine_posted(today_str, routine_db_key) or (
            idx == 0 and db.is_routine_posted(today_str, routine_type)
        )
        if not args.force and already_posted:
            logger.info(
                "Routine '%s' already published today (%s) for page '%s'. Skipping.",
                routine_type, today_str, page["name"],
            )
            print(f"ℹ️ [{page['name']}] Routine '{routine_type}' already posted today ({today_str}). Skipping.")
            continue

        slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", page_id_key).strip("_") or f"page_{idx + 1}"
        filename = f"daily_{post_data['type']}_{slug}_{bd_now.strftime('%Y%m%d_%H%M%S')}.png"
        card_path = generator.render_routine_card(
            post_data,
            output_filename=filename,
            page_profile=page,
        )

        print(f"\n🖼️ [{page['name']}] Card Path: {card_path}")
        print(f"📌 Headline:  {post_data['headline']}")
        print(f"📝 Subtext:   {post_data['subtext']}")

        if args.post and not effective_dry_run:
            res = distributor.publish_daily_routine(
                post_data,
                card_path,
                dry_run=False,
                page_id=page.get("fbPageId"),
                access_token=page.get("fbAccessToken"),
            )
            print(f"🚀 [{page['name']}] Facebook Post Result: {res}")
            if res.get("status") == "success" or res.get("post_id"):
                db.record_routine_posted(today_str, routine_db_key, str(res.get("post_id", "fb_ok")))
        else:
            print(f"💡 [{page['name']}] [DRY_RUN] Image and caption ready. No live Facebook call made.")

