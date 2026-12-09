import type { DispatchServiceType } from '../types';

export interface SelfDriveValidationInput {
  isSelfDrive: boolean;
  licenseNumber?: string | null;
  licenseExpiry?: string | null;
  idNumber?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  licensePhotoUrl?: string | null;
  todayIso?: string;
}

export interface SelfDriveFieldErrors {
  licenseNumber?: string;
  licenseExpiry?: string;
  idNumber?: string;
  licensePhotoUrl?: string;
}

export type SelfDriveVerificationStatus =
  | 'not_required'
  | 'missing_details'
  | 'expired'
  | 'expires_mid_trip'
  | 'valid';

export interface SelfDriveValidationResult {
  valid: boolean;
  status: SelfDriveVerificationStatus;
  errors: SelfDriveFieldErrors;
  summaryMessage: string | null;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_LICENSE_PHOTO_CHARS = 240_000;

export function getTodayIsoLocal(): string {
  const dt = new Date();
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isSelfDriveBookingMode(params: {
  rentalMode?: 'Chauffeur Driven' | 'Self-Drive' | null;
  serviceType?: DispatchServiceType | 'self-drive' | 'chauffeur' | 'airport' | 'safari' | string | null;
  addonChauffeur?: boolean;
}): boolean {
  if (params.addonChauffeur) return false;
  if (params.rentalMode === 'Self-Drive') return true;
  if (params.rentalMode === 'Chauffeur Driven') return false;
  return params.serviceType === 'self-drive' || params.serviceType === 'Self-Drive Rental';
}

export function normalizeDocumentIdentifier(raw?: string | null): string {
  return (raw || '').trim().replace(/\s+/g, ' ');
}

function isValidIdentifierFormat(value: string): boolean {
  const compact = value.replace(/[\s\-\/]/g, '');
  if (compact.length < 5 || value.length > 80) return false;
  return /^[A-Za-z0-9][A-Za-z0-9\-\/\s]{3,78}[A-Za-z0-9]$/.test(value);
}

export function validateSelfDriveCredentials(
  input: SelfDriveValidationInput
): SelfDriveValidationResult {
  if (!input.isSelfDrive) {
    return {
      valid: true,
      status: 'not_required',
      errors: {},
      summaryMessage: null,
    };
  }

  const today = input.todayIso && ISO_DATE_RE.test(input.todayIso) ? input.todayIso : getTodayIsoLocal();
  const licenseNumber = normalizeDocumentIdentifier(input.licenseNumber);
  const licenseExpiry = (input.licenseExpiry || '').trim();
  const idNumber = normalizeDocumentIdentifier(input.idNumber);
  const licensePhotoUrl = (input.licensePhotoUrl || '').trim();

  const errors: SelfDriveFieldErrors = {};

  if (!licenseNumber) {
    errors.licenseNumber = 'Driving license number is required for self-drive rentals.';
  } else if (!isValidIdentifierFormat(licenseNumber)) {
    errors.licenseNumber = 'Enter a valid driving license number (at least 5 letters/numbers).';
  }

  if (!idNumber) {
    errors.idNumber = 'National ID or Passport number is required for self-drive trust verification.';
  } else if (!isValidIdentifierFormat(idNumber)) {
    errors.idNumber = 'Enter a valid National ID or Passport number (at least 5 characters).';
  }

  let status: SelfDriveVerificationStatus = 'valid';

  if (!licenseExpiry) {
    errors.licenseExpiry = 'Driving license expiry date is required.';
    status = 'missing_details';
  } else if (!ISO_DATE_RE.test(licenseExpiry)) {
    errors.licenseExpiry = 'Enter a valid license expiry date (YYYY-MM-DD).';
    status = 'missing_details';
  } else if (licenseExpiry < today) {
    errors.licenseExpiry = `Driving license expired on ${licenseExpiry}. An unexpired license is required.`;
    status = 'expired';
  } else if (input.startDate && ISO_DATE_RE.test(input.startDate) && licenseExpiry < input.startDate) {
    errors.licenseExpiry = `Driving license expires (${licenseExpiry}) before pickup date (${input.startDate}).`;
    status = 'expired';
  } else if (input.endDate && ISO_DATE_RE.test(input.endDate) && licenseExpiry < input.endDate) {
    errors.licenseExpiry = `Driving license expires (${licenseExpiry}) before the trip ends (${input.endDate}).`;
    status = 'expires_mid_trip';
  }

  if (licensePhotoUrl) {
    const isSafeUrl =
      licensePhotoUrl.startsWith('data:image/') ||
      licensePhotoUrl.startsWith('https://') ||
      licensePhotoUrl.startsWith('http://');
    if (!isSafeUrl) {
      errors.licensePhotoUrl = 'License photo must be a valid image upload.';
    } else if (licensePhotoUrl.length > MAX_LICENSE_PHOTO_CHARS) {
      errors.licensePhotoUrl = 'License photo is too large. Please upload a smaller image.';
    }
  }

  const hasAnyError = Object.keys(errors).length > 0;
  if (hasAnyError && status === 'valid') {
    status = 'missing_details';
  }

  const firstError =
    errors.licenseExpiry ||
    errors.licenseNumber ||
    errors.idNumber ||
    errors.licensePhotoUrl ||
    null;

  return {
    valid: !hasAnyError,
    status,
    errors,
    summaryMessage: firstError,
  };
}

export async function compressLicenseImageFile(file: File): Promise<string> {
  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (JPG, PNG, or WebP) of the driving license.');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Image is over 12 MB. Please take or select a smaller photo.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read license image.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read license image.'));
    reader.readAsDataURL(file);
  });

  if (dataUrl.length <= 160_000) {
    return dataUrl;
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not process license image.'));
    el.src = dataUrl;
  });

  const maxSide = 960;
  const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
  const targetWidth = Math.max(1, Math.round(img.width * scale));
  const targetHeight = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not resize license image.');
  }
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  let compressed = canvas.toDataURL('image/jpeg', 0.72);
  if (compressed.length > MAX_LICENSE_PHOTO_CHARS) {
    compressed = canvas.toDataURL('image/jpeg', 0.5);
  }
  if (compressed.length > MAX_LICENSE_PHOTO_CHARS) {
    throw new Error('License image is still too large after compression. Please capture a clearer close-up photo.');
  }
  return compressed;
}
