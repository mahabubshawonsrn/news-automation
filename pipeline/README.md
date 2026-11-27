# 📰 AutoNews AI — 100% Free Automated News Publishing Pipeline

An end-to-end, production-ready, **$0 operating cost** news ingestion, Gemini AI rewriting, Facebook photo card generation, YouTube Shorts vertical video synthesis, and multi-channel publishing pipeline in Python.

---

## ⚡ Key Highlights ($0 Cost Stack)

| Pipeline Step | Technology | Cost | Description |
|---|---|---|---|
| **Ingestion** | `feedparser` + `BeautifulSoup` | **$0** | Scrapes RSS feeds & extracts complete article bodies + lead images |
| **Deduplication** | `SQLite` + SHA-256 URL hashing | **$0** | Zero duplicate runs; tracks WordPress, Facebook & YouTube IDs |
| **AI Content** | Google Gemini (`gemini-3.8-flash`) | **$0** | Free tier (15 RPM / 1M tokens/min) with structured JSON schemas |
| **Photo Card** | Python `Pillow` (PIL) + `libraqm` | **$0** | 1200x630 or 1080x1350 cards with unbroken Bengali conjuncts |
| **Bengali Voice** | Microsoft `edge-tts` | **$0** | Natural neural voices (`bn-BD-PradeepNeural`, `bn-BD-NabanitaNeural`) |
| **Vertical Video** | `FFmpeg` subprocess pipeline | **$0** | 1080x1920 (9:16) with blurred background & burned-in subtitles |
| **Hosting & Cron**| **GitHub Actions** (30-min cron) | **$0** | Free 2,000 monthly Actions minutes on Ubuntu runners |

---

## 🏗️ Architecture & Dataflow

```
[ Prothom Alo / News RSS ]
          │
          ▼
┌──────────────────┐
│  Ingestion Layer │ ──(SHA-256 URL Hash)──► [ SQLite Database ]
│ (Feedparser+BS4) │                         (Deduplication Check)
└─────────┬────────┘
          │ (Raw article & Lead image)
          ▼
┌──────────────────────────────────────────────────────────────┐
│           Gemini 2.5 Flash (Structured JSON Schema)          │
├───────────────────────────────┬──────────────────────────────┤
│  • Rewritten SEO Web Article  │  • Facebook Punchy Headline  │
│  • Meta Title & Description   │  • Facebook Post Caption     │
│  • Categories & Tags          │  • YouTube 45-60s Script     │
└───────────────┬───────────────┴──────────────┬───────────────┘
                │                              │
        ┌───────┴───────┐              ┌───────┴────────┐
        ▼               ▼              ▼                ▼
┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐
│  WordPress   │ │ Pillow Card  │ │   Edge-TTS   │ │    FFmpeg    │
│   REST API   │ │  Generator   │ │ Bengali Voice│ │ 9:16 Shorts  │
│ (App Passwd) │ │ (Kalpurush)  │ │ (SRT Subs)   │ │ Video Render │
└───────┬──────┘ └──────┬───────┘ └──────┬───────┘ └──────┬───────┘
        │               │                │                │
        ▼               ▼                └───────┬────────┘
 [ Live Website ] [ Facebook Page ]              ▼
                                          [ YouTube Shorts ]
```

---

## 💻 System Prerequisites

### 1. Ubuntu / Debian / Linux
```bash
sudo apt-get update
sudo apt-get install -y ffmpeg libraqm-dev fonts-beng fonts-beng-extra
```

### 2. macOS (Homebrew)
```bash
brew install ffmpeg libraqm
```

### 3. Windows
- Install FFmpeg from [gyan.dev](https://www.gyan.dev/ffmpeg/builds/) and add `bin/` to system `PATH`.
- Bengali fonts (like Vrinda or Kalpurush) are supported natively.

---

## 🚀 Quick Setup & Installation

### Step 1: Clone & Create Virtual Environment
```bash
git clone <your-repo-url>
cd pipeline
python3 -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install -r requirements.txt
```

### Step 2: Install Bengali Unicode Fonts
Run the automated font installer to download Google's **Kalpurush** font:
```bash
python setup_fonts.py
```
This automatically downloads `assets/fonts/Kalpurush.ttf` and creates a test rendering image `test_bengali_render.png` to verify proper conjunct (যুক্তাক্ষর) shaping.

### Step 3: Configure Environment Variables
Copy the template and fill in your keys:
```bash
cp .env.example .env
```
*At minimum, provide your free `GEMINI_API_KEY`.*

---

## 🧪 Testing in Safe Mode (DRY_RUN)

By default, the pipeline runs in **DRY_RUN = True** mode. It executes all scraping, Gemini AI generation, photo card rendering, audio synthesis, and video creation, and saves the outputs in `output/` without posting to live social channels.

```bash
# Test with a single latest article from Prothom Alo
python run_pipeline.py --limit 1 --dry-run

# Test completely offline using the built-in sample article
python run_pipeline.py --sample --dry-run
```

Generated files in `output/`:
- `{hash}_package.json` — Complete structured Gemini AI rewrite and social captions.
- `{hash}_photocard.png` — Broadcast-quality 1200x630 or 1080x1350 Facebook photo card.
- `{hash}_voiceover.mp3` — Microsoft Edge Neural voiceover in natural Bengali.
- `{hash}_subtitles.srt` — Synced Bengali subtitle track.
- `{hash}_shorts.mp4` — Full 1080x1920 vertical video with motion background and subtitles.

---

## 🌐 Live Publishing Setup

### 1. WordPress REST API
1. Log in to WordPress Admin.
2. Go to **Users** -> **Profile**.
3. Scroll down to **Application Passwords**.
4. Enter an application name (e.g. `AutoNews Pipeline`) and click **Add New Application Password**.
5. Copy the generated password and add to `.env`:
   ```env
   WORDPRESS_URL="https://yourwebsite.com"
   WORDPRESS_USERNAME="editor_user"
   WORDPRESS_APP_PASSWORD="xxxx xxxx xxxx xxxx"
   WORDPRESS_POST_STATUS="publish"
   ```

### 2. Facebook Meta Graph API
1. Visit [Meta for Developers](https://developers.facebook.com/).
2. Create an App -> Type: **Business**.
3. Under Graph API Explorer, select your Facebook Page.
4. Add permissions: `pages_manage_posts`, `pages_read_engagement`.
5. Generate a **Page Access Token** (or convert to Long-Lived Token).
6. Configure in `.env`:
   ```env
   FACEBOOK_PAGE_ID="123456789012345"
   FACEBOOK_ACCESS_TOKEN="EAAxxxx..."
   ```

### 3. YouTube Data API v3
1. In Google Cloud Console, enable **YouTube Data API v3**.
2. Create OAuth 2.0 Client ID (Desktop App).
3. Download `client_secrets.json` into the `pipeline/` directory.
4. Run authorization once locally to generate `token.pickle`.

### 4. Switch to Live Mode
```bash
python run_pipeline.py --limit 1 --live
```

---

## ⏰ 24/7 $0 Cloud Automation via GitHub Actions

This repository includes a scheduled GitHub Actions workflow in `.github/workflows/news_pipeline.yml` that runs **every 30 minutes**.

1. Push this repository to GitHub.
2. In GitHub, go to **Settings** -> **Secrets and variables** -> **Actions**.
3. Add the following repository secrets:
   - `GEMINI_API_KEY`
   - `WORDPRESS_URL`
   - `WORDPRESS_USERNAME`
   - `WORDPRESS_APP_PASSWORD`
   - `FACEBOOK_PAGE_ID`
   - `FACEBOOK_ACCESS_TOKEN`
4. The workflow will run automatically, process new articles, upload generated media artifacts, and commit the updated SQLite tracking database back to the repo!

---

## 🛡️ Anti-Duplicate & Error Protection

- **URL Normalization**: Strips `utm_*`, `ref`, and tracking queries.
- **SHA-256 Hashing**: Prevents duplicate runs even if feeds re-order.
- **SQLite Concurrency**: SQLite database records each article's status (`PROCESSING`, `SUCCESS`, `DRY_RUN`, `FAILED`).
- **Bengali Complex Script (Raqm)**: Ensures conjuncts (যেমন 'ক্ষ', 'জ্ঞ', 'ষ্ণ') never break into individual split characters.
