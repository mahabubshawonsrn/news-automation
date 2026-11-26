// Shared utility to ensure Facebook Posts & Reels captions NEVER leak original source newspaper URLs.
// Only the user's own configured websiteBaseUrl (if any) is allowed in CTA links.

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

function extractHostname(rawUrl?: string): string {
  if (!rawUrl) return '';
  try {
    return new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

/**
 * Removes original source article links (e.g., prothomalo.com, dailystar.net, or explicit sourceUrl)
 * from a Facebook caption while preserving the user's own websiteBaseUrl if configured.
 */
export function sanitizeFacebookCaption(
  rawCaption: string,
  options?: { sourceUrl?: string; websiteBaseUrl?: string }
): string {
  if (!rawCaption) return '';

  const ownHost = extractHostname(options?.websiteBaseUrl);
  const sourceHost = extractHostname(options?.sourceUrl);
  const exactSourceUrl = (options?.sourceUrl || '').trim();

  const isDisallowedUrl = (urlStr: string): boolean => {
    const cleanUrl = urlStr.replace(/[.,);:\]]+$/, '');
    if (exactSourceUrl && cleanUrl === exactSourceUrl) return true;
    const host = extractHostname(cleanUrl);
    if (!host) return false;
    if (ownHost && (host === ownHost || host.endsWith(`.${ownHost}`))) {
      return false;
    }
    if (sourceHost && (host === sourceHost || host.endsWith(`.${sourceHost}`))) {
      return true;
    }
    return THIRD_PARTY_NEWS_DOMAINS.some(
      (domain) => host === domain || host.endsWith(`.${domain}`)
    );
  };

  const lines = rawCaption.split(/\r?\n/);
  const cleanedLines: string[] = [];

  for (const line of lines) {
    const urls = line.match(/https?:\/\/[^\s]+/gi) || [];
    const hasBlockedUrl = urls.some(isDisallowedUrl);

    if (hasBlockedUrl) {
      // Remove blocked URLs from the line
      let stripped = line;
      for (const u of urls) {
        if (isDisallowedUrl(u)) {
          stripped = stripped.replace(u, '');
        }
      }
      // If the line was just a "বিস্তারিত পড়ুন:" / "Read more:" CTA wrapper around the source link, drop the whole line
      const remaining = stripped
        .replace(/[📌🔗👉📰➡️•\-–—]+/g, '')
        .replace(
          /(বিস্তারিত\s*(পড়ুন|পড়তে\s*ভিজিট\s*করুন|জানুন|সংবাদ)?|মূল\s*সংবাদ|সূত্র|Read\s*more|Source)\s*[:：]?\s*/gi,
          ''
        )
        .trim();
      if (remaining.length > 8) {
        cleanedLines.push(stripped.replace(/\s{2,}/g, ' ').trim());
      }
      continue;
    }

    cleanedLines.push(line);
  }

  return cleanedLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Builds a clean Facebook post or reel caption that mirrors the pipeline output
 * without ever leaking original newspaper links.
 */
export function buildCleanFacebookCaption(params: {
  baseCaption?: string;
  fallbackTitle: string;
  pageName: string;
  sourceUrl?: string;
  websiteBaseUrl?: string;
  isReel?: boolean;
}): string {
  const { baseCaption, fallbackTitle, pageName, sourceUrl, websiteBaseUrl, isReel } = params;

  const cleanedBase = sanitizeFacebookCaption(baseCaption || fallbackTitle, {
    sourceUrl,
    websiteBaseUrl,
  });

  const ownHost = extractHostname(websiteBaseUrl);
  const alreadyHasOwnLink = Boolean(ownHost && cleanedBase.toLowerCase().includes(ownHost));
  const alreadyHasFollowCta =
    cleanedBase.includes('লাইক ও ফলো') || cleanedBase.includes('পেজ ফলো');

  if (alreadyHasOwnLink || alreadyHasFollowCta) {
    return cleanedBase;
  }

  const tagSlug = pageName.replace(/\s+/g, '');
  const cta = websiteBaseUrl
    ? isReel
      ? `📌 বিস্তারিত: ${websiteBaseUrl.replace(/\/$/, '')}`
      : `📌 বিস্তারিত পড়ুন: ${websiteBaseUrl.replace(/\/$/, '')}/news/article-${Date.now().toString().slice(-6)}`
    : isReel
      ? `📌 নিয়মিত সংবাদ পেতে ${pageName} পেজ ফলো করুন।\n#${tagSlug} #BanglaNews #FacebookReels #Bangladesh`
      : `📌 নিয়মিত সত্য ও বস্তুনিষ্ঠ খবরের সাথে থাকতে ${pageName} পেজে লাইক ও ফলো দিন।`;

  const hasHashtags = /#[\w\u0980-\u09FF]+/.test(cleanedBase);
  const extraTags =
    !hasHashtags && !cta.includes('#')
      ? `\n\n#${tagSlug} #BanglaNews #BreakingNews #Bangladesh`
      : '';

  return `${cleanedBase}\n\n${cta}${extraTags}`.trim();
}
