import React, { useState, useRef, useEffect } from 'react';
import JSZip from 'jszip';
import {
  Download,
  RefreshCw,
  Copy,
  Check,
  Layers,
  CheckCircle2,
  Sliders,
  Upload,
  Plus,
  Newspaper,
  Palette,
  Grid,
  Save,
  Package,
  RotateCcw,
  Settings2,
} from 'lucide-react';
import { SampleArticle } from '../data/sampleArticles';
import {
  PhotoFrameStyle,
  PHOTO_FRAME_OPTIONS,
  CardAspectRatio,
  formatBengaliDate,
  renderPhotoCardBase64,
} from '../utils/photoCardRenderer';
import {
  NewsPageProfile,
  COLOR_THEME_PRESETS,
  DEFAULT_LOGO_URL,
  PhotoCardDesignConfig,
  resizeLogoFileToDataUrl,
} from '../types/newsPage';

interface PhotoCardStudioProps {
  currentArticle: SampleArticle;
  pages: NewsPageProfile[];
  activePage: NewsPageProfile;
  onSelectPage: (pageId: string) => void;
  onUpdatePage: (updated: NewsPageProfile) => void;
  onOpenPageManager: (options?: { createNew?: boolean; editPageId?: string }) => void;
}

export const PhotoCardStudio: React.FC<PhotoCardStudioProps> = ({
  currentArticle,
  pages,
  activePage,
  onSelectPage,
  onUpdatePage,
  onOpenPageManager,
}) => {
  const [frameStyle, setFrameStyle] = useState<PhotoFrameStyle>(activePage.defaultFrameStyle);
  const [enabledStyles, setEnabledStyles] = useState<PhotoFrameStyle[]>(
    activePage.enabledFrameStyles?.length ? activePage.enabledFrameStyles : [activePage.defaultFrameStyle]
  );
  const [design, setDesign] = useState<PhotoCardDesignConfig>(activePage.designConfig);
  const [brandName, setBrandName] = useState<string>(activePage.name);
  const [tagline, setTagline] = useState<string>(activePage.tagline);
  const [websiteLabel, setWebsiteLabel] = useState<string>(activePage.websiteLabel);
  const [logoUrl, setLogoUrl] = useState<string>(activePage.logoUrl || DEFAULT_LOGO_URL);

  const [headline, setHeadline] = useState(
    currentArticle.generatedResult?.fbHeadline ||
      currentArticle.title ||
      'পুরো দেশ বিদ্যুৎহীন হয়ে গেলেও বন্ধ হবে না মেট্রোরেল, সেটা কীভাবে'
  );
  const [category, setCategory] = useState(
    currentArticle.generatedResult?.category || currentArticle.category || 'জাতীয়'
  );
  const [customDate, setCustomDate] = useState(formatBengaliDate());
  const [imageUrl, setImageUrl] = useState(currentArticle.imageUrl);

  const [activeTab, setActiveTab] = useState<'preview' | 'multi' | 'python'>('preview');
  const [copiedCode, setCopiedCode] = useState(false);
  const [isRendering, setIsRendering] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Multi-style rendered gallery state
  const [multiCards, setMultiCards] = useState<{ style: PhotoFrameStyle; nameBn: string; dataUrl: string }[]>([]);
  const [isRenderingMulti, setIsRenderingMulti] = useState(false);
  const [isZipping, setIsZipping] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  // Sync studio controls whenever user switches active News Page or updates it from Manager Modal
  useEffect(() => {
    setFrameStyle(activePage.defaultFrameStyle);
    setEnabledStyles(
      activePage.enabledFrameStyles?.length ? activePage.enabledFrameStyles : [activePage.defaultFrameStyle]
    );
    setDesign(activePage.designConfig);
    setBrandName(activePage.name);
    setTagline(activePage.tagline);
    setWebsiteLabel(activePage.websiteLabel);
    setLogoUrl(activePage.logoUrl || DEFAULT_LOGO_URL);
  }, [activePage]);

  // Sync article fields when article changes
  useEffect(() => {
    if (currentArticle) {
      setHeadline(currentArticle.generatedResult?.fbHeadline || currentArticle.title);
      setCategory(currentArticle.generatedResult?.category || currentArticle.category || 'জাতীয়');
      setImageUrl(currentArticle.imageUrl);
    }
  }, [currentArticle]);

  const buildStudioArticle = (): SampleArticle => ({
    ...currentArticle,
    title: headline,
    category,
    imageUrl,
    generatedResult: {
      ...(currentArticle.generatedResult || {}),
      seoTitle: headline,
      seoMetaDescription: '',
      rewrittenHtml: '',
      category,
      tags: [],
      fbHeadline: headline,
      fbCaption: '',
      ytShortsTitle: '',
      ytShortsScript: '',
    },
  });

  // Persist current visual customizations to the active News Page profile
  const persistToPage = (
    overrides: Partial<NewsPageProfile> = {},
    designOverrides: Partial<PhotoCardDesignConfig> = {}
  ) => {
    const nextDesign = { ...design, ...designOverrides };
    const nextFrame = overrides.defaultFrameStyle || frameStyle;
    const rawEnabled = overrides.enabledFrameStyles || enabledStyles;
    const nextEnabled = rawEnabled.includes(nextFrame) ? rawEnabled : [nextFrame, ...rawEnabled];

    onUpdatePage({
      ...activePage,
      name: (overrides.name ?? brandName).trim() || activePage.name,
      tagline: overrides.tagline ?? tagline,
      websiteLabel: overrides.websiteLabel ?? websiteLabel,
      logoUrl: overrides.logoUrl ?? logoUrl,
      defaultFrameStyle: nextFrame,
      enabledFrameStyles: nextEnabled,
      designConfig: nextDesign,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  // Handle selecting primary frame style (also syncs back to active page)
  const handleFrameChange = (style: PhotoFrameStyle) => {
    setFrameStyle(style);
    const nextEnabled = enabledStyles.includes(style) ? enabledStyles : [style, ...enabledStyles];
    setEnabledStyles(nextEnabled);
    onUpdatePage({
      ...activePage,
      defaultFrameStyle: style,
      enabledFrameStyles: nextEnabled,
      designConfig: design,
    });
  };

  // Toggle style membership in Multi-Card Batch
  const handleToggleBatchStyle = (style: PhotoFrameStyle) => {
    let next: PhotoFrameStyle[];
    if (enabledStyles.includes(style)) {
      if (enabledStyles.length === 1) return;
      next = enabledStyles.filter((s) => s !== style);
    } else {
      next = [...enabledStyles, style];
    }
    setEnabledStyles(next);
    const nextDefault = next.includes(frameStyle) ? frameStyle : next[0];
    setFrameStyle(nextDefault);
    onUpdatePage({
      ...activePage,
      defaultFrameStyle: nextDefault,
      enabledFrameStyles: next,
      designConfig: design,
    });
  };

  // Handle custom logo upload inside studio
  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeLogoFileToDataUrl(file, 256);
      setLogoUrl(dataUrl);
      persistToPage({ logoUrl: dataUrl });
    } catch (err) {
      console.error('Logo upload error:', err);
    } finally {
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  // Render Single Live Canvas Preview
  useEffect(() => {
    if (activeTab !== 'preview') return;
    let isCancelled = false;

    const render = async () => {
      setIsRendering(true);
      try {
        const base64 = await renderPhotoCardBase64(buildStudioArticle(), brandName, {
          frameStyle,
          aspectRatio: design.aspectRatio,
          customHeadline: headline,
          customCategory: category,
          customDate,
          logoUrl,
          tagline,
          websiteLabel,
          headerBgColor: design.headerBgColor,
          accentColor: design.accentColor,
          cardBgColor: design.cardBgColor,
          headlineColor: design.headlineColor,
          headlineScale: design.headlineScale,
          showBrandText: design.showBrandText,
          showDate: design.showDate,
          showCategory: design.showCategory,
          showWebsiteFooter: design.showWebsiteFooter,
          logoShape: design.logoShape,
          logoBgTransparent: design.logoBgTransparent,
        });

        if (isCancelled) return;
        const canvas = canvasRef.current;
        if (!canvas) {
          setIsRendering(false);
          return;
        }
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setIsRendering(false);
          return;
        }
        const img = new Image();
        img.onload = () => {
          canvas.width = img.width;
          canvas.height = img.height;
          ctx.clearRect(0, 0, img.width, img.height);
          ctx.drawImage(img, 0, 0);
          setIsRendering(false);
        };
        img.src = base64;
      } catch (err) {
        console.error('Error rendering photo card:', err);
        setIsRendering(false);
      }
    };

    render();
    return () => {
      isCancelled = true;
    };
  }, [
    activeTab,
    frameStyle,
    design,
    headline,
    category,
    brandName,
    tagline,
    websiteLabel,
    logoUrl,
    customDate,
    imageUrl,
  ]);

  // Render Multi-Style Batch Gallery whenever in 'multi' view
  useEffect(() => {
    if (activeTab !== 'multi') return;
    let isCancelled = false;

    const renderAll = async () => {
      setIsRenderingMulti(true);
      try {
        const dummyArticle = buildStudioArticle();
        const results = await Promise.all(
          enabledStyles.map(async (style) => {
            const dataUrl = await renderPhotoCardBase64(dummyArticle, brandName, {
              frameStyle: style,
              aspectRatio: design.aspectRatio,
              customHeadline: headline,
              customCategory: category,
              customDate,
              logoUrl,
              tagline,
              websiteLabel,
              headerBgColor: design.headerBgColor,
              accentColor: design.accentColor,
              cardBgColor: design.cardBgColor,
              headlineColor: design.headlineColor,
              headlineScale: design.headlineScale,
              showBrandText: design.showBrandText,
              showDate: design.showDate,
              showCategory: design.showCategory,
              showWebsiteFooter: design.showWebsiteFooter,
              logoShape: design.logoShape,
              logoBgTransparent: design.logoBgTransparent,
            });
            const meta = PHOTO_FRAME_OPTIONS.find((f) => f.id === style);
            return {
              style,
              nameBn: meta?.nameBn || style,
              dataUrl,
            };
          })
        );
        if (!isCancelled) {
          setMultiCards(results);
        }
      } catch (err) {
        console.error('Multi-style render failed:', err);
      } finally {
        if (!isCancelled) setIsRenderingMulti(false);
      }
    };

    renderAll();
    return () => {
      isCancelled = true;
    };
  }, [
    activeTab,
    enabledStyles,
    design,
    headline,
    category,
    brandName,
    tagline,
    websiteLabel,
    logoUrl,
    customDate,
    imageUrl,
  ]);

  const safeSlug = (brandName || 'newspage').toLowerCase().replace(/[^a-z0-9]+/gi, '_') || 'newspage';

  // Download Single PNG
  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png', 0.95);
    const link = document.createElement('a');
    link.download = `${safeSlug}_${frameStyle}_${design.aspectRatio}_${Date.now()}.png`;
    link.href = dataUrl;
    link.click();
  };

  // Download single item from Multi-Style Batch
  const handleDownloadDataUrl = (dataUrl: string, style: PhotoFrameStyle) => {
    const link = document.createElement('a');
    link.download = `${safeSlug}_${style}_${design.aspectRatio}_${Date.now()}.png`;
    link.href = dataUrl;
    link.click();
  };

  // Download All Selected Styles as ZIP
  const handleDownloadZip = async () => {
    if (multiCards.length === 0) return;
    setIsZipping(true);
    try {
      const zip = new JSZip();
      multiCards.forEach((card, idx) => {
        const base64Data = card.dataUrl.split(',')[1];
        zip.file(`${idx + 1}_${safeSlug}_${card.style}.png`, base64Data, { base64: true });
      });
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${safeSlug}_photocards_${multiCards.length}_styles.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } finally {
      setIsZipping(false);
    }
  };

  const wordCount = headline.trim().split(/\s+/).filter(Boolean).length;

  const pythonSnippet = `# Multi-Page Photo Card Generator (${brandName})
# Frame Style: ${frameStyle} | Header: ${design.headerBgColor} | Accent: ${design.accentColor}
from PIL import Image, ImageDraw, ImageFont

width, height = ${design.aspectRatio.replace('x', ', ')}
brand_name = "${brandName}"
logo = Image.open("custom_logo.png").convert("RGBA")

card = Image.new("RGBA", (width, height), "${design.cardBgColor}")
draw = ImageDraw.Draw(card)

header_h = int(height * 0.078)
draw.rectangle([0, 0, width, header_h], fill="${design.headerBgColor}")
draw.rectangle([0, header_h - 3, width, header_h], fill="${design.accentColor}")

font_head = ImageFont.truetype("Kalpurush.ttf", size=${Math.round(45 * design.headlineScale)}, layout_engine=ImageFont.Layout.RAQM)
draw.text((50, header_h + 68), "${headline}", font=font_head, fill="${design.headlineColor}")
card.save("${safeSlug}_${frameStyle}.png", format="PNG", quality=95)
`;

  return (
    <div className="space-y-6">
      {/* Multi-Newspage Switcher Strip */}
      <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mr-1">
            <Newspaper className="w-4 h-4 text-red-500" />
            <span>নিউজ পেজ সিলেক্ট করুন:</span>
          </span>

          {pages.map((page) => {
            const isActive = page.id === activePage.id;
            return (
              <button
                key={page.id}
                type="button"
                onClick={() => onSelectPage(page.id)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                  isActive
                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-200 shadow-sm ring-1 ring-indigo-500/30'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <img
                  src={page.logoUrl || DEFAULT_LOGO_URL}
                  alt={page.name}
                  className="w-4 h-4 rounded object-contain bg-white"
                />
                <span>{page.name}</span>
                <span
                  className="w-2.5 h-2.5 rounded-full border border-white/40"
                  style={{ backgroundColor: page.designConfig.headerBgColor }}
                />
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenPageManager({ editPageId: activePage.id })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>পেজ ম্যানেজার</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenPageManager({ createNew: true })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 shadow-sm cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>নতুন নিউজ পেজ</span>
          </button>
        </div>
      </div>

      {/* Studio Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 flex items-center justify-center shadow-sm overflow-hidden">
            <img
              src={logoUrl || DEFAULT_LOGO_URL}
              alt={brandName}
              className="w-full h-full object-contain rounded-lg"
            />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Custom Branding Studio
              </span>
              <span className="text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded-full">
                Active: {brandName}
              </span>
              <span className="text-[10px] font-bold bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded-full">
                {enabledStyles.length} টি স্টাইল সক্রিয়
              </span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              {brandName} — Photo Card Studio
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              পেজের লোগো, পেপারের নাম, কালার ও একাধিক ফটো কার্ড স্টাইল কাস্টমাইজ করে একক বা মাল্টি-স্টাইল ব্যাচে ডাউনলোড করুন।
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Aspect Ratio Selector */}
          <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-medium">
            {(
              [
                { id: '1080x1180', label: '1080x1180' },
                { id: '1200x630', label: '1200x630' },
                { id: '1080x1080', label: '1:1' },
                { id: '1080x1350', label: '4:5' },
              ] as { id: CardAspectRatio; label: string }[]
            ).map((r) => (
              <button
                key={r.id}
                onClick={() => {
                  setDesign({ ...design, aspectRatio: r.id });
                  persistToPage({}, { aspectRatio: r.id });
                }}
                className={`px-2.5 py-1.5 rounded-md transition-colors cursor-pointer ${
                  design.aspectRatio === r.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm font-semibold'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          {activeTab === 'multi' ? (
            <button
              onClick={handleDownloadZip}
              disabled={isZipping || multiCards.length === 0}
              className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors shadow-sm cursor-pointer"
            >
              <Package className="w-3.5 h-3.5" />
              <span>{isZipping ? 'ZIP তৈরি হচ্ছে...' : `সব স্টাইল ডাউনলোড (${multiCards.length} ZIP)`}</span>
            </button>
          ) : (
            <button
              onClick={handleDownload}
              className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-sm cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PNG</span>
            </button>
          )}
        </div>
      </div>

      {/* Multi-Photocard Style Selector Grid (7 Templates + Batch Checkboxes) */}
      <div className="space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
          <div className="flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-indigo-600" />
            <span>ফটো কার্ড ডিজাইন নির্বাচন (প্রাইমারি স্টাইল + মাল্টি-স্টাইল ব্যাচ)</span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab(activeTab === 'multi' ? 'preview' : 'multi')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
          >
            <Grid className="w-3.5 h-3.5" />
            <span>
              {activeTab === 'multi'
                ? 'সিঙ্গেল লাইভ প্রিভিউতে ফিরুন'
                : `সিলেক্টেড ${enabledStyles.length}টি স্টাইলে একসাথে কার্ড দেখুন`}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {PHOTO_FRAME_OPTIONS.map((opt) => {
            const isSelected = frameStyle === opt.id;
            const isInBatch = enabledStyles.includes(opt.id);
            return (
              <div
                key={opt.id}
                onClick={() => handleFrameChange(opt.id)}
                className={`p-3.5 rounded-xl border transition-all cursor-pointer relative ${
                  isSelected
                    ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/20 shadow-md ring-2 ring-indigo-500/20'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5 gap-2">
                  <span className="font-bold text-xs text-slate-900 dark:text-slate-100 truncate">
                    {opt.nameBn}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                      isSelected
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {opt.badge}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                  {opt.description}
                </p>

                <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
                  {isSelected ? (
                    <span className="flex items-center gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>প্রাইমারি ফ্রেম</span>
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-400">প্রিভিউ করতে ক্লিক</span>
                  )}

                  <label
                    onClick={(ev) => ev.stopPropagation()}
                    className="flex items-center gap-1 text-[10.5px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={isInBatch}
                      onChange={() => handleToggleBatchStyle(opt.id)}
                      className="rounded accent-indigo-600"
                    />
                    <span>মাল্টি-কার্ড</span>
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Live Preview / Multi-Style Gallery / Python (7 cols) */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <div className="flex items-center gap-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">আউটপুট প্রিভিউ</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{design.aspectRatio}</span>
              {(isRendering || isRenderingMulti) && (
                <span className="flex items-center gap-1 text-indigo-600">
                  <RefreshCw className="w-3 h-3 animate-spin" />
                  <span>রেন্ডারিং...</span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setActiveTab('preview')}
                className={`px-2.5 py-1 rounded transition-colors text-xs cursor-pointer ${
                  activeTab === 'preview'
                    ? 'bg-slate-200 dark:bg-slate-800 font-bold text-slate-900 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                লাইভ কার্ড
              </button>
              <button
                onClick={() => setActiveTab('multi')}
                className={`px-2.5 py-1 rounded transition-colors text-xs cursor-pointer flex items-center gap-1 ${
                  activeTab === 'multi'
                    ? 'bg-indigo-100 dark:bg-indigo-950 font-bold text-indigo-700 dark:text-indigo-300'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Grid className="w-3 h-3" />
                <span>মাল্টি-স্টাইল ব্যাচ ({enabledStyles.length})</span>
              </button>
              <button
                onClick={() => setActiveTab('python')}
                className={`px-2.5 py-1 rounded transition-colors text-xs cursor-pointer ${
                  activeTab === 'python'
                    ? 'bg-slate-200 dark:bg-slate-800 font-bold text-slate-900 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Python Pillow কোড
              </button>
            </div>
          </div>

          {activeTab === 'preview' && (
            <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-md bg-slate-950 flex items-center justify-center p-3 min-h-[460px]">
              <canvas
                ref={canvasRef}
                className="w-full h-auto max-h-[580px] object-contain rounded-xl shadow-lg"
              />
            </div>
          )}

          {activeTab === 'multi' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                <div className="text-xs text-slate-700 dark:text-slate-300 font-semibold">
                  "{brandName}" পেজের নির্বাচিত {enabledStyles.length}টি ফটকার্ড স্টাইলের আউটপুট
                </div>
                <button
                  type="button"
                  onClick={handleDownloadZip}
                  disabled={isZipping || multiCards.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-50"
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>{isZipping ? 'ZIP তৈরি হচ্ছে...' : 'সবগুলো ZIP ডাউনলোড'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {multiCards.map((item) => (
                  <div
                    key={item.style}
                    className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex flex-col"
                  >
                    <div className="p-2 bg-slate-950 flex items-center justify-center">
                      <img
                        src={item.dataUrl}
                        alt={item.nameBn}
                        className="w-full h-auto max-h-[280px] object-contain rounded"
                      />
                    </div>
                    <div className="p-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          {item.nameBn}
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono">{item.style}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadDataUrl(item.dataUrl, item.style)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                        <span>PNG</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'python' && (
            <div className="relative rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 p-4 font-mono text-xs text-slate-300">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800 text-slate-500">
                <span>pipeline/photocard_generator.py</span>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(pythonSnippet);
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 2000);
                  }}
                  className="flex items-center gap-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCode ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre className="overflow-x-auto whitespace-pre-wrap leading-relaxed text-slate-300 max-h-[460px]">
                {pythonSnippet}
              </pre>
            </div>
          )}
        </div>

        {/* Right: Complete Customization Controls (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-indigo-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  কার্ড ও পেজ কাস্টমাইজেশন
                </h3>
              </div>

              <button
                type="button"
                onClick={() => persistToPage()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-sm transition-colors"
              >
                {savedNotice ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                <span>{savedNotice ? 'সেভ হয়েছে!' : 'পেজে সেভ করুন'}</span>
              </button>
            </div>

            {/* Paper Name + Logo Upload Section */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-white p-1 flex items-center justify-center shrink-0 overflow-hidden">
                  <img
                    src={logoUrl || DEFAULT_LOGO_URL}
                    alt={brandName}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                    >
                      <Upload className="w-3 h-3" />
                      <span>লোগো আপলোড</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLogoUrl(DEFAULT_LOGO_URL);
                        persistToPage({ logoUrl: DEFAULT_LOGO_URL });
                      }}
                      title="ডিফল্ট লোগো"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>রিসেট</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    value={logoUrl.startsWith('data:') ? '' : logoUrl}
                    onChange={(e) => setLogoUrl(e.target.value)}
                    placeholder="অথবা লোগোর URL দিন..."
                    className="w-full px-2 py-1 text-[11px] font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    পেপার / পেজের নাম (Paper Name)
                  </label>
                  <input
                    type="text"
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    ওয়েবসাইট লেবেল (Footer)
                  </label>
                  <input
                    type="text"
                    value={websiteLabel}
                    onChange={(e) => setWebsiteLabel(e.target.value)}
                    placeholder="potrica.com"
                    className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  ট্যাগলাইন / স্লোগান (Tagline)
                </label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="সত্য ও বস্তুনিষ্ঠ সংবাদ"
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Headline Input */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  বাংলা হেডলাইন (Bengali Headline)
                </label>
                <span className={`text-[11px] font-mono ${wordCount >= 7 && wordCount <= 14 ? 'text-emerald-600' : 'text-slate-500'}`}>
                  {wordCount} শব্দ
                </span>
              </div>
              <textarea
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                rows={3}
                className="w-full px-3 py-2 text-xs font-bengali rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium leading-relaxed"
                placeholder="হেডলাইন লিখুন..."
              />
            </div>

            {/* Category & Bengali Date */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  ক্যাটাগরি (Category)
                </label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    তারিখ (Date)
                  </label>
                  <button
                    type="button"
                    onClick={() => setCustomDate(formatBengaliDate())}
                    className="text-[10px] text-indigo-600 hover:underline cursor-pointer"
                  >
                    আজকের তারিখ
                  </button>
                </div>
                <input
                  type="text"
                  value={customDate}
                  onChange={(e) => setCustomDate(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-bengali rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Colors & Visual Design Controls */}
            <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-indigo-600" />
                  <span>কার্ড কালার ও থিম ডিজাইন</span>
                </span>
              </div>

              {/* Theme Presets */}
              <div className="flex flex-wrap gap-1.5">
                {COLOR_THEME_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      setDesign({
                        ...design,
                        headerBgColor: preset.headerBgColor,
                        accentColor: preset.accentColor,
                        cardBgColor: preset.cardBgColor,
                        headlineColor: preset.headlineColor,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[10.5px] text-slate-700 dark:text-slate-200 hover:border-indigo-400 cursor-pointer"
                  >
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: preset.headerBgColor }} />
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: preset.accentColor }} />
                    <span>{preset.name}</span>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-4 gap-2">
                {[
                  { key: 'headerBgColor', label: 'হেডার' },
                  { key: 'accentColor', label: 'অ্যাকসেন্ট' },
                  { key: 'cardBgColor', label: 'কার্ড' },
                  { key: 'headlineColor', label: 'টেক্সট' },
                ].map((item) => (
                  <div key={item.key} className="space-y-1">
                    <span className="text-[10px] text-slate-500 block">{item.label}</span>
                    <div className="flex items-center gap-1.5 p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                      <input
                        type="color"
                        value={(design as any)[item.key]}
                        onChange={(e) => setDesign({ ...design, [item.key]: e.target.value })}
                        className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                      />
                      <span className="text-[9.5px] font-mono text-slate-600 dark:text-slate-300 truncate">
                        {(design as any)[item.key]}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Headline Size + Visibility Toggles */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                  <span>হেডলাইন ফন্ট সাইজ</span>
                  <span className="font-mono font-bold">{Math.round(design.headlineScale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.8"
                  max="1.25"
                  step="0.05"
                  value={design.headlineScale}
                  onChange={(e) => setDesign({ ...design, headlineScale: parseFloat(e.target.value) })}
                  className="w-full accent-indigo-600 cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-slate-700 dark:text-slate-300">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={design.showBrandText}
                    onChange={(e) => setDesign({ ...design, showBrandText: e.target.checked })}
                    className="rounded accent-indigo-600"
                  />
                  <span>হেডারে পেপার নাম দেখান</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={design.showWebsiteFooter}
                    onChange={(e) => setDesign({ ...design, showWebsiteFooter: e.target.checked })}
                    className="rounded accent-indigo-600"
                  />
                  <span>ফুটার / ডোমেইন বার</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={design.showDate}
                    onChange={(e) => setDesign({ ...design, showDate: e.target.checked })}
                    className="rounded accent-indigo-600"
                  />
                  <span>তারিখ দেখান</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={design.showCategory}
                    onChange={(e) => setDesign({ ...design, showCategory: e.target.checked })}
                    className="rounded accent-indigo-600"
                  />
                  <span>ক্যাটাগরি ব্যাজ দেখান</span>
                </label>
              </div>
            </div>

            {/* News Photo URL & Preset Thumbnails */}
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                সংবাদের ছবির লিংক (News Photo URL)
              </label>
              <input
                type="text"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 truncate"
              />
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-slate-500">নমুনা ছবি:</span>
                {[
                  {
                    name: 'মেট্রোরেল',
                    url: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?w=1200&h=800&fit=crop',
                  },
                  {
                    name: 'প্রযুক্তি',
                    url: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200&h=800&fit=crop',
                  },
                  {
                    name: 'বাণিজ্য',
                    url: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=1200&h=800&fit=crop',
                  },
                ].map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => setImageUrl(preset.url)}
                    className="text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer transition-colors"
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="pt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownload}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 transition-colors shadow-sm cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>ফটো কার্ড ডাউনলোড</span>
              </button>
              <button
                type="button"
                onClick={() => persistToPage()}
                className="flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>সেভ</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
