import React, { useState } from 'react';
import {
  Key,
  Globe,
  ExternalLink,
  Check,
  Info,
  Sparkles,
  X,
  Cpu,
  Share2,
  Video,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';

export interface AppCredentials {
  fbPageId: string;
  fbAccessToken: string;
  websiteUrl: string;
  websiteSecret: string;
  websiteBaseUrl: string;
  aiProvider: 'gemini' | 'openai' | 'groq' | 'openrouter';
  aiApiKey: string;
  aiModel: string;
  // YouTube Data API v3 Configuration
  ytClientId?: string;
  ytClientSecret?: string;
  ytRefreshToken?: string;
  ytPrivacyStatus?: 'public' | 'unlisted' | 'private';
  // Voice Cloning (ElevenLabs Instant Clone / Custom XTTS-v2 or Fish-Speech Server)
  elevenLabsApiKey?: string;
  voiceCloneServerUrl?: string;
}

interface CredentialsModalProps {
  isOpen: boolean;
  onClose: () => void;
  credentials: AppCredentials;
  onSave: (creds: AppCredentials) => void;
}

export const CredentialsModal: React.FC<CredentialsModalProps> = ({
  isOpen,
  onClose,
  credentials,
  onSave,
}) => {
  const [fbPageId, setFbPageId] = useState(credentials.fbPageId);
  const [fbAccessToken, setFbAccessToken] = useState(credentials.fbAccessToken);
  const [websiteUrl, setWebsiteUrl] = useState(credentials.websiteUrl);
  const [websiteSecret, setWebsiteSecret] = useState(credentials.websiteSecret);
  const [websiteBaseUrl, setWebsiteBaseUrl] = useState(credentials.websiteBaseUrl || '');
  const [aiProvider, setAiProvider] = useState<'gemini' | 'openai' | 'groq' | 'openrouter'>(
    credentials.aiProvider || 'gemini'
  );
  const [aiApiKey, setAiApiKey] = useState(credentials.aiApiKey || '');
  const [aiModel, setAiModel] = useState(credentials.aiModel || '');

  // YouTube OAuth state
  const [ytClientId, setYtClientId] = useState(credentials.ytClientId || '');
  const [ytClientSecret, setYtClientSecret] = useState(credentials.ytClientSecret || '');
  const [ytRefreshToken, setYtRefreshToken] = useState(credentials.ytRefreshToken || '');
  const [ytPrivacyStatus, setYtPrivacyStatus] = useState<'public' | 'unlisted' | 'private'>(
    credentials.ytPrivacyStatus || 'public'
  );
  const [elevenLabsApiKey, setElevenLabsApiKey] = useState(credentials.elevenLabsApiKey || '');
  const [voiceCloneServerUrl, setVoiceCloneServerUrl] = useState(credentials.voiceCloneServerUrl || '');
  const [showYtGuide, setShowYtGuide] = useState(false);
  const [ytTesting, setYtTesting] = useState(false);
  const [ytTestResult, setYtTestResult] = useState<{
    ok: boolean;
    message?: string;
    channel?: {
      title: string;
      customUrl: string;
      subscriberCount: string;
      videoCount: string;
      avatar?: string;
    };
    error?: string;
    help?: string;
  } | null>(null);

  const [showTokenGuide, setShowTokenGuide] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  if (!isOpen) return null;

  // Test YouTube connection via backend endpoint
  const handleTestYouTube = async () => {
    if (!ytClientId || !ytClientSecret || !ytRefreshToken) {
      setYtTestResult({
        ok: false,
        error: 'YouTube Client ID, Client Secret এবং Refresh Token পূরণ করুন।',
      });
      return;
    }

    setYtTesting(true);
    setYtTestResult(null);

    try {
      const res = await fetch('/api/youtube/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: ytClientId.trim(),
          clientSecret: ytClientSecret.trim(),
          refreshToken: ytRefreshToken.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setYtTestResult({
          ok: true,
          message: data.message,
          channel: data.channel,
        });
      } else {
        setYtTestResult({
          ok: false,
          error: data.error || 'Connection Failed',
          help: data.help,
        });
      }
    } catch (e: any) {
      setYtTestResult({
        ok: false,
        error: e.message || 'Network error connecting to YouTube API',
      });
    } finally {
      setYtTesting(false);
    }
  };

  const handleSave = () => {
    onSave({
      fbPageId: fbPageId.trim(),
      fbAccessToken: fbAccessToken.trim(),
      websiteUrl: websiteUrl.trim(),
      websiteSecret: websiteSecret.trim(),
      websiteBaseUrl: websiteBaseUrl.trim(),
      aiProvider,
      aiApiKey: aiApiKey.trim(),
      aiModel: aiModel.trim(),
      ytClientId: ytClientId.trim(),
      ytClientSecret: ytClientSecret.trim(),
      ytRefreshToken: ytRefreshToken.trim(),
      ytPrivacyStatus,
      elevenLabsApiKey: elevenLabsApiKey.trim(),
      voiceCloneServerUrl: voiceCloneServerUrl.trim(),
    });
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl space-y-6 max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-600/10 dark:bg-red-500/20 text-red-600 dark:text-red-400 flex items-center justify-center">
              <Key className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Live Publishing & Channel Connections
              </h2>
              <p className="text-xs text-slate-500">
                Connect your AI API token, Facebook Page, YouTube Channel, and Website
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Section 1: AI Provider Selection & Token Upload */}
        <div className="border border-purple-500/30 bg-purple-50/20 dark:bg-purple-950/10 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-purple-600 dark:text-purple-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                1. AI Engine & API Token
              </h3>
            </div>
            <span className="text-[11px] text-purple-600 dark:text-purple-400 font-medium">
              Free & Custom Model Keys
            </span>
          </div>

          {/* Provider Tabs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { id: 'gemini', label: 'Google Gemini', badge: 'Recommended' },
              { id: 'openai', label: 'ChatGPT (OpenAI)', badge: 'GPT-4o-mini' },
              { id: 'groq', label: 'Groq (100% Free)', badge: 'Ultra Fast' },
              { id: 'openrouter', label: 'OpenRouter', badge: 'Multi-Model' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setAiProvider(p.id as any);
                  if (p.id === 'gemini') setAiModel('gemini-3.8-flash');
                  if (p.id === 'openai') setAiModel('gpt-4o-mini');
                  if (p.id === 'groq') setAiModel('llama-3.3-70b-versatile');
                  if (p.id === 'openrouter') setAiModel('google/gemini-2.0-flash-exp:free');
                }}
                className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                  aiProvider === p.id
                    ? 'border-purple-500 bg-purple-500/10 text-purple-700 dark:text-purple-300 font-semibold'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                }`}
              >
                <div className="text-xs">{p.label}</div>
                <div className="text-[10px] text-slate-400 mt-0.5">{p.badge}</div>
              </button>
            ))}
          </div>

          {/* Key and Model Inputs */}
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {aiProvider.toUpperCase()} API Key / Token
                </label>
                {aiProvider === 'gemini' && (
                  <a
                    href="https://aistudio.google.com/app/apikey"
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-0.5"
                  >
                    <span>Get Free Gemini Key</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {aiProvider === 'groq' && (
                  <a
                    href="https://console.groq.com/keys"
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-0.5"
                  >
                    <span>Get Free Groq Key</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              <input
                type="password"
                value={aiApiKey}
                onChange={(e) => setAiApiKey(e.target.value)}
                placeholder={
                  aiProvider === 'gemini'
                    ? 'AIzaSy... (leave blank to use server key)'
                    : aiProvider === 'groq'
                    ? 'gsk_...'
                    : 'sk-proj-...'
                }
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Your key remains securely in your browser's private session.
              </p>
            </div>
          </div>
        </div>

        {/* Section 2: Facebook Page Credentials */}
        <div className="border border-blue-500/30 bg-blue-50/20 dark:bg-blue-950/10 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Share2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                2. Facebook Page Timeline (Potrica Photo Card)
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowTokenGuide((prev) => !prev)}
              className="text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 font-medium cursor-pointer"
            >
              <span>Token Instructions</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>

          {showTokenGuide && (
            <div className="bg-white dark:bg-slate-950 p-3.5 rounded-lg text-xs space-y-2 border border-blue-200 dark:border-blue-900/60 text-slate-600 dark:text-slate-300">
              <p className="font-semibold text-slate-800 dark:text-slate-200">
                How to get your free Page Access Token:
              </p>
              <ol className="list-decimal pl-4 space-y-1">
                <li>Visit <a href="https://developers.facebook.com/tools/explorer/" target="_blank" rel="noreferrer" className="text-blue-500 underline font-medium">Meta Graph API Explorer</a>.</li>
                <li>In <strong>User or Page</strong>, select your target Potrica Facebook Page.</li>
                <li>Under <strong>Permissions</strong>, add <code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded text-red-500">pages_manage_posts</code> and <code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded text-red-500">pages_read_engagement</code>.</li>
                <li>Click <strong>Generate Access Token</strong> and paste it below.</li>
              </ol>
            </div>
          )}

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Facebook Page ID (Potrica)
              </label>
              <input
                type="text"
                value={fbPageId}
                onChange={(e) => setFbPageId(e.target.value)}
                placeholder="e.g. 104829104812345 (find in Potrica Facebook Page > About)"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Facebook Page Access Token
              </label>
              <input
                type="password"
                value={fbAccessToken}
                onChange={(e) => setFbAccessToken(e.target.value)}
                placeholder="EAA..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        {/* Section 3: YouTube Data API v3 Configuration */}
        <div className="border border-red-500/30 bg-red-50/20 dark:bg-red-950/10 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Video className="w-4 h-4 text-red-600 dark:text-red-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                3. YouTube Shorts Channel Connection (100% Free OAuth)
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowYtGuide((prev) => !prev)}
              className="text-xs text-red-600 dark:text-red-400 hover:underline flex items-center gap-1 font-medium cursor-pointer"
            >
              <span>{showYtGuide ? 'Hide Guide' : 'How to Connect'}</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>

          {showYtGuide && (
            <div className="bg-white dark:bg-slate-950 p-4 rounded-lg text-xs space-y-2.5 border border-red-200 dark:border-red-900/60 text-slate-600 dark:text-slate-300">
              <p className="font-bold text-slate-900 dark:text-slate-100">
                YouTube OAuth Refresh Token সেটআপ (৩ মিনিট):
              </p>
              <ol className="list-decimal pl-4 space-y-1.5 leading-relaxed">
                <li>
                  <strong>Google Cloud Console:</strong> <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noreferrer" className="text-red-500 underline font-medium">console.cloud.google.com</a> এ গিয়ে <strong>YouTube Data API v3</strong> সক্রিয় করুন।
                </li>
                <li>
                  <strong>OAuth 2.0 Client:</strong> Credentials &gt; Create Credentials &gt; OAuth client ID (Web application নির্বাচন করুন) তৈরি করে Client ID ও Secret কপি করুন। Authorized Redirect URI তে <code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded text-red-500">https://developers.google.com/oauthplayground</code> দিন।
                </li>
                <li>
                  <strong>OAuth Playground:</strong> <a href="https://developers.google.com/oauthplayground" target="_blank" rel="noreferrer" className="text-red-500 underline font-medium">OAuth Playground</a> খুলুন, ডানদিকের ⚙️ সেটিংসে আপনার Client ID ও Secret পেস্ট করুন। বামে <strong>YouTube Data API v3 &gt; https://www.googleapis.com/auth/youtube.upload</strong> নির্বাচন করে Authorize দিন এবং <strong>Refresh Token</strong> কপি করুন।
                </li>
              </ol>
            </div>
          )}

          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  OAuth Client ID
                </label>
                <input
                  type="text"
                  value={ytClientId}
                  onChange={(e) => setYtClientId(e.target.value)}
                  placeholder="...apps.googleusercontent.com"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  OAuth Client Secret
                </label>
                <input
                  type="password"
                  value={ytClientSecret}
                  onChange={(e) => setYtClientSecret(e.target.value)}
                  placeholder="GOCSPX-..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Permanent Refresh Token (Auto-Uploads 24/7)
              </label>
              <input
                type="password"
                value={ytRefreshToken}
                onChange={(e) => setYtRefreshToken(e.target.value)}
                placeholder="1//04..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">ভিডিও ভিজিবিলিটি:</span>
                <select
                  value={ytPrivacyStatus}
                  onChange={(e) => setYtPrivacyStatus(e.target.value as any)}
                  className="px-2 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none"
                >
                  <option value="public">Public (সরাসরি লাইভ)</option>
                  <option value="unlisted">Unlisted (লিংক যাদের আছে)</option>
                  <option value="private">Private (শুধুমাত্র টেস্ট)</option>
                </select>
              </div>

              <button
                type="button"
                onClick={handleTestYouTube}
                disabled={ytTesting}
                className="flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer shrink-0"
              >
                {ytTesting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>কানেকশন পরীক্ষা হচ্ছে...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Test YouTube Connection</span>
                  </>
                )}
              </button>
            </div>

            {/* Test Connection Result Feedback */}
            {ytTestResult && (
              <div
                className={`p-3 rounded-lg border text-xs space-y-1 ${
                  ytTestResult.ok
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                    : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                }`}
              >
                {ytTestResult.ok && ytTestResult.channel ? (
                  <div className="flex items-center gap-3">
                    {ytTestResult.channel.avatar && (
                      <img
                        src={ytTestResult.channel.avatar}
                        alt="Channel Avatar"
                        className="w-10 h-10 rounded-full border border-emerald-400 object-cover shrink-0"
                      />
                    )}
                    <div>
                      <div className="font-bold flex items-center gap-1.5">
                        <span>{ytTestResult.channel.title}</span>
                        <span className="text-[10px] bg-emerald-200 dark:bg-emerald-900 px-1.5 py-0.2 rounded font-mono">
                          Connected
                        </span>
                      </div>
                      <div className="text-[11px] opacity-90 font-mono">
                        {ytTestResult.channel.customUrl} · {ytTestResult.channel.subscriberCount} Subscribers · {ytTestResult.channel.videoCount} Videos
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold">{ytTestResult.error}</span>
                      {ytTestResult.help && (
                        <p className="text-[11px] opacity-80 mt-0.5">{ytTestResult.help}</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Section 4: Custom Website Webhook Credentials */}
        <div className="border border-emerald-500/30 bg-emerald-50/20 dark:bg-emerald-950/10 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              4. Website Webhook & Public Link Masking
            </h3>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Website Public Domain (Used in Facebook & YouTube Post Captions)
              </label>
              <input
                type="url"
                value={websiteBaseUrl}
                onChange={(e) => setWebsiteBaseUrl(e.target.value)}
                placeholder="e.g. https://my-news-site.vercel.app or https://potrica.com"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <p className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-1">
                🛡️ <strong>Zero Source Leak</strong>: Prothom Alo links are never uploaded. Posts link directly to your Potrica domain.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Backend Webhook Endpoint (POST for Vercel / Render + Neon DB)
              </label>
              <input
                type="url"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="e.g. https://my-news-site.vercel.app/api/news"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Bearer Secret Token (Optional)
              </label>
              <input
                type="password"
                value={websiteSecret}
                onChange={(e) => setWebsiteSecret(e.target.value)}
                placeholder="e.g. my-secure-token-123"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>
        </div>

        {/* Section 5: Real Voice Cloning API (ElevenLabs / Custom XTTS-v2 or Fish-Speech) */}
        <div className="border border-indigo-500/30 bg-indigo-50/20 dark:bg-indigo-950/10 rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                5. Real Voice Cloning Engine (Demo Audio Adaptation)
              </h3>
            </div>
            <span className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
              Optional (Reels &amp; Shorts)
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                ElevenLabs API Key (Instant Voice Clone)
              </label>
              <input
                type="password"
                value={elevenLabsApiKey}
                onChange={(e) => setElevenLabsApiKey(e.target.value)}
                placeholder="sk_..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Free GPU Clone URL (Colab / HF Space / RunPod)
              </label>
              <input
                type="url"
                value={voiceCloneServerUrl}
                onChange={(e) => setVoiceCloneServerUrl(e.target.value)}
                placeholder="https://xxx.trycloudflare.com/tts বা https://user-space.hf.space"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>
          <p className="text-[11px] text-slate-500">
            Microsoft Edge-TTS (<code className="font-mono">bn-BD</code>) সবসময় ফ্রি চালু থাকবে। এছাড়া ১-ক্লিক Google Colab নোটবুক, HuggingFace Space বা ElevenLabs ব্যবহার করতে Reels &amp; Shorts স্টুডিওর Voice Cloning প্যানেল খুলুন।
          </p>
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
          <p className="text-[11px] text-slate-500">
            Stored securely in your browser's private localStorage.
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors shadow-sm cursor-pointer"
            >
              {savedSuccess ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Saved!</span>
                </>
              ) : (
                <>
                  <Key className="w-3.5 h-3.5" />
                  <span>Save All Settings</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
