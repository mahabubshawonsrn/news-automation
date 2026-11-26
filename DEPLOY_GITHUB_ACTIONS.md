# Potrica - 100% Free 24/7 Automated News Pipeline (GitHub Actions Setup Guide)

This guide walks you through automating your **Potrica** news publishing pipeline using GitHub Actions. The entire stack runs **100% free ($0/month)** using GitHub's free 2,000 Action minutes/month, Google Gemini's free tier, Microsoft Edge-TTS, and Meta Graph API.

---

## 🏗️ Architecture Overview

```text
[Cron / 30 Mins] ──> [GitHub Actions Runner (Ubuntu)]
                           │
    ┌──────────────────────┼──────────────────────┐
    ▼                      ▼                      ▼
1. RSS Ingestion     2. AI Rewriting       3. Photo Card & Video
(Prothom Alo/Feed)   (Gemini 3.8 Flash)    (Pillow Kalpurush + FFmpeg)
    │                      │                      │
    └──────────────────────┴──────────────────────┘
                           │
                           ▼
                  4. Multi-Channel Distribution
        ┌──────────────────┼──────────────────┐
        ▼                  ▼                  ▼
Facebook Page (Live)   YouTube Shorts    Website Webhook
(Potrica Photo Card)   (1080x1920 MP4)   (Neon DB / Vercel)
        │
        ▼
5. SQLite State Commit (Deduplication - zero re-scrapes)
```

---

## 🔑 Required GitHub Secrets

In your GitHub repository, navigate to **Settings** > **Secrets and variables** > **Actions** and click **New repository secret** for each of the following:

| Secret Name | Description | Where to get it | Required? |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | Google Gemini AI Key | [Google AI Studio](https://aistudio.google.com/app/apikey) | **Yes** |
| `FACEBOOK_PAGE_ID` | Potrica Facebook Page ID | Facebook Page > About > Page Transparency | Optional (For FB) |
| `FACEBOOK_ACCESS_TOKEN` | Page Access Token with `pages_manage_posts` | [Meta Graph API Explorer](https://developers.facebook.com/tools/explorer/) | Optional (For FB) |
| `YOUTUBE_CLIENT_ID` | Google Cloud OAuth Client ID | [Google Cloud Console](https://console.cloud.google.com/apis/credentials) | Optional (For YouTube) |
| `YOUTUBE_CLIENT_SECRET` | Google Cloud OAuth Client Secret | Google Cloud Console Credentials | Optional (For YouTube) |
| `YOUTUBE_REFRESH_TOKEN` | Permanent YouTube OAuth Refresh Token | [Google OAuth 2.0 Playground](https://developers.google.com/oauthplayground) | Optional (For YouTube) |
| `YOUTUBE_PRIVACY_STATUS` | `public`, `unlisted`, or `private` | Enter `public` (defaults to public) | Optional |
| `CUSTOM_API_URL` | Your Website Webhook URL | Your Vercel / Render / Neon DB endpoint | Optional (For Website) |
| `CUSTOM_API_SECRET` | Webhook Bearer Token | Any random secret string | Optional (For Website) |

---

## 📺 How to Get YouTube OAuth Credentials (in 3 Minutes)

Because GitHub Actions runs headlessly in the cloud, YouTube uploads require an **OAuth Refresh Token** so the pipeline can upload videos automatically without manual login.

### Step 1: Create OAuth Client ID in Google Cloud
1. Go to [Google Cloud Console](https://console.cloud.google.com/).
2. Create a new project (e.g., `potrica-news`).
3. In **APIs & Services > Library**, search for **YouTube Data API v3** and click **Enable**.
4. In **APIs & Services > OAuth consent screen**:
   - User Type: **External**
   - App name: `Potrica AutoNews`
   - Test users: Add your YouTube channel's Google email address.
5. In **APIs & Services > Credentials**:
   - Click **Create Credentials** > **OAuth client ID**.
   - Application type: **Web application**.
   - Name: `Potrica Uploader`.
   - Authorized redirect URIs: Add `https://developers.google.com/oauthplayground`.
   - Click **Create** and copy your **Client ID** and **Client Secret**.

### Step 2: Generate the Permanent Refresh Token
1. Open [Google OAuth 2.0 Playground](https://developers.google.com/oauthplayground).
2. Click the ⚙️ **Settings icon** in the top right:
   - Check **Use your own OAuth credentials**.
   - Paste your **OAuth Client ID** and **OAuth Client Secret**.
3. In the left panel (Step 1):
   - Scroll down to **YouTube Data API v3**.
   - Select `https://www.googleapis.com/auth/youtube.upload`.
   - Click **Authorize APIs** and log into your YouTube channel's Google account.
4. In Step 2:
   - Click **Exchange authorization code for tokens**.
5. Copy the **Refresh token** value.

Save these 3 keys into your GitHub Secrets:
- `YOUTUBE_CLIENT_ID`
- `YOUTUBE_CLIENT_SECRET`
- `YOUTUBE_REFRESH_TOKEN`

---

## 🚀 How to Deploy to GitHub

### 1. Initialize Git & Push to GitHub
```bash
# Clone or download this project ZIP, extract it, and enter the directory
cd autonews-pipeline

# Initialize git repository
git init
git branch -M main

# Add all files
git add .
git commit -m "feat: initial Potrica automated news pipeline"

# Link to your new GitHub repository
git remote add origin https://github.com/YOUR_USERNAME/potrica-news-pipeline.git
git push -u origin main
```

### 2. Enable GitHub Actions Permissions
1. In your GitHub repository, go to **Settings** > **Actions** > **General**.
2. Under **Workflow permissions**, select **Read and write permissions** (this allows the action to commit updated SQLite tracking database back to prevent duplicate news re-scraping).
3. Click **Save**.

### 3. Run Manual Test Workflow
1. Go to the **Actions** tab in your GitHub repository.
2. Click **Automated AI News Publishing Pipeline ($0 Budget)**.
3. Click **Run workflow**:
   - Set `dry_run` to `false` for live posting, or `true` for simulation.
   - Click **Run workflow**.
4. Once completed, your Facebook Page will have the branded Potrica photo card post and YouTube will have the vertical Shorts video!

### 4. Automatic Scheduling
The workflow (`.github/workflows/news_pipeline.yml`) runs automatically on cron:
```yaml
on:
  schedule:
    - cron: '*/30 * * * *' # Every 30 minutes 24/7/365
```
You can change the cron to `'0 * * * *'` (every hour) or `'0 1,7,13 * * *'` (morning, noon, evening) based on your publishing schedule.

---

## 💻 Local Execution (Without GitHub Actions)

To run the pipeline on your computer or VPS:

```bash
# 1. Install system requirements (FFmpeg & Bengali fonts)
sudo apt update && sudo apt install -y ffmpeg libraqm-dev fonts-beng

# 2. Setup Python environment
python3 -m venv venv
source venv/bin/activate
pip install -r pipeline/requirements.txt

# 3. Setup font
python pipeline/setup_fonts.py

# 4. Configure .env file
cp pipeline/.env.example pipeline/.env
# Edit pipeline/.env with your keys

# 5. Run pipeline
cd pipeline
python run_pipeline.py --limit 2
```
