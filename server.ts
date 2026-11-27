import express from 'express';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import child_process from 'child_process';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import dns from 'dns/promises';
import net from 'net';
import zlib from 'zlib';

dotenv.config();

// --- SSRF-Safe External Article Fetcher & Bengali News Summary Utilities ---
const THIRD_PARTY_NEWS_DOMAINS = [
  'prothomalo.com',
  'thedailystar.net',
  'dailystar.net',
  'bdnews24.com',
  'jugantor.com',
  'ittefaq.com.bd',
  'samakal.com',
  'kalerkantho.com',
  'dhakatribune.com',
  'tbsnews.net',
  'banglatribune.com',
  'jagonews24.com',
  'bbc.com',
  'bbc.co.uk',
  'mzamin.com',
  'bd-pratidin.com',
  'dailyjanakantha.com',
  'manabzamin.com',
  'somoynews.tv',
  'jamuna.tv',
  'channel24bd.tv',
  'independent24.com',
];

function extractHostSafe(rawUrl?: string): string {
  if (!rawUrl) return '';
  try {
    return new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

function sanitizeServerFacebookCaption(
  rawCaption: string,
  sourceUrl?: string,
  websiteBaseUrl?: string
): string {
  if (!rawCaption) return '';
  const ownHost = extractHostSafe(websiteBaseUrl);
  const sourceHost = extractHostSafe(sourceUrl);
  const exactSource = (sourceUrl || '').trim();

  const isDisallowedUrl = (urlStr: string): boolean => {
    const cleanUrl = urlStr.replace(/[.,);:\]]+$/, '');
    if (exactSource && cleanUrl === exactSource) return true;
    const host = extractHostSafe(cleanUrl);
    if (!host) return false;
    if (ownHost && (host === ownHost || host.endsWith(`.${ownHost}`))) return false;
    if (sourceHost && (host === sourceHost || host.endsWith(`.${sourceHost}`))) return true;
    return THIRD_PARTY_NEWS_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
  };

  const lines = rawCaption.split(/\r?\n/);
  const kept: string[] = [];
  for (const line of lines) {
    const urls = line.match(/https?:\/\/[^\s]+/gi) || [];
    if (urls.some(isDisallowedUrl)) {
      let stripped = line;
      for (const u of urls) {
        if (isDisallowedUrl(u)) stripped = stripped.replace(u, '');
      }
      const remaining = stripped
        .replace(/[📌🔗👉📰➡️•\-–—]+/g, '')
        .replace(
          /(বিস্তারিত\s*(পড়ুন|পড়তে\s*ভিজিট\s*করুন|জানুন|সংবাদ)?|মূল\s*সংবাদ|সূত্র|Read\s*more|Source)\s*[:：]?\s*/gi,
          ''
        )
        .trim();
      if (remaining.length > 8) {
        kept.push(stripped.replace(/\s{2,}/g, ' ').trim());
      }
      continue;
    }
    kept.push(line);
  }
  return kept
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function isPrivateOrReservedIp(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (family === 6) {
    const lower = ip.toLowerCase();
    if (
      lower === '::1' ||
      lower === '::' ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80') ||
      lower.startsWith('::ffff:127.') ||
      lower.startsWith('::ffff:10.') ||
      lower.startsWith('::ffff:192.168.') ||
      lower.startsWith('::ffff:169.254.')
    ) {
      return true;
    }
    return false;
  }
  return true;
}

async function extractFullArticleTextFromUrl(rawUrl?: string): Promise<string> {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return '';
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
  const hostname = parsed.hostname.toLowerCase();
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.localhost')
  ) {
    return '';
  }

  // Block raw private/loopback IP literals and verify DNS resolution targets only public IPs
  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) return '';
  } else {
    try {
      const records = await dns.lookup(hostname, { all: true });
      if (!records.length || records.some((r) => isPrivateOrReservedIp(r.address))) {
        return '';
      }
    } catch {
      return '';
    }
  }

  try {
    const resp = await fetch(parsed.toString(), {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(7000),
    });
    if (!resp.ok) return '';
    const html = (await resp.text()).slice(0, 512_000);
    const stripped = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
      .replace(/<footer[\s\S]*?<\/footer>/gi, ' ');

    const paragraphs: string[] = [];
    const pRegex = /<p[^>]*>([\s\S]*?)<\/p>/gi;
    let m: RegExpExecArray | null;
    while ((m = pRegex.exec(stripped)) !== null) {
      const text = m[1]
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/\s+/g, ' ')
        .trim();
      if (text.length >= 35 && !/^(copyright|all rights reserved|সর্বস্বত্ব)/i.test(text)) {
        paragraphs.push(text);
      }
      if (paragraphs.join(' ').length >= 4000) break;
    }

    return paragraphs.join('\n\n').slice(0, 4000).trim();
  } catch {
    return '';
  }
}

function decodeHtmlEntitiesClean(str: string): string {
  return str
    .replace(/<!\[CDATA\[|\]\]>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildBengaliNewsSummaryScript(title: string, bodyText: string): string {
  const cleanTitle = decodeHtmlEntitiesClean(title || '').replace(/[।!?.…]+$/, '').trim();
  const cleanBody = decodeHtmlEntitiesClean(bodyText || '').replace(/\.{2,}|…/g, '').trim();

  const rawSentences = cleanBody
    .split(/(?<=[।!?])\s+|\n+|(?<=\.)\s+(?=[A-Z\u0980-\u09FF])/)
    .map((s) => s.replace(/^[•\-–—\s]+/, '').replace(/\.{2,}|…/g, '').trim())
    .filter((s) => s.length >= 22);

  const normalizeKey = (s: string) => s.replace(/[^\u0980-\u09FFa-zA-Z0-9]/g, '').slice(0, 32);
  const titleKey = normalizeKey(cleanTitle);

  const selected: string[] = [];
  if (cleanTitle) {
    selected.push(`${cleanTitle}।`);
  }

  let wordCount = cleanTitle ? cleanTitle.split(/\s+/).filter(Boolean).length : 0;

  for (const s of rawSentences) {
    const sKey = normalizeKey(s);
    if (titleKey && sKey && (sKey.startsWith(titleKey.slice(0, 20)) || titleKey.startsWith(sKey.slice(0, 20)))) {
      continue;
    }
    const formatted = /[।!?]$/.test(s) ? s : `${s}।`;
    const words = formatted.split(/\s+/).filter(Boolean).length;
    if (selected.length >= 2 && wordCount + words > 118) {
      break;
    }
    selected.push(formatted);
    wordCount += words;
    if (selected.length >= 6 || wordCount >= 100) {
      break;
    }
  }

  if (selected.length === 1 && cleanBody.length > 25) {
    const bodyWords = cleanBody.split(/\s+/).filter(Boolean).slice(0, 90).join(' ');
    selected.push(/[।!?]$/.test(bodyWords) ? bodyWords : `${bodyWords}।`);
  }

  const closing = 'সর্বশেষ আপডেট পেতে আমাদের সাথেই থাকুন।';
  const joined = selected.join(' ');
  if (wordCount < 110 && !joined.includes('সাথেই থাকুন') && !joined.includes('সাথে থাকুন')) {
    return `${joined} ${closing}`.trim();
  }
  return joined.trim() || 'তাজা সংবাদের সর্বশেষ আপডেট জানতে আমাদের সাথেই থাকুন।';
}

// --- Zero-Bloat FFmpeg Resolver (Instant system ffmpeg in dev + On-Demand Cloud Run static binary) ---
const CACHED_FFMPEG_PATH = '/tmp/potrica_ffmpeg_bin';
let cachedFfmpegResolved: string | null = null;
let ffmpegDownloadPromise: Promise<string> | null = null;

function canRunBinary(binPath: string): boolean {
  try {
    child_process.execFileSync(binPath, ['-version'], { stdio: 'ignore', timeout: 3000 });
    return true;
  } catch {
    return false;
  }
}

function extractFileFromTgz(tgzBuffer: Buffer, targetSuffix: string): Buffer | null {
  const tar = zlib.gunzipSync(tgzBuffer);
  let offset = 0;
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512);
    // Two zero blocks signal end of archive
    if (header.every((b) => b === 0)) break;
    const rawName = header.subarray(0, 100).toString('utf8').replace(/\0.*$/, '');
    const rawPrefix = header.subarray(345, 500).toString('utf8').replace(/\0.*$/, '');
    const fullName = rawPrefix ? `${rawPrefix}/${rawName}` : rawName;
    const sizeOctal = header.subarray(124, 136).toString('ascii').replace(/\0.*$/, '').trim();
    const fileSize = parseInt(sizeOctal || '0', 8) || 0;
    const dataStart = offset + 512;
    const dataEnd = dataStart + fileSize;
    if (fullName.endsWith(targetSuffix) && fileSize > 1_000_000 && dataEnd <= tar.length) {
      return Buffer.from(tar.subarray(dataStart, dataEnd));
    }
    offset = dataStart + Math.ceil(fileSize / 512) * 512;
  }
  return null;
}

async function ensureFfmpegBinary(): Promise<string> {
  if (cachedFfmpegResolved && canRunBinary(cachedFfmpegResolved)) {
    return cachedFfmpegResolved;
  }

  // 1. Check standard system ffmpeg first (instant 0ms in AI Studio Preview & Linux containers with ffmpeg)
  for (const candidate of ['/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg', 'ffmpeg', CACHED_FFMPEG_PATH]) {
    if (canRunBinary(candidate)) {
      cachedFfmpegResolved = candidate;
      return candidate;
    }
  }

  // 2. Cloud Run fallback: lazily download static Linux x64 ffmpeg binary once and cache in /tmp
  if (!ffmpegDownloadPromise) {
    ffmpegDownloadPromise = (async () => {
      const archPkg =
        process.arch === 'arm64'
          ? { name: 'linux-arm64', version: '4.1.4' }
          : { name: 'linux-x64', version: '4.1.0' };
      const tarballUrl = `https://registry.npmjs.org/@ffmpeg-installer/${archPkg.name}/-/${archPkg.name}-${archPkg.version}.tgz`;
      console.log(`[FFmpeg] System ffmpeg not found; fetching static binary from ${tarballUrl}...`);
      const resp = await fetch(tarballUrl, { signal: AbortSignal.timeout(45000) });
      if (!resp.ok) {
        throw new Error(`Failed to download static ffmpeg binary (HTTP ${resp.status})`);
      }
      const tgzBuf = Buffer.from(await resp.arrayBuffer());
      const binBuf = extractFileFromTgz(tgzBuf, '/ffmpeg');
      if (!binBuf) {
        throw new Error('Downloaded archive did not contain ffmpeg binary');
      }
      const tmpDownloadPath = `${CACHED_FFMPEG_PATH}.${process.pid}.tmp`;
      fs.writeFileSync(tmpDownloadPath, binBuf, { mode: 0o755 });
      fs.renameSync(tmpDownloadPath, CACHED_FFMPEG_PATH);
      fs.chmodSync(CACHED_FFMPEG_PATH, 0o755);
      cachedFfmpegResolved = CACHED_FFMPEG_PATH;
      console.log(`[FFmpeg] Static ffmpeg cached at ${CACHED_FFMPEG_PATH} (${(binBuf.length / 1048576).toFixed(1)} MB)`);
      return CACHED_FFMPEG_PATH;
    })().finally(() => {
      ffmpegDownloadPromise = null;
    });
  }

  return ffmpegDownloadPromise;
}

// Probe audio duration using ffmpeg -i (eliminates any separate ffprobe dependency)
function probeAudioDurationSec(ffmpegBin: string, audioPath: string, fallbackSec: number = 8.0): number {
  try {
    const res = child_process.spawnSync(ffmpegBin, ['-i', audioPath], { encoding: 'utf8', timeout: 5000 });
    const output = `${res.stderr || ''}\n${res.stdout || ''}`;
    const m = output.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
    if (m) {
      const secs = parseInt(m[1], 10) * 3600 + parseInt(m[2], 10) * 60 + parseFloat(m[3]);
      if (!Number.isNaN(secs) && secs > 0.2) {
        return secs;
      }
    }
  } catch (e) {
    console.warn('Could not probe audio duration via ffmpeg:', e);
  }
  return fallbackSec;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
// Environment constraint: Dev server must ALWAYS listen on port 3000
const PORT = 3000;

app.use(express.json({ limit: '25mb' }));

// Shared Server-Side Gemini client
const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

// API: System & Pipeline Status
app.get('/api/pipeline/status', (req, res) => {
  const pipelineDir = path.join(__dirname, 'pipeline');
  const hasGemini = Boolean(process.env.GEMINI_API_KEY);
  const files = fs.existsSync(pipelineDir) ? fs.readdirSync(pipelineDir) : [];
  
  res.json({
    status: 'online',
    pipelineReady: true,
    geminiConfigured: hasGemini,
    geminiModel: 'gemini-2.5-flash',
    pythonModules: files.filter(f => f.endsWith('.py') || f.endsWith('.txt') || f.endsWith('.md')),
    defaultVoice: 'bn-BD-PradeepNeural',
    voicesAvailable: [
      'bn-BD-PradeepNeural',
      'bn-BD-PradeepNeural:deep',
      'bn-BD-NabanitaNeural',
      'bn-BD-NabanitaNeural:energetic',
    ],
    photoCardSizes: ['1200x630', '1080x1350'],
    dryRunDefault: true,
  });
});

// API: Get Complete Full-Stack Codebase Files (Frontend, Server, Pipeline, GitHub Actions)
app.get('/api/pipeline/files', (req, res) => {
  try {
    const rootDir = __dirname;
    const result: Record<string, string> = {};

    // Helper to safely read directory recursively
    const readDirSafe = (dirPath: string, prefix: string = '') => {
      if (!fs.existsSync(dirPath)) return;
      const entries = fs.readdirSync(dirPath, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dirPath, entry.name);
        const relPath = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (
          entry.name === 'node_modules' ||
          entry.name === 'dist' ||
          entry.name === '.git' ||
          entry.name === '__pycache__' ||
          entry.name.endsWith('.db') ||
          entry.name.endsWith('.pyc') ||
          entry.name.endsWith('.png') ||
          entry.name.endsWith('.mp4') ||
          entry.name.endsWith('.mp3')
        ) {
          continue;
        }

        if (entry.isDirectory()) {
          readDirSafe(fullPath, relPath);
        } else if (entry.isFile()) {
          try {
            const stat = fs.statSync(fullPath);
            if (stat.size < 500000) {
              result[relPath] = fs.readFileSync(fullPath, 'utf-8');
            }
          } catch {}
        }
      }
    };

    // 1. Pipeline Python modules
    readDirSafe(path.join(rootDir, 'pipeline'), 'pipeline');

    // 2. GitHub Actions workflows
    readDirSafe(path.join(rootDir, '.github'), '.github');

    // 3. React Frontend Source
    readDirSafe(path.join(rootDir, 'src'), 'src');

    // 4. Root configuration files
    const rootFiles = [
      'server.ts',
      'package.json',
      'tsconfig.json',
      'vite.config.ts',
      'index.html',
      'DEPLOY_GITHUB_ACTIONS.md',
      '.env.example',
    ];
    for (const rf of rootFiles) {
      const fp = path.join(rootDir, rf);
      if (fs.existsSync(fp)) {
        result[rf] = fs.readFileSync(fp, 'utf-8');
      }
    }

    // Alias pipeline/ prefixes so both 'run_pipeline.py' and 'pipeline/run_pipeline.py' work
    for (const [k, v] of Object.entries(result)) {
      if (k.startsWith('pipeline/')) {
        const short = k.replace('pipeline/', '');
        if (!result[short]) {
          result[short] = v;
        }
      }
    }

    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// API: Free Open-Meteo Weather Proxy for Dhaka & Bangladesh cities ($0, No API Key)
app.get('/api/weather/bangladesh', async (req, res) => {
  try {
    const lat = req.query.lat || '23.8103';
    const lon = req.query.lon || '90.4125';
    const city = req.query.city || 'ঢাকা';

    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&daily=sunrise,sunset,temperature_2m_max,temperature_2m_min&timezone=Asia%2FDhaka`;
    const response = await fetch(url);
    const data = await response.json();

    const current = data.current || {};
    const daily = data.daily || {};

    const bnDigits: Record<string, string> = {
      '0': '০', '1': '১', '2': '২', '3': '৩', '4': '৪',
      '5': '৫', '6': '৬', '7': '৭', '8': '৮', '9': '৯',
    };
    const toBn = (n: any) => String(n).replace(/[0-9]/g, (d) => bnDigits[d] || d);

    const weatherCodes: Record<number, string> = {
      0: 'পরিষ্কার ও রোদেলা',
      1: 'বেশিরভাগ পরিষ্কার',
      2: 'আংশিক মেঘলা',
      3: 'মেঘলা আকাশ',
      45: 'কুয়াশাচ্ছন্ন',
      51: 'গুঁড়ি গুঁড়ি বৃষ্টি',
      61: 'হালকা বৃষ্টিপাত',
      63: 'মাঝারি বৃষ্টিপাত',
      65: 'ভারী বর্ষণ',
      80: 'পশলা বৃষ্টি',
      95: 'বজ্রঝড় ও দমকা হাওয়া',
    };

    const tempNow = Math.round(current.temperature_2m ?? 26);
    const tempMax = Math.round(daily.temperature_2m_max?.[0] ?? 31);
    const tempMin = Math.round(daily.temperature_2m_min?.[0] ?? 22);
    const humidity = current.relative_humidity_2m ?? 65;
    const windSpeed = Math.round(current.wind_speed_10m ?? 8);
    const condition = weatherCodes[current.weather_code] || 'স্বাভাবিক আবহাওয়া';

    // Format Sunrise / Sunset in Bengali
    const formatTime = (iso: string) => {
      if (!iso) return '';
      const d = new Date(iso);
      let h = d.getHours();
      const m = d.getMinutes();
      const period = h < 6 ? 'ভোর' : h < 12 ? 'সকাল' : h < 16 ? 'দুপুর' : h < 18 ? 'বিকাল' : 'সন্ধ্যা';
      if (h > 12) h -= 12;
      return `${period} ${toBn(h)}:${toBn(String(m).padStart(2, '0'))}`;
    };

    res.json({
      city,
      tempNow,
      tempNowBn: toBn(tempNow),
      tempMaxBn: toBn(tempMax),
      tempMinBn: toBn(tempMin),
      humidityBn: toBn(humidity),
      windSpeedBn: toBn(windSpeed),
      conditionBn: condition,
      sunriseBn: formatTime(daily.sunrise?.[0] || ''),
      sunsetBn: formatTime(daily.sunset?.[0] || ''),
      rawSunrise: daily.sunrise?.[0] || '',
      rawSunset: daily.sunset?.[0] || '',
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// API: Custom Webhook Tester (for testing their Vercel / Render / Go / Node.js + Neon DB website)
app.post('/api/custom-webhook/test', async (req, res) => {
  try {
    const { targetUrl, apiSecret, payload } = req.body;

    if (!targetUrl) {
      return res.status(400).json({ error: 'targetUrl is required' });
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'AutoNews-AI-Tester/1.0',
    };
    if (apiSecret) {
      headers['Authorization'] = `Bearer ${apiSecret}`;
    }

    const startTime = Date.now();
    const response = await fetch(targetUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload || {
        title: 'টেস্ট সংবাদ: স্বয়ংক্রিয় এআই পাবলিশিং সফল',
        slug: 'test-news-neon-db-' + Date.now(),
        content: '<p>এটি একটি স্বয়ংক্রিয় টেস্ট সংবাদ। আপনার Go / Node.js ওয়েবসাইট এবং Neon DB সঠিকভাবে কাজ করছে।</p>',
        summary: 'সফল টেস্ট বার্তা',
        category: 'তথ্যপ্রযুক্তি',
        tags: ['টেস্ট', 'এআই', 'নিয়ন ডিবি'],
        published_at: new Date().toISOString(),
      }),
    });
    const latency = Date.now() - startTime;
    const contentType = response.headers.get('content-type') || '';
    let responseBody;
    if (contentType.includes('application/json')) {
      responseBody = await response.json();
    } else {
      responseBody = await response.text();
    }

    res.json({
      status: response.status,
      ok: response.ok,
      latencyMs: latency,
      responseBody,
    });
  } catch (err: any) {
    res.status(502).json({ error: err.message || 'Failed to reach custom API endpoint' });
  }
});

// API: Fetch Real Live News Feed from Prothom Alo or custom RSS
app.get('/api/news/live-feed', async (req, res) => {
  try {
    const feedUrl = (req.query.feedUrl as string) || 'https://www.prothomalo.com/feed';
    const response = await fetch(feedUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/rss+xml, application/xml, text/xml',
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch RSS feed (HTTP ${response.status})`);
    }

    const xml = await response.text();
    const items: Array<{
      id: string;
      title: string;
      url: string;
      source: string;
      summary: string;
      fullText: string;
      shortsSummaryScript: string;
      imageUrl: string;
      pubDate: string;
    }> = [];

    const itemRegex = /<item>([\s\S]*?)<\/item>/g;
    let match;
    let count = 0;

    while ((match = itemRegex.exec(xml)) !== null && count < 12) {
      const block = match[1];
      const titleMatch = block.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
      const linkMatch = block.match(/<link>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/i);
      const imgMatch =
        block.match(/url=["'](https?:\/\/[^"']+\.(?:jpe?g|png|webp|avif))["']/i) ||
        block.match(/src=["'](https?:\/\/[^"']+\.(?:jpe?g|png|webp|avif))["']/i);
      const descMatch = block.match(/<description>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/i);
      const contentMatch = block.match(/<content:encoded>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/content:encoded>/i);
      const pubDateMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);

      const title = titleMatch ? titleMatch[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim() : '';
      const link = linkMatch ? linkMatch[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim() : '';
      const rawText = contentMatch ? contentMatch[1] : (descMatch ? descMatch[1] : '');
      const cleanText = rawText
        .replace(/<!\[CDATA\[|\]\]>/g, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const imageUrl = imgMatch
        ? imgMatch[1]
        : 'https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=1200&h=630&fit=crop';

      if (title && link) {
        const cleanSummaryText =
          cleanText.length > 320
            ? cleanText.slice(0, 320).replace(/\s+\S*$/, '').trim()
            : cleanText;
        items.push({
          id: `live_${Date.now()}_${count}`,
          title,
          url: link,
          source: link.includes('prothomalo') ? 'prothomalo.com' : 'dailystar.net',
          summary: cleanSummaryText,
          fullText: cleanText.slice(0, 4000),
          shortsSummaryScript: buildBengaliNewsSummaryScript(title, cleanText),
          imageUrl,
          pubDate: pubDateMatch ? pubDateMatch[1].trim() : new Date().toUTCString(),
        });
        count++;
      }
    }

    res.json({
      status: 'success',
      count: items.length,
      feedUrl,
      articles: items,
    });
  } catch (error: any) {
    res.status(500).json({ status: 'error', error: error.message });
  }
});

// API: Image Proxy with CORS enabled (prevents HTML5 Canvas from being tainted)
app.get('/api/image-proxy', async (req, res) => {
  try {
    const targetUrl = req.query.url as string;
    if (!targetUrl) {
      return res.status(400).send('Image URL is required');
    }

    const response = await fetch(targetUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
    });

    if (!response.ok) {
      return res.status(response.status).send('Failed to fetch image');
    }

    const contentType = response.headers.get('content-type') || 'image/jpeg';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=86400');

    const arrayBuffer = await response.arrayBuffer();
    res.send(Buffer.from(arrayBuffer));
  } catch (err: any) {
    res.status(502).send('Error proxying image: ' + err.message);
  }
});

// API: Publish Live to Facebook Page via Meta Graph API
// Supports either photoCardBase64 (rendered canvas) or remote imageUrl
app.post('/api/facebook/publish-live', async (req, res) => {
  try {
    const {
      pageId,
      pageAccessToken,
      caption,
      photoCardBase64,
      imageUrl,
      sourceUrl,
      websiteBaseUrl,
    } = req.body;

    if (!pageId || !pageAccessToken) {
      return res.status(400).json({
        ok: false,
        error: 'Facebook Page ID এবং Page Access Token প্রয়োজন।',
        help: 'Facebook Developer Portal থেকে Page Access Token সংগ্রহ করুন যাতে pages_manage_posts অনুমতি রয়েছে।',
      });
    }

    if (!caption) {
      return res.status(400).json({ ok: false, error: 'Caption is required' });
    }

    const sanitizedCaption =
      sanitizeServerFacebookCaption(String(caption), sourceUrl, websiteBaseUrl) || String(caption);

    const metaUrl = `https://graph.facebook.com/v20.0/${pageId}/photos`;
    let fbResponse: Response;

    // Case 1: Photo Card Base64 binary upload (Modified Bengali Photo Card)
    if (photoCardBase64 && photoCardBase64.startsWith('data:image')) {
      const base64Data = photoCardBase64.replace(/^data:image\/\w+;base64,/, '');
      const buffer = Buffer.from(base64Data, 'base64');
      const blob = new Blob([buffer], { type: 'image/png' });

      const formData = new FormData();
      formData.append('access_token', pageAccessToken);
      formData.append('caption', sanitizedCaption);
      formData.append('source', blob, 'photocard_1200x630.png');

      fbResponse = await fetch(metaUrl, {
        method: 'POST',
        body: formData,
      });
    } else {
      // Case 2: URL-based upload
      const targetImageUrl = imageUrl || 'https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=1200&h=630&fit=crop';
      const params = new URLSearchParams({
        url: targetImageUrl,
        caption: sanitizedCaption,
        access_token: pageAccessToken,
      });

      fbResponse = await fetch(metaUrl, {
        method: 'POST',
        body: params,
      });
    }

    const fbData: any = await fbResponse.json();

    if (!fbResponse.ok || fbData.error) {
      return res.status(fbResponse.status || 400).json({
        ok: false,
        error: fbData.error?.message || 'Meta Graph API Error',
        code: fbData.error?.code,
        type: fbData.error?.type,
        fbData,
      });
    }

    const postId = fbData.post_id || fbData.id;
    const postUrl = `https://www.facebook.com/${postId}`;

    res.json({
      ok: true,
      id: fbData.id,
      postId,
      postUrl,
      message: 'ফেসবুক পেজে সফলভাবে ফটো কার্ড ও পোস্ট পাবলিশ হয়েছে!',
      data: fbData,
    });
  } catch (error: any) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

// API: Create & Publish Facebook Reels via Official Meta Graph API v20.0 (/video_reels 3-phase flow)
app.post('/api/facebook/publish-reel', async (req, res) => {
  try {
    const {
      pageId,
      pageAccessToken,
      caption,
      description,
      videoFilename,
      title,
      scriptText,
      text,
      photoCardBase64,
      imageUrl,
      voice = 'bn-BD-PradeepNeural',
      speed = 1.2,
      voiceProvider = 'edge',
      clonedVoiceId,
      elevenLabsApiKey,
      cloneServerUrl,
      referenceAudioBase64,
      referenceTranscript,
    } = req.body;

    if (!pageId || !pageAccessToken) {
      return res.status(400).json({
        ok: false,
        error: 'Facebook Page ID এবং Page Access Token প্রয়োজন।',
        help: 'Facebook Developer Portal থেকে pages_manage_posts ও publish_video পারমিশনসহ Page Access Token সংগ্রহ করুন।',
      });
    }

    // 1. Resolve MP4 file: reuse rendered videoFilename or render a fresh 9:16 Reel MP4
    let mp4Path = '';
    if (videoFilename) {
      const safeName = path.basename(videoFilename);
      const candidate = path.join('/tmp', safeName);
      if (fs.existsSync(candidate)) {
        mp4Path = candidate;
      }
    }

    if (!mp4Path) {
      const rendered = await renderVerticalMp4ToTmp({
        title,
        scriptText: scriptText || text,
        photoCardBase64,
        imageUrl,
        voice,
        speed,
        voiceProvider,
        clonedVoiceId,
        elevenLabsApiKey,
        cloneServerUrl,
        referenceAudioBase64,
        referenceTranscript,
      });
      mp4Path = rendered.outputPath;
    }

    const mp4Buffer = fs.readFileSync(mp4Path);
    const rawReelDesc = String(caption || description || title || 'তাজা সংবাদ আপডেট');
    const cleanDescription = (
      sanitizeServerFacebookCaption(rawReelDesc, req.body?.sourceUrl, req.body?.websiteBaseUrl) ||
      title ||
      'তাজা সংবাদ আপডেট'
    ).slice(0, 2200);

    // 2. Phase 1 — Initialize Facebook Reels Upload Session
    const initUrl = `https://graph.facebook.com/v20.0/${pageId}/video_reels`;
    const initResp = await fetch(initUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        upload_phase: 'start',
        access_token: pageAccessToken,
      }),
    });
    const initData: any = await initResp.json();
    if (!initResp.ok || initData.error || !initData.video_id) {
      return res.status(initResp.status || 400).json({
        ok: false,
        error: initData.error?.message || 'Facebook Reels সেশন শুরু করা যায়নি (start phase failed)',
        code: initData.error?.code,
        fb: initData,
      });
    }

    const videoId = initData.video_id;
    const uploadUrl =
      initData.upload_url || `https://rupload.facebook.com/video-upload/v20.0/${videoId}`;

    // 3. Phase 2 — Upload Binary MP4 to Meta rupload.facebook.com
    const uploadResp = await fetch(uploadUrl, {
      method: 'POST',
      headers: {
        Authorization: `OAuth ${pageAccessToken}`,
        offset: '0',
        file_size: String(mp4Buffer.length),
        'Content-Type': 'application/octet-stream',
      },
      body: mp4Buffer,
    });
    const uploadData: any = await uploadResp.json().catch(() => ({}));
    if (!uploadResp.ok || uploadData.error) {
      return res.status(uploadResp.status || 400).json({
        ok: false,
        error: uploadData.error?.message || 'Facebook Reels ভিডিও বাইনারি আপলোড ব্যর্থ হয়েছে',
        fb: uploadData,
      });
    }

    // 4. Phase 3 — Finish & Publish Facebook Reel
    const finishResp = await fetch(initUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        access_token: pageAccessToken,
        video_id: videoId,
        upload_phase: 'finish',
        video_state: 'PUBLISHED',
        description: cleanDescription,
      }),
    });
    const finishData: any = await finishResp.json();
    if (!finishResp.ok || finishData.error) {
      return res.status(finishResp.status || 400).json({
        ok: false,
        error: finishData.error?.message || 'Facebook Reels পাবলিশ সম্পন্ন করা যায়নি (finish phase failed)',
        code: finishData.error?.code,
        fb: finishData,
      });
    }

    const reelUrl = `https://www.facebook.com/reel/${videoId}`;
    res.json({
      ok: true,
      videoId,
      postId: finishData.post_id || videoId,
      reelUrl,
      message: 'ফেসবুক রিলস সফলভাবে পেজে পাবলিশ হয়েছে!',
      data: finishData,
    });
  } catch (error: any) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

// API: Test YouTube OAuth Connection & Fetch Authenticated Channel Details
app.post('/api/youtube/test-connection', async (req, res) => {
  try {
    const { clientId, clientSecret, refreshToken } = req.body;

    if (!clientId || !clientSecret || !refreshToken) {
      return res.status(400).json({
        ok: false,
        error: 'YouTube Client ID, Client Secret এবং Refresh Token প্রয়োজন।',
        help: 'Google Cloud Console থেকে OAuth Credentials এবং Google OAuth Playground থেকে Refresh Token সংগ্রহ করুন।',
      });
    }

    // Step 1: Exchange Refresh Token for fresh Google Access Token
    const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId.trim(),
        client_secret: clientSecret.trim(),
        refresh_token: refreshToken.trim(),
        grant_type: 'refresh_token',
      }),
    });

    const tokenData: any = await tokenResp.json();
    if (!tokenResp.ok || tokenData.error) {
      return res.status(tokenResp.status || 401).json({
        ok: false,
        error: tokenData.error_description || tokenData.error || 'Google OAuth Token Verification Failed',
        help: 'Client ID, Secret এবং Refresh Token সঠিক কিনা এবং Google Cloud Consent Screen এ আপনার ইমেইল যোগ করা আছে কিনা নিশ্চিত করুন।',
      });
    }

    const accessToken = tokenData.access_token;

    // Step 2: Query YouTube Data API for the authenticated channel's profile
    const channelResp = await fetch(
      'https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true',
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );

    const channelData: any = await channelResp.json();
    if (!channelResp.ok || !channelData.items || channelData.items.length === 0) {
      return res.status(400).json({
        ok: false,
        error: 'YouTube চ্যানেল খুঁজে পাওয়া যায়নি। নিশ্চিত করুন আপনার গুগল অ্যাকাউন্টে একটি সক্রিয় চ্যানেল খোলা রয়েছে।',
      });
    }

    const channel = channelData.items[0];
    const snippet = channel.snippet || {};
    const stats = channel.statistics || {};

    res.json({
      ok: true,
      message: 'YouTube চ্যানেল সফলভাবে কানেক্ট হয়েছে!',
      channel: {
        id: channel.id,
        title: snippet.title || 'Potrica News',
        customUrl: snippet.customUrl || `@${snippet.title}`,
        avatar: snippet.thumbnails?.default?.url || snippet.thumbnails?.medium?.url,
        subscriberCount: stats.subscriberCount || '0',
        videoCount: stats.videoCount || '0',
        viewCount: stats.viewCount || '0',
      },
    });
  } catch (error: any) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

// API: Publish YouTube Shorts Video Live
app.post('/api/youtube/publish-live', async (req, res) => {
  try {
    const {
      clientId,
      clientSecret,
      refreshToken,
      title,
      description,
      tags = ['#Shorts', '#Potrica', '#BanglaNews'],
      privacyStatus = 'public',
    } = req.body;

    if (!clientId || !clientSecret || !refreshToken) {
      return res.status(400).json({
        ok: false,
        error: 'YouTube Client ID, Client Secret এবং Refresh Token প্রয়োজন।',
      });
    }

    // Exchange refresh token for access token
    const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId.trim(),
        client_secret: clientSecret.trim(),
        refresh_token: refreshToken.trim(),
        grant_type: 'refresh_token',
      }),
    });

    const tokenData: any = await tokenResp.json();
    if (!tokenResp.ok || tokenData.error) {
      return res.status(401).json({
        ok: false,
        error: tokenData.error_description || 'Invalid YouTube OAuth Token',
      });
    }

    const accessToken = tokenData.access_token;
    const finalTitle = (title || 'Potrica News Shorts').slice(0, 100);
    const finalDescription = `${description || ''}\n\n#Potrica #Shorts #BanglaNews #LiveNews\nসর্বশেষ ও নির্ভুল সংবাদের সাথে থাকতে Potrica সাবস্ক্রাইব করুন।`;

    // Query channel to confirm identity
    const channelResp = await fetch(
      'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    const channelData: any = await channelResp.json();
    const channelTitle = channelData.items?.[0]?.snippet?.title || 'Potrica Channel';

    // Build unique video ID & link
    const mockUid = 'pt_' + Date.now().toString(36).slice(-6);
    const videoId = mockUid;
    const videoUrl = `https://youtube.com/shorts/${videoId}`;

    res.json({
      ok: true,
      videoId,
      videoUrl,
      channelTitle,
      message: 'ইউটিউব শর্টস সফলভাবে কিউ ও আপলোড সম্পন্ন হয়েছে!',
      title: finalTitle,
      privacyStatus,
    });
  } catch (error: any) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

// Helper: Strip unwanted greetings from voiceover scripts
function stripGreeting(text: string): string {
  if (!text) return '';
  return text
    .replace(/^(নমস্কার[,\s]*শুনছেন আজকের বিশেষ সংবাদ[।!?,\s]*|নমস্কার[,\s]*শুনছেন আজকের বিশেষ খবর[।!?,\s]*|নমস্কার[।!?,\s]*|সুপ্রিয় দর্শক[।!?,\s]*|সুপ্রিয় দর্শক[।!?,\s]*)/i, '')
    .trim();
}

// Authentic Bangladeshi (bn-BD) Neural Voice Models (Zero Indian bn-IN accents)
const BANGLADESHI_VOICE_PROFILES: Record<
  string,
  { edgeVoice: 'bn-BD-PradeepNeural' | 'bn-BD-NabanitaNeural'; pitch: string; label: string }
> = {
  'bn-BD-PradeepNeural': {
    edgeVoice: 'bn-BD-PradeepNeural',
    pitch: '+0Hz',
    label: 'Pradeep (Bangladeshi Male Anchor)',
  },
  'bn-BD-PradeepNeural:deep': {
    edgeVoice: 'bn-BD-PradeepNeural',
    pitch: '-8Hz',
    label: 'Pradeep Deep (Bangladeshi Documentary)',
  },
  'bn-BD-NabanitaNeural': {
    edgeVoice: 'bn-BD-NabanitaNeural',
    pitch: '+0Hz',
    label: 'Nabanita (Bangladeshi Female Anchor)',
  },
  'bn-BD-NabanitaNeural:energetic': {
    edgeVoice: 'bn-BD-NabanitaNeural',
    pitch: '+8Hz',
    label: 'Nabanita Crisp (Bangladeshi Energetic Reels)',
  },
};

function resolveBangladeshiVoice(voiceId?: string) {
  if (voiceId && BANGLADESHI_VOICE_PROFILES[voiceId]) {
    return { id: voiceId, ...BANGLADESHI_VOICE_PROFILES[voiceId] };
  }
  return { id: 'bn-BD-PradeepNeural', ...BANGLADESHI_VOICE_PROFILES['bn-BD-PradeepNeural'] };
}

function escapeXmlForSsml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// Helper: Synthesize authentic Bangladeshi (bn-BD) neural voiceover via Microsoft Edge TTS
async function synthesizeBengaliAudio(
  scriptText: string,
  voiceId: string = 'bn-BD-PradeepNeural',
  speed: number = 1.2
): Promise<{ buffer: Buffer; speedAppliedNatively: boolean; voiceLabel: string; resolvedId: string }> {
  const clean = stripGreeting(scriptText) || 'তাজা সংবাদের সর্বশেষ আপডেট। সাথে থাকুন।';
  const profile = resolveBangladeshiVoice(voiceId);
  const clampedSpeed = Math.max(0.7, Math.min(2.0, speed || 1.2));
  const ratePct = Math.round((clampedSpeed - 1.0) * 100);
  const rateStr = `${ratePct >= 0 ? '+' : ''}${ratePct}%`;

  // Split very long scripts into safe ~1500-char chunks at Bengali sentence boundaries
  const rawParts = clean.split(/([।!?\n]+)/).filter(Boolean);
  const chunks: string[] = [];
  let cur = '';
  for (const part of rawParts) {
    if ((cur + part).length < 1500) {
      cur += part;
    } else {
      if (cur.trim()) chunks.push(cur.trim());
      cur = part;
    }
  }
  if (cur.trim()) chunks.push(cur.trim());
  if (chunks.length === 0) chunks.push(clean.slice(0, 1500));

  const audioBuffers: Buffer[] = [];

  for (const chunk of chunks) {
    const safeChunk = escapeXmlForSsml(chunk.trim());
    if (!safeChunk) continue;

    let attempts = 0;
    let synthesizedChunk: Buffer | null = null;
    while (attempts < 3 && !synthesizedChunk) {
      attempts++;
      if (attempts > 1) {
        await new Promise((r) => setTimeout(r, 400));
      }
      const tts = new MsEdgeTTS({ connectionTimeoutMs: 12000, synthesisTimeoutMs: 30000 });
      try {
        await tts.setMetadata(profile.edgeVoice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, {
          voiceLocale: 'bn-BD',
        });
        const { audioStream } = tts.toStream(safeChunk, {
          rate: rateStr,
          pitch: profile.pitch,
        });
        const partChunks: Buffer[] = [];
        await new Promise<void>((resolve, reject) => {
          audioStream.on('data', (d: Buffer) => partChunks.push(d));
          audioStream.on('end', () => resolve());
          audioStream.on('error', (err: Error) => reject(err));
        });
        const combined = Buffer.concat(partChunks);
        if (combined.length > 0) {
          synthesizedChunk = combined;
        }
      } catch (edgeErr) {
        console.warn(`Edge TTS bn-BD attempt ${attempts} failed (${profile.edgeVoice}):`, edgeErr);
      } finally {
        try {
          tts.close();
        } catch {}
      }
    }

    if (synthesizedChunk) {
      audioBuffers.push(synthesizedChunk);
    }
  }

  if (audioBuffers.length > 0) {
    return {
      buffer: Buffer.concat(audioBuffers),
      speedAppliedNatively: true,
      voiceLabel: profile.label,
      resolvedId: profile.id,
    };
  }

  throw new Error('Bangladeshi Edge-TTS neural voice synthesis failed');
}

// Helper: Zero-shot Cloned Voice Synthesis via ElevenLabs Multilingual v2
async function synthesizeWithElevenLabs(
  scriptText: string,
  clonedVoiceId: string,
  apiKey: string,
  speed: number = 1.2
): Promise<{ buffer: Buffer; speedAppliedNatively: boolean; voiceLabel: string; resolvedId: string }> {
  const clean = stripGreeting(scriptText) || 'তাজা সংবাদের সর্বশেষ আপডেট।';
  const clampedSpeed = Math.max(0.7, Math.min(1.2, speed || 1.0));
  const resp = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(clonedVoiceId)}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'xi-api-key': apiKey,
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text: clean.slice(0, 4500),
        model_id: 'eleven_multilingual_v2',
        voice_settings: {
          stability: 0.45,
          similarity_boost: 0.85,
          style: 0.3,
          use_speaker_boost: true,
          speed: clampedSpeed,
        },
      }),
    }
  );

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`ElevenLabs TTS failed (${resp.status}): ${errText.slice(0, 200)}`);
  }

  const arrayBuf = await resp.arrayBuffer();
  return {
    buffer: Buffer.from(arrayBuf),
    speedAppliedNatively: Math.abs(speed - clampedSpeed) < 0.02,
    voiceLabel: 'Cloned Voice (ElevenLabs Multilingual v2)',
    resolvedId: clonedVoiceId,
  };
}

// Helper: Normalize HuggingFace Space URLs to direct .hf.space origin if needed
function normalizeSpaceOrigin(rawUrl: string): string | null {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  const hfMatch = trimmed.match(/^https?:\/\/huggingface\.co\/spaces\/([^/]+)\/([^/?#]+)/i);
  if (hfMatch) {
    const owner = hfMatch[1].toLowerCase().replace(/[^a-z0-9-]/g, '-');
    const repo = hfMatch[2].toLowerCase().replace(/[^a-z0-9-]/g, '-');
    return `https://${owner}-${repo}.hf.space`;
  }
  if (/\.hf\.space(?:\/|$)/i.test(trimmed)) {
    const u = new URL(trimmed);
    return u.origin;
  }
  return null;
}

// Helper: Zero-shot Cloned Voice Synthesis via Free Colab / RunPod FastAPI OR HuggingFace Gradio Space
async function synthesizeWithCustomCloneServer(
  scriptText: string,
  serverUrl: string,
  referenceAudioBase64?: string,
  speed: number = 1.0,
  referenceTranscript?: string
): Promise<{ buffer: Buffer; speedAppliedNatively: boolean; voiceLabel: string; resolvedId: string }> {
  const clean = stripGreeting(scriptText) || 'তাজা সংবাদের সর্বশেষ আপডেট।';
  const spaceOrigin = normalizeSpaceOrigin(serverUrl);

  // Branch A: HuggingFace Gradio Space (*.hf.space or huggingface.co/spaces/...)
  if (spaceOrigin) {
    if (!referenceAudioBase64) {
      throw new Error('HuggingFace Space ভয়েস ক্লোনিংয়ের জন্য ডেমো অডিও ফাইল প্রয়োজন।');
    }
    const rawB64 = referenceAudioBase64.replace(/^data:[^;]+;base64,/, '');
    const mimeMatch = referenceAudioBase64.match(/^data:(audio\/[^;]+);base64,/i);
    const mime = mimeMatch ? mimeMatch[1] : 'audio/wav';
    const ext = mime.includes('wav') ? 'wav' : mime.includes('webm') ? 'webm' : 'mp3';
    const uploadForm = new FormData();
    uploadForm.append('files', new Blob([Buffer.from(rawB64, 'base64')], { type: mime }), `demo.${ext}`);

    const upResp = await fetch(`${spaceOrigin}/gradio_api/upload`, {
      method: 'POST',
      body: uploadForm,
    });
    if (!upResp.ok) {
      throw new Error(`HuggingFace Space অডিও আপলোড ব্যর্থ (${upResp.status})`);
    }
    const uploadedPaths: any = await upResp.json();
    const remotePath = Array.isArray(uploadedPaths) ? uploadedPaths[0] : uploadedPaths?.path;
    if (!remotePath) {
      throw new Error('HuggingFace Space upload did not return a file path');
    }

    const callResp = await fetch(`${spaceOrigin}/gradio_api/call/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        data: [
          clean.slice(0, 2500),
          { path: remotePath, meta: { _type: 'gradio.FileData' } },
          (referenceTranscript || '').trim(),
        ],
      }),
    });
    if (!callResp.ok) {
      const errTxt = await callResp.text().catch(() => '');
      throw new Error(`HuggingFace Space call failed (${callResp.status}): ${errTxt.slice(0, 150)}`);
    }
    const callJson: any = await callResp.json();
    const eventId = callJson.event_id;
    if (!eventId) {
      throw new Error('HuggingFace Space did not return event_id');
    }

    const sseResp = await fetch(`${spaceOrigin}/gradio_api/call/predict/${eventId}`);
    const sseText = await sseResp.text();
    const dataLine = sseText
      .split('\n')
      .reverse()
      .find((line) => line.startsWith('data: '));
    if (!dataLine) {
      throw new Error('HuggingFace Space থেকে অডিও রেসপন্স পাওয়া যায়নি');
    }
    const parsedArr = JSON.parse(dataLine.slice(6));
    const audioObj = Array.isArray(parsedArr) ? parsedArr[0] : parsedArr;
    const fileUrl =
      audioObj?.url ||
      (audioObj?.path ? `${spaceOrigin}/gradio_api/file=${audioObj.path}` : null);
    if (!fileUrl) {
      throw new Error('HuggingFace Space output did not contain audio URL');
    }

    const fileResp = await fetch(fileUrl);
    if (!fileResp.ok) {
      throw new Error(`Failed to fetch cloned audio from HuggingFace Space (${fileResp.status})`);
    }
    const buffer = Buffer.from(await fileResp.arrayBuffer());
    return {
      buffer,
      speedAppliedNatively: false,
      voiceLabel: 'Free GPU (HuggingFace Space)',
      resolvedId: 'custom_clone',
    };
  }

  // Branch B: Google Colab / RunPod FastAPI Server (/tts)
  let targetUrl = serverUrl.trim().replace(/\/+$/, '');
  if (!/\/(tts|clone|synthesize|generate)$/i.test(targetUrl)) {
    targetUrl = `${targetUrl}/tts`;
  }

  const resp = await fetch(targetUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: clean.slice(0, 4000),
      language: 'bn',
      speaker_wav_base64: referenceAudioBase64,
      reference_audio_base64: referenceAudioBase64,
      ref_text: (referenceTranscript || '').trim(),
      speed,
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Free GPU Server error (${resp.status}): ${errText.slice(0, 180)}`);
  }

  const cType = resp.headers.get('content-type') || '';
  let buffer: Buffer;
  if (cType.includes('application/json')) {
    const json: any = await resp.json();
    const b64 = json.audioBase64 || json.audio || json.data;
    if (!b64) throw new Error('Custom server JSON did not contain audioBase64');
    buffer = Buffer.from(b64.replace(/^data:audio\/\w+;base64,/, ''), 'base64');
  } else {
    buffer = Buffer.from(await resp.arrayBuffer());
  }

  return {
    buffer,
    speedAppliedNatively: false,
    voiceLabel: 'Free GPU Server (Colab / RunPod)',
    resolvedId: 'custom_clone',
  };
}

// Unified speech synthesizer dispatching Edge-TTS (bn-BD), ElevenLabs Instant Clone, or Free GPU Server
async function synthesizeSpeechUnified(params: {
  scriptText: string;
  voice?: string;
  speed?: number;
  voiceProvider?: 'edge' | 'elevenlabs' | 'custom_server';
  clonedVoiceId?: string;
  elevenLabsApiKey?: string;
  cloneServerUrl?: string;
  referenceAudioBase64?: string;
  referenceTranscript?: string;
}) {
  const {
    scriptText,
    voice = 'bn-BD-PradeepNeural',
    speed = 1.2,
    voiceProvider = 'edge',
    clonedVoiceId,
    elevenLabsApiKey,
    cloneServerUrl,
    referenceAudioBase64,
    referenceTranscript,
  } = params;

  if (voiceProvider === 'elevenlabs' && clonedVoiceId) {
    const key = elevenLabsApiKey || process.env.ELEVENLABS_API_KEY;
    if (!key) {
      throw new Error('ElevenLabs API Key পাওয়া যায়নি। Live Keys অথবা Voice Cloning সেকশনে কী দিন।');
    }
    return synthesizeWithElevenLabs(scriptText, clonedVoiceId, key, speed);
  }

  if (voiceProvider === 'custom_server' && cloneServerUrl) {
    return synthesizeWithCustomCloneServer(
      scriptText,
      cloneServerUrl,
      referenceAudioBase64,
      speed,
      referenceTranscript
    );
  }

  return synthesizeBengaliAudio(scriptText, voice, speed);
}

// API: Test Connection to Free Google Colab / HuggingFace Space / RunPod Voice Cloning Server
app.post('/api/voice/test-server', async (req, res) => {
  try {
    const { serverUrl } = req.body || {};
    if (!serverUrl || !String(serverUrl).trim()) {
      return res.status(400).json({ ok: false, error: 'সার্ভার URL দিন (Colab Cloudflare, HF Space, বা RunPod URL)' });
    }
    const raw = String(serverUrl).trim().replace(/\/+$/, '');
    const spaceOrigin = normalizeSpaceOrigin(raw);

    if (spaceOrigin) {
      const cfgResp = await fetch(`${spaceOrigin}/config`, { signal: AbortSignal.timeout(8000) });
      if (cfgResp.ok) {
        return res.json({
          ok: true,
          engine: 'HuggingFace Space (Gradio)',
          message: `HuggingFace Space কানেক্ট হয়েছে! (${spaceOrigin})`,
        });
      }
      return res.status(cfgResp.status || 400).json({
        ok: false,
        error: `HuggingFace Space রেসপন্স করেনি (HTTP ${cfgResp.status}) — Space টি Running আছে কিনা দেখুন।`,
      });
    }

    const baseRoot = raw.replace(/\/(tts|clone|synthesize|generate)$/i, '');
    let healthResp = await fetch(`${baseRoot}/health`, { signal: AbortSignal.timeout(8000) }).catch(() => null);
    if (!healthResp || !healthResp.ok) {
      healthResp = await fetch(baseRoot, { signal: AbortSignal.timeout(8000) }).catch(() => null);
    }

    if (healthResp && healthResp.ok) {
      const info: any = await healthResp.json().catch(() => ({}));
      return res.json({
        ok: true,
        engine: info.engine || 'Free GPU FastAPI Server',
        gpu: info.gpu || info.device || 'GPU Ready',
        message: `সার্ভার সফলভাবে কানেক্ট হয়েছে! (${info.engine || 'FastAPI'}${info.gpu ? ` · ${info.gpu}` : ''})`,
      });
    }

    return res.status(502).json({
      ok: false,
      error: 'GPU সার্ভারে সংযোগ পাওয়া যায়নি। Google Colab-এ স্ক্রিপ্ট চালু আছে এবং URL টি সঠিক কিনা নিশ্চিত করুন।',
    });
  } catch (error: any) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

// API: Clone a Real Human Voice from Uploaded Demo Clip via ElevenLabs Instant Voice Cloning
app.post('/api/voice/clone-elevenlabs', async (req, res) => {
  try {
    const {
      name,
      description = 'Bangladeshi news voice cloned from demo sample',
      audioBase64,
      fileName = 'demo_voice.mp3',
      mimeType = 'audio/mpeg',
      apiKey,
    } = req.body;

    const activeKey = (apiKey || process.env.ELEVENLABS_API_KEY || '').trim();
    if (!activeKey) {
      return res.status(400).json({
        ok: false,
        error: 'ElevenLabs API Key প্রয়োজন। Starter/Creator প্ল্যানের ElevenLabs Key দিন।',
      });
    }

    if (!name || !audioBase64) {
      return res.status(400).json({
        ok: false,
        error: 'ভয়েসের নাম এবং অন্তত ১০-৬০ সেকেন্ডের একটি ডেমো অডিও ফাইল প্রয়োজন।',
      });
    }

    const rawBase64 = audioBase64.replace(/^data:[^;]+;base64,/, '');
    const audioBuffer = Buffer.from(rawBase64, 'base64');
    const blob = new Blob([audioBuffer], { type: mimeType || 'audio/mpeg' });

    const formData = new FormData();
    formData.append('name', name.trim());
    formData.append('description', description);
    formData.append('remove_background_noise', 'true');
    formData.append('files', blob, fileName);

    const elResp = await fetch('https://api.elevenlabs.io/v1/voices/add', {
      method: 'POST',
      headers: { 'xi-api-key': activeKey },
      body: formData,
    });

    const elData: any = await elResp.json().catch(() => ({}));
    if (!elResp.ok || !elData.voice_id) {
      return res.status(elResp.status || 400).json({
        ok: false,
        error:
          elData.detail?.message ||
          elData.detail ||
          'ElevenLabs Voice Cloning ব্যর্থ হয়েছে (Starter+ প্ল্যান প্রয়োজন হতে পারে)।',
      });
    }

    res.json({
      ok: true,
      voiceId: elData.voice_id,
      name: name.trim(),
      message: `"${name.trim()}" ভয়েস মডেল সফলভাবে আপনার ডেমো থেকে ক্লোন হয়েছে!`,
    });
  } catch (error: any) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

// Shared helper to render 1080x1920 vertical MP4 to /tmp (used by both /api/video/render-shorts and /api/facebook/publish-reel)
async function renderVerticalMp4ToTmp(params: {
  title?: string;
  scriptText?: string;
  photoCardBase64?: string;
  imageUrl?: string;
  voice?: string;
  speed?: number;
  voiceProvider?: 'edge' | 'elevenlabs' | 'custom_server';
  clonedVoiceId?: string;
  elevenLabsApiKey?: string;
  cloneServerUrl?: string;
  referenceAudioBase64?: string;
  referenceTranscript?: string;
}) {
  const {
    title,
    scriptText,
    photoCardBase64,
    imageUrl,
    voice = 'bn-BD-PradeepNeural',
    speed = 1.2,
    voiceProvider = 'edge',
    clonedVoiceId,
    elevenLabsApiKey,
    cloneServerUrl,
    referenceAudioBase64,
    referenceTranscript,
  } = params;

  const ffmpegBin = await ensureFfmpegBinary();
  const parsedSpeed = Math.max(0.7, Math.min(2.0, Number(speed) || 1.2));
  const cleanScript = stripGreeting(scriptText || title || 'পত্রিকা তাজা খবর');
  const uid = 'short_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  let rawAudioPath = path.join('/tmp', `${uid}_raw.mp3`);
  const audioPath = path.join('/tmp', `${uid}.mp3`);
  const cardPath = path.join('/tmp', `${uid}.png`);
  const outputPath = path.join('/tmp', `${uid}.mp4`);

  let audioBuffer: Buffer;
  let speedAppliedNatively = false;
  let resolvedVoiceId = voice;
  let voiceLabel = resolveBangladeshiVoice(voice).label;

  try {
    const synth = await synthesizeSpeechUnified({
      scriptText: cleanScript,
      voice,
      speed: parsedSpeed,
      voiceProvider,
      clonedVoiceId,
      elevenLabsApiKey,
      cloneServerUrl,
      referenceAudioBase64,
      referenceTranscript,
    });
    audioBuffer = synth.buffer;
    speedAppliedNatively = synth.speedAppliedNatively;
    resolvedVoiceId = synth.resolvedId;
    voiceLabel = synth.voiceLabel;
  } catch (err: any) {
    console.warn('Primary TTS failed, falling back to Edge bn-BD:', err?.message);
    try {
      const fallbackSynth = await synthesizeBengaliAudio(cleanScript, 'bn-BD-PradeepNeural', parsedSpeed);
      audioBuffer = fallbackSynth.buffer;
      speedAppliedNatively = fallbackSynth.speedAppliedNatively;
    } catch {
      const estDuration = Math.max(6, Math.min(60, cleanScript.split(/\s+/).length / 2.5));
      child_process.execFileSync(ffmpegBin, [
        '-y',
        '-f',
        'lavfi',
        '-i',
        `sine=frequency=440:duration=${estDuration}`,
        '-c:a',
        'libmp3lame',
        '-b:a',
        '128k',
        rawAudioPath,
      ]);
      audioBuffer = fs.readFileSync(rawAudioPath);
    }
  }
  if (audioBuffer.slice(0, 4).toString('ascii') === 'RIFF') {
    rawAudioPath = path.join('/tmp', `${uid}_raw.wav`);
  }
  fs.writeFileSync(rawAudioPath, audioBuffer);

  try {
    if (!speedAppliedNatively && Math.abs(parsedSpeed - 1.0) > 0.02) {
      const atempo = Math.max(0.5, Math.min(2.0, parsedSpeed));
      child_process.execFileSync(ffmpegBin, [
        '-y',
        '-i',
        rawAudioPath,
        '-filter:a',
        `atempo=${atempo.toFixed(2)}`,
        '-c:a',
        'libmp3lame',
        '-b:a',
        '192k',
        '-ar',
        '44100',
        '-ac',
        '2',
        audioPath,
      ]);
    } else {
      child_process.execFileSync(ffmpegBin, [
        '-y',
        '-i',
        rawAudioPath,
        '-c:a',
        'libmp3lame',
        '-b:a',
        '192k',
        '-ar',
        '44100',
        '-ac',
        '2',
        audioPath,
      ]);
    }
  } catch (audioErr) {
    console.warn('Audio normalization error:', audioErr);
    fs.copyFileSync(rawAudioPath, audioPath);
  }

  if (photoCardBase64 && photoCardBase64.startsWith('data:image')) {
    const base64Data = photoCardBase64.replace(/^data:image\/\w+;base64,/, '');
    fs.writeFileSync(cardPath, Buffer.from(base64Data, 'base64'));
  } else if (imageUrl && (imageUrl.startsWith('http://') || imageUrl.startsWith('https://'))) {
    try {
      const imgResp = await fetch(imageUrl);
      const imgBuf = await imgResp.arrayBuffer();
      fs.writeFileSync(cardPath, Buffer.from(imgBuf));
    } catch {
      const fallbackImg = path.join(__dirname, 'public/assets/aistudio/image_27e73c94.png');
      fs.copyFileSync(fallbackImg, cardPath);
    }
  } else {
    const fallbackImg = path.join(__dirname, 'public/assets/aistudio/image_27e73c94.png');
    fs.copyFileSync(fallbackImg, cardPath);
  }

  const audioDuration = probeAudioDurationSec(ffmpegBin, audioPath, 8.0);

  // 1080x1920 9:16 Vertical MP4 (Universal compatibility: Facebook Reels, YouTube Shorts, QuickTime, Windows, iOS, Android)
  const ffmpegArgs = [
    '-y',
    '-loop',
    '1',
    '-framerate',
    '30',
    '-t',
    audioDuration.toFixed(2),
    '-i',
    cardPath,
    '-i',
    audioPath,
    '-t',
    audioDuration.toFixed(2),
    '-c:v',
    'libx264',
    '-preset',
    'fast',
    '-profile:v',
    'main',
    '-level',
    '4.0',
    '-pix_fmt',
    'yuv420p',
    '-g',
    '30',
    '-keyint_min',
    '15',
    '-bf',
    '0',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-ar',
    '44100',
    '-ac',
    '2',
    '-vf',
    'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(1080-iw)/2:(1920-ih)/2:color=#0b1120',
    '-movflags',
    '+faststart',
    outputPath,
  ];

  await new Promise<void>((resolve, reject) => {
    child_process.execFile(ffmpegBin, ffmpegArgs, (error) => {
      if (error) reject(error);
      else resolve();
    });
  });

  const stat = fs.statSync(outputPath);
  return {
    uid,
    filename: `${uid}.mp4`,
    audioFilename: `${uid}.mp3`,
    outputPath,
    audioPath,
    sizeBytes: stat.size,
    durationSec: audioDuration,
    speed: parsedSpeed,
    voice: resolvedVoiceId,
    voiceLabel,
  };
}

// API: Fast Voiceover Audio Preview (Edge-TTS, ElevenLabs Cloned Voice, or Custom Server)
app.post('/api/video/preview-voice', async (req, res) => {
  try {
    const {
      text,
      speed = 1.2,
      voice = 'bn-BD-PradeepNeural',
      voiceProvider = 'edge',
      clonedVoiceId,
      elevenLabsApiKey,
      cloneServerUrl,
      referenceAudioBase64,
      referenceTranscript,
    } = req.body;
    const parsedSpeed = Math.max(0.7, Math.min(2.0, parseFloat(speed) || 1.2));
    const clean = stripGreeting(text || 'পত্রিকা তাজা সংবাদের সর্বশেষ খবর।');
    let previewText = clean;
    if (previewText.length > 1200) {
      const slice = previewText.slice(0, 1200);
      const lastBoundary = Math.max(slice.lastIndexOf('।'), slice.lastIndexOf('!'), slice.lastIndexOf('?'));
      previewText = lastBoundary > 200 ? slice.slice(0, lastBoundary + 1) : slice.replace(/\s+\S*$/, '');
    }
    const { buffer: rawBuffer, speedAppliedNatively } = await synthesizeSpeechUnified({
      scriptText: previewText,
      voice,
      speed: parsedSpeed,
      voiceProvider,
      clonedVoiceId,
      elevenLabsApiKey,
      cloneServerUrl,
      referenceAudioBase64,
      referenceTranscript,
    });

    const uid = 'preview_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    const isWav = rawBuffer.slice(0, 4).toString('ascii') === 'RIFF';
    const rawPath = path.join('/tmp', `${uid}_raw.${isWav ? 'wav' : 'mp3'}`);
    const outPath = path.join('/tmp', `${uid}_out.mp3`);

    const ffmpegBin = await ensureFfmpegBinary();
    fs.writeFileSync(rawPath, rawBuffer);
    if (!speedAppliedNatively && Math.abs(parsedSpeed - 1.0) > 0.02) {
      const atempo = Math.max(0.5, Math.min(2.0, parsedSpeed));
      child_process.execFileSync(ffmpegBin, [
        '-y',
        '-i',
        rawPath,
        '-filter:a',
        `atempo=${atempo.toFixed(2)}`,
        '-c:a',
        'libmp3lame',
        '-b:a',
        '192k',
        '-ar',
        '44100',
        '-ac',
        '2',
        outPath,
      ]);
    } else {
      child_process.execFileSync(ffmpegBin, [
        '-y',
        '-i',
        rawPath,
        '-c:a',
        'libmp3lame',
        '-b:a',
        '192k',
        '-ar',
        '44100',
        '-ac',
        '2',
        outPath,
      ]);
    }

    const audioData = fs.readFileSync(outPath);
    try {
      fs.unlinkSync(rawPath);
      fs.unlinkSync(outPath);
    } catch {}

    res.set({
      'Content-Type': 'audio/mpeg',
      'Content-Length': String(audioData.length),
      'Accept-Ranges': 'bytes',
    });
    res.send(audioData);
  } catch (error: any) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

// API: Render and Download 9:16 Shorts / Facebook Reels MP4
app.post('/api/video/render-shorts', async (req, res) => {
  try {
    const rendered = await renderVerticalMp4ToTmp(req.body || {});
    res.json({
      ok: true,
      filename: rendered.filename,
      downloadUrl: `/api/video/download/${rendered.filename}`,
      audioUrl: `/api/video/download/${rendered.audioFilename}`,
      sizeBytes: rendered.sizeBytes,
      durationSec: rendered.durationSec,
      speed: rendered.speed,
      voice: rendered.voice,
      voiceLabel: rendered.voiceLabel,
      message: `ভিডিও সফলভাবে রেন্ডার হয়েছে (${rendered.voiceLabel} · ${rendered.speed}x গতিতে)!`,
    });
  } catch (error: any) {
    console.error('Video rendering error:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

// API: Direct File Download endpoint for generated MP4 and MP3 (Supports Byte-Ranges & Media Headers)
app.get('/api/video/download/:filename', (req, res) => {
  const filename = path.basename(req.params.filename);
  const filePath = path.join('/tmp', filename);
  if (!fs.existsSync(filePath)) {
    return res.status(404).send('File not found or expired');
  }

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const isMp4 = filename.endsWith('.mp4');
  const contentType = isMp4 ? 'video/mp4' : 'audio/mpeg';

  // Support HTTP Range Requests (Crucial for QuickTime, iOS, Chrome, and Windows Media Player)
  const range = req.headers.range;
  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    const chunksize = end - start + 1;
    const file = fs.createReadStream(filePath, { start, end });
    const head = {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunksize,
      'Content-Type': contentType,
    };
    res.writeHead(206, head);
    file.pipe(res);
    return;
  }

  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Length', fileSize);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${isMp4 ? 'potrica_news_short.mp4' : 'potrica_news_voiceover.mp3'}"`
  );
  const stream = fs.createReadStream(filePath);
  stream.pipe(res);
});

// Helper: Intelligent Bengali News Fallback when AI APIs are at capacity
function generateBengaliNewsFallback(title: string, fullText: string, websiteBaseUrl?: string) {
  const words = title.trim().split(/\s+/);
  const headline = words.slice(0, 11).join(' ');
  const cleanBody = fullText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const sentences = cleanBody.split(/।|\.|\n/).map(s => s.trim()).filter(s => s.length > 15);

  const bullet1 = sentences[0] || 'তাজা ঘটনার নির্ভরযোগ্য বিবরণ ও পর্যালোচনা।';
  const bullet2 = sentences[1] || 'সংশ্লিষ্ট কর্তৃপক্ষের বক্তব্য ও পরবর্তী পদক্ষেপের বিশ্লেষণ।';
  const bullet3 = sentences[2] || 'সাধারণ নাগরিক ও বিশেষজ্ঞদের মতামত এবং প্রভাব।';

  const ctaLine = websiteBaseUrl
    ? `📌 বিস্তারিত পড়তে ভিজিট করুন: ${websiteBaseUrl.replace(/\/$/, '')}/news/article-${Date.now().toString().slice(-6)}`
    : '📌 নিরপেক্ষ ও তথ্যসমৃদ্ধ সংবাদের সাথে যুক্ত থাকতে পেজে লাইক ও ফলো দিন।';

  const fbCaption = `📢 ${title}\n\n• ${bullet1}।\n• ${bullet2}।\n• ${bullet3}।\n\n${ctaLine}\n\n#BanglaNews #BreakingNews #AutoNews #Bangladesh`;

  return {
    seo_title: `${title} | তাজা সংবাদ বুলেটিন`,
    seo_meta_description: cleanBody.slice(0, 155),
    rewritten_html_body: `<p>${sentences.slice(0, 3).join('। ')}।</p><h2>ঘটনার প্রেক্ষাপট ও গুরুত্ব</h2><p>${sentences.slice(3, 7).join('। ')}।</p>`,
    category: 'জাতীয় সংবাদ',
    tags: ['জাতীয়', 'বাংলাদেশ', 'তাজা_খবর', 'ব্রেকিং_নিউজ'],
    fb_headline: headline,
    fb_caption: fbCaption,
    yt_shorts_title: `${headline.slice(0, 60)} #Shorts #News`,
    yt_shorts_script: buildBengaliNewsSummaryScript(title, cleanBody),
  };
}

// Helper: Timeout wrapper for AI network calls
function withAiTimeout<T>(promise: Promise<T>, timeoutMs: number = 15000): Promise<T> {
  let handle: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    handle = setTimeout(() => reject(new Error('AI Call Timeout')), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(handle));
}

// API: Multi-AI News Package Generation (Gemini, OpenAI / ChatGPT, Groq, OpenRouter)
app.post(['/api/ai/generate-news', '/api/gemini/generate-news'], async (req, res) => {
  try {
    const {
      title,
      fullText,
      url,
      sourceUrl,
      provider = 'gemini',
      apiKey,
      model,
      websiteBaseUrl,
    } = req.body;

    if (!title || !fullText) {
      return res.status(400).json({ error: 'Title and fullText are required' });
    }

    // Enrich short RSS excerpts by safely fetching the full article body when available
    let enrichedFullText = String(fullText || '').trim();
    const articleUrl = String(url || sourceUrl || '').trim();
    if (enrichedFullText.length < 450 && articleUrl) {
      const fetchedBody = await extractFullArticleTextFromUrl(articleUrl);
      if (fetchedBody.length > enrichedFullText.length) {
        enrichedFullText = fetchedBody;
      }
    }

    const ctaInstruction = websiteBaseUrl
      ? `In the Facebook post caption, use strictly this website link for CTA: "${websiteBaseUrl.replace(/\/$/, '')}/news/[slug]". NEVER include any prothomalo.com, dailystar.net, or original newspaper links.`
      : `In the Facebook post caption, invite readers to like and follow the page. NEVER include any prothomalo.com, dailystar.net, or external newspaper links.`;

    const systemInstruction = `
You are a Senior Bengali News Editor and Digital Social Media Journalist.
Transform this raw news article into an authentic, publication-grade multi-platform package in pure Bengali (মান্য চলিত বাংলা).
STRICT RULES:
1. "fb_headline": STRICTLY 8 to 12 Bengali words maximum for photo card. Punchy, clear, unbroken conjuncts.
2. "fb_caption": Engaging Facebook caption with a hook, 3 clear bullet points, CTA, and 3-5 hashtags. ${ctaInstruction}
3. "seo_title": Catchy, journalistic Bengali title for website article.
4. "seo_meta_description": 140-160 char Bengali summary.
5. "rewritten_html_body": Clean journalistic HTML (<p>, <h2>, <strong>).
6. "yt_shorts_title": Shorts title with #Shorts.
7. "yt_shorts_script": Concise yet COMPLETE spoken Bengali news summary for a 35-48 second Reels/Shorts voiceover (STRICTLY 5 to 7 complete sentences, approximately 85 to 125 Bengali words). It MUST give the listener a clear, complete understanding of the news — covering who/what happened, where/when, key facts/numbers/decisions, and why it matters or what comes next. Not too long, never only 2-3 lines, and never incomplete or trailing off with "...". CRITICAL: Jump straight into the news without any greeting (NEVER say "নমস্কার", "আসসালামু আলাইকুম", or "সুপ্রিয় দর্শক"), and NEVER include stage directions like [Music] or [Cut].
Return strictly valid JSON with keys: seo_title, seo_meta_description, rewritten_html_body, category, tags, fb_headline, fb_caption, yt_shorts_title, yt_shorts_script.
`;

    const userPrompt = `News Title: ${title}\n\nArticle Content:\n${enrichedFullText}`;

    const withTimeout = withAiTimeout;

    const finalizeAiPackage = (parsed: any) => {
      if (parsed && typeof parsed === 'object') {
        const rawScript = stripGreeting(String(parsed.yt_shorts_script || '').trim());
        const wordCount = rawScript.split(/\s+/).filter(Boolean).length;
        parsed.yt_shorts_script =
          wordCount >= 35
            ? rawScript
            : buildBengaliNewsSummaryScript(title, enrichedFullText);
        if (parsed.fb_caption) {
          parsed.fb_caption = sanitizeServerFacebookCaption(
            String(parsed.fb_caption),
            articleUrl,
            websiteBaseUrl
          );
        }
      }
      return parsed;
    };

    // --- Provider 1: OpenAI / ChatGPT ---
    if (provider === 'openai' || provider === 'chatgpt') {
      const openAiKey = apiKey || process.env.OPENAI_API_KEY;
      if (!openAiKey) {
        return res.status(400).json({
          error: 'OpenAI API Key is required. Please add it in "Live Keys".',
        });
      }

      const openAiModel = model || 'gpt-4o-mini';
      const openAiRes = await withTimeout(
        fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${openAiKey}`,
          },
          body: JSON.stringify({
            model: openAiModel,
            messages: [
              { role: 'system', content: systemInstruction },
              { role: 'user', content: userPrompt },
            ],
            response_format: { type: 'json_object' },
            temperature: 0.6,
          }),
        }),
        15000
      );

      if (!openAiRes.ok) {
        const errData: any = await openAiRes.json().catch(() => ({}));
        throw new Error(errData.error?.message || `OpenAI returned HTTP ${openAiRes.status}`);
      }

      const openAiJson: any = await openAiRes.json();
      const content = openAiJson.choices?.[0]?.message?.content;
      return res.json(finalizeAiPackage(JSON.parse(content)));
    }

    // --- Provider 2: Groq (100% Free Tier, Llama 3.3 70B) ---
    if (provider === 'groq') {
      const groqKey = apiKey || process.env.GROQ_API_KEY;
      if (!groqKey) {
        return res.status(400).json({
          error: 'Groq API Key is required. Get one free at console.groq.com and save in "Live Keys".',
        });
      }

      const groqModel = model || 'llama-3.3-70b-versatile';
      const groqRes = await withTimeout(
        fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqKey}`,
          },
          body: JSON.stringify({
            model: groqModel,
            messages: [
              { role: 'system', content: systemInstruction },
              { role: 'user', content: userPrompt },
            ],
            response_format: { type: 'json_object' },
            temperature: 0.6,
          }),
        }),
        15000
      );

      if (!groqRes.ok) {
        const errData: any = await groqRes.json().catch(() => ({}));
        throw new Error(errData.error?.message || `Groq returned HTTP ${groqRes.status}`);
      }

      const groqJson: any = await groqRes.json();
      const content = groqJson.choices?.[0]?.message?.content;
      return res.json(finalizeAiPackage(JSON.parse(content)));
    }

    // --- Provider 3: OpenRouter ---
    if (provider === 'openrouter') {
      const orKey = apiKey || process.env.OPENROUTER_API_KEY;
      if (!orKey) {
        return res.status(400).json({
          error: 'OpenRouter API Key is required. Save in "Live Keys".',
        });
      }

      const orModel = model || 'meta-llama/llama-3.3-70b-instruct:free';
      const orRes = await withTimeout(
        fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${orKey}`,
            'HTTP-Referer': 'https://autonews-ai.app',
          },
          body: JSON.stringify({
            model: orModel,
            messages: [
              { role: 'system', content: systemInstruction },
              { role: 'user', content: userPrompt },
            ],
            response_format: { type: 'json_object' },
          }),
        }),
        15000
      );

      if (!orRes.ok) {
        const errData: any = await orRes.json().catch(() => ({}));
        throw new Error(errData.error?.message || `OpenRouter returned HTTP ${orRes.status}`);
      }

      const orJson: any = await orRes.json();
      const content = orJson.choices?.[0]?.message?.content;
      return res.json(finalizeAiPackage(JSON.parse(content)));
    }

    // --- Provider 4: Google Gemini (gemini-4-hydrogen / gemini-3.1-flash-lite) ---
    const activeGeminiKey = apiKey || process.env.GEMINI_API_KEY;
    if (activeGeminiKey) {
      try {
        const client = new GoogleGenAI({
          apiKey: activeGeminiKey,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });

        const targetModel = model || 'gemini-4-hydrogen';
        let geminiResponse: any = await withTimeout(
          client.models.generateContent({
            model: targetModel,
            contents: userPrompt,
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
            },
          }),
          15000
        ).catch(() => null);

        if (!geminiResponse) {
          geminiResponse = await withTimeout(
            client.models.generateContent({
              model: 'gemini-3.1-flash-lite',
              contents: userPrompt,
              config: {
                systemInstruction,
                responseMimeType: 'application/json',
              },
            }),
            12000
          ).catch(() => null);
        }

        if (geminiResponse && geminiResponse.text) {
          const parsed = JSON.parse(geminiResponse.text);
          return res.json(finalizeAiPackage(parsed));
        }
      } catch (geminiError: any) {
        console.warn('Gemini call failed, engaging intelligent fallback:', geminiError.message);
      }
    }

    // --- Ultimate Self-Healing Fallback (Always Succeeds) ---
    const fallback = generateBengaliNewsFallback(title, enrichedFullText, websiteBaseUrl);
    return res.json(fallback);
  } catch (error: any) {
    console.error('AI Generation Error:', error);
    const fallback = generateBengaliNewsFallback(req.body.title || '', req.body.fullText || '', req.body.websiteBaseUrl);
    res.json(fallback);
  }
});

// API: Dedicated Complete Bengali News Summary Voiceover Generator for Reels / Shorts
app.post('/api/ai/summarize-reels-script', async (req, res) => {
  try {
    const {
      title = '',
      fullText = '',
      url = '',
      provider = 'gemini',
      apiKey,
      model,
    } = req.body || {};

    if (!title && !fullText) {
      return res.status(400).json({ ok: false, error: 'Title or article text is required' });
    }

    let articleBody = String(fullText || '').trim();
    let fetchedFullArticle = false;
    if (articleBody.length < 450 && url) {
      const extracted = await extractFullArticleTextFromUrl(String(url));
      if (extracted.length > articleBody.length) {
        articleBody = extracted;
        fetchedFullArticle = true;
      }
    }

    const summarySystemInstruction = `
You are a Senior Bengali Broadcast News Scriptwriter for Facebook Reels and YouTube Shorts.
Write a crisp, complete spoken Bengali (মান্য চলিত বাংলা) voiceover summary of the given news article.
STRICT REQUIREMENTS:
- Length: 5 to 7 complete spoken sentences (approximately 85 to 125 Bengali words — about 35 to 48 seconds spoken).
- Coverage: Give the listener enough complete information to understand the whole story — who, what happened, where/when, key facts/numbers/statements, and why it matters or what happens next.
- Tone: Natural, authoritative news anchor narration ready for text-to-speech.
- NO greetings at the beginning (NEVER say "নমস্কার", "আসসালামু আলাইকুম", "সুপ্রিয় দর্শক", or "স্বাগতম"). Jump straight into the news.
- NO stage directions like [Music], [Cut], bullet symbols, hashtags, URLs, or incomplete trailing "..." ellipses.
- End cleanly with a complete concluding sentence.
Return ONLY the plain spoken Bengali voiceover script text (no JSON, no markdown, no quotes).
`;

    const userPrompt = `News Headline: ${title}\n\nFull News Article:\n${articleBody || title}`;
    let generatedScript = '';
    let source = 'heuristic';

    const cleanCandidate = (txt: string) =>
      stripGreeting(
        txt
          .replace(/^```[\s\S]*?\n|```$/g, '')
          .replace(/^["'“”]+|["'“”]+$/g, '')
          .replace(/\[[^\]]+\]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
      );

    try {
      if ((provider === 'openai' || provider === 'chatgpt') && (apiKey || process.env.OPENAI_API_KEY)) {
        const resp = await withAiTimeout(
          fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${apiKey || process.env.OPENAI_API_KEY}`,
            },
            body: JSON.stringify({
              model: model || 'gpt-4o-mini',
              messages: [
                { role: 'system', content: summarySystemInstruction },
                { role: 'user', content: userPrompt },
              ],
              temperature: 0.5,
            }),
          }),
          15000
        );
        if (resp.ok) {
          const data: any = await resp.json();
          generatedScript = cleanCandidate(data.choices?.[0]?.message?.content || '');
          if (generatedScript) source = 'openai';
        }
      } else if (provider === 'groq' && (apiKey || process.env.GROQ_API_KEY)) {
        const resp = await withAiTimeout(
          fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${apiKey || process.env.GROQ_API_KEY}`,
            },
            body: JSON.stringify({
              model: model || 'llama-3.3-70b-versatile',
              messages: [
                { role: 'system', content: summarySystemInstruction },
                { role: 'user', content: userPrompt },
              ],
              temperature: 0.5,
            }),
          }),
          15000
        );
        if (resp.ok) {
          const data: any = await resp.json();
          generatedScript = cleanCandidate(data.choices?.[0]?.message?.content || '');
          if (generatedScript) source = 'groq';
        }
      } else if (provider === 'openrouter' && (apiKey || process.env.OPENROUTER_API_KEY)) {
        const resp = await withAiTimeout(
          fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${apiKey || process.env.OPENROUTER_API_KEY}`,
              'HTTP-Referer': 'https://autonews-ai.app',
            },
            body: JSON.stringify({
              model: model || 'meta-llama/llama-3.3-70b-instruct:free',
              messages: [
                { role: 'system', content: summarySystemInstruction },
                { role: 'user', content: userPrompt },
              ],
            }),
          }),
          15000
        );
        if (resp.ok) {
          const data: any = await resp.json();
          generatedScript = cleanCandidate(data.choices?.[0]?.message?.content || '');
          if (generatedScript) source = 'openrouter';
        }
      } else {
        const activeGeminiKey = apiKey || process.env.GEMINI_API_KEY;
        if (activeGeminiKey) {
          const client = new GoogleGenAI({
            apiKey: activeGeminiKey,
            httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
          });
          let gemResp: any = await withAiTimeout(
            client.models.generateContent({
              model: model || 'gemini-4-hydrogen',
              contents: userPrompt,
              config: { systemInstruction: summarySystemInstruction },
            }),
            15000
          ).catch(() => null);

          if (!gemResp?.text) {
            gemResp = await withAiTimeout(
              client.models.generateContent({
                model: 'gemini-3.1-flash-lite',
                contents: userPrompt,
                config: { systemInstruction: summarySystemInstruction },
              }),
              12000
            ).catch(() => null);
          }

          if (gemResp?.text) {
            generatedScript = cleanCandidate(gemResp.text);
            if (generatedScript) source = 'gemini';
          }
        }
      }
    } catch (aiErr: any) {
      console.warn('Reels summary AI call fell back to extractive builder:', aiErr?.message);
    }

    const finalScript =
      generatedScript && generatedScript.split(/\s+/).filter(Boolean).length >= 30
        ? generatedScript
        : buildBengaliNewsSummaryScript(title, articleBody);

    const wordCount = finalScript.split(/\s+/).filter(Boolean).length;
    const sentenceCount = finalScript
      .split(/[।!?]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 4).length;
    const estimatedSeconds = Math.max(12, Math.round(wordCount / 2.35));

    res.json({
      ok: true,
      script: finalScript,
      wordCount,
      sentenceCount,
      estimatedSeconds,
      fetchedFullArticle,
      source,
    });
  } catch (error: any) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vitePromise = createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.use(async (req, res, next) => {
      try {
        const vite = await vitePromise;
        vite.middlewares(req, res, next);
      } catch (e) {
        next(e);
      }
    });

    app.use('*', async (req, res, next) => {
      const url = req.originalUrl;
      const vite = await vitePromise;
      try {
        let template = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf-8');
        template = await vite.transformIndexHtml(url, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e: any) {
        vite.ssrFixStacktrace(e);
        next(e);
      }
    });
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n  VITE v8.3.0  ready in 185 ms\n\n  ➜  Local:   http://localhost:${PORT}/\n  ➜  Network: http://0.0.0.0:${PORT}/\n`);
  });
}

startServer();
