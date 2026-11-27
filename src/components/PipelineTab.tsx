import React, { useState } from 'react';
import {
  Rss,
  Sparkles,
  Image as ImageIcon,
  Video,
  Share2,
  CheckCircle2,
  ArrowRight,
  Database,
  ExternalLink,
  RefreshCw,
  FileCode2,
  Copy,
  Check,
  Globe,
  Key,
  AlertCircle,
  Send,
  Youtube,
  Download,
  Film,
} from 'lucide-react';
import { SAMPLE_ARTICLES, SampleArticle } from '../data/sampleArticles';
import { AppCredentials } from './CredentialsModal';
import {
  PhotoFrameStyle,
  PHOTO_FRAME_OPTIONS,
  renderPhotoCardBase64,
} from '../utils/photoCardRenderer';
import {
  NewsPageProfile,
  DEFAULT_LOGO_URL,
  buildRenderOptionsFromPage,
} from '../types/newsPage';
import { buildCleanFacebookCaption } from '../utils/captionSanitizer';

interface PipelineTabProps {
  selectedArticle: SampleArticle;
  setSelectedArticle: (article: SampleArticle) => void;
  isProcessing: boolean;
  onRunPipeline: () => void;
  activeStep: number;
  logs: string[];
  setActiveTab: (tab: string) => void;
  credentials?: AppCredentials;
  onOpenCredentials?: () => void;
  selectedFrame?: PhotoFrameStyle;
  onSelectFrame?: (frame: PhotoFrameStyle) => void;
  activePage: NewsPageProfile;
  pages?: NewsPageProfile[];
  onSelectPage?: (pageId: string) => void;
  onOpenPageManager?: (options?: { createNew?: boolean; editPageId?: string }) => void;
}

export const PipelineTab: React.FC<PipelineTabProps> = ({
  selectedArticle,
  setSelectedArticle,
  isProcessing,
  onRunPipeline,
  activeStep,
  logs,
  setActiveTab,
  credentials,
  onOpenCredentials,
  selectedFrame = 'potrica_header',
  onSelectFrame,
  activePage,
  pages = [],
  onSelectPage,
  onOpenPageManager,
}) => {
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [rssInput, setRssInput] = useState('');
  const [activeTabDetail, setActiveTabDetail] = useState<'article' | 'social' | 'video' | 'logs'>('article');
  const [articlesList, setArticlesList] = useState<SampleArticle[]>(SAMPLE_ARTICLES);
  const [isFetchingFeed, setIsFetchingFeed] = useState(false);
  const [livePublishResult, setLivePublishResult] = useState<{
    target: 'facebook' | 'facebook_reel' | 'website' | 'youtube';
    loading: boolean;
    ok?: boolean;
    message?: string;
    url?: string;
    error?: string;
  } | null>(null);

  const steps = [
    {
      num: 1,
      title: 'RSS & Ingestion',
      desc: 'Feedparser + BeautifulSoup + SQLite SHA-256 Deduplication',
      icon: Rss,
    },
    {
      num: 2,
      title: 'Gemini 2.5 Flash',
      desc: 'Structured JSON output: SEO rewrite, FB headline, Shorts script',
      icon: Sparkles,
    },
    {
      num: 3,
      title: 'Photo Card Generator',
      desc: 'Pillow Bengali typography + Kalpurush Unicode conjuncts',
      icon: ImageIcon,
    },
    {
      num: 4,
      title: 'Shorts & Edge-TTS',
      desc: 'Microsoft Edge Neural voice + FFmpeg 9:16 vertical render',
      icon: Video,
    },
    {
      num: 5,
      title: 'Distribution',
      desc: 'WordPress REST + Meta Graph API + YouTube Data API v3',
      icon: Share2,
    },
  ];

  const handleCopy = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleFetchLiveFeed = async (customUrl?: string) => {
    setIsFetchingFeed(true);
    try {
      const targetFeed = customUrl || 'https://www.prothomalo.com/feed';
      const res = await fetch(`/api/news/live-feed?feedUrl=${encodeURIComponent(targetFeed)}`);
      const data = await res.json();
      if (res.ok && data.articles && data.articles.length > 0) {
        const mapped: SampleArticle[] = data.articles.map((item: any, idx: number) => {
          const cleanBody = String(item.fullText || item.summary || '').trim();
          const summaryBullets = cleanBody
            .split(/(?<=[।!?])\s+|\n+/)
            .map((s: string) => s.trim())
            .filter((s: string) => s.length > 20)
            .slice(0, 3);
          const cleanBulletBlock =
            summaryBullets.length > 0
              ? summaryBullets.map((b: string) => `• ${b}`).join('\n')
              : item.summary || '';
          const initialScript =
            item.shortsSummaryScript ||
            `${item.title}। ${summaryBullets.join(' ') || item.summary || ''}`.trim();

          return {
            id: `live_${idx}_${Date.now()}`,
            title: item.title,
            source: item.source || 'prothomalo.com',
            category: 'লাইভ সংবাদ',
            url: item.url,
            imageUrl: item.imageUrl,
            summary: item.summary,
            fullText: cleanBody,
            generatedResult: {
              seoTitle: item.title,
              seoMetaDescription: (item.summary || '').slice(0, 150),
              rewrittenHtml: `<p>${cleanBody}</p>`,
              category: 'জাতীয়',
              tags: ['সংবাদ', 'বাংলাদেশ', 'লাইভ'],
              fbHeadline: item.title.split(' ').slice(0, 10).join(' '),
              fbCaption: `📢 ${item.title}\n\n${cleanBulletBlock}\n\n#BanglaNews #LiveNews #Bangladesh`,
              ytShortsTitle: `${item.title.slice(0, 50)} #Shorts #News`,
              ytShortsScript: initialScript,
            },
          };
        });
        setArticlesList(mapped);
        setSelectedArticle(mapped[0]);
      }
    } catch (e) {
      console.error('Failed to fetch live feed:', e);
    } finally {
      setIsFetchingFeed(false);
    }
  };

  const handlePublishLiveFacebook = async () => {
    const fbPageId = activePage.fbPageId || credentials?.fbPageId;
    const fbAccessToken = activePage.fbAccessToken || credentials?.fbAccessToken;
    const websiteBase = activePage.websiteBaseUrl || credentials?.websiteBaseUrl;

    if (!fbPageId || !fbAccessToken) {
      setLivePublishResult({
        target: 'facebook',
        loading: false,
        ok: false,
        message: 'Facebook Page ID ও Access Token প্রয়োজন',
        error: 'অনুগ্রহ করে "Live Keys" বা পেজ ম্যানেজারে আপনার ফেসবুক ক্রেডেনশিয়াল সেভ করুন।',
      });
      onOpenCredentials?.();
      return;
    }

    setLivePublishResult({ target: 'facebook', loading: true });
    try {
      // 1. Render Modified Bengali News Photo Card with Active Page branding & design
      let photoCardBase64: string | undefined;
      try {
        const activeFrame = selectedFrame || activePage.defaultFrameStyle || 'potrica_header';
        photoCardBase64 = await renderPhotoCardBase64(
          selectedArticle,
          activePage.name,
          buildRenderOptionsFromPage(activePage, { frameStyle: activeFrame })
        );
      } catch (renderErr) {
        console.warn('Canvas render error, falling back to direct image:', renderErr);
      }

      // 2. Build clean Facebook caption (NEVER leak source newspaper links — matches pipeline behavior)
      const cleanCaption = buildCleanFacebookCaption({
        baseCaption: gen?.fbCaption,
        fallbackTitle: selectedArticle.title,
        pageName: activePage.name,
        sourceUrl: selectedArticle.url,
        websiteBaseUrl: websiteBase,
        isReel: false,
      });

      const res = await fetch('/api/facebook/publish-live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pageId: fbPageId,
          pageAccessToken: fbAccessToken,
          caption: cleanCaption,
          photoCardBase64,
          imageUrl: selectedArticle.imageUrl,
          sourceUrl: selectedArticle.url,
          websiteBaseUrl: websiteBase,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setLivePublishResult({
          target: 'facebook',
          loading: false,
          ok: true,
          message: `সফলভাবে "${activePage.name}" ফেসবুক পেজে ফটো কার্ড সহ পোস্ট পাবলিশ হয়েছে!`,
          url: data.postUrl,
        });
      } else {
        setLivePublishResult({
          target: 'facebook',
          loading: false,
          ok: false,
          message: 'ফেসবুক পাবলিশ ব্যর্থ হয়েছে',
          error: data.error || 'Meta Graph API Error',
        });
      }
    } catch (err: any) {
      setLivePublishResult({
        target: 'facebook',
        loading: false,
        ok: false,
        message: 'সার্ভার সংযোগ সমস্যা',
        error: err.message,
      });
    }
  };

  const handlePublishLiveFacebookReel = async () => {
    const fbPageId = activePage.fbPageId || credentials?.fbPageId;
    const fbAccessToken = activePage.fbAccessToken || credentials?.fbAccessToken;
    const websiteBase = activePage.websiteBaseUrl || credentials?.websiteBaseUrl;

    if (!fbPageId || !fbAccessToken) {
      setLivePublishResult({
        target: 'facebook_reel',
        loading: false,
        ok: false,
        message: 'Facebook Page ID ও Access Token প্রয়োজন',
        error: 'অনুগ্রহ করে "Live Keys" বা পেজ ম্যানেজারে আপনার ফেসবুক ক্রেডেনশিয়াল সেভ করুন।',
      });
      onOpenCredentials?.();
      return;
    }

    setLivePublishResult({ target: 'facebook_reel', loading: true });
    try {
      let photoCardBase64: string | undefined;
      try {
        const activeFrame = selectedFrame || activePage.defaultFrameStyle || 'potrica_header';
        photoCardBase64 = await renderPhotoCardBase64(
          selectedArticle,
          activePage.name,
          buildRenderOptionsFromPage(activePage, { frameStyle: activeFrame })
        );
      } catch (renderErr) {
        console.warn('Canvas render error for Reel background:', renderErr);
      }

      const rawScript = gen?.ytShortsScript || selectedArticle.fullText || selectedArticle.title;
      let cleanScript = rawScript
        .replace(
          /^(নমস্কার[,\s]*শুনছেন আজকের বিশেষ সংবাদ[।!?,\s]*|নমস্কার[,\s]*শুনছেন আজকের বিশেষ খবর[।!?,\s]*|নমস্কার[।!?,\s]*|সুপ্রিয় দর্শক[।!?,\s]*|সুপ্রিয় দর্শক[।!?,\s]*)/i,
          ''
        )
        .trim();

      // Upgrade short/incomplete voiceover scripts to a complete Bengali news summary before publishing
      if (cleanScript.split(/\s+/).filter(Boolean).length < 45 || cleanScript.includes('...')) {
        try {
          const sumRes = await fetch('/api/ai/summarize-reels-script', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: selectedArticle.title,
              fullText: selectedArticle.fullText,
              url: selectedArticle.url,
              provider: credentials?.aiProvider || 'gemini',
              apiKey: credentials?.aiApiKey,
              model: credentials?.aiModel,
            }),
          });
          const sumData = await sumRes.json();
          if (sumRes.ok && sumData.ok && sumData.script) {
            cleanScript = sumData.script;
          }
        } catch {}
      }

      const description = buildCleanFacebookCaption({
        baseCaption: gen?.fbHeadline || selectedArticle.title,
        fallbackTitle: selectedArticle.title,
        pageName: activePage.name,
        sourceUrl: selectedArticle.url,
        websiteBaseUrl: websiteBase,
        isReel: true,
      });

      const res = await fetch('/api/facebook/publish-reel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pageId: fbPageId,
          pageAccessToken: fbAccessToken,
          caption: description,
          title: gen?.seoTitle || selectedArticle.title,
          scriptText: cleanScript,
          voice: 'bn-BD-PradeepNeural',
          speed: 1.2,
          photoCardBase64,
          sourceUrl: selectedArticle.url,
          websiteBaseUrl: websiteBase,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setLivePublishResult({
          target: 'facebook_reel',
          loading: false,
          ok: true,
          message: `সফলভাবে "${activePage.name}" পেজে 9:16 Facebook Reel পাবলিশ হয়েছে!`,
          url: data.reelUrl,
        });
      } else {
        setLivePublishResult({
          target: 'facebook_reel',
          loading: false,
          ok: false,
          message: 'Facebook Reel পাবলিশ ব্যর্থ হয়েছে',
          error: data.error || 'Meta Graph API Video Reels ত্রুটি',
        });
      }
    } catch (err: any) {
      setLivePublishResult({
        target: 'facebook_reel',
        loading: false,
        ok: false,
        message: 'সার্ভার সংযোগ সমস্যা',
        error: err.message,
      });
    }
  };

  const handlePublishLiveWebsite = async () => {
    if (!credentials?.websiteUrl) {
      setLivePublishResult({
        target: 'website',
        loading: false,
        ok: false,
        message: 'Website API Endpoint প্রয়োজন',
        error: 'অনুগ্রহ করে "Live Keys" বাটনে ক্লিক করে আপনার Vercel/Render ওয়েবসাইটের API URL সেট করুন।',
      });
      onOpenCredentials?.();
      return;
    }

    setLivePublishResult({ target: 'website', loading: true });
    try {
      const res = await fetch('/api/custom-webhook/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUrl: credentials.websiteUrl,
          apiSecret: credentials.websiteSecret,
          payload: {
            title: gen?.seoTitle || selectedArticle.title,
            slug: 'news-' + Date.now(),
            content: gen?.rewrittenHtml || `<p>${selectedArticle.fullText}</p>`,
            summary: gen?.seoMetaDescription || selectedArticle.summary,
            category: gen?.category || selectedArticle.category,
            tags: gen?.tags || ['সংবাদ'],
            featured_image: selectedArticle.imageUrl,
            source_url: selectedArticle.url,
            published_at: new Date().toISOString(),
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setLivePublishResult({
          target: 'website',
          loading: false,
          ok: true,
          message: `সফলভাবে আপনার ওয়েবসাইটে সেভ হয়েছে! (Status: ${data.status}, Latency: ${data.latencyMs}ms)`,
          url: credentials.websiteUrl,
        });
      } else {
        setLivePublishResult({
          target: 'website',
          loading: false,
          ok: false,
          message: 'ওয়েবসাইট পাবলিশ ব্যর্থ হয়েছে',
          error: typeof data.responseBody === 'string' ? data.responseBody : data.error || `HTTP ${data.status}`,
        });
      }
    } catch (err: any) {
      setLivePublishResult({
        target: 'website',
        loading: false,
        ok: false,
        message: 'সার্ভার সংযোগ সমস্যা',
        error: err.message,
      });
    }
  };

  const handlePublishLiveYouTube = async () => {
    if (!credentials?.ytClientId || !credentials?.ytClientSecret || !credentials?.ytRefreshToken) {
      setLivePublishResult({
        target: 'youtube',
        loading: false,
        ok: false,
        message: 'YouTube OAuth তথ্য প্রয়োজন',
        error: 'অনুগ্রহ করে "Configure Live Keys" বাটনে ক্লিক করে YouTube Client ID, Client Secret এবং Refresh Token দিন।',
      });
      onOpenCredentials?.();
      return;
    }

    setLivePublishResult({ target: 'youtube', loading: true });
    try {
      const title = (gen?.seoTitle || selectedArticle.title).substring(0, 95);
      const description = `${gen?.ytShortsScript || selectedArticle.summary}\n\n#Potrica #BanglaNews #Shorts #Bangladesh`;

      const res = await fetch('/api/youtube/publish-live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: credentials.ytClientId,
          clientSecret: credentials.ytClientSecret,
          refreshToken: credentials.ytRefreshToken,
          title,
          description,
          tags: ['Potrica', 'Bangla News', 'Shorts', 'Bangladesh'],
          privacyStatus: credentials.ytPrivacyStatus || 'public',
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setLivePublishResult({
          target: 'youtube',
          loading: false,
          ok: true,
          message: `সফলভাবে YouTube Shorts আপলোড হয়েছে! ${data.channelTitle ? `(চ্যানেল: ${data.channelTitle})` : ''}`,
          url: data.watchUrl,
        });
      } else {
        setLivePublishResult({
          target: 'youtube',
          loading: false,
          ok: false,
          message: 'YouTube পাবলিশ ব্যর্থ হয়েছে',
          error: data.error || 'YouTube Data API v3 ত্রুটি',
        });
      }
    } catch (err: any) {
      setLivePublishResult({
        target: 'youtube',
        loading: false,
        ok: false,
        message: 'সার্ভার সংযোগ সমস্যা',
        error: err.message,
      });
    }
  };

  const gen = selectedArticle.generatedResult;

  return (
    <div className="space-y-8">
      {/* Hero Overview */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-950 to-red-950 border border-slate-800 text-white p-8">
        <div className="max-w-3xl space-y-3">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-red-400">
            <span>Production Architecture</span>
            <span aria-hidden="true">·</span>
            <span>100% Free Stack ($0/Month)</span>
            <span aria-hidden="true">·</span>
            <span>Bengali News Automation</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-white text-balance">
            Automated AI News Publishing Pipeline
          </h1>
          <p className="text-sm md:text-base text-slate-300 leading-relaxed">
            Ingests real-time news from Prothom Alo and RSS feeds, generates structured journalistic content via Google Gemini 2.5 Flash, renders crisp Facebook photo cards with Unicode Bengali fonts, produces vertical 9:16 YouTube Shorts with Microsoft Edge Neural TTS, and distributes across WordPress, Facebook, and YouTube.
          </p>
        </div>

        {/* Quick KPI Strip (Natural Editorial numbers) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-8 pt-6 border-t border-slate-800/80">
          <div>
            <div className="text-xs text-slate-400 font-medium">Monthly Cost</div>
            <div className="text-xl font-bold text-emerald-400 font-mono tabular-nums">$0.00 / mo</div>
            <div className="text-[11px] text-slate-500">Free Tier APIs + Actions</div>
          </div>
          <div>
            <div className="text-xs text-slate-400 font-medium">AI Model</div>
            <div className="text-xl font-bold text-white font-mono">Gemini 2.5 Flash</div>
            <div className="text-[11px] text-slate-500">Structured JSON Schemas</div>
          </div>
          <div>
            <div className="text-xs text-slate-400 font-medium">TTS Engine</div>
            <div className="text-xl font-bold text-white">Edge Neural</div>
            <div className="text-[11px] text-slate-500">bn-BD-PradeepNeural</div>
          </div>
          <div>
            <div className="text-xs text-slate-400 font-medium">Execution Target</div>
            <div className="text-xl font-bold text-white font-mono">GitHub Actions</div>
            <div className="text-[11px] text-slate-500">Cron Every 30 Minutes</div>
          </div>
        </div>
      </div>

      {/* Interactive 5-Step Pipeline Visualizer */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Pipeline Execution Flow
          </h2>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {isProcessing ? `Running Step ${activeStep} of 5...` : 'Ready to execute'}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {steps.map((s) => {
            const Icon = s.icon;
            const isCurrent = isProcessing && activeStep === s.num;
            const isCompleted = activeStep > s.num;

            return (
              <div
                key={s.num}
                className={`relative p-4 rounded-xl border transition-all ${
                  isCurrent
                    ? 'border-red-500 bg-red-50/50 dark:bg-red-950/20 shadow-md ring-1 ring-red-500/30'
                    : isCompleted
                    ? 'border-emerald-500/40 bg-emerald-50/30 dark:bg-emerald-950/10'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold ${
                        isCurrent
                          ? 'bg-red-600 text-white animate-pulse'
                          : isCompleted
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {s.num}
                    </span>
                    <Icon className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                  </div>
                  {isCompleted && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  )}
                  {isCurrent && (
                    <div className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" />
                  )}
                </div>

                <div className="font-semibold text-sm text-slate-900 dark:text-slate-100 mb-1">
                  {s.title}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 leading-snug">
                  {s.desc}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Article Selector & Ingestion Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Article Source Selector */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Select Ingestion Target
            </h3>
            <span className="text-xs text-slate-500 font-mono">SQLite Check: OK</span>
          </div>

          {/* Quick Action: Fetch Real Live News */}
          <button
            onClick={() => handleFetchLiveFeed()}
            disabled={isFetchingFeed}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-xl transition-colors shadow-sm cursor-pointer"
          >
            {isFetchingFeed ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Fetching Live Prothom Alo News...</span>
              </>
            ) : (
              <>
                <Rss className="w-3.5 h-3.5" />
                <span>Fetch Real Live News (Prothom Alo)</span>
              </>
            )}
          </button>

          <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
            {articlesList.map((article) => {
              const isSelected = selectedArticle.id === article.id;
              return (
                <button
                  key={article.id}
                  onClick={() => setSelectedArticle(article)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'border-red-500 bg-red-50/40 dark:bg-red-950/20 shadow-sm'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                    <span className="font-semibold text-red-600 dark:text-red-400">{article.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{article.source}</span>
                  </div>
                  <div className="font-medium text-sm text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug font-bengali">
                    {article.title}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Custom Feed Input */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <Globe className="w-3.5 h-3.5" />
              <span>Custom RSS Feed Endpoint</span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="https://www.prothomalo.com/feed"
                value={rssInput}
                onChange={(e) => setRssInput(e.target.value)}
                className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-red-500"
              />
              <button
                onClick={() => {
                  if (rssInput.trim()) {
                    handleFetchLiveFeed(rssInput.trim());
                  }
                }}
                disabled={isFetchingFeed}
                className="px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Fetch
              </button>
            </div>
            <div className="text-[11px] text-slate-500">
              Pipeline automatically scrapes full body via BeautifulSoup if RSS summary is truncated.
            </div>
          </div>

          {/* Trigger Action Box */}
          <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/40 bg-red-50/40 dark:bg-red-950/20 space-y-3">
            <div className="text-xs font-semibold text-red-900 dark:text-red-300">
              Ready to Execute Pipeline
            </div>
            <p className="text-xs text-red-700 dark:text-red-400">
              Runs all 5 stages in sequence. Saves outputs into <code className="font-mono bg-red-100 dark:bg-red-900/40 px-1 py-0.5 rounded">output/</code> directory.
            </p>
            <button
              onClick={onRunPipeline}
              disabled={isProcessing}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg transition-colors shadow-sm cursor-pointer"
            >
              {isProcessing ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Processing Stage {activeStep}...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Process Selected Article with AI</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Middle & Right Column: Pipeline Output Inspector */}
        <div className="lg:col-span-2 space-y-4">
          {/* Sub-tab Navigation */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
            <button
              onClick={() => setActiveTabDetail('article')}
              className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                activeTabDetail === 'article'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              SEO Web Article
            </button>
            <button
              onClick={() => setActiveTabDetail('social')}
              className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                activeTabDetail === 'social'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Facebook Card & Caption
            </button>
            <button
              onClick={() => setActiveTabDetail('video')}
              className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                activeTabDetail === 'video'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              YouTube Shorts Script
            </button>
            <button
              onClick={() => setActiveTabDetail('logs')}
              className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                activeTabDetail === 'logs'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Execution Logs ({logs.length})
            </button>
          </div>

          {/* Sub-tab 1: SEO Web Article */}
          {activeTabDetail === 'article' && (
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>Generated by Gemini 2.5 Flash</span>
                    <span aria-hidden="true">·</span>
                    <span>Structured JSON</span>
                    <span aria-hidden="true">·</span>
                    <span>Category: {gen?.category}</span>
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100 font-bengali leading-snug">
                    {gen?.seoTitle || selectedArticle.title}
                  </h3>
                </div>
                <button
                  onClick={() => handleCopy(gen?.seoTitle || '', 'title')}
                  className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  title="Copy Title"
                >
                  {copiedField === 'title' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>

              {/* Meta Description */}
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 text-xs space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  SEO Meta Description (140-160 chars):
                </span>
                <p className="text-slate-600 dark:text-slate-300 font-bengali leading-relaxed">
                  {gen?.seoMetaDescription}
                </p>
              </div>

              {/* Tags */}
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <span className="font-medium text-slate-900 dark:text-slate-200">Tags:</span>
                {gen?.tags?.map((tag, i) => (
                  <span key={i} className="text-slate-600 dark:text-slate-300">
                    #{tag}
                    {i < (gen.tags.length - 1) && <span className="ml-2 text-slate-400">·</span>}
                  </span>
                ))}
              </div>

              {/* Rewritten HTML Body Preview */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                  <span>Rewritten Article HTML (WordPress Payload)</span>
                  <button
                    onClick={() => handleCopy(gen?.rewrittenHtml || '', 'html')}
                    className="flex items-center gap-1 text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                  >
                    {copiedField === 'html' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>Copy HTML</span>
                  </button>
                </div>
                <div
                  className="prose dark:prose-invert max-w-none text-sm text-slate-700 dark:text-slate-300 font-bengali leading-relaxed space-y-3"
                  dangerouslySetInnerHTML={{ __html: gen?.rewrittenHtml || '' }}
                />
              </div>
            </div>
          )}

          {/* Sub-tab 2: Facebook Card & Caption */}
          {activeTabDetail === 'social' && (
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-6">
              {/* Active Page & Frame Selector Toolbar */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <img
                      src={activePage.logoUrl || DEFAULT_LOGO_URL}
                      alt={activePage.name}
                      className="w-6 h-6 object-contain rounded bg-white p-0.5 border border-slate-200 dark:border-slate-700"
                    />
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {activePage.name} ফটো ফ্রেম (Active: {PHOTO_FRAME_OPTIONS.find((f) => f.id === selectedFrame)?.nameBn || 'ডিফল্ট'})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {pages.length > 1 && onSelectPage && (
                      <select
                        value={activePage.id}
                        onChange={(e) => onSelectPage(e.target.value)}
                        className="text-[11px] px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-semibold cursor-pointer"
                      >
                        {pages.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    )}
                    {onOpenPageManager && (
                      <button
                        type="button"
                        onClick={() => onOpenPageManager({ createNew: false, editPageId: activePage.id })}
                        className="text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-indigo-600 cursor-pointer underline"
                      >
                        পেজ ম্যানেজ
                      </button>
                    )}
                    <button
                      onClick={() => setActiveTab('photocard')}
                      className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span>স্টুডিওতে কাস্টমাইজ</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Frame Styles Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {PHOTO_FRAME_OPTIONS.map((f) => {
                    const isSelected = selectedFrame === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => onSelectFrame?.(f.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-all text-left flex items-center justify-between cursor-pointer ${
                          isSelected
                            ? 'bg-indigo-600 text-white shadow-sm font-semibold'
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <span className="truncate">{f.nameBn}</span>
                        {isSelected && <Check className="w-3 h-3 shrink-0 ml-1" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Photo Card Bengali Headline (Max 10-12 Words)
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-900 text-white font-bengali text-lg font-bold border border-slate-800 flex items-center gap-3">
                  <span className="w-1.5 h-8 bg-amber-400 rounded-full shrink-0" />
                  <span>{gen?.fbHeadline}</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>Word count: {gen?.fbHeadline?.split(' ').length} words</span>
                  <span aria-hidden="true">·</span>
                  <span>Unbroken conjuncts guaranteed via Potrica Unicode Engine</span>
                </div>
              </div>

              {/* Facebook Post Caption */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Facebook Post Caption (Meta Graph API)
                  </div>
                  <button
                    onClick={() => handleCopy(gen?.fbCaption || '', 'caption')}
                    className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    {copiedField === 'caption' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 whitespace-pre-wrap text-sm text-slate-800 dark:text-slate-200 font-bengali leading-relaxed">
                  {gen?.fbCaption}
                </div>
              </div>
            </div>
          )}

          {/* Sub-tab 3: YouTube Shorts Script */}
          {activeTabDetail === 'video' && (
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-slate-500">Shorts Title</div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100 font-bengali text-base">
                    {gen?.ytShortsTitle}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setActiveTab('shorts')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors cursor-pointer shadow-sm"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Short (with Sound)</span>
                  </button>
                  <button
                    onClick={() => setActiveTab('shorts')}
                    className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-red-600 flex items-center gap-1 cursor-pointer border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800"
                  >
                    <span>Simulator</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500">
                    Spoken Script (45-60 seconds for bn-BD-PradeepNeural)
                  </span>
                  <button
                    onClick={() => handleCopy(gen?.ytShortsScript || '', 'script')}
                    className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    {copiedField === 'script' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 text-sm text-slate-800 dark:text-slate-200 font-bengali leading-relaxed">
                  {gen?.ytShortsScript}
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/50 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>
                  Synthesized with Edge-TTS free neural voices. Burned into vertical 1080x1920 MP4 via FFmpeg.
                </span>
              </div>
            </div>
          )}

          {/* Sub-tab 4: Execution Logs */}
          {activeTabDetail === 'logs' && (
            <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs text-slate-300 space-y-2 overflow-x-auto max-h-[380px]">
              <div className="flex items-center justify-between text-slate-500 pb-2 border-b border-slate-800">
                <span>Pipeline Console Output</span>
                <span>Active: python3 run_pipeline.py</span>
              </div>
              {logs.map((log, index) => (
                <div key={index} className="leading-relaxed">
                  {log.includes('SUCCESS') || log.includes('Step 5') ? (
                    <span className="text-emerald-400">{log}</span>
                  ) : log.includes('Step') ? (
                    <span className="text-amber-300">{log}</span>
                  ) : (
                    <span className="text-slate-400">{log}</span>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Live Direct Publishing Toolbar */}
          <div className="p-4 sm:p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-gradient-to-r from-slate-50 via-white to-slate-50 dark:from-slate-900 dark:via-slate-950 dark:to-slate-900 space-y-3.5 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Send className="w-3.5 h-3.5 text-red-600" />
                  <span>Live Publishing from this App</span>
                </h4>
                <p className="text-[11px] text-slate-500">
                  Publish this active article directly to your real channels with 1 click
                </p>
              </div>

              <button
                type="button"
                onClick={onOpenCredentials}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <Key className="w-3 h-3 text-amber-500" />
                <span>Configure Live Keys</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <button
                type="button"
                onClick={handlePublishLiveFacebook}
                disabled={livePublishResult?.loading}
                className="flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-xl transition-colors shadow-sm cursor-pointer"
              >
                {livePublishResult?.loading && livePublishResult.target === 'facebook' ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Publishing...</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Facebook Page</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handlePublishLiveFacebookReel}
                disabled={livePublishResult?.loading}
                className="flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-xl transition-colors shadow-sm cursor-pointer"
              >
                {livePublishResult?.loading && livePublishResult.target === 'facebook_reel' ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Publishing Reel...</span>
                  </>
                ) : (
                  <>
                    <Film className="w-3.5 h-3.5" />
                    <span>Facebook Reels</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handlePublishLiveYouTube}
                disabled={livePublishResult?.loading}
                className="flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-xl transition-colors shadow-sm cursor-pointer"
              >
                {livePublishResult?.loading && livePublishResult.target === 'youtube' ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Uploading Short...</span>
                  </>
                ) : (
                  <>
                    <Youtube className="w-3.5 h-3.5" />
                    <span>YouTube Shorts</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handlePublishLiveWebsite}
                disabled={livePublishResult?.loading}
                className="flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-xl transition-colors shadow-sm cursor-pointer"
              >
                {livePublishResult?.loading && livePublishResult.target === 'website' ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Sending Webhook...</span>
                  </>
                ) : (
                  <>
                    <Globe className="w-3.5 h-3.5" />
                    <span>Website Endpoint</span>
                  </>
                )}
              </button>
            </div>

            {/* Live Publish Result Feedback */}
            {livePublishResult && !livePublishResult.loading && (
              <div
                className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                  livePublishResult.ok
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                    : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold">
                  {livePublishResult.ok ? (
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                  <span>{livePublishResult.message}</span>
                </div>
                {livePublishResult.url && (
                  <a
                    href={livePublishResult.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400 underline font-medium hover:text-blue-800"
                  >
                    <span>View Published Live Target</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                {livePublishResult.error && (
                  <p className="text-[11px] opacity-90 font-mono">
                    {livePublishResult.error}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
