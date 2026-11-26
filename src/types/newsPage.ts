import type {
  CardAspectRatio,
  LogoShape,
  PhotoCardRenderOptions,
  PhotoFrameStyle,
} from '../utils/photoCardRenderer';

export interface PhotoCardDesignConfig {
  headerBgColor: string;
  accentColor: string;
  cardBgColor: string;
  headlineColor: string;
  aspectRatio: CardAspectRatio;
  headlineScale: number;
  showBrandText: boolean;
  showDate: boolean;
  showCategory: boolean;
  showWebsiteFooter: boolean;
  logoShape: LogoShape;
  logoBgTransparent: boolean;
}

export interface NewsPageProfile {
  id: string;
  name: string;
  tagline: string;
  websiteLabel: string;
  logoUrl: string;
  defaultFrameStyle: PhotoFrameStyle;
  enabledFrameStyles: PhotoFrameStyle[];
  designConfig: PhotoCardDesignConfig;
  fbPageId?: string;
  fbAccessToken?: string;
  websiteBaseUrl?: string;
}

export const COLOR_THEME_PRESETS: {
  id: string;
  name: string;
  headerBgColor: string;
  accentColor: string;
  cardBgColor: string;
  headlineColor: string;
}[] = [
  {
    id: 'navy_editorial',
    name: 'নেভি এডিটোরিয়াল',
    headerBgColor: '#0b1422',
    accentColor: '#dc2626',
    cardBgColor: '#ffffff',
    headlineColor: '#0f172a',
  },
  {
    id: 'crimson_breaking',
    name: 'ক্রিমসন ব্রেকিং',
    headerBgColor: '#7f1d1d',
    accentColor: '#f59e0b',
    cardBgColor: '#ffffff',
    headlineColor: '#111827',
  },
  {
    id: 'emerald_bangla',
    name: 'বাংলা সবুজ',
    headerBgColor: '#064e3b',
    accentColor: '#e11d48',
    cardBgColor: '#ffffff',
    headlineColor: '#0f172a',
  },
  {
    id: 'royal_indigo',
    name: 'রয়্যাল ইন্ডিগো',
    headerBgColor: '#1e1b4b',
    accentColor: '#4f46e5',
    cardBgColor: '#f8fafc',
    headlineColor: '#0f172a',
  },
  {
    id: 'classic_cream',
    name: 'ক্লাসিক প্রিন্ট',
    headerBgColor: '#18181b',
    accentColor: '#b91c1c',
    cardBgColor: '#fffdf7',
    headlineColor: '#18181b',
  },
  {
    id: 'noir_dark',
    name: 'ডার্ক নাইট',
    headerBgColor: '#09090b',
    accentColor: '#ef4444',
    cardBgColor: '#111827',
    headlineColor: '#f8fafc',
  },
];

export const DEFAULT_DESIGN_CONFIG: PhotoCardDesignConfig = {
  headerBgColor: '#0b1422',
  accentColor: '#dc2626',
  cardBgColor: '#ffffff',
  headlineColor: '#0f172a',
  aspectRatio: '1080x1180',
  headlineScale: 1.0,
  showBrandText: true,
  showDate: true,
  showCategory: true,
  showWebsiteFooter: true,
  logoShape: 'rounded',
  logoBgTransparent: false,
};

export const DEFAULT_LOGO_URL = '/assets/aistudio/image_77ccc39f.png';

export const DEFAULT_NEWS_PAGE: NewsPageProfile = {
  id: 'page_potrica_default',
  name: 'Potrica',
  tagline: 'সত্য ও বস্তুনিষ্ঠ সংবাদ',
  websiteLabel: 'potrica.com',
  logoUrl: DEFAULT_LOGO_URL,
  defaultFrameStyle: 'potrica_header',
  enabledFrameStyles: ['potrica_header', 'potrica_magazine', 'classic_print'],
  designConfig: { ...DEFAULT_DESIGN_CONFIG },
  fbPageId: '',
  fbAccessToken: '',
  websiteBaseUrl: '',
};

const STORAGE_PAGES_KEY = 'potrica_news_pages_v1';
const STORAGE_ACTIVE_PAGE_KEY = 'potrica_active_page_id_v1';

export function loadNewsPages(): NewsPageProfile[] {
  try {
    const raw = localStorage.getItem(STORAGE_PAGES_KEY);
    if (!raw) return [DEFAULT_NEWS_PAGE];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [DEFAULT_NEWS_PAGE];
    }
    return parsed.map((p: any) => ({
      ...DEFAULT_NEWS_PAGE,
      ...p,
      designConfig: {
        ...DEFAULT_DESIGN_CONFIG,
        ...(p.designConfig || {}),
      },
      enabledFrameStyles:
        Array.isArray(p.enabledFrameStyles) && p.enabledFrameStyles.length > 0
          ? p.enabledFrameStyles
          : [p.defaultFrameStyle || 'potrica_header'],
    }));
  } catch {
    return [DEFAULT_NEWS_PAGE];
  }
}

export function saveNewsPages(pages: NewsPageProfile[]): void {
  try {
    localStorage.setItem(STORAGE_PAGES_KEY, JSON.stringify(pages));
  } catch (e) {
    console.warn('Failed to persist news pages to localStorage:', e);
  }
}

export function loadActivePageId(pages: NewsPageProfile[]): string {
  try {
    const savedId = localStorage.getItem(STORAGE_ACTIVE_PAGE_KEY);
    if (savedId && pages.some((p) => p.id === savedId)) {
      return savedId;
    }
  } catch {}
  return pages[0]?.id || DEFAULT_NEWS_PAGE.id;
}

export function saveActivePageId(pageId: string): void {
  try {
    localStorage.setItem(STORAGE_ACTIVE_PAGE_KEY, pageId);
  } catch {}
}

export function buildRenderOptionsFromPage(
  page: NewsPageProfile,
  overrides: Partial<PhotoCardRenderOptions> = {}
): PhotoCardRenderOptions {
  return {
    brandName: page.name,
    tagline: page.tagline,
    websiteLabel: page.websiteLabel,
    logoUrl: page.logoUrl || DEFAULT_LOGO_URL,
    frameStyle: overrides.frameStyle || page.defaultFrameStyle || 'potrica_header',
    aspectRatio: overrides.aspectRatio || page.designConfig.aspectRatio || '1080x1180',
    headerBgColor: page.designConfig.headerBgColor,
    accentColor: page.designConfig.accentColor,
    cardBgColor: page.designConfig.cardBgColor,
    headlineColor: page.designConfig.headlineColor,
    headlineScale: page.designConfig.headlineScale,
    showBrandText: page.designConfig.showBrandText,
    showDate: page.designConfig.showDate,
    showCategory: page.designConfig.showCategory,
    showWebsiteFooter: page.designConfig.showWebsiteFooter,
    logoShape: page.designConfig.logoShape,
    logoBgTransparent: page.designConfig.logoBgTransparent,
    ...overrides,
  };
}

/**
 * Compresses & resizes an uploaded logo image file into a compact PNG Data URL (max 256px)
 * so custom logos store safely inside localStorage without hitting quota limits.
 */
export function resizeLogoFileToDataUrl(file: File, maxSize = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ফাইল পড়তে সমস্যা হয়েছে'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('সঠিক ইমেজ ফাইল নয়'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.clearRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/png', 0.92));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
