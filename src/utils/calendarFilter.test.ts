import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CALENDAR_BOOKING_STATUSES,
  CALENDAR_VEHICLE_CATEGORIES,
  createAllStatusVisibility,
  createDefaultCategoryVisibility,
  createDefaultStatusVisibility,
  filterCalendarVehicles,
  filterVehicleMonthBookings,
} from './calendarFilter';
import { Booking, MaintenanceRecord, Vehicle } from '../types';

const sampleVehicles: Vehicle[] = [
  {
    id: 'veh-lc-1',
    category: 'LandCruiser',
    model_name: 'Toyota Land Cruiser Prado TXL',
    plate_number: 'RAD 450 B',
    daily_rate_rwf: 180000,
    status: 'Booked',
    transmission: 'Automatic',
    fuel_type: 'Diesel',
    seating_capacity: 7,
    current_odometer_km: 64200,
    location: 'Kigali HQ',
  },
  {
    id: 'veh-rav4-1',
    category: 'RAV4',
    model_name: 'Toyota RAV4 AWD',
    plate_number: 'RAC 812 K',
    daily_rate_rwf: 75000,
    status: 'Available',
    transmission: 'Automatic',
    fuel_type: 'Petrol',
    seating_capacity: 5,
    current_odometer_km: 52180,
    location: 'Airport Hub',
  },
  {
    id: 'veh-coaster-1',
    category: 'Coaster',
    model_name: 'Toyota Coaster 30-Seater',
    plate_number: 'RAE 902 C',
    daily_rate_rwf: 260000,
    status: 'Maintenance',
    transmission: 'Manual',
    fuel_type: 'Diesel',
    seating_capacity: 30,
    current_odometer_km: 98000,
    location: 'Kigali HQ',
  },
  {
    id: 'veh-archived',
    category: 'Luxury Sedan',
    model_name: 'Mercedes E-Class',
    plate_number: 'RAA 001 A',
    daily_rate_rwf: 200000,
    status: 'Archived',
    is_archived: true,
    transmission: 'Automatic',
    fuel_type: 'Petrol',
    seating_capacity: 5,
    current_odometer_km: 120000,
    location: 'Kigali HQ',
  },
];

const sampleBookings: Booking[] = [
  {
    id: 'bk-conf',
    client_name: 'Alice Uwase',
    client_email: 'alice@example.rw',
    client_phone: '+250788000111',
    vehicle_id: 'veh-lc-1',
    driver_id: 'drv-1',
    start_date: '2026-12-05',
    end_date: '2026-12-08',
    total_rwf: 720000,
    destination: 'Musanze',
    status: 'Confirmed',
    dispatch_status: 'Dispatched (SMS)',
    payment_status: 'Fully Paid',
    payment_method: 'MTN Mobile Money',
    created_at: '2026-12-01T08:00:00Z',
  },
  {
    id: 'bk-canc',
    client_name: 'Bob Niyonzima',
    client_email: 'bob@example.rw',
    client_phone: '+250788000222',
    vehicle_id: 'veh-rav4-1',
    driver_id: 'drv-2',
    start_date: '2026-12-10',
    end_date: '2026-12-12',
    total_rwf: 150000,
    destination: 'Rubavu',
    status: 'Cancelled',
    dispatch_status: 'Not Sent',
    payment_status: 'Pending Payment',
    payment_method: 'MTN Mobile Money',
    created_at: '2026-12-02T08:00:00Z',
  },
  {
    id: 'bk-pend',
    client_name: 'Claire Mukamana',
    client_email: 'claire@example.rw',
    client_phone: '+250788000333',
    vehicle_id: 'veh-lc-1',
    driver_id: 'unassigned',
    start_date: '2026-12-01',
    end_date: '2026-12-03',
    total_rwf: 540000,
    destination: 'Nyungwe',
    status: 'Pending Dispatch',
    dispatch_status: 'Not Sent',
    payment_status: 'Deposit Paid (MoMo)',
    payment_method: 'MTN Mobile Money',
    created_at: '2026-12-01T09:00:00Z',
  },
];

const sampleMaintenance: MaintenanceRecord[] = [
  {
    id: 'm-1',
    vehicle_id: 'veh-coaster-1',
    vehicle_plate: 'RAE 902 C',
    vehicle_model: 'Toyota Coaster 30-Seater',
    service_type: 'Oil & Filter Change',
    garage_name: 'CFAO Kigali',
    garage_location: 'Gikondo',
    description: 'Scheduled 100k service',
    start_date: '2026-12-06',
    expected_completion_date: '2026-12-09',
    odometer_at_service_km: 98000,
    next_service_due_km: 108000,
    cost_rwf: 180000,
    status: 'In Garage',
    created_at: '2026-12-06T08:00:00Z',
  },
];

test('calendar filter defaults include active statuses (hiding Cancelled) and all vehicle categories', () => {
  assert.deepEqual(CALENDAR_BOOKING_STATUSES, [
    'Confirmed',
    'Pending Dispatch',
    'In Progress',
    'Completed',
    'Cancelled',
  ]);
  assert.deepEqual(CALENDAR_VEHICLE_CATEGORIES, [
    'LandCruiser',
    'RAV4',
    'Coaster',
    'Safari Van',
    'Luxury Sedan',
  ]);

  const defaults = createDefaultStatusVisibility();
  assert.equal(defaults.Confirmed, true);
  assert.equal(defaults['Pending Dispatch'], true);
  assert.equal(defaults['In Progress'], true);
  assert.equal(defaults.Completed, true);
  assert.equal(defaults.Cancelled, false);

  const allOn = createAllStatusVisibility(true);
  assert.equal(allOn.Cancelled, true);

  const cats = createDefaultCategoryVisibility();
  assert.equal(Object.values(cats).every(Boolean), true);
});

test('filterCalendarVehicles excludes Archived vehicles and filters by category and status in Booked mode', () => {
  const baseOptions = {
    visibleStatuses: createDefaultStatusVisibility(),
    visibleCategories: createDefaultCategoryVisibility(),
    showMaintenance: true,
    viewMode: 'Fleet' as const,
    selectedCarId: 'all',
    searchQuery: '',
    monthStartStr: '2026-12-01',
    monthEndStr: '2026-12-31',
  };

  // Fleet mode hides Archived vehicles even when all categories are visible
  const fleetVehicles = filterCalendarVehicles(
    sampleVehicles,
    sampleBookings,
    sampleMaintenance,
    baseOptions
  );
  assert.deepEqual(
    fleetVehicles.map((v) => v.id),
    ['veh-lc-1', 'veh-rav4-1', 'veh-coaster-1']
  );

  // Category toggle hides RAV4 and Coaster
  const onlyLc = filterCalendarVehicles(sampleVehicles, sampleBookings, sampleMaintenance, {
    ...baseOptions,
    visibleCategories: {
      ...createDefaultCategoryVisibility(),
      RAV4: false,
      Coaster: false,
    },
  });
  assert.deepEqual(
    onlyLc.map((v) => v.id),
    ['veh-lc-1']
  );

  // Booked mode with Cancelled hidden omits veh-rav4-1 (only has a Cancelled booking), keeps veh-lc-1 and veh-coaster-1 (maintenance)
  const bookedActive = filterCalendarVehicles(sampleVehicles, sampleBookings, sampleMaintenance, {
    ...baseOptions,
    viewMode: 'Booked',
  });
  assert.deepEqual(
    bookedActive.map((v) => v.id),
    ['veh-lc-1', 'veh-coaster-1']
  );

  // Turning showMaintenance off removes veh-coaster-1 in Booked mode
  const bookedNoMaint = filterCalendarVehicles(sampleVehicles, sampleBookings, sampleMaintenance, {
    ...baseOptions,
    viewMode: 'Booked',
    showMaintenance: false,
  });
  assert.deepEqual(
    bookedNoMaint.map((v) => v.id),
    ['veh-lc-1']
  );

  // Enabling Cancelled brings veh-rav4-1 into Booked mode
  const bookedWithCancelled = filterCalendarVehicles(
    sampleVehicles,
    sampleBookings,
    sampleMaintenance,
    {
      ...baseOptions,
      viewMode: 'Booked',
      showMaintenance: false,
      visibleStatuses: createAllStatusVisibility(true),
    }
  );
  assert.deepEqual(
    bookedWithCancelled.map((v) => v.id),
    ['veh-lc-1', 'veh-rav4-1']
  );
});

test('filterCalendarVehicles supports search query and filterVehicleMonthBookings sorts and filters by status', () => {
  const searched = filterCalendarVehicles(
    sampleVehicles,
    sampleBookings,
    sampleMaintenance,
    {
      visibleStatuses: createDefaultStatusVisibility(),
      visibleCategories: createDefaultCategoryVisibility(),
      showMaintenance: true,
      viewMode: 'Fleet',
      selectedCarId: 'all',
      searchQuery: 'alice',
      monthStartStr: '2026-12-01',
      monthEndStr: '2026-12-31',
    },
    (v) =>
      sampleBookings
        .filter((b) => b.vehicle_id === v.id)
        .map((b) => b.client_name)
        .join(' ')
  );
  assert.deepEqual(
    searched.map((v) => v.id),
    ['veh-lc-1']
  );

  const monthBookings = filterVehicleMonthBookings(
    sampleBookings,
    'veh-lc-1',
    '2026-12-01',
    '2026-12-31',
    {
      ...createDefaultStatusVisibility(),
      'Pending Dispatch': false,
    }
  );
  assert.deepEqual(
    monthBookings.map((b) => b.id),
    ['bk-conf']
  );

  const allLcMonthBookings = filterVehicleMonthBookings(
    sampleBookings,
    'veh-lc-1',
    '2026-12-01',
    '2026-12-31',
    createDefaultStatusVisibility()
  );
  assert.deepEqual(
    allLcMonthBookings.map((b) => b.id),
    ['bk-pend', 'bk-conf']
  );
});
