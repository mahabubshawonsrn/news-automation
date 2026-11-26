import { SampleArticle } from '../data/sampleArticles';

export type PhotoFrameStyle =
  | 'potrica_header'      // 1. Editorial Header Bar + White Headline Panel + Bottom Photo
  | 'potrica_magazine'    // 2. Top Photo + Floating Brand Badge + White Card
  | 'potrica_cinematic'   // 3. Full-bleed Photo + Dark Gradient Scrim + Kicker Line
  | 'potrica_broadcast'   // 4. TV Studio Lower-Third Banner + Ticker Strip
  | 'classic_print'       // 5. Classic Broadsheet Print Masthead + Framed Photo
  | 'bold_split'          // 6. Bold Colored Top Block + Framed Lower Photo
  | 'quote_spotlight';    // 7. Editorial Framed Border + Spotlight Card

export interface PhotoFrameOption {
  id: PhotoFrameStyle;
  name: string;
  nameBn: string;
  badge: string;
  description: string;
  isDefault?: boolean;
}

export const PHOTO_FRAME_OPTIONS: PhotoFrameOption[] = [
  {
    id: 'potrica_header',
    name: 'Editorial Header Bar',
    nameBn: 'এডিটরিয়াল হেডার',
    badge: 'ডিফল্ট',
    description: 'শীর্ষে ব্র্যান্ড হেডার বার ও লোগো, মাঝে পরিচ্ছন্ন হেডলাইন প্যানেল এবং নিচে মূল ছবি।',
    isDefault: true,
  },
  {
    id: 'potrica_magazine',
    name: 'Modern Magazine Split',
    nameBn: 'মডার্ন ম্যাগাজিন',
    badge: 'ম্যাগাজিন',
    description: 'উপরে পুরো ছবি এবং নিচে ভাসমান পেপার ব্র্যান্ড ব্যাজ, ক্যাটাগরি ও হেডলাইন কার্ড।',
  },
  {
    id: 'potrica_cinematic',
    name: 'Cinematic Dark Scrim',
    nameBn: 'সিনেমাটিক ডার্ক',
    badge: 'ব্রেকিং',
    description: 'ফুল-স্ক্রিন ছবি ও ডার্ক গ্রেডিয়েন্ট স্ক্রিম, অ্যাকসেন্ট কিকার ও ড্রপ শ্যাডো টেক্সট।',
  },
  {
    id: 'potrica_broadcast',
    name: 'Broadcast TV Studio',
    nameBn: 'ব্রডকাস্ট স্টুডিও',
    badge: 'স্টুডিও',
    description: 'টেলিভিশন নিউজ স্টুডিও স্টাইল টিকার বার, লোয়ার-থার্ড ব্যানার ও লোগো লেআউট।',
  },
  {
    id: 'classic_print',
    name: 'Classic Print Masthead',
    nameBn: 'ক্লাসিক ডেইলি প্রিন্ট',
    badge: 'প্রিন্ট',
    description: 'ঐতিহ্যবাহী সংবাদপত্রের মাস্টহেড, ডাবল রুল বর্ডার, পেপারের নাম ও ফ্রেম করা ছবি।',
  },
  {
    id: 'bold_split',
    name: 'Bold Split Poster',
    nameBn: 'বোল্ড স্প্লিট পোস্টার',
    badge: 'পোস্টার',
    description: 'উপরে গাঢ় রঙের বোল্ড হেডলাইন ব্লক এবং নিচে ফ্রেম করা ছবি ও ওয়েবসাইট বার।',
  },
  {
    id: 'quote_spotlight',
    name: 'Editorial Spotlight Card',
    nameBn: 'স্পটলাইট কার্ড',
    badge: 'স্পটলাইট',
    description: 'চারদিকে থিম বর্ডার, কোট হাইলাইট অ্যাকসেন্ট ও প্রিমিয়াম নিউজপেপার ফুটার।',
  },
];

export type CardAspectRatio = '1080x1180' | '1200x630' | '1080x1350' | '1080x1080';
export type LogoShape = 'rounded' | 'circle' | 'square';

export interface PhotoCardRenderOptions {
  brandName?: string;
  tagline?: string;
  websiteLabel?: string;
  frameStyle?: PhotoFrameStyle;
  aspectRatio?: CardAspectRatio;
  customHeadline?: string;
  customCategory?: string;
  customDate?: string;
  logoUrl?: string;
  headerBgColor?: string;
  accentColor?: string;
  cardBgColor?: string;
  headlineColor?: string;
  headlineScale?: number;
  showBrandText?: boolean;
  showDate?: boolean;
  showCategory?: boolean;
  showWebsiteFooter?: boolean;
  logoShape?: LogoShape;
  logoBgTransparent?: boolean;
}

/**
 * Formats a Date into clean Bengali numerals and month names (e.g., "২ নভেম্বর ২০২৬")
 */
export function formatBengaliDate(date: Date = new Date()): string {
  const bengaliDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  const bengaliMonths = [
    'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
    'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'
  ];

  const day = date.getDate().toString().split('').map((d) => bengaliDigits[parseInt(d, 10)] || d).join('');
  const month = bengaliMonths[date.getMonth()];
  const year = date.getFullYear().toString().split('').map((d) => bengaliDigits[parseInt(d, 10)] || d).join('');

  return `${day} ${month} ${year}`;
}

/**
 * Helper to safely load an image from URL or Data URL, routing remote URLs through /api/image-proxy
 */
async function loadImageSafe(url: string): Promise<HTMLImageElement | null> {
  if (!url) return null;
  return new Promise((resolve) => {
    const img = new Image();
    const isData = url.startsWith('data:') || url.startsWith('blob:');
    const isRemote = url.startsWith('http://') || url.startsWith('https://');
    if (!isData) {
      img.crossOrigin = 'anonymous';
    }
    img.src = isRemote ? `/api/image-proxy?url=${encodeURIComponent(url)}` : url;

    img.onload = () => resolve(img);
    img.onerror = () => {
      if (isRemote) {
        const retryImg = new Image();
        retryImg.crossOrigin = 'anonymous';
        retryImg.src = url;
        retryImg.onload = () => resolve(retryImg);
        retryImg.onerror = () => resolve(null);
      } else {
        resolve(null);
      }
    };
  });
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let currentLine = words[0];
  for (let i = 1; i < words.length; i++) {
    const testLine = `${currentLine} ${words[i]}`;
    if (ctx.measureText(testLine).width <= maxWidth) {
      currentLine = testLine;
    } else {
      lines.push(currentLine);
      currentLine = words[i];
    }
  }
  if (currentLine) lines.push(currentLine);
  return lines;
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  fallbackStart = '#1e293b',
  fallbackEnd = '#0f172a'
) {
  if (img && img.width > 0 && img.height > 0) {
    const scale = Math.max(w / img.width, h / img.height);
    const sw = w / scale;
    const sh = h / scale;
    const sx = Math.max(0, (img.width - sw) / 2);
    const sy = Math.max(0, (img.height - sh) / 2);
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  } else {
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, fallbackStart);
    grad.addColorStop(1, fallbackEnd);
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
  }
}

function drawLogoBadge(
  ctx: CanvasRenderingContext2D,
  logoImg: HTMLImageElement | null,
  brandName: string,
  x: number,
  y: number,
  size: number,
  shape: LogoShape = 'rounded',
  transparentBg: boolean = false,
  fallbackBg: string = '#1e293b'
) {
  const radius = shape === 'circle' ? size / 2 : shape === 'square' ? 2 : Math.max(6, Math.round(size * 0.16));

  if (logoImg && logoImg.width > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, size, size, radius);
    ctx.clip();
    if (!transparentBg) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x, y, size, size);
    }
    // Contain-fit inside badge so square or rectangular logos don't clip awkwardly
    const pad = transparentBg ? 0 : Math.round(size * 0.06);
    const inner = size - pad * 2;
    const scale = Math.min(inner / logoImg.width, inner / logoImg.height);
    const dw = logoImg.width * scale;
    const dh = logoImg.height * scale;
    const dx = x + pad + (inner - dw) / 2;
    const dy = y + pad + (inner - dh) / 2;
    ctx.drawImage(logoImg, dx, dy, dw, dh);
    ctx.restore();
  } else {
    ctx.fillStyle = fallbackBg;
    ctx.beginPath();
    ctx.roundRect(x, y, size, size, radius);
    ctx.fill();
    ctx.font = `700 ${Math.round(size * 0.48)}px "Plus Jakarta Sans", "Hind Siliguri", sans-serif`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const initial = (brandName || 'P').trim().charAt(0).toUpperCase();
    ctx.fillText(initial, x + size / 2, y + size / 2 + 1);
  }
}

function drawFooterStrip(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  barH: number,
  bgColor: string,
  accentColor: string,
  brandName: string,
  tagline: string,
  websiteLabel: string
) {
  const y = height - barH;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, y, width, barH);

  ctx.fillStyle = accentColor;
  ctx.fillRect(0, y, width, 3);

  const padX = Math.round(width * 0.045);
  ctx.textBaseline = 'middle';
  ctx.font = '600 19px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';

  const leftText = tagline ? `${brandName} · ${tagline}` : brandName;
  ctx.textAlign = 'left';
  ctx.fillText(leftText, padX, y + barH / 2 + 1);

  if (websiteLabel) {
    ctx.textAlign = 'right';
    ctx.font = '700 19px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(websiteLabel, width - padX, y + barH / 2 + 1);
  }
  ctx.textAlign = 'left';
}

function isLightColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.65;
}

/**
 * Main export: Renders a high-resolution Bengali news photo card on HTML5 canvas and returns Base64 PNG.
 */
export async function renderPhotoCardBase64(
  article: SampleArticle,
  brandName: string = 'Potrica',
  aspectRatioOrOptions: CardAspectRatio | PhotoCardRenderOptions = '1080x1180'
): Promise<string> {
  const options: PhotoCardRenderOptions =
    typeof aspectRatioOrOptions === 'string'
      ? { aspectRatio: aspectRatioOrOptions }
      : aspectRatioOrOptions;

  const resolvedBrand = (options.brandName || brandName || 'Potrica').trim();
  const frameStyle: PhotoFrameStyle = options.frameStyle || 'potrica_header';
  const ratio: CardAspectRatio =
    options.aspectRatio || (frameStyle === 'potrica_header' ? '1080x1180' : '1200x630');

  let width = 1080;
  let height = 1180;
  if (ratio === '1200x630') {
    width = 1200;
    height = 630;
  } else if (ratio === '1080x1350') {
    width = 1080;
    height = 1350;
  } else if (ratio === '1080x1080') {
    width = 1080;
    height = 1080;
  }

  const normalizedOptions: Required<
    Pick<
      PhotoCardRenderOptions,
      | 'headerBgColor'
      | 'accentColor'
      | 'cardBgColor'
      | 'headlineColor'
      | 'headlineScale'
      | 'showBrandText'
      | 'showDate'
      | 'showCategory'
      | 'showWebsiteFooter'
      | 'logoShape'
      | 'logoBgTransparent'
      | 'tagline'
      | 'websiteLabel'
    >
  > & PhotoCardRenderOptions = {
    ...options,
    brandName: resolvedBrand,
    tagline: options.tagline ?? '',
    websiteLabel: options.websiteLabel ?? '',
    headerBgColor: options.headerBgColor || '#0b1422',
    accentColor: options.accentColor || '#dc2626',
    cardBgColor: options.cardBgColor || '#ffffff',
    headlineColor: options.headlineColor || '#0f172a',
    headlineScale: options.headlineScale ?? 1.0,
    showBrandText: options.showBrandText ?? true,
    showDate: options.showDate ?? true,
    showCategory: options.showCategory ?? true,
    showWebsiteFooter: options.showWebsiteFooter ?? true,
    logoShape: options.logoShape || 'rounded',
    logoBgTransparent: options.logoBgTransparent ?? false,
  };

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize canvas 2D context');

  const rawImageUrl =
    article.imageUrl ||
    'https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=1200&h=800&fit=crop';
  const logoUrl = options.logoUrl || '/assets/aistudio/image_77ccc39f.png';

  const [photoImg, logoImg] = await Promise.all([
    loadImageSafe(rawImageUrl),
    loadImageSafe(logoUrl),
  ]);

  switch (frameStyle) {
    case 'potrica_header':
      renderEditorialHeaderFrame(ctx, width, height, article, photoImg, logoImg, normalizedOptions, resolvedBrand);
      break;
    case 'potrica_magazine':
      renderMagazineFrame(ctx, width, height, article, photoImg, logoImg, normalizedOptions, resolvedBrand);
      break;
    case 'potrica_cinematic':
      renderCinematicFrame(ctx, width, height, article, photoImg, logoImg, normalizedOptions, resolvedBrand);
      break;
    case 'potrica_broadcast':
      renderBroadcastFrame(ctx, width, height, article, photoImg, logoImg, normalizedOptions, resolvedBrand);
      break;
    case 'classic_print':
      renderClassicPrintFrame(ctx, width, height, article, photoImg, logoImg, normalizedOptions, resolvedBrand);
      break;
    case 'bold_split':
      renderBoldSplitFrame(ctx, width, height, article, photoImg, logoImg, normalizedOptions, resolvedBrand);
      break;
    case 'quote_spotlight':
      renderSpotlightFrame(ctx, width, height, article, photoImg, logoImg, normalizedOptions, resolvedBrand);
      break;
    default:
      renderEditorialHeaderFrame(ctx, width, height, article, photoImg, logoImg, normalizedOptions, resolvedBrand);
  }

  return canvas.toDataURL('image/png', 0.95);
}

/**
 * 1. EDITORIAL HEADER BAR (DEFAULT)
 */
function renderEditorialHeaderFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  article: SampleArticle,
  photoImg: HTMLImageElement | null,
  logoImg: HTMLImageElement | null,
  options: Required<Pick<PhotoCardRenderOptions, 'headerBgColor' | 'accentColor' | 'cardBgColor' | 'headlineColor' | 'headlineScale' | 'showBrandText' | 'showDate' | 'showCategory' | 'showWebsiteFooter' | 'logoShape' | 'logoBgTransparent' | 'tagline' | 'websiteLabel'>> & PhotoCardRenderOptions,
  brandName: string
) {
  const headerHeight = Math.max(76, Math.round(height * 0.078));
  const headlinePanelHeight = Math.min(Math.round(height * 0.28), height < 750 ? 225 : 340);
  const hasFooter = options.showWebsiteFooter && Boolean(options.websiteLabel || options.tagline);
  const footerHeight = hasFooter ? 46 : 0;
  const photoStartY = headerHeight + headlinePanelHeight;
  const photoHeight = height - photoStartY - footerHeight;

  // 1. Photo bottom section
  drawCoverImage(ctx, photoImg, 0, photoStartY, width, photoHeight);

  // Subtle divider
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, photoStartY);
  ctx.lineTo(width, photoStartY);
  ctx.stroke();

  // 2. Headline Panel
  ctx.fillStyle = options.cardBgColor;
  ctx.fillRect(0, headerHeight, width, headlinePanelHeight);

  const paddingX = Math.round(width * 0.046);
  const dateStr = options.customDate || formatBengaliDate();
  const category = options.customCategory || article.generatedResult?.category || article.category || 'জাতীয়';

  let metaCursorX = paddingX;
  const metaY = headerHeight + (height < 750 ? 18 : 26);

  if (options.showCategory && category) {
    ctx.font = '700 20px "Hind Siliguri", sans-serif';
    const catW = ctx.measureText(category).width + 22;
    const catH = 30;
    ctx.fillStyle = options.accentColor;
    ctx.beginPath();
    ctx.roundRect(metaCursorX, metaY - 2, catW, catH, 6);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(category, metaCursorX + catW / 2, metaY - 2 + catH / 2 + 1);
    ctx.textAlign = 'left';
    metaCursorX += catW + 14;
  }

  if (options.showDate) {
    ctx.font = '600 23px "Hind Siliguri", system-ui, sans-serif';
    ctx.fillStyle = isLightColor(options.cardBgColor) ? '#475569' : '#cbd5e1';
    ctx.textBaseline = 'top';
    ctx.fillText(dateStr, metaCursorX, metaY + 1);
  }

  // Headline
  const headline = options.customHeadline || article.generatedResult?.fbHeadline || article.title;
  const baseSize = width >= 1080 && height >= 900 ? 45 : 37;
  const headlineFontSize = Math.round(baseSize * options.headlineScale);
  ctx.font = `700 ${headlineFontSize}px "Hind Siliguri", system-ui, sans-serif`;
  ctx.fillStyle = options.headlineColor;
  const maxTextWidth = width - paddingX * 2;
  const lineHeight = Math.round(headlineFontSize * 1.3);
  const lines = wrapText(ctx, headline, maxTextWidth);

  const textStartY = headerHeight + (options.showDate || options.showCategory ? (height < 750 ? 54 : 68) : 28);
  ctx.textBaseline = 'top';
  lines.slice(0, height < 750 ? 2 : 3).forEach((line, idx) => {
    ctx.fillText(line, paddingX, textStartY + idx * lineHeight);
  });

  // 3. Top Header Bar
  ctx.fillStyle = options.headerBgColor;
  ctx.fillRect(0, 0, width, headerHeight);

  // Accent bottom border under header
  ctx.fillStyle = options.accentColor;
  ctx.fillRect(0, headerHeight - 3, width, 3);

  const iconY = Math.round(headerHeight / 2);
  const hamburgerX = paddingX;
  ctx.fillStyle = '#FFFFFF';
  const barW = 26;
  const barH = 3.2;
  [-8, 0, 8].forEach((offset) => {
    ctx.beginPath();
    ctx.roundRect(hamburgerX, iconY + offset - barH / 2, barW, barH, 1.5);
    ctx.fill();
  });

  // Custom Logo Badge
  const logoBoxSize = Math.round(headerHeight * 0.64);
  const logoBoxX = hamburgerX + barW + 18;
  const logoBoxY = Math.round((headerHeight - logoBoxSize) / 2);

  drawLogoBadge(
    ctx,
    logoImg,
    brandName,
    logoBoxX,
    logoBoxY,
    logoBoxSize,
    options.logoShape,
    options.logoBgTransparent
  );

  // Paper / Brand Name beside logo
  if (options.showBrandText && brandName) {
    ctx.font = `800 ${Math.round(headerHeight * 0.34)}px "Plus Jakarta Sans", "Hind Siliguri", sans-serif`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(brandName, logoBoxX + logoBoxSize + 14, iconY + 1);
  }

  // Right Side Icons (Search & News Globe)
  const searchCenterX = width - paddingX - 16;
  const searchCenterY = iconY;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(searchCenterX - 4, searchCenterY - 4, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(searchCenterX + 4, searchCenterY + 4);
  ctx.lineTo(searchCenterX + 11, searchCenterY + 11);
  ctx.stroke();

  const globeCenterX = searchCenterX - 48;
  const globeCenterY = iconY;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(globeCenterX, globeCenterY, 14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(globeCenterX, globeCenterY, 14, 5.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(globeCenterX, globeCenterY - 14);
  ctx.lineTo(globeCenterX, globeCenterY + 14);
  ctx.stroke();

  if (hasFooter) {
    drawFooterStrip(
      ctx,
      width,
      height,
      footerHeight,
      options.headerBgColor,
      options.accentColor,
      brandName,
      options.tagline,
      options.websiteLabel
    );
  }
}

/**
 * 2. MODERN MAGAZINE SPLIT CARD
 */
function renderMagazineFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  article: SampleArticle,
  photoImg: HTMLImageElement | null,
  logoImg: HTMLImageElement | null,
  options: Required<Pick<PhotoCardRenderOptions, 'headerBgColor' | 'accentColor' | 'cardBgColor' | 'headlineColor' | 'headlineScale' | 'showBrandText' | 'showDate' | 'showCategory' | 'showWebsiteFooter' | 'logoShape' | 'logoBgTransparent' | 'tagline' | 'websiteLabel'>> & PhotoCardRenderOptions,
  brandName: string
) {
  const hasFooter = options.showWebsiteFooter && Boolean(options.websiteLabel || options.tagline);
  const footerH = hasFooter ? 46 : 0;
  const usableHeight = height - footerH;
  const photoHeight = Math.round(usableHeight * 0.58);
  const cardHeight = usableHeight - photoHeight;

  drawCoverImage(ctx, photoImg, 0, 0, width, photoHeight);

  // Card
  ctx.fillStyle = options.cardBgColor;
  ctx.fillRect(0, photoHeight, width, cardHeight);

  // Divider line
  ctx.strokeStyle = options.accentColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, photoHeight);
  ctx.lineTo(width, photoHeight);
  ctx.stroke();

  const paddingX = Math.round(width * 0.05);

  // Floating Brand Badge
  const badgeH = 52;
  const logoSize = 36;
  ctx.font = '800 21px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
  const brandLabel = options.showBrandText ? brandName : '';
  const textW = brandLabel ? ctx.measureText(brandLabel).width : 0;
  const badgeW = logoSize + (brandLabel ? textW + 32 : 16);
  const badgeY = photoHeight - badgeH / 2;

  ctx.fillStyle = options.headerBgColor;
  ctx.beginPath();
  ctx.roundRect(paddingX, badgeY, badgeW, badgeH, 10);
  ctx.fill();

  drawLogoBadge(
    ctx,
    logoImg,
    brandName,
    paddingX + 8,
    badgeY + 8,
    logoSize,
    options.logoShape,
    options.logoBgTransparent
  );

  if (brandLabel) {
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(brandLabel, paddingX + logoSize + 18, badgeY + badgeH / 2 + 1);
  }

  // Category & Date right side
  const category = options.customCategory || article.generatedResult?.category || article.category || 'জাতীয়';
  const dateStr = options.customDate || formatBengaliDate();
  const metaParts: string[] = [];
  if (options.showCategory && category) metaParts.push(category);
  if (options.showDate && dateStr) metaParts.push(dateStr);

  if (metaParts.length > 0) {
    ctx.font = '700 20px "Hind Siliguri", sans-serif';
    ctx.fillStyle = options.accentColor;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(metaParts.join(' · '), width - paddingX, photoHeight + 28);
    ctx.textAlign = 'left';
  }

  // Headline
  const headline = options.customHeadline || article.generatedResult?.fbHeadline || article.title;
  const baseSize = width >= 1080 && height >= 900 ? 44 : 36;
  const headlineFontSize = Math.round(baseSize * options.headlineScale);
  ctx.font = `700 ${headlineFontSize}px "Hind Siliguri", system-ui, sans-serif`;
  ctx.fillStyle = options.headlineColor;
  const maxTextWidth = width - paddingX * 2 - 24;
  const lineHeight = Math.round(headlineFontSize * 1.32);
  const lines = wrapText(ctx, headline, maxTextWidth).slice(0, height < 750 ? 2 : 3);

  const textStartY = photoHeight + (height < 750 ? 54 : 68);
  const kickerH = Math.max(48, lines.length * lineHeight - 8);
  ctx.fillStyle = options.accentColor;
  ctx.beginPath();
  ctx.roundRect(paddingX, textStartY + 4, 7, kickerH, 3.5);
  ctx.fill();

  ctx.fillStyle = options.headlineColor;
  ctx.textBaseline = 'top';
  lines.forEach((line, idx) => {
    ctx.fillText(line, paddingX + 20, textStartY + idx * lineHeight);
  });

  if (hasFooter) {
    drawFooterStrip(
      ctx,
      width,
      height,
      footerH,
      options.headerBgColor,
      options.accentColor,
      brandName,
      options.tagline,
      options.websiteLabel
    );
  }
}

/**
 * 3. CINEMATIC DARK SCRIM
 */
function renderCinematicFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  article: SampleArticle,
  photoImg: HTMLImageElement | null,
  logoImg: HTMLImageElement | null,
  options: Required<Pick<PhotoCardRenderOptions, 'headerBgColor' | 'accentColor' | 'cardBgColor' | 'headlineColor' | 'headlineScale' | 'showBrandText' | 'showDate' | 'showCategory' | 'showWebsiteFooter' | 'logoShape' | 'logoBgTransparent' | 'tagline' | 'websiteLabel'>> & PhotoCardRenderOptions,
  brandName: string
) {
  drawCoverImage(ctx, photoImg, 0, 0, width, height, '#0f172a', '#020617');

  // Dark Gradient Scrim
  const startGradY = height * 0.32;
  const scrim = ctx.createLinearGradient(0, startGradY, 0, height);
  scrim.addColorStop(0, 'rgba(0, 0, 0, 0)');
  scrim.addColorStop(0.32, 'rgba(0, 0, 0, 0.56)');
  scrim.addColorStop(0.75, 'rgba(0, 0, 0, 0.92)');
  scrim.addColorStop(1, 'rgba(0, 0, 0, 0.98)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, startGradY, width, height - startGradY);

  // Top vignette
  const topVignette = ctx.createLinearGradient(0, 0, 0, height * 0.22);
  topVignette.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  topVignette.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = topVignette;
  ctx.fillRect(0, 0, width, height * 0.22);

  const paddingX = Math.round(width * 0.05);
  const topY = 38;
  const logoSize = 52;

  drawLogoBadge(
    ctx,
    logoImg,
    brandName,
    paddingX,
    topY,
    logoSize,
    options.logoShape,
    options.logoBgTransparent
  );

  if (options.showBrandText && brandName) {
    ctx.font = '800 25px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(brandName, paddingX + logoSize + 14, topY + logoSize / 2);
  }

  // Category Pill
  const category = options.customCategory || article.generatedResult?.category || article.category || 'ব্রেকিং';
  if (options.showCategory && category) {
    ctx.font = '700 20px "Hind Siliguri", sans-serif';
    const catW = ctx.measureText(category).width + 32;
    const catH = 40;
    ctx.fillStyle = options.accentColor;
    ctx.beginPath();
    ctx.roundRect(width - paddingX - catW, topY + 6, catW, catH, 8);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(category, width - paddingX - catW / 2, topY + 6 + catH / 2 + 1);
    ctx.textAlign = 'left';
  }

  // Headline
  const headline = options.customHeadline || article.generatedResult?.fbHeadline || article.title;
  const baseSize = width >= 1080 && height >= 900 ? 48 : 38;
  const headlineFontSize = Math.round(baseSize * options.headlineScale);
  ctx.font = `700 ${headlineFontSize}px "Hind Siliguri", system-ui, sans-serif`;
  const maxTextWidth = width - paddingX * 2 - 26;
  const lineHeight = Math.round(headlineFontSize * 1.32);
  const lines = wrapText(ctx, headline, maxTextWidth).slice(0, height < 750 ? 3 : 4);

  const bottomPad = options.showDate || (options.showWebsiteFooter && options.websiteLabel) ? 86 : 52;
  const textStartY = height - lines.length * lineHeight - bottomPad;
  const kickerH = lines.length * lineHeight;

  ctx.fillStyle = options.accentColor;
  ctx.beginPath();
  ctx.roundRect(paddingX, textStartY, 8, kickerH, 4);
  ctx.fill();

  ctx.textBaseline = 'top';
  lines.forEach((line, idx) => {
    const lineY = textStartY + idx * lineHeight;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.fillText(line, paddingX + 24 + 2, lineY + 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(line, paddingX + 24, lineY);
  });

  // Meta bottom line (date & website)
  const metaY = height - 42;
  ctx.font = '600 19px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
  ctx.textBaseline = 'middle';
  if (options.showDate) {
    ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.textAlign = 'left';
    ctx.fillText(options.customDate || formatBengaliDate(), paddingX + 24, metaY);
  }
  if (options.showWebsiteFooter && (options.websiteLabel || options.tagline)) {
    ctx.fillStyle = '#facc15';
    ctx.textAlign = 'right';
    ctx.fillText(options.websiteLabel || options.tagline, width - paddingX, metaY);
  }
  ctx.textAlign = 'left';
}

/**
 * 4. BROADCAST TV STUDIO BANNER
 */
function renderBroadcastFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  article: SampleArticle,
  photoImg: HTMLImageElement | null,
  logoImg: HTMLImageElement | null,
  options: Required<Pick<PhotoCardRenderOptions, 'headerBgColor' | 'accentColor' | 'cardBgColor' | 'headlineColor' | 'headlineScale' | 'showBrandText' | 'showDate' | 'showCategory' | 'showWebsiteFooter' | 'logoShape' | 'logoBgTransparent' | 'tagline' | 'websiteLabel'>> & PhotoCardRenderOptions,
  brandName: string
) {
  const photoHeight = Math.round(height * 0.68);
  const bannerHeight = height - photoHeight;
  const tickerHeight = 46;

  drawCoverImage(ctx, photoImg, 0, 0, width, photoHeight);

  // Top-right Live Brand Watermark inside TV frame
  const paddingX = Math.round(width * 0.042);
  if (options.showBrandText && brandName) {
    ctx.font = '800 19px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
    const bw = ctx.measureText(brandName).width + 32;
    ctx.fillStyle = 'rgba(11, 20, 34, 0.82)';
    ctx.beginPath();
    ctx.roundRect(width - paddingX - bw, 28, bw, 36, 8);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(brandName, width - paddingX - bw / 2, 46);
    ctx.textAlign = 'left';
  }

  // Crimson/Accent Ticker Bar
  ctx.fillStyle = options.accentColor;
  ctx.fillRect(0, photoHeight, width, tickerHeight);

  const dateStr = options.customDate || formatBengaliDate();
  const category = options.customCategory || article.generatedResult?.category || article.category || 'বিশেষ প্রতিবেদন';
  const tickerParts = [options.showCategory ? `🔴 ${category}` : '🔴 সংবাদ আপডেট'];
  if (options.showDate) tickerParts.push(dateStr);

  ctx.font = '700 20px "Hind Siliguri", sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(tickerParts.join(' · '), paddingX, photoHeight + tickerHeight / 2 + 1);

  if (options.showWebsiteFooter && options.websiteLabel) {
    ctx.textAlign = 'right';
    ctx.font = '700 18px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
    ctx.fillText(options.websiteLabel, width - paddingX, photoHeight + tickerHeight / 2 + 1);
    ctx.textAlign = 'left';
  }

  // Lower Third Banner
  const lowerY = photoHeight + tickerHeight;
  const lowerH = bannerHeight - tickerHeight;
  ctx.fillStyle = options.headerBgColor;
  ctx.fillRect(0, lowerY, width, lowerH);

  const logoBoxSize = Math.min(lowerH - 34, 88);
  const logoBoxY = lowerY + Math.round((lowerH - logoBoxSize) / 2);

  drawLogoBadge(
    ctx,
    logoImg,
    brandName,
    paddingX,
    logoBoxY,
    logoBoxSize,
    options.logoShape,
    options.logoBgTransparent
  );

  // Headline
  const headline = options.customHeadline || article.generatedResult?.fbHeadline || article.title;
  const headlineX = paddingX + logoBoxSize + 24;
  const maxTextWidth = width - headlineX - paddingX;
  const baseSize = width >= 1080 && height >= 900 ? 42 : 34;
  const headlineFontSize = Math.round(baseSize * options.headlineScale);
  ctx.font = `700 ${headlineFontSize}px "Hind Siliguri", system-ui, sans-serif`;
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'top';

  const lines = wrapText(ctx, headline, maxTextWidth).slice(0, height < 750 ? 2 : 3);
  const lineHeight = Math.round(headlineFontSize * 1.28);
  const textStartY = lowerY + Math.max(18, (lowerH - lines.length * lineHeight) / 2);

  lines.forEach((line, idx) => {
    ctx.fillText(line, headlineX, textStartY + idx * lineHeight);
  });
}

/**
 * 5. CLASSIC PRINT NEWSPAPER MASTHEAD
 */
function renderClassicPrintFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  article: SampleArticle,
  photoImg: HTMLImageElement | null,
  logoImg: HTMLImageElement | null,
  options: Required<Pick<PhotoCardRenderOptions, 'headerBgColor' | 'accentColor' | 'cardBgColor' | 'headlineColor' | 'headlineScale' | 'showBrandText' | 'showDate' | 'showCategory' | 'showWebsiteFooter' | 'logoShape' | 'logoBgTransparent' | 'tagline' | 'websiteLabel'>> & PhotoCardRenderOptions,
  brandName: string
) {
  // Warm editorial paper canvas
  ctx.fillStyle = options.cardBgColor;
  ctx.fillRect(0, 0, width, height);

  const padX = Math.round(width * 0.05);
  const topPad = Math.round(height * 0.032);

  // Outer fine border frame
  ctx.strokeStyle = options.headerBgColor;
  ctx.lineWidth = 4;
  ctx.strokeRect(16, 16, width - 32, height - 32);

  // Masthead row: Logo + Paper Name + Date/Category
  const logoSize = height < 750 ? 52 : 64;
  drawLogoBadge(
    ctx,
    logoImg,
    brandName,
    padX,
    topPad,
    logoSize,
    options.logoShape,
    options.logoBgTransparent
  );

  if (options.showBrandText) {
    ctx.font = `800 ${height < 750 ? 32 : 40}px "Noto Serif Bengali", "Hind Siliguri", "Plus Jakarta Sans", serif`;
    ctx.fillStyle = options.headerBgColor;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(brandName, padX + logoSize + 16, topPad + logoSize / 2 - (options.tagline ? 8 : 0));

    if (options.tagline) {
      ctx.font = '600 17px "Hind Siliguri", sans-serif';
      ctx.fillStyle = options.accentColor;
      ctx.fillText(options.tagline, padX + logoSize + 16, topPad + logoSize / 2 + 18);
    }
  }

  // Right date/category
  const dateStr = options.customDate || formatBengaliDate();
  const category = options.customCategory || article.generatedResult?.category || article.category || 'সংবাদ';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  if (options.showDate) {
    ctx.font = '600 20px "Hind Siliguri", sans-serif';
    ctx.fillStyle = isLightColor(options.cardBgColor) ? '#475569' : '#cbd5e1';
    ctx.fillText(dateStr, width - padX, topPad + logoSize / 2 - 10);
  }
  if (options.showCategory) {
    ctx.font = '700 19px "Hind Siliguri", sans-serif';
    ctx.fillStyle = options.accentColor;
    ctx.fillText(category, width - padX, topPad + logoSize / 2 + 16);
  }
  ctx.textAlign = 'left';

  // Classic Double Rule Line
  const ruleY = topPad + logoSize + 16;
  ctx.fillStyle = options.headerBgColor;
  ctx.fillRect(padX, ruleY, width - padX * 2, 4);
  ctx.fillStyle = options.accentColor;
  ctx.fillRect(padX, ruleY + 7, width - padX * 2, 2);

  // Headline Block
  const headline = options.customHeadline || article.generatedResult?.fbHeadline || article.title;
  const baseSize = width >= 1080 && height >= 900 ? 45 : 35;
  const headlineFontSize = Math.round(baseSize * options.headlineScale);
  ctx.font = `700 ${headlineFontSize}px "Hind Siliguri", "Noto Serif Bengali", sans-serif`;
  ctx.fillStyle = options.headlineColor;
  ctx.textBaseline = 'top';
  const lines = wrapText(ctx, headline, width - padX * 2).slice(0, height < 750 ? 2 : 3);
  const lineHeight = Math.round(headlineFontSize * 1.28);
  const headY = ruleY + 22;

  lines.forEach((line, idx) => {
    ctx.fillText(line, padX, headY + idx * lineHeight);
  });

  // Framed Photo Below
  const photoTopY = headY + lines.length * lineHeight + 20;
  const footerSpace = options.showWebsiteFooter && (options.websiteLabel || options.tagline) ? 58 : 34;
  const photoH = Math.max(160, height - photoTopY - footerSpace);

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(padX, photoTopY, width - padX * 2, photoH, 12);
  ctx.clip();
  drawCoverImage(ctx, photoImg, padX, photoTopY, width - padX * 2, photoH);
  ctx.restore();

  // Bottom bar inside print border
  if (options.showWebsiteFooter && (options.websiteLabel || options.tagline)) {
    ctx.font = '600 18px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
    ctx.fillStyle = options.headerBgColor;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    const footerLine = [brandName, options.websiteLabel].filter(Boolean).join('  •  ');
    ctx.fillText(footerLine, width / 2, height - 36);
    ctx.textAlign = 'left';
  }
}

/**
 * 6. BOLD SPLIT POSTER
 */
function renderBoldSplitFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  article: SampleArticle,
  photoImg: HTMLImageElement | null,
  logoImg: HTMLImageElement | null,
  options: Required<Pick<PhotoCardRenderOptions, 'headerBgColor' | 'accentColor' | 'cardBgColor' | 'headlineColor' | 'headlineScale' | 'showBrandText' | 'showDate' | 'showCategory' | 'showWebsiteFooter' | 'logoShape' | 'logoBgTransparent' | 'tagline' | 'websiteLabel'>> & PhotoCardRenderOptions,
  brandName: string
) {
  const splitY = Math.round(height * (height < 750 ? 0.48 : 0.43));

  // Top Bold Colored Section
  ctx.fillStyle = options.headerBgColor;
  ctx.fillRect(0, 0, width, splitY);

  // Top Accent Ribbon
  ctx.fillStyle = options.accentColor;
  ctx.fillRect(0, 0, width, 10);

  const padX = Math.round(width * 0.05);
  const topY = 30;
  const logoSize = height < 750 ? 44 : 54;

  drawLogoBadge(
    ctx,
    logoImg,
    brandName,
    padX,
    topY,
    logoSize,
    options.logoShape,
    options.logoBgTransparent
  );

  if (options.showBrandText) {
    ctx.font = '800 24px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(brandName, padX + logoSize + 14, topY + logoSize / 2);
  }

  // Category Pill on Top Right
  const category = options.customCategory || article.generatedResult?.category || article.category || 'সংবাদ';
  if (options.showCategory && category) {
    ctx.font = '700 19px "Hind Siliguri", sans-serif';
    const catW = ctx.measureText(category).width + 28;
    const catH = 36;
    ctx.fillStyle = options.accentColor;
    ctx.beginPath();
    ctx.roundRect(width - padX - catW, topY + (logoSize - catH) / 2, catW, catH, 8);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.fillText(category, width - padX - catW / 2, topY + logoSize / 2 + 1);
    ctx.textAlign = 'left';
  }

  // Bold White Headline inside top block
  const headline = options.customHeadline || article.generatedResult?.fbHeadline || article.title;
  const baseSize = width >= 1080 && height >= 900 ? 46 : 36;
  const headlineFontSize = Math.round(baseSize * options.headlineScale);
  ctx.font = `700 ${headlineFontSize}px "Hind Siliguri", sans-serif`;
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'top';
  const lines = wrapText(ctx, headline, width - padX * 2).slice(0, height < 750 ? 3 : 4);
  const lineHeight = Math.round(headlineFontSize * 1.28);
  const textStartY = topY + logoSize + 22;

  lines.forEach((line, idx) => {
    ctx.fillText(line, padX, textStartY + idx * lineHeight);
  });

  // Bottom Section: Card Base + Inset Rounded Photo
  ctx.fillStyle = options.cardBgColor;
  ctx.fillRect(0, splitY, width, height - splitY);

  const insetPad = Math.round(width * 0.036);
  const footerH = 44;
  const photoX = insetPad;
  const photoY = splitY - 18; // Slight overlap for magazine depth
  const photoW = width - insetPad * 2;
  const photoH = height - photoY - footerH - 12;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(photoX, photoY, photoW, photoH, 16);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(photoX, photoY, photoW, photoH, 16);
  ctx.clip();
  drawCoverImage(ctx, photoImg, photoX, photoY, photoW, photoH);
  ctx.restore();

  // Clean bottom bar
  const metaY = height - 28;
  ctx.font = '600 18px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = isLightColor(options.cardBgColor) ? '#334155' : '#e2e8f0';
  ctx.textBaseline = 'middle';
  if (options.showDate) {
    ctx.textAlign = 'left';
    ctx.fillText(options.customDate || formatBengaliDate(), insetPad, metaY);
  }
  if (options.showWebsiteFooter && (options.websiteLabel || options.tagline)) {
    ctx.textAlign = 'right';
    ctx.fillStyle = options.accentColor;
    ctx.font = '700 18px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
    ctx.fillText(options.websiteLabel || options.tagline, width - insetPad, metaY);
  }
  ctx.textAlign = 'left';
}

/**
 * 7. EDITORIAL SPOTLIGHT CARD
 */
function renderSpotlightFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  article: SampleArticle,
  photoImg: HTMLImageElement | null,
  logoImg: HTMLImageElement | null,
  options: Required<Pick<PhotoCardRenderOptions, 'headerBgColor' | 'accentColor' | 'cardBgColor' | 'headlineColor' | 'headlineScale' | 'showBrandText' | 'showDate' | 'showCategory' | 'showWebsiteFooter' | 'logoShape' | 'logoBgTransparent' | 'tagline' | 'websiteLabel'>> & PhotoCardRenderOptions,
  brandName: string
) {
  // Full colored outer frame canvas
  ctx.fillStyle = options.headerBgColor;
  ctx.fillRect(0, 0, width, height);

  const framePad = Math.round(width * 0.032);
  const innerW = width - framePad * 2;
  const innerH = height - framePad * 2;

  // Inner rounded card container
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(framePad, framePad, innerW, innerH, 20);
  ctx.clip();

  // Top image fills top 55% of inner card
  const imgH = Math.round(innerH * 0.56);
  drawCoverImage(ctx, photoImg, framePad, framePad, innerW, imgH);

  // Lower spotlight text card
  const bodyY = framePad + imgH;
  const bodyH = innerH - imgH;
  ctx.fillStyle = options.cardBgColor;
  ctx.fillRect(framePad, bodyY, innerW, bodyH);

  // Accent divider
  ctx.fillStyle = options.accentColor;
  ctx.fillRect(framePad, bodyY, innerW, 5);

  const innerPadX = framePad + Math.round(width * 0.038);

  // Big typographic highlight mark
  ctx.font = '900 72px Georgia, serif';
  ctx.fillStyle = options.accentColor;
  ctx.textBaseline = 'top';
  ctx.fillText('“', innerPadX - 4, bodyY + 12);

  // Category & Date chip top right of body
  const dateStr = options.customDate || formatBengaliDate();
  const category = options.customCategory || article.generatedResult?.category || article.category || 'বিশ্লেষণ';
  if (options.showCategory || options.showDate) {
    ctx.font = '700 18px "Hind Siliguri", sans-serif';
    ctx.fillStyle = options.accentColor;
    ctx.textAlign = 'right';
    const meta = [options.showCategory ? category : '', options.showDate ? dateStr : ''].filter(Boolean).join(' · ');
    ctx.fillText(meta, framePad + innerW - Math.round(width * 0.038), bodyY + 26);
    ctx.textAlign = 'left';
  }

  // Headline
  const headline = options.customHeadline || article.generatedResult?.fbHeadline || article.title;
  const baseSize = width >= 1080 && height >= 900 ? 42 : 34;
  const headlineFontSize = Math.round(baseSize * options.headlineScale);
  ctx.font = `700 ${headlineFontSize}px "Hind Siliguri", sans-serif`;
  ctx.fillStyle = options.headlineColor;
  const maxTextWidth = innerW - Math.round(width * 0.076);
  const lines = wrapText(ctx, headline, maxTextWidth).slice(0, height < 750 ? 2 : 3);
  const lineHeight = Math.round(headlineFontSize * 1.3);
  const headY = bodyY + (height < 750 ? 50 : 68);

  lines.forEach((line, idx) => {
    ctx.fillText(line, innerPadX, headY + idx * lineHeight);
  });

  // Footer Attribution inside card
  const footerBarY = framePad + innerH - 70;
  ctx.strokeStyle = isLightColor(options.cardBgColor) ? '#e2e8f0' : 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerPadX, footerBarY);
  ctx.lineTo(framePad + innerW - Math.round(width * 0.038), footerBarY);
  ctx.stroke();

  const logoSize = 40;
  drawLogoBadge(
    ctx,
    logoImg,
    brandName,
    innerPadX,
    footerBarY + 14,
    logoSize,
    options.logoShape,
    options.logoBgTransparent
  );

  if (options.showBrandText) {
    ctx.font = '800 20px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
    ctx.fillStyle = options.headlineColor;
    ctx.textBaseline = 'middle';
    ctx.fillText(brandName, innerPadX + logoSize + 12, footerBarY + 34);
  }

  if (options.showWebsiteFooter && (options.websiteLabel || options.tagline)) {
    ctx.font = '600 18px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
    ctx.fillStyle = options.accentColor;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(options.websiteLabel || options.tagline, framePad + innerW - Math.round(width * 0.038), footerBarY + 34);
    ctx.textAlign = 'left';
  }

  ctx.restore();
}
