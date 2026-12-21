import QRCode from 'qrcode';
import { Booking, Company, Vehicle } from '../types';
import { formatHumanDateRange } from './dates';
import { getVehicleGalleryImages } from './vehicleImages';
import { PLATFORM_SUPPORT_PHONE_DISPLAY } from './support';

export type PosterFormat = 'status' | 'square';
export type PosterTheme = 'dark' | 'emerald' | 'safari';

export function getShareOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'https://modokalinka.rw';
}

export function getSharePathname(): string {
  if (typeof window !== 'undefined' && window.location?.pathname) {
    return window.location.pathname;
  }
  return '/';
}

export function buildCompanyShareUrl(
  companyKey: string,
  origin = getShareOrigin(),
  pathname = getSharePathname()
): string {
  const cleanKey = (companyKey || 'modokalinka-fleet').trim();
  return `${origin}${pathname}?tab=storefront&company=${encodeURIComponent(cleanKey)}`;
}

export function buildCarShareUrl(
  companyKey: string,
  vehicleId: string,
  origin = getShareOrigin(),
  pathname = getSharePathname()
): string {
  const base = buildCompanyShareUrl(companyKey, origin, pathname);
  return `${base}&car=${encodeURIComponent(vehicleId)}`;
}

export function buildPackageShareUrl(
  companyKey: string,
  category: string,
  origin = getShareOrigin(),
  pathname = getSharePathname()
): string {
  const base = buildCompanyShareUrl(companyKey, origin, pathname);
  return `${base}&category=${encodeURIComponent(category)}`;
}

export function buildBookingTrackUrl(
  companyKey: string,
  bookingRef: string,
  origin = getShareOrigin(),
  pathname = getSharePathname()
): string {
  const base = buildCompanyShareUrl(companyKey, origin, pathname);
  return `${base}&track=${encodeURIComponent(bookingRef)}`;
}

export function sanitizeFilenameSegment(raw: string): string {
  return (raw || 'modokalinka')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'modokalinka';
}

export function formatRwfAndUsd(rwf: number): { rwfText: string; usdText: string } {
  const rounded = Math.round(rwf || 0);
  const usd = Math.max(1, Math.round(rounded / 1350));
  return {
    rwfText: `${rounded.toLocaleString('en-US')} RWF`,
    usdText: `$${usd}/day`,
  };
}

export function buildCarWhatsAppCaption(
  vehicle: Vehicle,
  company: Partial<Company> | undefined,
  shareUrl: string
): string {
  const companyName = company?.name || 'ModokaLinka Fleet & Safaris';
  const phone = company?.phone || PLATFORM_SUPPORT_PHONE_DISPLAY;
  const { rwfText, usdText } = formatRwfAndUsd(vehicle.daily_rate_rwf);
  const lines = [
    `*${vehicle.model_name}* (${vehicle.year || 2023}) — Available Now!`,
    `Rate: *${rwfText} / day* (~${usdText})`,
    `Specs: ${vehicle.seating_capacity} Seats · ${vehicle.transmission || 'Automatic'} · ${vehicle.fuel_type || 'Diesel'}`,
    `Pickup: ${vehicle.location || company?.city || 'Kigali, Rwanda'}`,
    `Plate: ${vehicle.plate_number}`,
    `Company: ${companyName} (${phone})`,
    '',
    `Book online (no double booking): ${shareUrl}`,
    `Verified & Bookable on ModokaLinka`,
  ];
  return lines.join('\n');
}

export function buildPackageWhatsAppCaption(
  packageTitle: string,
  subtitle: string,
  company: Partial<Company> | undefined,
  shareUrl: string
): string {
  const companyName = company?.name || 'ModokaLinka Fleet & Safaris';
  const phone = company?.phone || PLATFORM_SUPPORT_PHONE_DISPLAY;
  return [
    `*${packageTitle}* — ${companyName}`,
    subtitle,
    `Call/WhatsApp: ${phone}`,
    '',
    `See live cars & book now: ${shareUrl}`,
    `Powered by ModokaLinka`,
  ].join('\n');
}

export function buildTripPassWhatsAppCaption(
  booking: Booking,
  vehicle: Vehicle | null | undefined,
  company: Partial<Company> | undefined,
  trackUrl: string
): string {
  const ref = booking.booking_ref || booking.id;
  const companyName = company?.name || 'ModokaLinka Fleet & Safaris';
  const carName = vehicle?.model_name || 'Rental Vehicle';
  const carPlate = vehicle?.plate_number ? ` (${vehicle.plate_number})` : '';
  const dates = formatHumanDateRange(booking.start_date, booking.end_date, { includeYear: true });
  return [
    `*Trip Confirmed — #${ref}*`,
    `Car: ${carName}${carPlate}`,
    `Dates: ${dates}`,
    `Route: ${booking.destination || 'Kigali, Rwanda'}`,
    `Company: ${companyName}`,
    '',
    `Track pass: ${trackUrl}`,
    `Booked fast on ModokaLinka`,
  ].join('\n');
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = (text || '').split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    let finalLine = current;
    if (ctx.measureText(finalLine).width > maxWidth) {
      while (finalLine.length > 3 && ctx.measureText(`${finalLine}…`).width > maxWidth) {
        finalLine = finalLine.slice(0, -1);
      }
      finalLine = `${finalLine}…`;
    }
    lines.push(finalLine);
  }
  return lines;
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;
  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

const POSTER_PALETTES: Record<
  PosterTheme,
  {
    bgTop: string;
    bgBottom: string;
    cardBg: string;
    accent: string;
    accentSoft: string;
    textPrimary: string;
    textMuted: string;
    ribbonBg: string;
    ribbonText: string;
    badgeBg: string;
    badgeText: string;
  }
> = {
  dark: {
    bgTop: '#0B1220',
    bgBottom: '#111E33',
    cardBg: '#162238',
    accent: '#22C55E',
    accentSoft: 'rgba(34, 197, 94, 0.16)',
    textPrimary: '#FFFFFF',
    textMuted: '#94A3B8',
    ribbonBg: '#065F46',
    ribbonText: '#ECFDF5',
    badgeBg: '#22C55E',
    badgeText: '#052E16',
  },
  emerald: {
    bgTop: '#064E3B',
    bgBottom: '#022C22',
    cardBg: '#065F46',
    accent: '#34D399',
    accentSoft: 'rgba(52, 211, 153, 0.18)',
    textPrimary: '#FFFFFF',
    textMuted: '#A7F3D0',
    ribbonBg: '#047857',
    ribbonText: '#ECFDF5',
    badgeBg: '#FDE047',
    badgeText: '#1C1917',
  },
  safari: {
    bgTop: '#FFFBEB',
    bgBottom: '#F1F5F9',
    cardBg: '#FFFFFF',
    accent: '#059669',
    accentSoft: 'rgba(5, 150, 105, 0.12)',
    textPrimary: '#0F172A',
    textMuted: '#475569',
    ribbonBg: '#0F172A',
    ribbonText: '#F8FAFC',
    badgeBg: '#059669',
    badgeText: '#FFFFFF',
  },
};

export interface CarPosterOptions {
  vehicle: Vehicle;
  company?: Partial<Company>;
  format: PosterFormat;
  theme: PosterTheme;
  shareUrl: string;
  includeAllPhotos?: boolean;
  heroPhotoIndex?: number;
}

export async function drawCarPosterToCanvas(
  canvas: HTMLCanvasElement,
  options: CarPosterOptions
): Promise<boolean> {
  const {
    vehicle,
    company,
    format,
    theme,
    shareUrl,
    includeAllPhotos = true,
    heroPhotoIndex = 0,
  } = options;
  const W = 1080;
  const H = format === 'status' ? 1920 : 1080;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  const pal = POSTER_PALETTES[theme];
  const isStatus = format === 'status';
  const pad = isStatus ? 64 : 48;

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, pal.bgTop);
  grad.addColorStop(1, pal.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle decorative radial glow
  const glow = ctx.createRadialGradient(W * 0.85, H * 0.12, 10, W * 0.85, H * 0.12, 420);
  glow.addColorStop(0, 'rgba(34, 197, 94, 0.18)');
  glow.addColorStop(1, 'rgba(34, 197, 94, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Header: Company name + Verified badge
  const companyName = company?.name || 'ModokaLinka Fleet & Safaris';
  const companyCity = company?.city || vehicle.location || 'Kigali, Rwanda';
  const companyPhone = (company?.phone || PLATFORM_SUPPORT_PHONE_DISPLAY).trim();

  ctx.fillStyle = pal.textPrimary;
  ctx.font = `800 ${isStatus ? 40 : 32}px "Outfit", "DM Sans", sans-serif`;
  ctx.textBaseline = 'top';
  ctx.fillText(companyName.slice(0, 32), pad, isStatus ? 64 : 36);

  ctx.fillStyle = pal.textMuted;
  ctx.font = `600 ${isStatus ? 26 : 20}px "DM Sans", sans-serif`;
  ctx.fillText(`${companyCity}  ·  ${companyPhone}`, pad, isStatus ? 116 : 76);

  // Availability pill top-right
  const availLabel = vehicle.status === 'Maintenance' ? 'IN GARAGE' : 'READY TO BOOK';
  ctx.font = `800 ${isStatus ? 20 : 16}px "DM Sans", sans-serif`;
  const pillW = ctx.measureText(availLabel).width + 38;
  const pillH = isStatus ? 44 : 36;
  const pillX = W - pad - pillW;
  const pillY = isStatus ? 68 : 40;
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
  ctx.fillStyle = vehicle.status === 'Maintenance' ? '#F43F5E' : pal.badgeBg;
  ctx.fill();
  ctx.fillStyle = vehicle.status === 'Maintenance' ? '#FFFFFF' : pal.badgeText;
  ctx.textBaseline = 'middle';
  ctx.fillText(availLabel, pillX + 19, pillY + pillH / 2 + 1);

  // Prepare ordered gallery (chosen hero photo first, then all remaining photos)
  const rawGallery = getVehicleGalleryImages(vehicle);
  const allUrls = rawGallery.length > 0 ? rawGallery : vehicle.image_url ? [vehicle.image_url] : [];
  const safeHeroIdx = heroPhotoIndex >= 0 && heroPhotoIndex < allUrls.length ? heroPhotoIndex : 0;
  const orderedUrls =
    allUrls.length > 1
      ? [allUrls[safeHeroIdx], ...allUrls.filter((_, idx) => idx !== safeHeroIdx)]
      : allUrls;
  const showExtras = includeAllPhotos && orderedUrls.length > 1;
  const extraUrls = showExtras ? orderedUrls.slice(1) : [];

  // Load hero + extra photos in parallel
  const [heroImg, ...extraImgs] = await Promise.all(orderedUrls.slice(0, showExtras ? 9 : 1).map(loadImageSafe));
  const maxExtrasToRender = isStatus ? 8 : 5;
  const visibleExtraUrls = extraUrls.slice(0, maxExtrasToRender);
  const hiddenExtraCount = Math.max(0, extraUrls.length - visibleExtraUrls.length);

  // Hero Photo Box height adapts smoothly so ALL photos fit cleanly without crowding
  const photoX = pad;
  const photoY = isStatus ? 176 : 120;
  const photoW = W - pad * 2;
  const galleryGap = isStatus ? 14 : 10;

  let photoH = isStatus ? 820 : 486;
  let extraRows: { urls: string[]; imgs: (HTMLImageElement | null)[]; h: number; y: number }[] = [];

  if (showExtras && visibleExtraUrls.length > 0) {
    if (isStatus) {
      if (visibleExtraUrls.length <= 3) {
        photoH = 604;
        extraRows = [
          {
            urls: visibleExtraUrls,
            imgs: extraImgs.slice(0, visibleExtraUrls.length),
            h: 204,
            y: photoY + photoH + galleryGap,
          },
        ];
      } else if (visibleExtraUrls.length === 4) {
        photoH = 626;
        extraRows = [
          {
            urls: visibleExtraUrls,
            imgs: extraImgs.slice(0, 4),
            h: 182,
            y: photoY + photoH + galleryGap,
          },
        ];
      } else {
        // 5–8 extra photos (6–9 total): two neat equal rows below hero
        photoH = 496;
        const firstRowCount = Math.ceil(visibleExtraUrls.length / 2);
        const row1Urls = visibleExtraUrls.slice(0, firstRowCount);
        const row2Urls = visibleExtraUrls.slice(firstRowCount);
        const rowH = 152;
        extraRows = [
          {
            urls: row1Urls,
            imgs: extraImgs.slice(0, firstRowCount),
            h: rowH,
            y: photoY + photoH + galleryGap,
          },
          {
            urls: row2Urls,
            imgs: extraImgs.slice(firstRowCount, visibleExtraUrls.length),
            h: rowH,
            y: photoY + photoH + galleryGap + rowH + galleryGap,
          },
        ];
      }
    } else {
      // Square 1:1 format: crisp single strip directly under hero
      photoH = 368;
      extraRows = [
        {
          urls: visibleExtraUrls,
          imgs: extraImgs.slice(0, visibleExtraUrls.length),
          h: 112,
          y: photoY + photoH + galleryGap,
        },
      ];
    }
  }

  ctx.save();
  drawRoundedRect(ctx, photoX, photoY, photoW, photoH, showExtras ? 28 : 36);
  ctx.clip();
  if (heroImg) {
    drawImageCover(ctx, heroImg, photoX, photoY, photoW, photoH);
  } else {
    const fallbackGrad = ctx.createLinearGradient(photoX, photoY, photoX + photoW, photoY + photoH);
    fallbackGrad.addColorStop(0, '#0F172A');
    fallbackGrad.addColorStop(1, '#065F46');
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(photoX, photoY, photoW, photoH);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.font = '800 54px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(vehicle.category || '4x4 FLEET', photoX + photoW / 2, photoY + photoH / 2);
    ctx.textAlign = 'left';
  }

  // Bottom vignette inside photo for plate & year
  const vig = ctx.createLinearGradient(0, photoY + photoH - 160, 0, photoY + photoH);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.72)');
  ctx.fillStyle = vig;
  ctx.fillRect(photoX, photoY + photoH - 160, photoW, 160);

  // Plate & Year overlay (dynamically measured pill width so it hugs plate cleanly)
  ctx.font = `700 ${isStatus ? 23 : 19}px "JetBrains Mono", monospace`;
  const plateText = vehicle.plate_number;
  const platePillW = ctx.measureText(plateText).width + (isStatus ? 36 : 28);
  const platePillH = isStatus ? 46 : 38;
  const platePillX = photoX + 24;
  const platePillY = photoY + photoH - platePillH - 22;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
  drawRoundedRect(ctx, platePillX, platePillY, platePillW, platePillH, 12);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  ctx.fillText(plateText, platePillX + (isStatus ? 18 : 14), platePillY + platePillH / 2 + 1);

  // Photo count badge top-right of hero when multiple photos exist
  if (allUrls.length > 1) {
    const countLabel = `${allUrls.length} PHOTOS`;
    ctx.font = `700 ${isStatus ? 17 : 14}px "DM Sans", sans-serif`;
    const cW = ctx.measureText(countLabel).width + 26;
    const cH = isStatus ? 34 : 28;
    const cX = photoX + photoW - cW - 20;
    const cY = photoY + 20;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    drawRoundedRect(ctx, cX, cY, cW, cH, cH / 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(countLabel, cX + 13, cY + cH / 2 + 0.5);
  }

  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.font = `700 ${isStatus ? 21 : 18}px "DM Sans", sans-serif`;
  ctx.textAlign = 'right';
  ctx.fillText(
    `${vehicle.category}  ·  ${vehicle.year || 2023}`,
    photoX + photoW - 24,
    platePillY + platePillH / 2 + 1
  );
  ctx.textAlign = 'left';
  ctx.restore();

  // Render additional car photo rows underneath the hero image
  let galleryBottomY = photoY + photoH;
  for (let r = 0; r < extraRows.length; r++) {
    const row = extraRows[r];
    const cols = row.urls.length;
    const tileW = (photoW - galleryGap * (cols - 1)) / cols;
    const isLastRow = r === extraRows.length - 1;

    for (let c = 0; c < cols; c++) {
      const tx = photoX + c * (tileW + galleryGap);
      const ty = row.y;
      const img = row.imgs[c];

      ctx.save();
      drawRoundedRect(ctx, tx, ty, tileW, row.h, 18);
      ctx.clip();
      if (img) {
        drawImageCover(ctx, img, tx, ty, tileW, row.h);
      } else {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
        ctx.fillRect(tx, ty, tileW, row.h);
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.font = `700 ${isStatus ? 20 : 14}px "DM Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`Photo ${r * 4 + c + 2}`, tx + tileW / 2, ty + row.h / 2);
        ctx.textAlign = 'left';
      }

      if (isLastRow && c === cols - 1 && hiddenExtraCount > 0) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
        ctx.fillRect(tx, ty, tileW, row.h);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `800 ${isStatus ? 30 : 22}px "Outfit", "DM Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`+${hiddenExtraCount} more`, tx + tileW / 2, ty + row.h / 2);
        ctx.textAlign = 'left';
      }
      ctx.restore();

      // Subtle hairline border around each thumbnail
      ctx.save();
      drawRoundedRect(ctx, tx, ty, tileW, row.h, 18);
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
    galleryBottomY = row.y + row.h;
  }

  // Model Title
  let cursorY = galleryBottomY + (isStatus ? 46 : 26);
  ctx.fillStyle = pal.textPrimary;
  ctx.textBaseline = 'top';
  ctx.font = `900 ${isStatus ? 60 : 42}px "Outfit", "DM Sans", sans-serif`;
  const titleLines = wrapCanvasText(ctx, vehicle.model_name, W - pad * 2, isStatus ? 2 : 1);
  for (const line of titleLines) {
    ctx.fillText(line, pad, cursorY);
    cursorY += isStatus ? 68 : 48;
  }

  // Specs chips
  cursorY += isStatus ? 14 : 8;
  const specs = [
    `${vehicle.seating_capacity} Seats`,
    vehicle.transmission || 'Automatic',
    vehicle.fuel_type || 'Diesel',
    vehicle.location || 'Kigali',
  ];
  let chipX = pad;
  ctx.font = `700 ${isStatus ? 23 : 18}px "DM Sans", sans-serif`;
  const chipH = isStatus ? 48 : 36;
  for (const spec of specs) {
    const cw = ctx.measureText(spec).width + (isStatus ? 36 : 26);
    if (chipX + cw > W - pad) break;
    drawRoundedRect(ctx, chipX, cursorY, cw, chipH, 12);
    ctx.fillStyle = pal.accentSoft;
    ctx.fill();
    ctx.fillStyle = pal.textPrimary;
    ctx.textBaseline = 'middle';
    ctx.fillText(spec, chipX + (isStatus ? 18 : 13), cursorY + chipH / 2 + 1);
    chipX += cw + 12;
  }

  // Price & QR Card
  const { rwfText, usdText } = formatRwfAndUsd(vehicle.daily_rate_rwf);
  const infoCardY = isStatus ? 1318 : 756;
  const infoCardH = isStatus ? 344 : 206;
  drawRoundedRect(ctx, pad, infoCardY, W - pad * 2, infoCardH, 30);
  ctx.fillStyle = pal.cardBg;
  ctx.fill();

  ctx.textBaseline = 'top';
  ctx.fillStyle = pal.textMuted;
  ctx.font = `700 ${isStatus ? 22 : 17}px "DM Sans", sans-serif`;
  ctx.fillText('DAILY RATE', pad + (isStatus ? 42 : 30), infoCardY + (isStatus ? 42 : 24));

  ctx.fillStyle = pal.accent;
  ctx.font = `900 ${isStatus ? 68 : 46}px "Outfit", "DM Sans", sans-serif`;
  ctx.fillText(rwfText, pad + (isStatus ? 42 : 30), infoCardY + (isStatus ? 76 : 50));

  ctx.fillStyle = pal.textPrimary;
  ctx.font = `700 ${isStatus ? 28 : 21}px "JetBrains Mono", monospace`;
  ctx.fillText(`Approx. ${usdText}  ·  Per day`, pad + (isStatus ? 42 : 30), infoCardY + (isStatus ? 166 : 108));

  ctx.fillStyle = pal.textMuted;
  ctx.font = `600 ${isStatus ? 22 : 17}px "DM Sans", sans-serif`;
  ctx.fillText(
    'Scan QR to check open dates & book fast →',
    pad + (isStatus ? 42 : 30),
    infoCardY + (isStatus ? 242 : 150)
  );

  // Real scannable QR code on the right
  const qrSize = isStatus ? 244 : 158;
  const qrX = W - pad - qrSize - (isStatus ? 36 : 22);
  const qrY = infoCardY + (infoCardH - qrSize) / 2;
  drawRoundedRect(ctx, qrX - 12, qrY - 12, qrSize + 24, qrSize + 24, 18);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  const qrDataUrl = await QRCode.toDataURL(shareUrl, {
    margin: 1,
    width: qrSize,
    color: { dark: '#0F172A', light: '#FFFFFF' },
  });
  const qrImg = await loadImageSafe(qrDataUrl);
  if (qrImg) {
    ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
  }

  // Viral ModokaLinka Brand Ribbon Footer WITH prominent company contact number
  const ribbonH = isStatus ? 148 : 88;
  const ribbonY = H - ribbonH;
  ctx.fillStyle = pal.ribbonBg;
  ctx.fillRect(0, ribbonY, W, ribbonH);

  ctx.textBaseline = 'middle';
  ctx.fillStyle = pal.ribbonText;
  ctx.font = `800 ${isStatus ? 28 : 20}px "Outfit", "DM Sans", sans-serif`;
  ctx.fillText(
    'Verified & Bookable on ModokaLinka',
    pad,
    ribbonY + ribbonH / 2 - (isStatus ? 18 : 13)
  );

  ctx.fillStyle = 'rgba(236, 253, 245, 0.85)';
  ctx.font = `500 ${isStatus ? 21 : 15}px "DM Sans", sans-serif`;
  ctx.fillText('modokalinka.rw  ·  Book direct & save', pad, ribbonY + ribbonH / 2 + (isStatus ? 20 : 14));

  // Right side: Clear, readable Call / WhatsApp number to reach the company directly
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(236, 253, 245, 0.85)';
  ctx.font = `700 ${isStatus ? 18 : 13}px "DM Sans", sans-serif`;
  ctx.fillText('CALL / WHATSAPP TO BOOK', W - pad, ribbonY + ribbonH / 2 - (isStatus ? 20 : 14));

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${isStatus ? 30 : 21}px "JetBrains Mono", monospace`;
  ctx.fillText(companyPhone, W - pad, ribbonY + ribbonH / 2 + (isStatus ? 18 : 13));
  ctx.textAlign = 'left';

  return true;
}

export interface TripPassOptions {
  booking: Booking;
  vehicle?: Vehicle | null;
  company?: Partial<Company>;
  trackUrl: string;
  totalFormatted: string;
}

export async function drawTripPassToCanvas(
  canvas: HTMLCanvasElement,
  options: TripPassOptions
): Promise<boolean> {
  const { booking, vehicle, company, trackUrl, totalFormatted } = options;
  const W = 1080;
  const H = 1350;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  const pad = 64;
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#064E3B');
  bg.addColorStop(0.45, '#0F172A');
  bg.addColorStop(1, '#0B1220');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Header
  const companyName = company?.name || 'ModokaLinka Fleet & Safaris';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#A7F3D0';
  ctx.font = '700 22px "DM Sans", sans-serif';
  ctx.fillText('DIGITAL TRIP PASS  ·  CONFIRMED BOOKING', pad, 64);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 48px "Outfit", sans-serif';
  ctx.fillText(companyName.slice(0, 30), pad, 102);

  // Main pass white card
  const cardX = pad;
  const cardY = 192;
  const cardW = W - pad * 2;
  const cardH = 980;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  // Photo strip inside pass
  const imgBoxH = 380;
  const photoSrc = vehicle ? getVehicleGalleryImages(vehicle)[0] || vehicle.image_url || '' : '';
  const photoImg = await loadImageSafe(photoSrc);
  ctx.save();
  drawRoundedRect(ctx, cardX + 24, cardY + 24, cardW - 48, imgBoxH, 24);
  ctx.clip();
  if (photoImg) {
    drawImageCover(ctx, photoImg, cardX + 24, cardY + 24, cardW - 48, imgBoxH);
  } else {
    ctx.fillStyle = '#059669';
    ctx.fillRect(cardX + 24, cardY + 24, cardW - 48, imgBoxH);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 42px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(vehicle?.model_name || 'Rental Vehicle', cardX + cardW / 2, cardY + 24 + imgBoxH / 2);
    ctx.textAlign = 'left';
  }
  ctx.restore();

  // Reference & car
  const ref = booking.booking_ref || booking.id;
  ctx.fillStyle = '#059669';
  ctx.font = '800 22px "JetBrains Mono", monospace';
  ctx.textBaseline = 'top';
  ctx.fillText(`PASS #${ref}`, cardX + 44, cardY + 432);

  ctx.fillStyle = '#0F172A';
  ctx.font = '900 42px "Outfit", sans-serif';
  const fallbackTitle = vehicle?.model_name || 'Rental Vehicle';
  const carTitle = wrapCanvasText(ctx, fallbackTitle, cardW - 88, 1)[0] || fallbackTitle;
  ctx.fillText(carTitle, cardX + 44, cardY + 468);

  // Dashed ticket divider
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(cardX + 44, cardY + 544);
  ctx.lineTo(cardX + cardW - 44, cardY + 544);
  ctx.stroke();
  ctx.setLineDash([]);

  // Grid details
  const drawField = (label: string, val: string, x: number, y: number, w: number) => {
    ctx.fillStyle = '#64748B';
    ctx.font = '700 18px "DM Sans", sans-serif';
    ctx.fillText(label.toUpperCase(), x, y);
    ctx.fillStyle = '#0F172A';
    ctx.font = '700 26px "DM Sans", sans-serif';
    const line = wrapCanvasText(ctx, val, w, 1)[0] || val;
    ctx.fillText(line, x, y + 28);
  };

  const colW = (cardW - 120) / 2;
  drawField('Guest', booking.client_name, cardX + 44, cardY + 576, colW);
  drawField('Plate Number', vehicle?.plate_number || 'Assigned at Pickup', cardX + 44 + colW + 32, cardY + 576, colW);
  drawField('Trip Dates', formatHumanDateRange(booking.start_date, booking.end_date, { includeYear: true }), cardX + 44, cardY + 668, colW);
  drawField('Total Amount', totalFormatted, cardX + 44 + colW + 32, cardY + 668, colW);
  drawField('Route / Pickup', booking.destination || 'Kigali, Rwanda', cardX + 44, cardY + 760, cardW - 260);
  drawField('Support Phone', company?.phone || PLATFORM_SUPPORT_PHONE_DISPLAY, cardX + 44, cardY + 852, cardW - 260);

  // QR Code bottom-right of ticket
  const qrSize = 188;
  const qrX = cardX + cardW - qrSize - 44;
  const qrY = cardY + 754;
  drawRoundedRect(ctx, qrX - 10, qrY - 10, qrSize + 20, qrSize + 20, 16);
  ctx.fillStyle = '#F8FAFC';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.stroke();

  const qrDataUrl = await QRCode.toDataURL(trackUrl, {
    margin: 1,
    width: qrSize,
    color: { dark: '#0F172A', light: '#FFFFFF' },
  });
  const qrImg = await loadImageSafe(qrDataUrl);
  if (qrImg) ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

  // Viral referral footer
  ctx.fillStyle = '#ECFDF5';
  ctx.font = '800 28px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Booked fast on ModokaLinka', W / 2, 1218);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 22px "DM Sans", sans-serif';
  ctx.fillText('Own a car rental company? Launch your own booking site at modokalinka.rw', W / 2, 1262);
  ctx.textAlign = 'left';

  return true;
}

export function downloadCanvasPng(canvas: HTMLCanvasElement, filename: string): void {
  const safeName = `${sanitizeFilenameSegment(filename)}.png`;
  const url = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = url;
  link.download = safeName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function shareCanvasImage(
  canvas: HTMLCanvasElement,
  filename: string,
  title: string,
  text: string,
  url: string
): Promise<'shared' | 'downloaded' | 'failed'> {
  try {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (!blob) return 'failed';
    const file = new File([blob], `${sanitizeFilenameSegment(filename)}.png`, {
      type: 'image/png',
    });

    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      await navigator.share({ files: [file], title, text, url });
      return 'shared';
    }

    downloadCanvasPng(canvas, filename);
    return 'downloaded';
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') return 'shared';
    try {
      downloadCanvasPng(canvas, filename);
      return 'downloaded';
    } catch {
      return 'failed';
    }
  }
}
