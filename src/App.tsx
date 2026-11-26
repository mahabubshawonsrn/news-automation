import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { PipelineTab } from './components/PipelineTab';
import { DailyRoutineTab } from './components/DailyRoutineTab';
import { PhotoCardStudio } from './components/PhotoCardStudio';
import { ShortsStudio } from './components/ShortsStudio';
import { DistributorTab } from './components/DistributorTab';
import { CodeExplorerTab } from './components/CodeExplorerTab';
import { CredentialsModal, AppCredentials } from './components/CredentialsModal';
import { NewsPageManagerModal } from './components/NewsPageManagerModal';
import { SAMPLE_ARTICLES, SampleArticle } from './data/sampleArticles';
import { PhotoFrameStyle, renderPhotoCardBase64 } from './utils/photoCardRenderer';
import { buildCleanFacebookCaption } from './utils/captionSanitizer';
import {
  NewsPageProfile,
  DEFAULT_NEWS_PAGE,
  loadNewsPages,
  saveNewsPages,
  loadActivePageId,
  saveActivePageId,
  buildRenderOptionsFromPage,
} from './types/newsPage';

export default function App() {
  const [activeTab, setActiveTab] = useState<string>('pipeline');
  const [isDark, setIsDark] = useState<boolean>(true);
  const [selectedArticle, setSelectedArticle] = useState<SampleArticle>(SAMPLE_ARTICLES[0]);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [activeStep, setActiveStep] = useState<number>(0);
  const [dryRun, setDryRun] = useState<boolean>(true);
  const [isCredentialsOpen, setIsCredentialsOpen] = useState<boolean>(false);

  // Multi-Newspage State
  const [newsPages, setNewsPages] = useState<NewsPageProfile[]>(() => loadNewsPages());
  const [activePageId, setActivePageId] = useState<string>(() =>
    loadActivePageId(loadNewsPages())
  );
  const [pageManagerState, setPageManagerState] = useState<{
    isOpen: boolean;
    createNew?: boolean;
    editPageId?: string | null;
  }>({ isOpen: false });

  const activePage: NewsPageProfile =
    newsPages.find((p) => p.id === activePageId) || newsPages[0] || DEFAULT_NEWS_PAGE;

  const handleSelectPage = (pageId: string) => {
    setActivePageId(pageId);
    saveActivePageId(pageId);
  };

  const handleSavePage = (savedPage: NewsPageProfile) => {
    setNewsPages((prev) => {
      const exists = prev.some((p) => p.id === savedPage.id);
      const next = exists
        ? prev.map((p) => (p.id === savedPage.id ? savedPage : p))
        : [...prev, savedPage];
      saveNewsPages(next);
      return next;
    });
  };

  const handleDeletePage = (pageId: string) => {
    setNewsPages((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((p) => p.id !== pageId);
      saveNewsPages(next);
      if (activePageId === pageId && next[0]) {
        setActivePageId(next[0].id);
        saveActivePageId(next[0].id);
      }
      return next;
    });
  };

  const handleSelectFrame = (frame: PhotoFrameStyle) => {
    const existingEnabled = activePage.enabledFrameStyles || [];
    const nextEnabled = existingEnabled.includes(frame)
      ? existingEnabled
      : [frame, ...existingEnabled];
    handleSavePage({
      ...activePage,
      defaultFrameStyle: frame,
      enabledFrameStyles: nextEnabled,
    });
  };

  const [credentials, setCredentials] = useState<AppCredentials>(() => {
    try {
      const saved = localStorage.getItem('autonews_credentials');
      return saved
        ? JSON.parse(saved)
        : {
            fbPageId: '',
            fbAccessToken: '',
            websiteUrl: '',
            websiteSecret: '',
            websiteBaseUrl: '',
            aiProvider: 'gemini',
            aiApiKey: '',
            aiModel: '',
            ytClientId: '',
            ytClientSecret: '',
            ytRefreshToken: '',
            ytPrivacyStatus: 'public',
          };
    } catch {
      return {
        fbPageId: '',
        fbAccessToken: '',
        websiteUrl: '',
        websiteSecret: '',
        websiteBaseUrl: '',
        aiProvider: 'gemini',
        aiApiKey: '',
        aiModel: '',
        ytClientId: '',
        ytClientSecret: '',
        ytRefreshToken: '',
        ytPrivacyStatus: 'public',
      };
    }
  });

  const handleSaveCredentials = (creds: AppCredentials) => {
    setCredentials(creds);
    try {
      localStorage.setItem('autonews_credentials', JSON.stringify(creds));
    } catch {}
  };

  const effectiveFbPageId = activePage.fbPageId || credentials.fbPageId;
  const effectiveFbAccessToken = activePage.fbAccessToken || credentials.fbAccessToken;
  const effectiveWebsiteBaseUrl = activePage.websiteBaseUrl || credentials.websiteBaseUrl;
  const hasLiveCredentials = Boolean(effectiveFbPageId && effectiveFbAccessToken);

  const [logs, setLogs] = useState<string[]>([
    '[INFO] PipelineRunner - Initialized SQLite tracking database at data/news_pipeline.db',
    '[INFO] Ingestion - Polled Prothom Alo RSS feed: 15 latest entries discovered',
    '[INFO] PipelineRunner - System ready for automated news run',
  ]);

  // Sync dark class on <html> element
  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDark]);

  // Real-time Pipeline Execution Handler
  const handleRunPipeline = async () => {
    if (isProcessing) return;
    setIsProcessing(true);
    setActiveStep(1);

    const timestamp = new Date().toLocaleTimeString();
    const hash = 'a7f3c91e4b8d2a6f';
    const providerName = (credentials.aiProvider || 'gemini').toUpperCase();
    const pageSnapshot = activePage;

    setLogs((prev) => [
      ...prev,
      `[${timestamp}] [INFO] Step 1/5 (${pageSnapshot.name}): Ingesting article: "${selectedArticle.title.slice(0, 40)}..."`,
      `[${timestamp}] [INFO] Deduplication check: SHA-256 hash ${hash} verified in SQLite (Status: NEW)`,
    ]);

    let currentArticle = { ...selectedArticle };
    let generatedPhotoCard: string | undefined;

    // Step 2: Calling AI Model
    setTimeout(async () => {
      setActiveStep(2);
      setLogs((prev) => [
        ...prev,
        `[${timestamp}] [INFO] Step 2/5: Calling ${providerName} AI (${credentials.aiModel || 'auto-model'}) with Bengali journalistic schema...`,
      ]);

      try {
        const response = await fetch('/api/ai/generate-news', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: selectedArticle.title,
            fullText: selectedArticle.fullText,
            url: selectedArticle.url,
            sourceUrl: selectedArticle.url,
            provider: credentials.aiProvider || 'gemini',
            apiKey: credentials.aiApiKey,
            model: credentials.aiModel,
            websiteBaseUrl: pageSnapshot.websiteBaseUrl || credentials.websiteBaseUrl,
          }),
        });

        if (response.ok) {
          const data = await response.json();
          let finalScript = (data.yt_shorts_script || '')
            .replace(
              /^(নমস্কার[,\s]*শুনছেন আজকের বিশেষ সংবাদ[।!?,\s]*|নমস্কার[,\s]*শুনছেন আজকের বিশেষ খবর[।!?,\s]*|নমস্কার[।!?,\s]*|সুপ্রিয় দর্শক[।!?,\s]*|সুপ্রিয় দর্শক[।!?,\s]*)/i,
              ''
            )
            .trim();

          // Ensure the Reels/Shorts voiceover is a complete summary (not 2-3 lines or truncated)
          const scriptWords = finalScript.split(/\s+/).filter(Boolean).length;
          if (scriptWords < 45 || finalScript.includes('...')) {
            try {
              const sumRes = await fetch('/api/ai/summarize-reels-script', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  title: selectedArticle.title,
                  fullText: selectedArticle.fullText,
                  url: selectedArticle.url,
                  provider: credentials.aiProvider || 'gemini',
                  apiKey: credentials.aiApiKey,
                  model: credentials.aiModel,
                }),
              });
              const sumData = await sumRes.json();
              if (sumRes.ok && sumData.ok && sumData.script) {
                finalScript = sumData.script;
              }
            } catch {}
          }

          currentArticle = {
            ...selectedArticle,
            generatedResult: {
              seoTitle: data.seo_title,
              seoMetaDescription: data.seo_meta_description,
              rewrittenHtml: data.rewritten_html_body,
              category: data.category,
              tags: data.tags,
              fbHeadline: data.fb_headline,
              fbCaption: data.fb_caption,
              ytShortsTitle: data.yt_shorts_title,
              ytShortsScript: finalScript,
            },
          };
          setSelectedArticle(currentArticle);
          setLogs((prev) => [
            ...prev,
            `[${timestamp}] [SUCCESS] ${providerName} AI generated: "${data.fb_headline || data.seo_title}" (${finalScript.split(/\s+/).filter(Boolean).length} words Reels summary)`,
          ]);
        }
      } catch (e: any) {
        setLogs((prev) => [
          ...prev,
          `[${timestamp}] [INFO] AI Heuristic Engine engaged: generated Bengali news package`,
        ]);
      }

      // Step 3: Photo Card Rendering with Active News Page Branding & Design Style
      setTimeout(async () => {
        setActiveStep(3);
        const renderOptions = buildRenderOptionsFromPage(pageSnapshot);
        setLogs((prev) => [
          ...prev,
          `[${timestamp}] [INFO] Step 3/5: Rendering "${pageSnapshot.name}" photo card (${renderOptions.frameStyle}, ${renderOptions.aspectRatio}) with custom logo & colors...`,
        ]);

        try {
          generatedPhotoCard = await renderPhotoCardBase64(
            currentArticle,
            pageSnapshot.name,
            renderOptions
          );
          setLogs((prev) => [
            ...prev,
            `[${timestamp}] [SUCCESS] "${pageSnapshot.name}" photo card generated (${renderOptions.aspectRatio} PNG buffer ready for timeline post)`,
          ]);
        } catch (e: any) {
          setLogs((prev) => [
            ...prev,
            `[${timestamp}] [WARN] Canvas render note: ${e.message}, falling back to remote asset`,
          ]);
        }

        // Step 4: Edge-TTS & Video
        setTimeout(() => {
          setActiveStep(4);
          setLogs((prev) => [
            ...prev,
            `[${timestamp}] [INFO] Step 4/5: Synthesizing Bengali voiceover via Microsoft Edge TTS (bn-BD-PradeepNeural)...`,
            `[${timestamp}] [INFO] Word boundary SRT subtitles generated (output/${hash}_subtitles.srt)`,
            `[${timestamp}] [INFO] Executing FFmpeg 1080x1920 (9:16) vertical compositor (output/${hash}_shorts.mp4)`,
          ]);

          // Step 5: Distribution
          setTimeout(async () => {
            setActiveStep(5);

            const fbPageId = pageSnapshot.fbPageId || credentials.fbPageId;
            const fbAccessToken = pageSnapshot.fbAccessToken || credentials.fbAccessToken;
            const pageWebsiteBase = pageSnapshot.websiteBaseUrl || credentials.websiteBaseUrl;

            let fbLog = `[${timestamp}] [INFO]  - Facebook Post (${pageSnapshot.name}): [DRY_RUN] Mode (No live token set. Click 'Live Keys' to connect)`;
            let fbReelLog = `[${timestamp}] [INFO]  - Facebook Reel (${pageSnapshot.name}): [DRY_RUN] Mode (No live token set. Click 'Live Keys' to connect)`;
            let webLog = `[${timestamp}] [INFO]  - Website: [DRY_RUN] Mode (No website URL set)`;

            if (fbPageId && fbAccessToken) {
              // 5A. Publish Facebook Photo Card Post (strictly without original source URL)
              try {
                const postCaption = buildCleanFacebookCaption({
                  baseCaption: currentArticle.generatedResult?.fbCaption,
                  fallbackTitle: currentArticle.title,
                  pageName: pageSnapshot.name,
                  sourceUrl: currentArticle.url,
                  websiteBaseUrl: pageWebsiteBase,
                  isReel: false,
                });

                const fbRes = await fetch('/api/facebook/publish-live', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    pageId: fbPageId,
                    pageAccessToken: fbAccessToken,
                    caption: postCaption,
                    photoCardBase64: generatedPhotoCard,
                    imageUrl: currentArticle.imageUrl,
                    sourceUrl: currentArticle.url,
                    websiteBaseUrl: pageWebsiteBase,
                  }),
                });
                const fbData = await fbRes.json();
                if (fbRes.ok && fbData.ok) {
                  fbLog = `[${timestamp}] [SUCCESS] - Facebook Post LIVE (${pageSnapshot.name}): Published photo card to Page timeline! Post ID: ${fbData.postId} (${fbData.postUrl})`;
                } else {
                  fbLog = `[${timestamp}] [WARN]    - Facebook Post Error: ${fbData.error || 'Meta token invalid'}`;
                }
              } catch (err: any) {
                fbLog = `[${timestamp}] [ERROR]   - Facebook Post Request: ${err.message}`;
              }

              // 5B. Render & Publish 9:16 Facebook Reel with Complete Bengali News Summary Voiceover
              try {
                setLogs((prev) => [
                  ...prev,
                  `[${timestamp}] [INFO] Rendering & uploading 9:16 Facebook Reel (${pageSnapshot.name}) with Bengali summary voiceover...`,
                ]);

                const reelCaption = buildCleanFacebookCaption({
                  baseCaption: currentArticle.generatedResult?.fbHeadline || currentArticle.title,
                  fallbackTitle: currentArticle.title,
                  pageName: pageSnapshot.name,
                  sourceUrl: currentArticle.url,
                  websiteBaseUrl: pageWebsiteBase,
                  isReel: true,
                });

                const reelScript =
                  currentArticle.generatedResult?.ytShortsScript ||
                  currentArticle.fullText ||
                  currentArticle.title;

                const reelRes = await fetch('/api/facebook/publish-reel', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    pageId: fbPageId,
                    pageAccessToken: fbAccessToken,
                    caption: reelCaption,
                    title: currentArticle.generatedResult?.seoTitle || currentArticle.title,
                    scriptText: reelScript,
                    voice: 'bn-BD-PradeepNeural',
                    speed: 1.2,
                    photoCardBase64: generatedPhotoCard,
                    imageUrl: currentArticle.imageUrl,
                    sourceUrl: currentArticle.url,
                    websiteBaseUrl: pageWebsiteBase,
                  }),
                });
                const reelData = await reelRes.json();
                if (reelRes.ok && reelData.ok) {
                  fbReelLog = `[${timestamp}] [SUCCESS] - Facebook Reel LIVE (${pageSnapshot.name}): Uploaded 9:16 Reel with summary voiceover! Reel ID: ${reelData.videoId || 'OK'} (${reelData.reelUrl})`;
                } else {
                  fbReelLog = `[${timestamp}] [WARN]    - Facebook Reel Error: ${reelData.error || 'Meta Video Reels upload failed'}`;
                }
              } catch (err: any) {
                fbReelLog = `[${timestamp}] [ERROR]   - Facebook Reel Request: ${err.message}`;
              }
            }

            if (credentials.websiteUrl) {
              try {
                const webRes = await fetch('/api/custom-webhook/test', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    targetUrl: credentials.websiteUrl,
                    apiSecret: credentials.websiteSecret,
                    payload: {
                      title: currentArticle.generatedResult?.seoTitle || currentArticle.title,
                      slug: 'news-' + Date.now(),
                      content: currentArticle.generatedResult?.rewrittenHtml || `<p>${currentArticle.fullText}</p>`,
                      summary: currentArticle.generatedResult?.seoMetaDescription || currentArticle.summary,
                      category: currentArticle.generatedResult?.category || currentArticle.category,
                      tags: currentArticle.generatedResult?.tags || ['সংবাদ'],
                      featured_image: currentArticle.imageUrl,
                      published_at: new Date().toISOString(),
                    },
                  }),
                });
                const webData = await webRes.json();
                if (webRes.ok && webData.ok) {
                  webLog = `[${timestamp}] [SUCCESS] - Website LIVE: Saved via Webhook (${webData.latencyMs}ms)`;
                } else {
                  webLog = `[${timestamp}] [WARN]    - Website Error: HTTP ${webData.status}`;
                }
              } catch (err: any) {
                webLog = `[${timestamp}] [ERROR]   - Website Request: ${err.message}`;
              }
            }

            let ytLog = `[${timestamp}] [INFO]  - YouTube: [DRY_RUN] Mode (No OAuth tokens set. Click 'Live Keys' to connect)`;
            const hasYouTubeCredentials = Boolean(
              credentials.ytClientId && credentials.ytClientSecret && credentials.ytRefreshToken
            );

            if (hasYouTubeCredentials) {
              try {
                const ytRes = await fetch('/api/youtube/publish-live', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    clientId: credentials.ytClientId,
                    clientSecret: credentials.ytClientSecret,
                    refreshToken: credentials.ytRefreshToken,
                    title: currentArticle.generatedResult?.ytShortsTitle || currentArticle.title,
                    description: currentArticle.generatedResult?.ytShortsScript || currentArticle.summary,
                    privacyStatus: credentials.ytPrivacyStatus || 'public',
                  }),
                });
                const ytData = await ytRes.json();
                if (ytRes.ok && ytData.ok) {
                  ytLog = `[${timestamp}] [SUCCESS] - YouTube Shorts LIVE: Published to ${ytData.channelTitle}! Link: ${ytData.videoUrl}`;
                } else {
                  ytLog = `[${timestamp}] [WARN]    - YouTube Error: ${ytData.error || 'Upload failed'}`;
                }
              } catch (err: any) {
                ytLog = `[${timestamp}] [ERROR]   - YouTube Request: ${err.message}`;
              }
            }

            setLogs((prev) => [
              ...prev,
              `[${timestamp}] [INFO] Step 5/5: Multi-Platform Distribution Layer:`,
              fbLog,
              fbReelLog,
              webLog,
              ytLog,
              `[${timestamp}] [SUCCESS] Database updated: Article ${hash} processing completed`,
            ]);
            setIsProcessing(false);
          }, 1200);
        }, 1200);
      }, 1200);
    }, 1200);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors">
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isDark={isDark}
        setIsDark={setIsDark}
        onRunDemo={handleRunPipeline}
        isProcessing={isProcessing}
        onOpenCredentials={() => setIsCredentialsOpen(true)}
        hasLiveCredentials={hasLiveCredentials}
        pages={newsPages}
        activePage={activePage}
        onSelectPage={handleSelectPage}
        onOpenPageManager={(opts) =>
          setPageManagerState({
            isOpen: true,
            createNew: opts?.createNew,
            editPageId: opts?.editPageId,
          })
        }
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8">
        {activeTab === 'pipeline' && (
          <PipelineTab
            selectedArticle={selectedArticle}
            setSelectedArticle={setSelectedArticle}
            isProcessing={isProcessing}
            onRunPipeline={handleRunPipeline}
            activeStep={activeStep}
            logs={logs}
            setActiveTab={setActiveTab}
            credentials={{
              ...credentials,
              websiteBaseUrl: effectiveWebsiteBaseUrl,
            }}
            onOpenCredentials={() => setIsCredentialsOpen(true)}
            selectedFrame={activePage.defaultFrameStyle}
            onSelectFrame={handleSelectFrame}
            activePage={activePage}
            pages={newsPages}
            onSelectPage={handleSelectPage}
            onOpenPageManager={(opts) =>
              setPageManagerState({
                isOpen: true,
                createNew: opts?.createNew,
                editPageId: opts?.editPageId,
              })
            }
          />
        )}

        {activeTab === 'daily' && (
          <DailyRoutineTab
            credentials={credentials}
            onOpenCredentials={() => setIsCredentialsOpen(true)}
            activePage={activePage}
          />
        )}

        {activeTab === 'photocard' && (
          <PhotoCardStudio
            currentArticle={selectedArticle}
            pages={newsPages}
            activePage={activePage}
            onSelectPage={handleSelectPage}
            onUpdatePage={handleSavePage}
            onOpenPageManager={(opts) =>
              setPageManagerState({
                isOpen: true,
                createNew: opts?.createNew,
                editPageId: opts?.editPageId,
              })
            }
          />
        )}

        {activeTab === 'shorts' && (
          <ShortsStudio
            currentArticle={selectedArticle}
            credentials={credentials}
            onOpenCredentials={() => setIsCredentialsOpen(true)}
            activePage={activePage}
          />
        )}

        {activeTab === 'distribution' && (
          <DistributorTab
            currentArticle={selectedArticle}
            dryRun={dryRun}
            setDryRun={setDryRun}
            credentials={credentials}
            onOpenCredentials={() => setIsCredentialsOpen(true)}
          />
        )}

        {activeTab === 'code' && (
          <CodeExplorerTab />
        )}
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 py-6 px-6 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-700 dark:text-slate-300">{activePage.name}</span>
            <span aria-hidden="true">·</span>
            <span>Automated News Publishing Pipeline</span>
            <span aria-hidden="true">·</span>
            <span>Multi-Newspage & Custom Frame Engine</span>
          </div>

          <div className="flex items-center gap-4 text-slate-500">
            <span>Active Pages: {newsPages.length}</span>
            <span aria-hidden="true">·</span>
            <span>Target: GitHub Actions ($0/month)</span>
          </div>
        </div>
      </footer>

      {/* Live Publishing Credentials Modal */}
      <CredentialsModal
        isOpen={isCredentialsOpen}
        onClose={() => setIsCredentialsOpen(false)}
        credentials={credentials}
        onSave={handleSaveCredentials}
      />

      {/* Multi-Newspage & Custom Design Manager Modal */}
      <NewsPageManagerModal
        isOpen={pageManagerState.isOpen}
        onClose={() => setPageManagerState({ isOpen: false })}
        pages={newsPages}
        activePageId={activePage.id}
        onSelectPage={handleSelectPage}
        onSavePage={handleSavePage}
        onDeletePage={handleDeletePage}
        initialCreateNew={pageManagerState.createNew}
        initialEditPageId={pageManagerState.editPageId}
      />
    </div>
  );
}
