import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Plus,
  Check,
  Trash2,
  Copy,
  Upload,
  Newspaper,
  Palette,
  Layers,
  Share2,
  Globe,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  Edit3,
  Download,
} from 'lucide-react';
import {
  NewsPageProfile,
  COLOR_THEME_PRESETS,
  DEFAULT_DESIGN_CONFIG,
  DEFAULT_LOGO_URL,
  resizeLogoFileToDataUrl,
} from '../types/newsPage';
import {
  PHOTO_FRAME_OPTIONS,
  PhotoFrameStyle,
} from '../utils/photoCardRenderer';

interface NewsPageManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  pages: NewsPageProfile[];
  activePageId: string;
  onSelectPage: (pageId: string) => void;
  onSavePage: (page: NewsPageProfile) => void;
  onDeletePage: (pageId: string) => void;
  initialEditPageId?: string | null;
  initialCreateNew?: boolean;
}

const createEmptyDraft = (): NewsPageProfile => ({
  id: `page_${Date.now()}`,
  name: '',
  tagline: 'সত্য ও বস্তুনিষ্ঠ সংবাদ',
  websiteLabel: '',
  logoUrl: DEFAULT_LOGO_URL,
  defaultFrameStyle: 'potrica_magazine',
  enabledFrameStyles: ['potrica_header', 'potrica_magazine', 'classic_print'],
  designConfig: { ...DEFAULT_DESIGN_CONFIG },
  fbPageId: '',
  fbAccessToken: '',
  websiteBaseUrl: '',
});

export const NewsPageManagerModal: React.FC<NewsPageManagerModalProps> = ({
  isOpen,
  onClose,
  pages,
  activePageId,
  onSelectPage,
  onSavePage,
  onDeletePage,
  initialEditPageId,
  initialCreateNew,
}) => {
  const [editingPage, setEditingPage] = useState<NewsPageProfile | null>(null);
  const [logoUploadError, setLogoUploadError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setLogoUploadError(null);
    setSavedToast(null);
    if (initialCreateNew) {
      setEditingPage(createEmptyDraft());
    } else if (initialEditPageId) {
      const found = pages.find((p) => p.id === initialEditPageId);
      setEditingPage(found ? JSON.parse(JSON.stringify(found)) : null);
    } else {
      const active = pages.find((p) => p.id === activePageId) || pages[0];
      setEditingPage(active ? JSON.parse(JSON.stringify(active)) : null);
    }
  }, [isOpen, initialEditPageId, initialCreateNew]);

  if (!isOpen) return null;

  const handleStartNew = () => {
    setLogoUploadError(null);
    setEditingPage(createEmptyDraft());
  };

  const handleDuplicate = (page: NewsPageProfile) => {
    const copy: NewsPageProfile = {
      ...JSON.parse(JSON.stringify(page)),
      id: `page_${Date.now()}`,
      name: `${page.name} (Copy)`,
    };
    onSavePage(copy);
    onSelectPage(copy.id);
    setEditingPage(copy);
    setSavedToast(`"${copy.name}" তৈরি হয়েছে`);
    setTimeout(() => setSavedToast(null), 2500);
  };

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingPage) return;
    setLogoUploadError(null);
    try {
      const dataUrl = await resizeLogoFileToDataUrl(file, 256);
      setEditingPage({ ...editingPage, logoUrl: dataUrl });
    } catch (err: any) {
      setLogoUploadError(err.message || 'লোগো আপলোড ব্যর্থ হয়েছে');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const toggleEnabledFrameStyle = (styleId: PhotoFrameStyle) => {
    if (!editingPage) return;
    const current = editingPage.enabledFrameStyles || [];
    const exists = current.includes(styleId);
    let updated: PhotoFrameStyle[];
    if (exists) {
      if (current.length === 1) return; // Keep at least 1 style enabled
      updated = current.filter((s) => s !== styleId);
    } else {
      updated = [...current, styleId];
    }
    const nextDefault = updated.includes(editingPage.defaultFrameStyle)
      ? editingPage.defaultFrameStyle
      : updated[0];

    setEditingPage({
      ...editingPage,
      enabledFrameStyles: updated,
      defaultFrameStyle: nextDefault,
    });
  };

  const handleSaveDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPage) return;
    const cleanName = editingPage.name.trim();
    if (!cleanName) {
      setLogoUploadError('অনুগ্রহ করে নিউজ পেজ / পত্রিকার নাম লিখুন');
      return;
    }

    const enabled =
      editingPage.enabledFrameStyles && editingPage.enabledFrameStyles.length > 0
        ? editingPage.enabledFrameStyles
        : [editingPage.defaultFrameStyle];

    const finalPage: NewsPageProfile = {
      ...editingPage,
      name: cleanName,
      enabledFrameStyles: enabled.includes(editingPage.defaultFrameStyle)
        ? enabled
        : [editingPage.defaultFrameStyle, ...enabled],
    };

    onSavePage(finalPage);
    onSelectPage(finalPage.id);
    setEditingPage(finalPage);
    setSavedToast(`"${finalPage.name}" সংরক্ষিত ও সক্রিয় হয়েছে!`);
    setTimeout(() => setSavedToast(null), 2500);
  };

  const handleExportWorkflowConfig = () => {
    const exported = pages.map((page, idx) => {
      const normalizedLogo =
        page.logoUrl && page.logoUrl.startsWith('/assets/')
          ? `public${page.logoUrl}`
          : page.logoUrl || 'public/assets/aistudio/image_77ccc39f.png';

      return {
        id: page.id,
        name: page.name,
        tagline: page.tagline,
        websiteLabel: page.websiteLabel,
        logoUrl: normalizedLogo,
        defaultFrameStyle: page.defaultFrameStyle,
        designConfig: page.designConfig,
        websiteBaseUrl: page.websiteBaseUrl || '',
        fbPageIdEnv: idx === 0 ? 'FACEBOOK_PAGE_ID' : `FACEBOOK_PAGE_${idx + 1}_ID`,
        fbAccessTokenEnv: idx === 0 ? 'FACEBOOK_ACCESS_TOKEN' : `FACEBOOK_ACCESS_TOKEN_${idx + 1}`,
      };
    });

    const blob = new Blob([JSON.stringify(exported, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pages_config.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    setSavedToast('pages_config.json ডাউনলোড হয়েছে! এটি pipeline/ ফোল্ডারে রাখুন (টোকেন নিরাপদে বাদ দেওয়া হয়েছে)।');
    setTimeout(() => setSavedToast(null), 4500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-5xl max-h-[92vh] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-red-600 text-white flex items-center justify-center shadow-sm">
              <Newspaper className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                মাল্টি-নিউজপেজ ও ফটকার্ড স্টাইল ম্যানেজার (Multi-Newspage Manager)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                একাধিক পত্রিকা বা নিউজ পেজ যুক্ত করুন — প্রতিটির জন্য আলাদা লোগো, নাম, কালার থিম ও ফটো কার্ড স্টাইল সেট করুন।
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body: Left Page List (4 cols) + Right Editor (8 cols) */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
          {/* Left Column: Saved News Pages */}
          <div className="lg:col-span-4 p-4 space-y-3 bg-slate-50/70 dark:bg-slate-950/40">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                আপনার নিউজ পেজসমূহ ({pages.length})
              </span>
              <button
                type="button"
                onClick={handleStartNew}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-white bg-red-600 hover:bg-red-700 transition-colors shadow-sm cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>নতুন পেজ যোগ করুন</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {pages.map((page) => {
                const isActive = page.id === activePageId;
                const isEditing = editingPage?.id === page.id;
                const frameOpt = PHOTO_FRAME_OPTIONS.find((f) => f.id === page.defaultFrameStyle);

                return (
                  <div
                    key={page.id}
                    onClick={() => setEditingPage(JSON.parse(JSON.stringify(page)))}
                    className={`p-3 rounded-xl border transition-all cursor-pointer space-y-2 ${
                      isEditing
                        ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/30 ring-2 ring-indigo-500/20'
                        : isActive
                        ? 'border-emerald-500/60 bg-white dark:bg-slate-900'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white p-1 flex items-center justify-center shrink-0 overflow-hidden">
                        <img
                          src={page.logoUrl || DEFAULT_LOGO_URL}
                          alt={page.name}
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                            {page.name}
                          </span>
                          {isActive && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 shrink-0">
                              সক্রিয়
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {frameOpt?.nameBn || page.defaultFrameStyle} · {page.enabledFrameStyles?.length || 1} স্টাইল
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800/80">
                      <div className="flex items-center gap-1">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-700"
                          style={{ backgroundColor: page.designConfig.headerBgColor }}
                          title="Header Color"
                        />
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-700"
                          style={{ backgroundColor: page.designConfig.accentColor }}
                          title="Accent Color"
                        />
                        {page.fbPageId && (
                          <span className="ml-1 text-[10px] text-blue-600 dark:text-blue-400 font-medium">
                            FB Linked
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        {!isActive && (
                          <button
                            type="button"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              onSelectPage(page.id);
                            }}
                            className="px-2 py-0.5 text-[10px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded cursor-pointer"
                          >
                            চালু করুন
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            handleDuplicate(page);
                          }}
                          title="ডুপ্লিকেট করুন"
                          className="p-1 text-slate-400 hover:text-indigo-600 rounded cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {pages.length > 1 && (
                          <button
                            type="button"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              onDeletePage(page.id);
                              if (editingPage?.id === page.id) {
                                const remaining = pages.filter((p) => p.id !== page.id);
                                setEditingPage(remaining[0] ? JSON.parse(JSON.stringify(remaining[0])) : null);
                              }
                            }}
                            title="মুছে ফেলুন"
                            className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* GitHub Actions Multi-Page Config Export */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
              <button
                type="button"
                onClick={handleExportWorkflowConfig}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors shadow-xs cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>GitHub Workflow Export (pages_config.json)</span>
              </button>
              <p className="text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
                ডাউনলোড করে GitHub রেপোর <code className="font-mono text-slate-700 dark:text-slate-300">pipeline/pages_config.json</code> এ রাখুন — সব পেজের ডিজাইন ও লোগো অটো-পাইপলাইনে কাজ করবে (টোকেন GitHub Secrets থেকে নেওয়া হবে)।
              </p>
            </div>
          </div>

          {/* Right Column: Edit / Create Form */}
          <div className="lg:col-span-8 p-6">
            {editingPage ? (
              <form onSubmit={handleSaveDraft} className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <Edit3 className="w-4 h-4 text-indigo-600" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {pages.some((p) => p.id === editingPage.id)
                        ? `"${editingPage.name}" এডিট করুন`
                        : 'নতুন নিউজ পেজ সেটআপ'}
                    </h3>
                  </div>

                  {savedToast && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{savedToast}</span>
                    </span>
                  )}
                </div>

                {/* 1. Identity: Name, Tagline, Website, Logo Upload */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                  {/* Logo Uploader */}
                  <div className="md:col-span-4 space-y-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                      পেজ / পত্রিকার লোগো (Logo)
                    </label>
                    <div className="p-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 flex flex-col items-center gap-2.5">
                      <div className="w-20 h-20 rounded-xl border border-slate-200 dark:border-slate-800 bg-white p-1.5 flex items-center justify-center overflow-hidden shadow-sm">
                        <img
                          src={editingPage.logoUrl || DEFAULT_LOGO_URL}
                          alt="Logo Preview"
                          className="w-full h-full object-contain"
                        />
                      </div>

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        onChange={handleLogoFileChange}
                        className="hidden"
                      />

                      <div className="flex items-center gap-1.5 w-full">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer transition-colors"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>লোগো আপলোড</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingPage({ ...editingPage, logoUrl: DEFAULT_LOGO_URL })}
                          title="ডিফল্ট লোগো"
                          className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <input
                        type="text"
                        value={editingPage.logoUrl.startsWith('data:') ? '' : editingPage.logoUrl}
                        onChange={(e) => setEditingPage({ ...editingPage, logoUrl: e.target.value })}
                        placeholder="অথবা লোগো Image URL পেস্ট করুন..."
                        className="w-full px-2.5 py-1.5 text-[11px] font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  {/* Text Fields */}
                  <div className="md:col-span-8 space-y-3">
                    <div>
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        পত্রিকা / পেজের নাম (Paper Name) *
                      </label>
                      <input
                        type="text"
                        required
                        value={editingPage.name}
                        onChange={(e) => setEditingPage({ ...editingPage, name: e.target.value })}
                        placeholder="যেমন: দৈনিক বাংলা বার্তা / Amar Desh / Dhaka Post"
                        className="w-full px-3 py-2 text-sm font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                          ট্যাগলাইন / স্লোগান (Tagline)
                        </label>
                        <input
                          type="text"
                          value={editingPage.tagline}
                          onChange={(e) => setEditingPage({ ...editingPage, tagline: e.target.value })}
                          placeholder="সত্যের সন্ধানে নির্ভীক"
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                          ওয়েবসাইট লেবেল (Footer Domain)
                        </label>
                        <input
                          type="text"
                          value={editingPage.websiteLabel}
                          onChange={(e) => setEditingPage({ ...editingPage, websiteLabel: e.target.value })}
                          placeholder="example.com"
                          className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>

                    {/* Logo Shape & Options */}
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="text-slate-600 dark:text-slate-400 font-medium">লোগো শেপ:</span>
                        {(['rounded', 'circle', 'square'] as const).map((shape) => (
                          <button
                            key={shape}
                            type="button"
                            onClick={() =>
                              setEditingPage({
                                ...editingPage,
                                designConfig: { ...editingPage.designConfig, logoShape: shape },
                              })
                            }
                            className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer ${
                              editingPage.designConfig.logoShape === shape
                                ? 'bg-indigo-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {shape === 'rounded' ? 'রাউন্ডেড' : shape === 'circle' ? 'বৃত্তাকার' : 'বর্গাকার'}
                          </button>
                        ))}
                      </div>

                      <label className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editingPage.designConfig.logoBgTransparent}
                          onChange={(e) =>
                            setEditingPage({
                              ...editingPage,
                              designConfig: {
                                ...editingPage.designConfig,
                                logoBgTransparent: e.target.checked,
                              },
                            })
                          }
                          className="rounded accent-indigo-600"
                        />
                        <span>স্বচ্ছ লোগো ব্যাকগ্রাউন্ড</span>
                      </label>
                    </div>
                  </div>
                </div>

                {/* 2. Photocard Styles (Default + Multi-Style Selection) */}
                <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                      <Layers className="w-4 h-4 text-indigo-600" />
                      <span>ফটো কার্ড ডিজাইন স্টাইল (প্রাথমিক + মাল্টিপল স্টাইল সিলেকশন)</span>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      ক্লিক করে প্রাথমিক স্টাইল বাছুন, চেকবক্সে মাল্টি-কার্ড ব্যাচের জন্য একাধিক স্টাইল দিন
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {PHOTO_FRAME_OPTIONS.map((opt) => {
                      const isPrimary = editingPage.defaultFrameStyle === opt.id;
                      const isBatchEnabled = (editingPage.enabledFrameStyles || []).includes(opt.id);
                      return (
                        <div
                          key={opt.id}
                          onClick={() => {
                            const existing = editingPage.enabledFrameStyles || [];
                            setEditingPage({
                              ...editingPage,
                              defaultFrameStyle: opt.id,
                              enabledFrameStyles: existing.includes(opt.id) ? existing : [...existing, opt.id],
                            });
                          }}
                          className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                            isPrimary
                              ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30 ring-1 ring-indigo-500/30'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                              {opt.nameBn}
                            </span>
                            <label
                              onClick={(ev) => ev.stopPropagation()}
                              className="flex items-center gap-1 text-[10px] text-slate-500 cursor-pointer shrink-0"
                              title="মাল্টি-স্টাইল ব্যাচে রাখুন"
                            >
                              <input
                                type="checkbox"
                                checked={isBatchEnabled}
                                onChange={() => toggleEnabledFrameStyle(opt.id)}
                                className="rounded accent-indigo-600"
                              />
                              <span>ব্যবহার</span>
                            </label>
                          </div>
                          <div className="mt-1 flex items-center justify-between text-[10px]">
                            <span className="text-slate-500">{opt.name}</span>
                            {isPrimary && (
                              <span className="font-bold text-indigo-600 dark:text-indigo-400">★ প্রাইমারি</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Theme Colors & Presets */}
                <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                    <Palette className="w-4 h-4 text-indigo-600" />
                    <span>কালার থিম ও ডিজাইন কাস্টমাইজেশন</span>
                  </div>

                  {/* Quick Theme Presets */}
                  <div className="flex flex-wrap gap-2">
                    {COLOR_THEME_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          setEditingPage({
                            ...editingPage,
                            designConfig: {
                              ...editingPage.designConfig,
                              headerBgColor: preset.headerBgColor,
                              accentColor: preset.accentColor,
                              cardBgColor: preset.cardBgColor,
                              headlineColor: preset.headlineColor,
                            },
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-indigo-400 text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
                      >
                        <span
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: preset.headerBgColor }}
                        />
                        <span
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: preset.accentColor }}
                        />
                        <span>{preset.name}</span>
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { key: 'headerBgColor', label: 'হেডার ও ফ্রেম কালার' },
                      { key: 'accentColor', label: 'অ্যাকসেন্ট / ব্যাজ কালার' },
                      { key: 'cardBgColor', label: 'কার্ড ব্যাকগ্রাউন্ড' },
                      { key: 'headlineColor', label: 'হেডলাইন টেক্সট কালার' },
                    ].map((field) => (
                      <div key={field.key} className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block">
                          {field.label}
                        </label>
                        <div className="flex items-center gap-2 p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                          <input
                            type="color"
                            value={(editingPage.designConfig as any)[field.key]}
                            onChange={(e) =>
                              setEditingPage({
                                ...editingPage,
                                designConfig: {
                                  ...editingPage.designConfig,
                                  [field.key]: e.target.value,
                                },
                              })
                            }
                            className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent p-0"
                          />
                          <span className="text-[11px] font-mono text-slate-700 dark:text-slate-300 uppercase">
                            {(editingPage.designConfig as any)[field.key]}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 4. Optional Page-Specific Facebook Credentials */}
                <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                      <Share2 className="w-4 h-4 text-blue-600" />
                      <span>এই পেজের জন্য আলাদা Facebook Page ও Website সেটিংস (ঐচ্ছিক)</span>
                    </div>
                    <span className="text-[10px] text-slate-500">খালি রাখলে গ্লোবাল Live Keys ব্যবহার হবে</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        Facebook Page ID
                      </label>
                      <input
                        type="text"
                        value={editingPage.fbPageId || ''}
                        onChange={(e) => setEditingPage({ ...editingPage, fbPageId: e.target.value })}
                        placeholder="গ্লোবাল ব্যবহার করতে খালি রাখুন"
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        Page Access Token
                      </label>
                      <input
                        type="password"
                        value={editingPage.fbAccessToken || ''}
                        onChange={(e) => setEditingPage({ ...editingPage, fbAccessToken: e.target.value })}
                        placeholder="EAA..."
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        Website Base URL (CTA Link)
                      </label>
                      <input
                        type="text"
                        value={editingPage.websiteBaseUrl || ''}
                        onChange={(e) => setEditingPage({ ...editingPage, websiteBaseUrl: e.target.value })}
                        placeholder="https://example.com"
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>

                {logoUploadError && (
                  <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                    {logoUploadError}
                  </div>
                )}

                {/* Form Actions */}
                <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer transition-colors"
                  >
                    বন্ধ করুন
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm cursor-pointer transition-colors"
                  >
                    <Check className="w-4 h-4" />
                    <span>সংরক্ষণ করুন ও চালু করুন</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-3 text-slate-500">
                <Sparkles className="w-8 h-8 text-indigo-500" />
                <p className="text-sm font-medium">বাম পাশ থেকে একটি নিউজ পেজ সিলেক্ট করুন অথবা নতুন পেজ তৈরি করুন।</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
