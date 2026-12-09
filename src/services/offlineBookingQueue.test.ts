import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { Booking } from '../types';
import {
  __setOfflineQueueAdaptersForTest,
  enqueueOfflineBooking,
  getQueuedBookings,
  removeQueuedBookingEntry,
  flushOfflineBookingQueue,
  mergeServerAndQueuedBookings,
  isTransientOfflineError,
  saveBookingDraft,
  loadBookingDraft,
  clearBookingDraft,
  type KeyValueStoreAdapter,
  type OfflineBookingDraft,
} from './offlineBookingQueue';

function createMemoryStore(): KeyValueStoreAdapter {
  const map = new Map<string, unknown>();
  return {
    async getItem<T>(key: string): Promise<T | null> {
      return map.has(key) ? (map.get(key) as T) : null;
    },
    async setItem<T>(key: string, value: T): Promise<T> {
      map.set(key, value);
      return value;
    },
    async removeItem(key: string): Promise<void> {
      map.delete(key);
    },
    async keys(): Promise<string[]> {
      return Array.from(map.keys());
    },
  };
}

function makeBooking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: overrides.id || 'bk-offline-1',
    company_id: overrides.company_id || 'comp-kigali-1',
    client_name: overrides.client_name || 'Jean Paul Mugisha',
    client_email: overrides.client_email || 'jp@example.rw',
    client_phone: overrides.client_phone || '+250 788 111 222',
    vehicle_id: overrides.vehicle_id || 'veh-rav4-1',
    driver_id: overrides.driver_id || 'unassigned',
    start_date: overrides.start_date || '2026-12-20',
    end_date: overrides.end_date || '2026-12-22',
    pickup_time: overrides.pickup_time || '09:00',
    service_type: overrides.service_type || 'Airport Pickup',
    total_rwf: overrides.total_rwf ?? 180000,
    destination: overrides.destination || 'Kigali Airport -> Kigali Hotel',
    status: overrides.status || 'Confirmed',
    dispatch_status: overrides.dispatch_status || 'Unassigned',
    payment_status: overrides.payment_status || 'Deposit Paid (MoMo)',
    payment_method: overrides.payment_method || 'MTN Mobile Money',
    created_at: overrides.created_at || '2026-12-08T10:00:00.000Z',
    ...overrides,
  };
}

describe('offlineBookingQueue', () => {
  beforeEach(() => {
    __setOfflineQueueAdaptersForTest(createMemoryStore(), createMemoryStore());
  });

  test('enqueues offline bookings in FIFO order and filters by companyId', async () => {
    await enqueueOfflineBooking({
      queueId: 'q-2',
      bookingId: 'bk-2',
      companyId: 'comp-a',
      bookingData: makeBooking({ id: 'bk-2', company_id: 'comp-a', client_name: 'Second Client' }),
      vehicleStartsToday: false,
      createdAt: '2026-12-08T10:05:00.000Z',
    });
    await enqueueOfflineBooking({
      queueId: 'q-1',
      bookingId: 'bk-1',
      companyId: 'comp-a',
      bookingData: makeBooking({ id: 'bk-1', company_id: 'comp-a', client_name: 'First Client' }),
      vehicleStartsToday: true,
      createdAt: '2026-12-08T10:01:00.000Z',
    });
    await enqueueOfflineBooking({
      queueId: 'q-other',
      bookingId: 'bk-other',
      companyId: 'comp-b',
      bookingData: makeBooking({ id: 'bk-other', company_id: 'comp-b', client_name: 'Other Tenant' }),
      vehicleStartsToday: false,
      createdAt: '2026-12-08T10:00:00.000Z',
    });

    const compAQueue = await getQueuedBookings('comp-a');
    assert.equal(compAQueue.length, 2);
    assert.deepEqual(
      compAQueue.map((e) => e.queueId),
      ['q-1', 'q-2']
    );
    assert.equal(compAQueue[0].status, 'queued');
    assert.equal(compAQueue[0].attempts, 0);
  });

  test('flushes queued bookings FIFO on reconnect and removes synced entries', async () => {
    await enqueueOfflineBooking({
      queueId: 'q-1',
      bookingId: 'bk-1',
      companyId: 'comp-a',
      bookingData: makeBooking({ id: 'bk-1', company_id: 'comp-a' }),
      vehicleStartsToday: false,
      createdAt: '2026-12-08T10:00:00.000Z',
    });
    await enqueueOfflineBooking({
      queueId: 'q-2',
      bookingId: 'bk-2',
      companyId: 'comp-a',
      bookingData: makeBooking({ id: 'bk-2', company_id: 'comp-a' }),
      vehicleStartsToday: false,
      createdAt: '2026-12-08T10:02:00.000Z',
    });

    const order: string[] = [];
    const summary = await flushOfflineBookingQueue({
      companyId: 'comp-a',
      syncEntry: async (entry) => {
        order.push(entry.bookingId);
        return { status: 'synced' };
      },
    });

    assert.deepEqual(order, ['bk-1', 'bk-2']);
    assert.equal(summary.processed, 2);
    assert.equal(summary.syncedCount, 2);
    assert.equal(summary.conflictCount, 0);
    assert.equal((await getQueuedBookings('comp-a')).length, 0);
  });

  test('preserves conflict entries with error message instead of silently overwriting', async () => {
    await enqueueOfflineBooking({
      queueId: 'q-conflict',
      bookingId: 'bk-conflict',
      companyId: 'comp-a',
      bookingData: makeBooking({ id: 'bk-conflict', company_id: 'comp-a' }),
      vehicleStartsToday: false,
      createdAt: '2026-12-08T10:00:00.000Z',
    });
    await enqueueOfflineBooking({
      queueId: 'q-ok',
      bookingId: 'bk-ok',
      companyId: 'comp-a',
      bookingData: makeBooking({ id: 'bk-ok', company_id: 'comp-a', vehicle_id: 'veh-2' }),
      vehicleStartsToday: false,
      createdAt: '2026-12-08T10:01:00.000Z',
    });

    const summary = await flushOfflineBookingQueue({
      companyId: 'comp-a',
      syncEntry: async (entry) => {
        if (entry.bookingId === 'bk-conflict') {
          return {
            status: 'conflict',
            error: 'Toyota RAV4 was already booked online for Dec 20–22.',
          };
        }
        return { status: 'synced' };
      },
    });

    assert.equal(summary.syncedCount, 1);
    assert.equal(summary.conflictCount, 1);

    const remaining = await getQueuedBookings('comp-a');
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].status, 'conflict');
    assert.match(remaining[0].lastError || '', /already booked online/);

    // Subsequent flush skips 'conflict' entries until staff discards them
    const secondFlush = await flushOfflineBookingQueue({
      companyId: 'comp-a',
      syncEntry: async () => ({ status: 'synced' }),
    });
    assert.equal(secondFlush.processed, 0);

    await removeQueuedBookingEntry('q-conflict');
    assert.equal((await getQueuedBookings('comp-a')).length, 0);
  });

  test('retries transient failures while deduplicating concurrent flush calls', async () => {
    await enqueueOfflineBooking({
      queueId: 'q-retry',
      bookingId: 'bk-retry',
      companyId: 'comp-a',
      bookingData: makeBooking({ id: 'bk-retry', company_id: 'comp-a' }),
      vehicleStartsToday: false,
      createdAt: '2026-12-08T10:00:00.000Z',
    });

    let calls = 0;
    const [res1, res2] = await Promise.all([
      flushOfflineBookingQueue({
        companyId: 'comp-a',
        syncEntry: async () => {
          calls += 1;
          await new Promise((r) => setTimeout(r, 15));
          return { status: 'retry', error: 'Failed to fetch' };
        },
      }),
      flushOfflineBookingQueue({
        companyId: 'comp-a',
        syncEntry: async () => {
          calls += 1;
          return { status: 'synced' };
        },
      }),
    ]);

    assert.equal(calls, 1);
    assert.equal(res1.retryCount, 1);
    assert.equal(res2.retryCount, 1);
    const items = await getQueuedBookings('comp-a');
    assert.equal(items[0].status, 'failed');
    assert.equal(items[0].attempts, 1);

    // Retry succeeds cleanly once connection returns
    const retryFlush = await flushOfflineBookingQueue({
      companyId: 'comp-a',
      syncEntry: async () => ({ status: 'synced' }),
    });
    assert.equal(retryFlush.syncedCount, 1);
    assert.equal((await getQueuedBookings('comp-a')).length, 0);
  });

  test('mergeServerAndQueuedBookings keeps unsynced bookings visible and dedupes synced ones', async () => {
    await enqueueOfflineBooking({
      queueId: 'q-1',
      bookingId: 'bk-synced-already',
      companyId: 'comp-a',
      bookingData: makeBooking({ id: 'bk-synced-already', company_id: 'comp-a' }),
      vehicleStartsToday: false,
      createdAt: '2026-12-08T10:00:00.000Z',
    });
    await enqueueOfflineBooking({
      queueId: 'q-2',
      bookingId: 'bk-still-local',
      companyId: 'comp-a',
      bookingData: makeBooking({ id: 'bk-still-local', company_id: 'comp-a' }),
      vehicleStartsToday: false,
      createdAt: '2026-12-08T10:01:00.000Z',
    });

    const queue = await getQueuedBookings('comp-a');
    const serverList = [makeBooking({ id: 'bk-synced-already', company_id: 'comp-a' })];
    const merged = mergeServerAndQueuedBookings(serverList, queue, 'comp-a');

    assert.deepEqual(
      merged.map((b) => b.id),
      ['bk-still-local', 'bk-synced-already']
    );
  });

  test('isTransientOfflineError classifies network failures vs booking conflicts and permission errors', () => {
    assert.equal(isTransientOfflineError(new Error('Failed to fetch')), true);
    assert.equal(isTransientOfflineError({ code: 'unavailable', message: 'client is offline' }), true);
    assert.equal(
      isTransientOfflineError(new Error('BOOKING_CONFLICT: Vehicle reserved 2026-12-20')),
      false
    );
    assert.equal(
      isTransientOfflineError({ code: 'permission-denied', message: 'Missing or insufficient permissions' }),
      false
    );
  });

  test('saves, loads, and clears NewBookingModal IndexedDB drafts per company', async () => {
    const draft: OfflineBookingDraft = {
      vehicleId: 'veh-1',
      driverId: 'drv-2',
      startDate: '2026-12-15',
      endDate: '2026-12-18',
      pickupTime: '11:30',
      serviceType: 'Safari Expedition',
      clientName: 'Aline Uwimana',
      clientEmail: 'aline@example.rw',
      clientPhone: '+250 788 555 444',
      flightNumber: 'WB 402',
      destination: 'Kigali -> Musanze (Volcanoes Park)',
      bookingSource: 'Phone Call',
      initialStatus: 'Confirmed',
      paymentStatus: 'Deposit Paid (MoMo)',
      paymentMethod: 'MTN Mobile Money',
      notes: 'Child seat requested',
      isUpcountry: true,
      isSafariPeak: true,
      includeVat: true,
      savedAt: '2026-12-08T11:00:00.000Z',
    };

    await saveBookingDraft('comp-a', draft);
    const loadedA = await loadBookingDraft('comp-a');
    const loadedB = await loadBookingDraft('comp-b');

    assert.deepEqual(loadedA, draft);
    assert.equal(loadedB, null);

    await clearBookingDraft('comp-a');
    assert.equal(await loadBookingDraft('comp-a'), null);
  });
});
