import { Booking, Customer, Driver, UserRole, Vehicle } from '../types';
import { canAccessTab } from './rbac';

export interface SearchablePage {
  id: string;
  label: string;
  hint: string;
}

export interface FuzzyHit<T> {
  item: T;
  score: number;
  matchedHint?: string;
}

export interface GlobalSearchResults {
  bookings: FuzzyHit<Booking>[];
  vehicles: FuzzyHit<Vehicle>[];
  customers: FuzzyHit<Customer>[];
  drivers: FuzzyHit<Driver>[];
  pages: FuzzyHit<SearchablePage>[];
  totalCount: number;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function normalizeCompact(value: string): string {
  return normalizeText(value).replace(/[^a-z0-9]/g, '');
}

/**
 * Computes Damerau-Levenshtein edit distance (supports adjacent transpositions like "ar" <-> "ra").
 */
function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;

  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + cost);
      }
      dp[i][j] = val;
    }
  }
  return dp[m][n];
}

function isOrderedSubsequence(needle: string, haystack: string): { matched: boolean; spanRatio: number } {
  if (!needle || !haystack || needle.length > haystack.length) {
    return { matched: false, spanRatio: 0 };
  }
  let ni = 0;
  let firstIdx = -1;
  let lastIdx = -1;
  for (let hi = 0; hi < haystack.length && ni < needle.length; hi += 1) {
    if (haystack[hi] === needle[ni]) {
      if (firstIdx === -1) firstIdx = hi;
      lastIdx = hi;
      ni += 1;
    }
  }
  if (ni !== needle.length) return { matched: false, spanRatio: 0 };
  const span = Math.max(1, lastIdx - firstIdx + 1);
  return { matched: true, spanRatio: needle.length / span };
}

function scoreSingleToken(token: string, rawTarget: string): number {
  const normTarget = normalizeText(rawTarget);
  const compactToken = normalizeCompact(token);
  const compactTarget = normalizeCompact(rawTarget);
  if (!token || !normTarget) return 0;

  if (normTarget === token) return 1.0;
  if (compactToken && compactTarget === compactToken) return 0.98;
  if (normTarget.startsWith(token) || (compactToken.length >= 2 && compactTarget.startsWith(compactToken))) {
    return 0.92;
  }
  if (normTarget.includes(token)) return 0.86;
  if (compactToken.length >= 2 && compactTarget.includes(compactToken)) return 0.84;

  // Word-level prefix / typo matching
  const words = normTarget.split(/[\s\-_/.,()]+/).filter(Boolean);
  let bestWordScore = 0;
  for (const word of words) {
    if (word.startsWith(token)) {
      bestWordScore = Math.max(bestWordScore, 0.88);
      continue;
    }
    if (token.length >= 3 && word.length >= 3 && Math.abs(word.length - token.length) <= 2) {
      const maxEdits = token.length <= 5 ? 1 : 2;
      const dist = damerauLevenshtein(token, word);
      if (dist <= maxEdits) {
        const similarity = 1 - dist / Math.max(token.length, word.length);
        bestWordScore = Math.max(bestWordScore, 0.56 + similarity * 0.22);
      }
    }
    // Check prefix edit tolerance on longer words (e.g. "landcrus" vs "landcruiser")
    if (token.length >= 4 && word.length > token.length) {
      const slice = word.slice(0, token.length);
      const dist = damerauLevenshtein(token, slice);
      if (dist <= 1) {
        bestWordScore = Math.max(bestWordScore, 0.68);
      }
    }
  }
  if (bestWordScore > 0) return bestWordScore;

  // Whole compact string edit tolerance (handles plate typos like "rad45ob" -> "RAD 450 B")
  if (compactToken.length >= 4 && compactTarget.length >= 4 && Math.abs(compactTarget.length - compactToken.length) <= 2) {
    const maxEdits = compactToken.length <= 6 ? 1 : 2;
    const dist = damerauLevenshtein(compactToken, compactTarget);
    if (dist <= maxEdits) {
      const similarity = 1 - dist / Math.max(compactToken.length, compactTarget.length);
      return 0.6 + similarity * 0.22;
    }
  }

  // Ordered subsequence fallback for shorthand (e.g., "kgl" -> "Kigali", "bk78" -> "BK-7821")
  if (compactToken.length >= 3) {
    const sub = isOrderedSubsequence(compactToken, compactTarget);
    if (sub.matched && sub.spanRatio >= 0.4) {
      return 0.44 + Math.min(0.16, sub.spanRatio * 0.16);
    }
  }

  return 0;
}

/**
 * Returns a relevance score in [0, 1] for how well `query` fuzzy-matches `target`.
 */
export function fuzzyMatchScore(query: string, target: string): number {
  const normQuery = normalizeText(query);
  if (!normQuery || !target) return 0;

  const direct = scoreSingleToken(normQuery, target);
  if (direct >= 0.84) return direct;

  const tokens = normQuery.split(/\s+/).filter(Boolean);
  if (tokens.length <= 1) return direct;

  let sum = 0;
  for (const tok of tokens) {
    const s = scoreSingleToken(tok, target);
    if (s === 0) return direct;
    sum += s;
  }
  return Math.max(direct, (sum / tokens.length) * 0.94);
}

/**
 * Evaluates multiple fields of a record and also supports multi-token matching across combined fields
 * (e.g. searching "Alice RAD450" across client_name + plate_number).
 */
export function scoreRecordFields(
  query: string,
  fields: Array<{ value?: string; weight?: number }>
): number {
  const normQuery = normalizeText(query);
  if (!normQuery) return 0;

  let best = 0;
  const nonEmptyValues: string[] = [];

  for (const f of fields) {
    if (!f.value) continue;
    nonEmptyValues.push(f.value);
    const s = fuzzyMatchScore(normQuery, f.value);
    if (s > 0) {
      best = Math.max(best, s * (f.weight ?? 1));
    }
  }

  const tokens = normQuery.split(/\s+/).filter(Boolean);
  if (tokens.length > 1 && nonEmptyValues.length > 0) {
    let tokenSum = 0;
    let allMatched = true;
    for (const tok of tokens) {
      let tokBest = 0;
      for (const f of fields) {
        if (!f.value) continue;
        tokBest = Math.max(tokBest, scoreSingleToken(tok, f.value) * (f.weight ?? 1));
      }
      if (tokBest < 0.42) {
        allMatched = false;
        break;
      }
      tokenSum += tokBest;
    }
    if (allMatched) {
      best = Math.max(best, Math.min(1.05, (tokenSum / tokens.length) * 0.96));
    }
  }

  return best >= 0.42 ? best : 0;
}

export function searchGlobalEntities(params: {
  query: string;
  userRole: UserRole;
  vehicles: Vehicle[];
  bookings: Booking[];
  customers: Customer[];
  drivers: Driver[];
  pages: SearchablePage[];
  limits?: {
    bookings?: number;
    vehicles?: number;
    customers?: number;
    drivers?: number;
    pages?: number;
  };
}): GlobalSearchResults {
  const { query, userRole, vehicles, bookings, customers, drivers, pages, limits } = params;
  const trimmed = query.trim();

  if (!trimmed) {
    const defaultPages = pages.slice(0, limits?.pages ?? 6).map((item) => ({
      item,
      score: 1,
    }));
    return {
      bookings: [],
      vehicles: [],
      customers: [],
      drivers: [],
      pages: defaultPages,
      totalCount: defaultPages.length,
    };
  }

  const vehicleById = new Map<string, Vehicle>();
  for (const v of vehicles) {
    vehicleById.set(v.id, v);
  }

  const matchedPages: FuzzyHit<SearchablePage>[] = pages
    .map((page) => ({
      item: page,
      score: scoreRecordFields(trimmed, [
        { value: page.label, weight: 1.05 },
        { value: page.hint, weight: 0.85 },
      ]),
    }))
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limits?.pages ?? 5);

  const matchedVehicles: FuzzyHit<Vehicle>[] = canAccessTab(userRole, 'vehicles')
    ? vehicles
        .map((v) => {
          const base = scoreRecordFields(trimmed, [
            { value: v.plate_number, weight: 1.2 },
            { value: v.model_name, weight: 1.05 },
            { value: v.category, weight: 0.95 },
            { value: v.location, weight: 0.8 },
            { value: v.assigned_driver_name, weight: 0.85 },
          ]);
          const activeBonus = v.status !== 'Archived' && !v.is_archived ? 0.04 : 0;
          return {
            item: v,
            score: base > 0 ? base + activeBonus : 0,
            matchedHint: `${v.plate_number} · ${v.category}`,
          };
        })
        .filter((hit) => hit.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limits?.vehicles ?? 6)
    : [];

  const matchedBookings: FuzzyHit<Booking>[] = canAccessTab(userRole, 'bookings')
    ? bookings
        .map((b) => {
          const linkedVeh = vehicleById.get(b.vehicle_id);
          const score = scoreRecordFields(trimmed, [
            { value: b.booking_ref, weight: 1.2 },
            { value: b.id, weight: 1.15 },
            { value: b.client_name, weight: 1.1 },
            { value: b.client_phone, weight: 1.0 },
            { value: b.client_email, weight: 0.95 },
            { value: b.destination, weight: 0.95 },
            { value: b.pickup_location, weight: 0.85 },
            { value: b.flight_number, weight: 1.05 },
            { value: linkedVeh?.plate_number, weight: 1.05 },
            { value: linkedVeh?.model_name, weight: 0.9 },
          ]);
          return {
            item: b,
            score,
            matchedHint: linkedVeh ? `${linkedVeh.plate_number} · ${b.destination}` : b.destination,
          };
        })
        .filter((hit) => hit.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limits?.bookings ?? 6)
    : [];

  const matchedCustomers: FuzzyHit<Customer>[] = canAccessTab(userRole, 'customers')
    ? customers
        .map((c) => ({
          item: c,
          score: scoreRecordFields(trimmed, [
            { value: c.name, weight: 1.15 },
            { value: c.organization, weight: 1.1 },
            { value: c.phone, weight: 1.0 },
            { value: c.email, weight: 0.95 },
            { value: c.tin_number, weight: 1.05 },
          ]),
          matchedHint: c.organization || c.phone,
        }))
        .filter((hit) => hit.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limits?.customers ?? 5)
    : [];

  const matchedDrivers: FuzzyHit<Driver>[] = canAccessTab(userRole, 'drivers')
    ? drivers
        .map((d) => ({
          item: d,
          score: scoreRecordFields(trimmed, [
            { value: d.name, weight: 1.1 },
            { value: d.phone, weight: 1.0 },
            { value: d.license_number, weight: 1.05 },
            { value: d.email, weight: 0.9 },
          ]),
          matchedHint: `${d.phone} · ${d.status}`,
        }))
        .filter((hit) => hit.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limits?.drivers ?? 4)
    : [];

  const totalCount =
    matchedBookings.length +
    matchedVehicles.length +
    matchedCustomers.length +
    matchedDrivers.length +
    matchedPages.length;

  return {
    bookings: matchedBookings,
    vehicles: matchedVehicles,
    customers: matchedCustomers,
    drivers: matchedDrivers,
    pages: matchedPages,
    totalCount,
  };
}
