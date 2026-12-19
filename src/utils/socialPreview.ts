export interface SocialPreviewMeta {
  title: string;
  description: string;
  imageUrl: string;
  canonicalUrl: string;
  siteName: string;
}

export function escapeHtmlAttr(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function sanitizePreviewImageUrl(raw: string | undefined, origin: string): string {
  const fallback = `${origin.replace(/\/+$/, '')}/assets/images/hero_safari_landcruiser_1794311457296.jpg`;
  const trimmed = (raw || '').trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('/')) {
    return `${origin.replace(/\/+$/, '')}${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function resolveSocialPreviewMeta(params: {
  origin: string;
  requestUrl: string;
  companyName?: string;
  companyCity?: string;
  category?: string;
  vehicle?: {
    model_name?: string;
    year?: number;
    daily_rate_rwf?: number;
    seating_capacity?: number;
    transmission?: string;
    fuel_type?: string;
    location?: string;
    plate_number?: string;
    image_url?: string;
  } | null;
}): SocialPreviewMeta {
  const originClean = (params.origin || 'https://modokalinka.rw').replace(/\/+$/, '');
  const companyName = (params.companyName || '').trim() || 'ModokaLinka Fleet & Safaris';
  const companyCity = (params.companyCity || '').trim() || 'Kigali, Rwanda';
  const canonicalUrl = `${originClean}${params.requestUrl.startsWith('/') ? params.requestUrl : '/'}`;

  if (params.vehicle?.model_name) {
    const v = params.vehicle;
    const rate = Number(v.daily_rate_rwf) > 0
      ? `${Math.round(Number(v.daily_rate_rwf)).toLocaleString('en-US')} RWF/day`
      : 'Check live rate';
    const specs = [
      v.seating_capacity ? `${v.seating_capacity} seats` : '',
      v.transmission || '',
      v.fuel_type || '',
    ].filter(Boolean).join(' · ');

    return {
      title: `${v.model_name}${v.year ? ` (${v.year})` : ''} — ${rate} | ${companyName}`,
      description: `${specs ? `${specs}. ` : ''}Available at ${v.location || companyCity}. Book online with live open dates — Verified on ModokaLinka.`,
      imageUrl: sanitizePreviewImageUrl(v.image_url, originClean),
      canonicalUrl,
      siteName: 'ModokaLinka',
    };
  }

  if (params.category) {
    return {
      title: `${params.category} Rentals — ${companyName} | ModokaLinka`,
      description: `Browse live ${params.category} options from ${companyName} in ${companyCity}. Clear daily prices, instant booking, powered by ModokaLinka.`,
      imageUrl: sanitizePreviewImageUrl(undefined, originClean),
      canonicalUrl,
      siteName: 'ModokaLinka',
    };
  }

  return {
    title: `${companyName} — Car Rental & Safari Booking | ModokaLinka`,
    description: `Book clean 4x4 safari cars, SUVs, and airport rides from ${companyName} in ${companyCity}. Live availability & MTN MoMo booking on ModokaLinka.`,
    imageUrl: sanitizePreviewImageUrl(undefined, originClean),
    canonicalUrl,
    siteName: 'ModokaLinka',
  };
}

export function injectSocialMetaIntoHtml(html: string, meta: SocialPreviewMeta): string {
  const safeTitle = escapeHtmlAttr(meta.title);
  const safeDesc = escapeHtmlAttr(meta.description);
  const safeImg = escapeHtmlAttr(meta.imageUrl);
  const safeUrl = escapeHtmlAttr(meta.canonicalUrl);
  const safeSite = escapeHtmlAttr(meta.siteName);

  const metaBlock = [
    `<title>${safeTitle}</title>`,
    `<meta name="description" content="${safeDesc}" />`,
    `<meta property="og:site_name" content="${safeSite}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:url" content="${safeUrl}" />`,
    `<meta property="og:title" content="${safeTitle}" />`,
    `<meta property="og:description" content="${safeDesc}" />`,
    `<meta property="og:image" content="${safeImg}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${safeTitle}" />`,
    `<meta name="twitter:description" content="${safeDesc}" />`,
    `<meta name="twitter:image" content="${safeImg}" />`,
    `<link rel="canonical" href="${safeUrl}" />`,
  ].join('\n    ');

  const stripped = html
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+name="description"[^>]*>/gi, '')
    .replace(/<meta\s+property="og:[^"]+"[^>]*>/gi, '')
    .replace(/<meta\s+name="twitter:[^"]+"[^>]*>/gi, '')
    .replace(/<link\s+rel="canonical"[^>]*>/gi, '');

  return stripped.replace('</head>', `    ${metaBlock}\n  </head>`);
}
