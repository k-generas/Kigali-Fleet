import localforage from 'localforage';
import type {
  Booking,
  DispatchAssignment,
  DispatchEventRecord,
  DispatchServiceType,
  PaymentRecord,
} from '../types';

export type OfflineQueueStatus = 'queued' | 'syncing' | 'conflict' | 'failed';

export interface QueuedBookingEntry {
  queueId: string;
  bookingId: string;
  companyId: string;
  bookingData: Booking;
  assignmentData?: DispatchAssignment | null;
  dispatchEventData?: DispatchEventRecord | null;
  paymentData?: PaymentRecord | null;
  vehicleStartsToday: boolean;
  createdAt: string;
  attempts: number;
  lastAttemptAt?: string;
  status: OfflineQueueStatus;
  lastError?: string;
}

export interface OfflineBookingDraft {
  vehicleId: string;
  driverId: string;
  startDate: string;
  endDate: string;
  pickupTime: string;
  serviceType: DispatchServiceType;
  rentalMode?: 'Chauffeur Driven' | 'Self-Drive';
  driverLicenseNumber?: string;
  driverLicenseExpiry?: string;
  customerIdNumber?: string;
  driverLicensePhotoUrl?: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  flightNumber: string;
  destination: string;
  bookingSource: 'Walk-in' | 'Phone Call' | 'WhatsApp' | 'Corporate RFP' | 'Storefront';
  initialStatus: 'Confirmed' | 'Pending Dispatch';
  paymentStatus: 'Deposit Paid (MoMo)' | 'Fully Paid' | 'Pending Payment';
  paymentMethod: 'MTN Mobile Money' | 'Airtel Money' | 'Bank Transfer' | 'Credit Card';
  notes: string;
  isUpcountry: boolean;
  isSafariPeak: boolean;
  includeVat: boolean;
  savedAt: string;
}

export interface KeyValueStoreAdapter {
  getItem<T>(key: string): Promise<T | null>;
  setItem<T>(key: string, value: T): Promise<T>;
  removeItem(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

function createMemoryAdapter(): KeyValueStoreAdapter {
  const mem = new Map<string, unknown>();
  return {
    async getItem<T>(key: string): Promise<T | null> {
      return mem.has(key) ? (mem.get(key) as T) : null;
    },
    async setItem<T>(key: string, value: T): Promise<T> {
      mem.set(key, value);
      return value;
    },
    async removeItem(key: string): Promise<void> {
      mem.delete(key);
    },
    async keys(): Promise<string[]> {
      return Array.from(mem.keys());
    },
  };
}

function createQueueAdapter(): KeyValueStoreAdapter {
  if (typeof window !== 'undefined' && typeof indexedDB !== 'undefined') {
    const lf = localforage.createInstance({
      name: 'modokalinka_offline_db',
      storeName: 'booking_queue',
      description: 'Offline-first IndexedDB queue for ModokaLinka NewBookingModal',
      driver: [localforage.INDEXEDDB, localforage.LOCALSTORAGE],
    });
    return lf;
  }
  return createMemoryAdapter();
}

function createDraftAdapter(): KeyValueStoreAdapter {
  if (typeof window !== 'undefined' && typeof indexedDB !== 'undefined') {
    const lf = localforage.createInstance({
      name: 'modokalinka_offline_db',
      storeName: 'booking_drafts',
      description: 'Offline-first IndexedDB drafts for ModokaLinka NewBookingModal',
      driver: [localforage.INDEXEDDB, localforage.LOCALSTORAGE],
    });
    return lf;
  }
  return createMemoryAdapter();
}

let queueStore: KeyValueStoreAdapter = createQueueAdapter();
let draftStore: KeyValueStoreAdapter = createDraftAdapter();

let cachedEntries: QueuedBookingEntry[] = [];
let cacheLoaded = false;
const listeners = new Set<(entries: QueuedBookingEntry[]) => void>();
let activeFlushPromise: Promise<FlushQueueSummary> | null = null;

export const BOOKING_SYNC_TAG = 'modokalinka-booking-sync';

export function __setOfflineQueueAdaptersForTest(
  customQueue: KeyValueStoreAdapter,
  customDraft: KeyValueStoreAdapter
): void {
  queueStore = customQueue;
  draftStore = customDraft;
  cachedEntries = [];
  cacheLoaded = false;
  activeFlushPromise = null;
}

function sortEntriesFifo(items: QueuedBookingEntry[]): QueuedBookingEntry[] {
  return [...items].sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
}

function notifyListeners(): void {
  const snapshot = [...cachedEntries];
  listeners.forEach((fn) => {
    try {
      fn(snapshot);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function subscribeOfflineBookingQueue(
  listener: (entries: QueuedBookingEntry[]) => void
): () => void {
  listeners.add(listener);
  if (cacheLoaded) {
    listener([...cachedEntries]);
  }
  return () => {
    listeners.delete(listener);
  };
}

export async function getQueuedBookings(companyId?: string): Promise<QueuedBookingEntry[]> {
  if (!cacheLoaded) {
    const allKeys = await queueStore.keys();
    const loaded: QueuedBookingEntry[] = [];
    for (const k of allKeys) {
      const val = await queueStore.getItem<QueuedBookingEntry>(k);
      if (val && val.queueId && val.bookingData) {
        loaded.push(val);
      }
    }
    cachedEntries = sortEntriesFifo(loaded);
    cacheLoaded = true;
  }
  if (!companyId) return [...cachedEntries];
  return cachedEntries.filter((e) => e.companyId === companyId);
}

export function getQueuedBookingsSnapshot(companyId?: string): QueuedBookingEntry[] {
  if (!companyId) return [...cachedEntries];
  return cachedEntries.filter((e) => e.companyId === companyId);
}

export async function registerBookingBackgroundSync(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return false;
  }
  try {
    const registration = await navigator.serviceWorker.ready;
    const syncManager = (registration as ServiceWorkerRegistration & {
      sync?: { register: (tag: string) => Promise<void> };
    }).sync;
    if (syncManager && typeof syncManager.register === 'function') {
      await syncManager.register(BOOKING_SYNC_TAG);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function acknowledgeServiceWorkerSync(): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    navigator.serviceWorker.controller?.postMessage({ type: 'MODOKALINKA_SYNC_ACK' });
  } catch {
    // ignore
  }
}

export async function enqueueOfflineBooking(
  entry: Omit<QueuedBookingEntry, 'attempts' | 'status'>
): Promise<QueuedBookingEntry[]> {
  await getQueuedBookings();
  const fullEntry: QueuedBookingEntry = {
    ...entry,
    attempts: 0,
    status: 'queued',
  };
  await queueStore.setItem(fullEntry.queueId, fullEntry);
  cachedEntries = sortEntriesFifo([
    ...cachedEntries.filter((e) => e.queueId !== fullEntry.queueId),
    fullEntry,
  ]);
  notifyListeners();
  void registerBookingBackgroundSync();
  return [...cachedEntries];
}

export async function updateQueuedBookingEntry(
  queueId: string,
  patch: Partial<QueuedBookingEntry>
): Promise<QueuedBookingEntry | null> {
  await getQueuedBookings();
  const existing = cachedEntries.find((e) => e.queueId === queueId);
  if (!existing) return null;
  const updated: QueuedBookingEntry = { ...existing, ...patch };
  await queueStore.setItem(queueId, updated);
  cachedEntries = sortEntriesFifo(
    cachedEntries.map((e) => (e.queueId === queueId ? updated : e))
  );
  notifyListeners();
  return updated;
}

export async function removeQueuedBookingEntry(queueId: string): Promise<void> {
  await getQueuedBookings();
  await queueStore.removeItem(queueId);
  cachedEntries = cachedEntries.filter((e) => e.queueId !== queueId);
  notifyListeners();
}

export function isTransientOfflineError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
  const msg = err instanceof Error ? err.message : String(err || '');
  if (msg.includes('BOOKING_CONFLICT:')) return false;
  if (
    code === 'permission-denied' ||
    /Missing or insufficient permissions/i.test(msg)
  ) {
    return false;
  }
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'aborted' ||
    /offline|failed to fetch|networkerror|err_internet_disconnected|timed out|timeout|network request failed|transport errored|client is offline|could not reach/i.test(
      msg
    )
  );
}

export type SyncEntryOutcome =
  | { status: 'synced' }
  | { status: 'conflict'; error: string }
  | { status: 'retry'; error: string };

export interface FlushQueueSummary {
  processed: number;
  syncedCount: number;
  conflictCount: number;
  retryCount: number;
  syncedEntries: QueuedBookingEntry[];
}

export async function flushOfflineBookingQueue(params: {
  companyId?: string;
  syncEntry: (entry: QueuedBookingEntry) => Promise<SyncEntryOutcome>;
}): Promise<FlushQueueSummary> {
  if (activeFlushPromise) {
    return activeFlushPromise;
  }

  activeFlushPromise = (async (): Promise<FlushQueueSummary> => {
    const summary: FlushQueueSummary = {
      processed: 0,
      syncedCount: 0,
      conflictCount: 0,
      retryCount: 0,
      syncedEntries: [],
    };

    try {
      const entries = await getQueuedBookings(params.companyId);
      const pending = entries.filter((e) => e.status === 'queued' || e.status === 'failed');

      for (const item of pending) {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          summary.retryCount += 1;
          break;
        }

        summary.processed += 1;
        const attemptTime = new Date().toISOString();
        await updateQueuedBookingEntry(item.queueId, {
          status: 'syncing',
          attempts: (item.attempts || 0) + 1,
          lastAttemptAt: attemptTime,
        });

        try {
          const result = await params.syncEntry(item);
          if (result.status === 'synced') {
            await removeQueuedBookingEntry(item.queueId);
            summary.syncedCount += 1;
            summary.syncedEntries.push(item);
          } else if (result.status === 'conflict') {
            await updateQueuedBookingEntry(item.queueId, {
              status: 'conflict',
              lastError: result.error,
            });
            summary.conflictCount += 1;
          } else {
            await updateQueuedBookingEntry(item.queueId, {
              status: 'failed',
              lastError: result.error,
            });
            summary.retryCount += 1;
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          await updateQueuedBookingEntry(item.queueId, {
            status: isTransientOfflineError(err) ? 'queued' : 'failed',
            lastError: msg,
          });
          summary.retryCount += 1;
        }
      }
    } finally {
      activeFlushPromise = null;
      acknowledgeServiceWorkerSync();
    }

    return summary;
  })();

  return activeFlushPromise;
}

export function mergeServerAndQueuedBookings(
  serverBookings: Booking[],
  queuedEntries: QueuedBookingEntry[],
  companyId?: string
): Booking[] {
  const filteredQueue = companyId
    ? queuedEntries.filter((q) => q.companyId === companyId)
    : queuedEntries;
  if (filteredQueue.length === 0) return serverBookings;

  const existingIds = new Set(serverBookings.map((b) => b.id));
  const pendingLocal = filteredQueue
    .filter((q) => !existingIds.has(q.bookingData.id))
    .map((q) => q.bookingData);

  if (pendingLocal.length === 0) return serverBookings;
  return [...pendingLocal, ...serverBookings];
}

function draftKeyForCompany(companyId: string): string {
  return `draft:${companyId || 'default'}`;
}

export async function saveBookingDraft(
  companyId: string,
  draft: OfflineBookingDraft
): Promise<void> {
  await draftStore.setItem(draftKeyForCompany(companyId), draft);
}

export async function loadBookingDraft(
  companyId: string
): Promise<OfflineBookingDraft | null> {
  const val = await draftStore.getItem<OfflineBookingDraft>(draftKeyForCompany(companyId));
  return val || null;
}

export async function clearBookingDraft(companyId: string): Promise<void> {
  await draftStore.removeItem(draftKeyForCompany(companyId));
}
