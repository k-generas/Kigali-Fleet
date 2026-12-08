/**
 * Collision-resistant ID generator safe for concurrent 210+ tenant operations.
 * Guaranteed to satisfy Firestore rules `isValidId` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
 */
export function generateUniqueId(prefix = 'id'): string {
  const safePrefix =
    prefix
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 24) || 'id';
  const ts = Date.now().toString(36);

  let rand = '';
  const globalCrypto = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (globalCrypto && typeof globalCrypto.randomUUID === 'function') {
    rand = globalCrypto.randomUUID().replace(/-/g, '').slice(0, 10);
  } else if (globalCrypto && typeof globalCrypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(6);
    globalCrypto.getRandomValues(bytes);
    rand = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 10);
  } else {
    rand = `${Math.random().toString(36).slice(2, 7)}${Math.random().toString(36).slice(2, 7)}`.slice(
      0,
      10
    );
  }

  return `${safePrefix}-${ts}-${rand}`.slice(0, 120);
}
