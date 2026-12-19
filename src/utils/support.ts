export const PLATFORM_SUPPORT_PHONE_LOCAL = '0794144738';
export const PLATFORM_SUPPORT_PHONE_DISPLAY = '+250 794 144 738';
export const PLATFORM_SUPPORT_WHATSAPP_DIGITS = '250794144738';
export const PLATFORM_SUPPORT_EMAIL = 'generaskagiraneza@gmail.com';

export function normalizeWhatsAppDigits(rawPhone: string, fallback = PLATFORM_SUPPORT_WHATSAPP_DIGITS): string {
  const digits = (rawPhone || '').replace(/\D/g, '');
  if (!digits) return fallback;
  if (digits.startsWith('0') && digits.length === 10) {
    return `250${digits.slice(1)}`;
  }
  return digits;
}

export function buildWhatsAppUrl(phoneDigits: string, message: string): string {
  const cleanDigits = normalizeWhatsAppDigits(phoneDigits);
  const encoded = encodeURIComponent((message || '').trim());
  return encoded ? `https://wa.me/${cleanDigits}?text=${encoded}` : `https://wa.me/${cleanDigits}`;
}
