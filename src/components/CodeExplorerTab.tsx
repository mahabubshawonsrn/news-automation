import React, { useState, useEffect } from 'react';
import {
  FileCode2,
  FolderTree,
  Copy,
  Check,
  Download,
  Terminal,
  ExternalLink,
  Github,
  Server,
  Layers,
  BookOpen,
  Sparkles,
  Youtube,
  Share2,
  Cpu,
} from 'lucide-react';
import JSZip from 'jszip';

export const CodeExplorerTab: React.FC = () => {
  const [files, setFiles] = useState<Record<string, string>>({});
  const [selectedFile, setSelectedFile] = useState<string>('DEPLOY_GITHUB_ACTIONS.md');
  const [copied, setCopied] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const [loading, setLoading] = useState(true);

  // Fetch all pipeline and fullstack files from the server
  useEffect(() => {
    fetch('/api/pipeline/files')
      .then((res) => res.json())
      .then((data) => {
        setFiles(data);
        setLoading(false);
        // If DEPLOY_GITHUB_ACTIONS.md is available, keep it selected; else fallback
        if (!data['DEPLOY_GITHUB_ACTIONS.md']) {
          setSelectedFile(data['pipeline/run_pipeline.py'] ? 'pipeline/run_pipeline.py' : 'run_pipeline.py');
        }
      })
      .catch((err) => {
        console.error('Failed to load project files', err);
        setLoading(false);
      });
  }, []);

  const handleCopy = () => {
    const code = files[selectedFile] || '';
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadZip = async () => {
    try {
      setIsZipping(true);
      const zip = new JSZip();

      // Pack all files maintaining folder hierarchy
      Object.entries(files).forEach(([filepath, content]) => {
        // Skip short alias if full path exists (e.g. avoid duplicate run_pipeline.py when pipeline/run_pipeline.py exists)
        if (!filepath.includes('/') && files[`pipeline/${filepath}`]) {
          return;
        }
        zip.file(filepath, content);
      });

      const blob = await zip.generateAsync({ type: 'blob' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'potrica_automated_news_pipeline_fullstack.zip';
      link.click();
    } catch (e) {
      console.error('Failed to generate zip', e);
    } finally {
      setIsZipping(false);
    }
  };

  const fileCategories = [
    {
      group: 'GitHub Actions & Automation ($0/mo)',
      badge: '24/7 Cloud',
      items: [
        { name: 'DEPLOY_GITHUB_ACTIONS.md', desc: 'Step-by-step GitHub Actions & Secrets guide' },
        { name: '.github/workflows/news_pipeline.yml', desc: 'GitHub Actions 24/7 cron workflow ($0)' },
        { name: 'pipeline/requirements.txt', alias: 'requirements.txt', desc: 'Python dependencies (feedparser, pillow, edge-tts)' },
        { name: 'pipeline/.env.example', alias: '.env.example', desc: 'Environment variables & secrets template' },
        { name: 'pipeline/README.md', alias: 'README.md', desc: 'Full architecture overview' },
      ],
    },
    {
      group: 'Core Python News Pipeline',
      badge: 'Backend Engine',
      items: [
        { name: 'pipeline/run_pipeline.py', alias: 'run_pipeline.py', desc: 'Main CLI orchestrator & cron runner' },
        { name: 'pipeline/photocard_generator.py', alias: 'photocard_generator.py', desc: 'Pillow Bengali Unicode card generator (Potrica frames)' },
        { name: 'pipeline/video_generator.py', alias: 'video_generator.py', desc: 'Edge-TTS Bengali & FFmpeg 9:16 Shorts generator' },
        { name: 'pipeline/distributor.py', alias: 'distributor.py', desc: 'Facebook Graph API, YouTube OAuth & Webhooks' },
        { name: 'pipeline/content_generator.py', alias: 'content_generator.py', desc: 'Gemini 2.5 Flash / OpenAI / Claude caller' },
        { name: 'pipeline/config.py', alias: 'config.py', desc: 'Dataclass configuration loader & brand constants' },
        { name: 'pipeline/db.py', alias: 'db.py', desc: 'SQLite URL deduplication & publication tracker' },
        { name: 'pipeline/ingestion.py', alias: 'ingestion.py', desc: 'Feedparser RSS & Prothom Alo scraper' },
        { name: 'pipeline/daily_routine.py', alias: 'daily_routine.py', desc: 'Batch daily runner script' },
        { name: 'pipeline/setup_fonts.py', alias: 'setup_fonts.py', desc: 'Kalpurush font installer & render check' },
      ],
    },
    {
      group: 'React Frontend & Canvas Engines',
      badge: 'Studio UI',
      items: [
        { name: 'src/App.tsx', desc: 'Main React shell & multi-tab navigation' },
        { name: 'src/utils/photoCardRenderer.ts', desc: 'HTML5 Canvas multi-frame photo card engine (Potrica frames)' },
        { name: 'src/components/PipelineTab.tsx', desc: 'Interactive 5-step visualizer & live dispatch toolbar' },
        { name: 'src/components/PhotoCardStudio.tsx', desc: 'Interactive canvas frame customizer' },
        { name: 'src/components/ShortsStudio.tsx', desc: 'Interactive 9:16 Shorts studio & YouTube live uploader' },
        { name: 'src/components/CredentialsModal.tsx', desc: 'Multi-AI, Facebook & YouTube token manager' },
        { name: 'src/components/DistributorTab.tsx', desc: 'Cross-channel distribution simulator' },
      ],
    },
    {
      group: 'Full-Stack Server & Build Config',
      badge: 'Full-Stack',
      items: [
        { name: 'server.ts', desc: 'Express proxy, YouTube OAuth tester & Meta Graph handler' },
        { name: 'package.json', desc: 'Node packages & build commands' },
        { name: 'vite.config.ts', desc: 'Vite build configuration' },
        { name: 'tsconfig.json', desc: 'TypeScript compiler configuration' },
        { name: 'index.html', desc: 'Single-page application HTML5 shell' },
      ],
    },
  ];

  // Resolve actual content whether user selected pipeline/file or file
  const getFileContent = (filename: string) => {
    if (files[filename]) return files[filename];
    if (filename.startsWith('pipeline/') && files[filename.replace('pipeline/', '')]) {
      return files[filename.replace('pipeline/', '')];
    }
    const withPipeline = `pipeline/${filename}`;
    if (files[withPipeline]) return files[withPipeline];
    return null;
  };

  const activeContent = getFileContent(selectedFile);

  return (
    <div className="space-y-8">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-red-600 dark:text-red-400">
            <span>Potrica Full-Stack Source Code</span>
            <span aria-hidden="true">·</span>
            <span>100% Free Stack ($0/Month)</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Complete Codebase: Frontend, Server, Python Pipeline & GitHub Actions
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Inspect every component of the system or download the entire project zip to run locally or 24/7 on GitHub Actions.
          </p>
        </div>

        <button
          onClick={handleDownloadZip}
          disabled={isZipping || loading}
          className="flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-xl transition-colors shadow-sm cursor-pointer shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{isZipping ? 'Creating ZIP...' : 'Download Full-Stack ZIP'}</span>
        </button>
      </div>

      {/* Quick Jump Bar */}
      <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold text-slate-500 text-[11px] uppercase tracking-wider pl-1">
          Quick Jump:
        </span>
        <button
          onClick={() => setSelectedFile('DEPLOY_GITHUB_ACTIONS.md')}
          className={`px-2.5 py-1 rounded-lg font-mono text-[11px] transition-colors cursor-pointer ${
            selectedFile === 'DEPLOY_GITHUB_ACTIONS.md'
              ? 'bg-red-600 text-white font-bold'
              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          🚀 DEPLOY_GITHUB_ACTIONS.md
        </button>
        <button
          onClick={() => setSelectedFile('.github/workflows/news_pipeline.yml')}
          className={`px-2.5 py-1 rounded-lg font-mono text-[11px] transition-colors cursor-pointer ${
            selectedFile === '.github/workflows/news_pipeline.yml'
              ? 'bg-red-600 text-white font-bold'
              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          ⚙️ news_pipeline.yml
        </button>
        <button
          onClick={() => setSelectedFile('pipeline/photocard_generator.py')}
          className={`px-2.5 py-1 rounded-lg font-mono text-[11px] transition-colors cursor-pointer ${
            selectedFile.includes('photocard_generator.py')
              ? 'bg-red-600 text-white font-bold'
              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          🖼️ photocard_generator.py
        </button>
        <button
          onClick={() => setSelectedFile('pipeline/distributor.py')}
          className={`px-2.5 py-1 rounded-lg font-mono text-[11px] transition-colors cursor-pointer ${
            selectedFile.includes('distributor.py')
              ? 'bg-red-600 text-white font-bold'
              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          📡 distributor.py (FB + YouTube)
        </button>
        <button
          onClick={() => setSelectedFile('src/utils/photoCardRenderer.ts')}
          className={`px-2.5 py-1 rounded-lg font-mono text-[11px] transition-colors cursor-pointer ${
            selectedFile === 'src/utils/photoCardRenderer.ts'
              ? 'bg-red-600 text-white font-bold'
              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          🎨 photoCardRenderer.ts
        </button>
        <button
          onClick={() => setSelectedFile('server.ts')}
          className={`px-2.5 py-1 rounded-lg font-mono text-[11px] transition-colors cursor-pointer ${
            selectedFile === 'server.ts'
              ? 'bg-red-600 text-white font-bold'
              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          ⚡ server.ts
        </button>
      </div>

      {/* Code Viewer Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: File Tree Navigator */}
        <div className="lg:col-span-4 space-y-4">
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-slate-100 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <FolderTree className="w-4 h-4 text-red-500" />
                <span>Project File Tree</span>
              </div>
              <span className="text-[11px] text-slate-400 font-mono">
                {Object.keys(files).length} files
              </span>
            </div>

            <div className="space-y-4 max-h-[640px] overflow-y-auto pr-1">
              {fileCategories.map((cat, i) => (
                <div key={i} className="space-y-1.5">
                  <div className="flex items-center justify-between px-2">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      {cat.group}
                    </span>
                    <span className="text-[9px] font-medium px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                      {cat.badge}
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    {cat.items.map((file) => {
                      const isSelected =
                        selectedFile === file.name ||
                        (file.alias && selectedFile === file.alias);
                      return (
                        <button
                          key={file.name}
                          onClick={() => setSelectedFile(file.name)}
                          className={`w-full text-left px-2.5 py-2 rounded-lg text-xs transition-colors flex items-center justify-between cursor-pointer ${
                            isSelected
                              ? 'bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 font-semibold'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-2 truncate">
                            <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-70" />
                            <span className="font-mono text-[11px] truncate">{file.name}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Quick Terminal Guide Box */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <Terminal className="w-4 h-4 text-emerald-500" />
              <span>Run Pipeline Locally or in VPS</span>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-950 font-mono text-[11px] text-slate-300 space-y-1 overflow-x-auto">
              <div className="text-slate-500"># 1. Install system tools</div>
              <div className="text-emerald-400">sudo apt install ffmpeg fonts-beng</div>
              <div className="text-slate-500 mt-2"># 2. Install Python packages</div>
              <div className="text-emerald-400">pip install -r pipeline/requirements.txt</div>
              <div className="text-slate-500 mt-2"># 3. Run automated pipeline</div>
              <div className="text-amber-300">python pipeline/run_pipeline.py</div>
            </div>
          </div>
        </div>

        {/* Right: Code Content Window */}
        <div className="lg:col-span-8 rounded-2xl border border-slate-800 bg-slate-950 shadow-xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 bg-slate-900/80 border-b border-slate-800 text-xs">
            <div className="flex items-center gap-2 text-slate-300 font-mono">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <span className="ml-2 font-semibold text-white">{selectedFile}</span>
            </div>

            <button
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-2.5 py-1 text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-md transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied!' : 'Copy File'}</span>
            </button>
          </div>

          <div className="p-5 overflow-x-auto max-h-[660px]">
            <pre className="font-mono text-xs text-slate-300 leading-relaxed">
              {activeContent || `# Loading content for ${selectedFile}...`}
            </pre>
          </div>
        </div>
      </div>

      {/* Step-by-Step Production Guide */}
      <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
        <div className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
          <BookOpen className="w-5 h-5 text-red-500" />
          <span>Zero-Dollar Deployment & Automation Guide</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs text-slate-600 dark:text-slate-400">
          <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-2">
            <div className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-1.5">
              <Github className="w-4 h-4 text-slate-800 dark:text-slate-200" />
              <span>1. GitHub Actions ($0/mo)</span>
            </div>
            <p className="leading-relaxed">
              Push this repository to GitHub. Open <strong>Settings &gt; Secrets and variables &gt; Actions</strong> and add <code className="font-mono bg-slate-200 dark:bg-slate-700 px-1 py-0.5 rounded">GEMINI_API_KEY</code>, <code className="font-mono bg-slate-200 dark:bg-slate-700 px-1 py-0.5 rounded">FACEBOOK_PAGE_ID</code>, and <code className="font-mono bg-slate-200 dark:bg-slate-700 px-1 py-0.5 rounded">YOUTUBE_REFRESH_TOKEN</code>. The workflow runs every 30 minutes 24/7 automatically!
            </p>
          </div>

          <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-2">
            <div className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-1.5">
              <Youtube className="w-4 h-4 text-red-500" />
              <span>2. Headless YouTube OAuth</span>
            </div>
            <p className="leading-relaxed">
              Because GitHub Actions runs without a browser, our pipeline uses OAuth Refresh Token grant. Using Google OAuth Playground, generate a refresh token with scope <code className="font-mono bg-slate-200 dark:bg-slate-700 px-1 py-0.5 rounded">https://www.googleapis.com/auth/youtube.upload</code>. It never expires!
            </p>
          </div>

          <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-2">
            <div className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>3. Self-Healing SQLite State</span>
            </div>
            <p className="leading-relaxed">
              The GitHub Actions workflow commits the updated <code className="font-mono bg-slate-200 dark:bg-slate-700 px-1 py-0.5 rounded">news_pipeline.db</code> database back into your repository at the end of every run, ensuring no article is ever posted twice.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
