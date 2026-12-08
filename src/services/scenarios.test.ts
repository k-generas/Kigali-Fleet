import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkBookingCollision,
  findAlternativeAvailableVehicles,
  schedulingWindowsOverlap,
} from '../utils/collision';
import {
  computeAssignmentAckSla,
  evaluateDriverEligibility,
  evaluateVehicleEligibility,
} from './dispatchEngine';
import {
  computeBusinessAnalytics,
  getNetCollectedAmount,
} from '../utils/reportsAnalytics';
import {
  buildCompanyCsvExport,
  parseVehicleCsvImport,
} from '../utils/fleetImportExport';
import {
  Booking,
  DispatchAssignment,
  Driver,
  ExpenseRecord,
  MaintenanceRecord,
  PaymentRecord,
  Vehicle,
} from '../types';

const baseVehicles: Vehicle[] = [
  {
    id: 'veh-rav4-1',
    company_id: 'comp-kigali',
    branch_id: 'branch-kgl',
    category: 'RAV4',
    model_name: 'Toyota RAV4 Hybrid',
    plate_number: 'RAE 101 A',
    daily_rate_rwf: 75000,
    status: 'Available',
    transmission: 'Automatic',
    fuel_type: 'Petrol',
    seating_capacity: 5,
    current_odometer_km: 32000,
    location: 'Kigali HQ',
    lat: -1.9686,
    lng: 30.1395,
    insurance_expiry: '2027-06-30',
    controle_technique_expiry: '2027-06-30',
    permitted_services: ['Airport Pickup', 'Chauffeur Transfer', 'Self-Drive Rental'],
  },
  {
    id: 'veh-rav4-2',
    company_id: 'comp-kigali',
    branch_id: 'branch-kgl',
    category: 'RAV4',
    model_name: 'Toyota RAV4 AWD Reserve',
    plate_number: 'RAE 102 A',
    daily_rate_rwf: 70000,
    status: 'Available',
    transmission: 'Automatic',
    fuel_type: 'Petrol',
    seating_capacity: 5,
    current_odometer_km: 41000,
    location: 'Kigali HQ',
    lat: -1.965,
    lng: 30.135,
    insurance_expiry: '2027-06-30',
    controle_technique_expiry: '2027-06-30',
    permitted_services: ['Airport Pickup', 'Chauffeur Transfer', 'Self-Drive Rental'],
  },
  {
    id: 'veh-maint',
    company_id: 'comp-kigali',
    branch_id: 'branch-kgl',
    category: 'RAV4',
    model_name: 'Toyota RAV4 Garage',
    plate_number: 'RAE 103 M',
    daily_rate_rwf: 65000,
    status: 'Maintenance',
    transmission: 'Automatic',
    fuel_type: 'Petrol',
    seating_capacity: 5,
    current_odometer_km: 50000,
    location: 'Kigali HQ',
    insurance_expiry: '2027-06-30',
    controle_technique_expiry: '2027-06-30',
  },
  {
    id: 'veh-arch',
    company_id: 'comp-kigali',
    branch_id: 'branch-kgl',
    category: 'RAV4',
    model_name: 'Toyota RAV4 Retired',
    plate_number: 'RAA 999 Z',
    daily_rate_rwf: 60000,
    status: 'Archived',
    is_archived: true,
    transmission: 'Automatic',
    fuel_type: 'Petrol',
    seating_capacity: 5,
    current_odometer_km: 190000,
    location: 'Kigali HQ',
    insurance_expiry: '2027-06-30',
    controle_technique_expiry: '2027-06-30',
  },
  {
    id: 'veh-expiring',
    company_id: 'comp-kigali',
    branch_id: 'branch-kgl',
    category: 'RAV4',
    model_name: 'Toyota RAV4 Expiring CT',
    plate_number: 'RAE 104 E',
    daily_rate_rwf: 68000,
    status: 'Available',
    transmission: 'Automatic',
    fuel_type: 'Petrol',
    seating_capacity: 5,
    current_odometer_km: 55000,
    location: 'Kigali HQ',
    insurance_expiry: '2026-12-16',
    controle_technique_expiry: '2026-12-16',
  },
  {
    id: 'veh-lc-1',
    company_id: 'comp-kigali',
    branch_id: 'branch-kgl',
    category: 'LandCruiser',
    model_name: 'Toyota Land Cruiser Prado TXL',
    plate_number: 'RAE 201 L',
    daily_rate_rwf: 180000,
    status: 'Available',
    transmission: 'Automatic',
    fuel_type: 'Diesel',
    seating_capacity: 7,
    current_odometer_km: 60000,
    location: 'Kigali HQ',
    lat: -1.97,
    lng: 30.14,
    insurance_expiry: '2027-08-01',
    controle_technique_expiry: '2027-08-01',
    permitted_services: ['Airport Pickup', 'Safari Expedition', 'Chauffeur Transfer'],
  },
];

test('Scenario 1: concurrent booking overlap blocked and alternatives exclude booked/maintenance/archived/expiring vehicles', () => {
  const existingBookings: Booking[] = [
    {
      id: 'bk-web-1',
      company_id: 'comp-kigali',
      client_name: 'Aline Mukamana',
      client_email: 'aline@example.com',
      client_phone: '+250788111222',
      vehicle_id: 'veh-rav4-1',
      driver_id: 'unassigned',
      start_date: '2026-12-15',
      end_date: '2026-12-18',
      total_rwf: 300000,
      service_type: 'Self-Drive Rental',
      destination: 'Kigali & Muhazi',
      status: 'Confirmed',
      dispatch_status: 'Unassigned',
      payment_status: 'Deposit Paid (MoMo)',
      payment_method: 'MTN Mobile Money',
      created_at: '2026-12-08T09:00:00Z',
    },
  ];

  // Second request (phone booking) for exact overlapping dates on veh-rav4-1 must collide
  const collision = checkBookingCollision(
    'veh-rav4-1',
    '2026-12-16',
    '2026-12-19',
    existingBookings
  );
  assert.equal(collision.hasCollision, true);
  assert.equal(collision.conflictingBooking?.id, 'bk-web-1');

  // Alternative lookup must exclude veh-rav4-1 (booked), veh-maint (Maintenance),
  // veh-arch (Archived), and veh-expiring (insurance/CT expires 2026-12-16 < 2026-12-18)
  // and rank matching RAV4 (veh-rav4-2) ahead of LandCruiser (veh-lc-1)
  const alternatives = findAlternativeAvailableVehicles({
    startDate: '2026-12-15',
    endDate: '2026-12-18',
    serviceType: 'Self-Drive Rental',
    preferredCategory: 'RAV4',
    passengerCount: 5,
    excludeVehicleId: 'veh-rav4-1',
    vehicles: baseVehicles,
    existingBookings,
  });

  assert.deepEqual(
    alternatives.map((v) => v.id),
    ['veh-rav4-2', 'veh-lc-1']
  );

  // Larger group (7 pax) filters out 5-seat RAV4 and returns only 7-seat LandCruiser
  const largeGroupAlts = findAlternativeAvailableVehicles({
    startDate: '2026-12-15',
    endDate: '2026-12-18',
    serviceType: 'Safari Expedition',
    preferredCategory: 'RAV4',
    passengerCount: 7,
    vehicles: baseVehicles,
    existingBookings,
  });
  assert.deepEqual(
    largeGroupAlts.map((v) => v.id),
    ['veh-lc-1']
  );
});

test('Scenario 2: same-day time windows enforce turnaround buffers while multi-day self-drive rentals block full days', () => {
  // 10:00 Airport Pickup takes 120m + 60m turnaround = blocked until 13:00
  const overlaps1015 = schedulingWindowsOverlap(
    {
      startDate: '2026-12-20',
      endDate: '2026-12-20',
      pickupTime: '10:00',
      serviceType: 'Airport Pickup',
    },
    {
      startDate: '2026-12-20',
      endDate: '2026-12-20',
      pickupTime: '10:15',
      serviceType: 'Airport Pickup',
    },
    1
  );
  assert.equal(overlaps1015, true);

  // 10:00 + 2h + 1h turnaround ends at 13:00, so 15:00 Airport Pickup is permitted
  const allows1500 = schedulingWindowsOverlap(
    {
      startDate: '2026-12-20',
      endDate: '2026-12-20',
      pickupTime: '10:00',
      serviceType: 'Airport Pickup',
    },
    {
      startDate: '2026-12-20',
      endDate: '2026-12-20',
      pickupTime: '15:00',
      serviceType: 'Airport Pickup',
    },
    1
  );
  assert.equal(allows1500, false);

  // Multi-day or Self-Drive Rental overlaps the full date even with distinct pickup times
  const blocksSelfDrive = schedulingWindowsOverlap(
    {
      startDate: '2026-12-20',
      endDate: '2026-12-20',
      pickupTime: '08:00',
      serviceType: 'Self-Drive Rental',
    },
    {
      startDate: '2026-12-20',
      endDate: '2026-12-20',
      pickupTime: '18:00',
      serviceType: 'Airport Pickup',
    },
    1
  );
  assert.equal(blocksSelfDrive, true);
});

test('Scenario 3: dispatch eligibility rejects archived/maintenance/expiring/under-capacity/busy-nearby vehicles & enforces driver buffers, licenses, and SLA', () => {
  const targetBooking: Booking = {
    id: 'bk-airport-target',
    company_id: 'comp-kigali',
    branch_id: 'branch-kgl',
    client_name: 'VIP Delegate',
    client_email: 'vip@example.org',
    client_phone: '+250788333444',
    vehicle_id: '',
    driver_id: 'unassigned',
    start_date: '2026-12-20',
    end_date: '2026-12-20',
    pickup_time: '10:15',
    service_type: 'Airport Pickup',
    passenger_count: 6,
    pickup_lat: -1.9686,
    pickup_lng: 30.1395,
    destination: 'Kigali International Airport -> Convention Centre',
    total_rwf: 90000,
    status: 'Confirmed',
    dispatch_status: 'Unassigned',
    payment_status: 'Fully Paid',
    payment_method: 'Credit Card',
    created_at: '2026-12-08T08:00:00Z',
  };

  const conflictingSameDayBooking: Booking = {
    id: 'bk-airport-1000',
    company_id: 'comp-kigali',
    branch_id: 'branch-kgl',
    client_name: 'Morning Arrival',
    client_email: 'morning@example.org',
    client_phone: '+250788000111',
    vehicle_id: 'veh-lc-1',
    driver_id: 'drv-busy',
    start_date: '2026-12-20',
    end_date: '2026-12-20',
    pickup_time: '10:00',
    service_type: 'Airport Pickup',
    passenger_count: 4,
    destination: 'Kigali Airport',
    total_rwf: 90000,
    status: 'Confirmed',
    dispatch_status: 'Assigned',
    payment_status: 'Fully Paid',
    payment_method: 'MTN Mobile Money',
    created_at: '2026-12-08T07:00:00Z',
  };

  const activeMaint: MaintenanceRecord[] = [
    {
      id: 'm-lock-1',
      company_id: 'comp-kigali',
      vehicle_id: 'veh-rav4-2',
      vehicle_plate: 'RAE 102 A',
      vehicle_model: 'Toyota RAV4 AWD Reserve',
      service_type: 'Brake System & Pads',
      garage_name: 'CFAO Garage',
      garage_location: 'Gikondo',
      description: 'Brake pad lock',
      start_date: '2026-12-19',
      expected_completion_date: '2026-12-21',
      odometer_at_service_km: 41000,
      next_service_due_km: 51000,
      cost_rwf: 180000,
      status: 'In Garage',
      created_at: '2026-12-19T07:00:00Z',
    },
  ];

  // Archived car
  const archivedRes = evaluateVehicleEligibility({
    vehicle: baseVehicles[3],
    booking: targetBooking,
    allBookings: [targetBooking],
  });
  assert.equal(archivedRes.eligible, false);
  assert.ok(archivedRes.blockingReasons.some((r) => /archived/i.test(r)));

  // Active maintenance lock + insufficient 5 seats for 6 pax
  const maintRes = evaluateVehicleEligibility({
    vehicle: baseVehicles[1],
    booking: targetBooking,
    allBookings: [targetBooking],
    maintenanceRecords: activeMaint,
  });
  assert.equal(maintRes.eligible, false);
  assert.ok(maintRes.blockingReasons.some((r) => /maintenance/i.test(r)));
  assert.ok(maintRes.blockingReasons.some((r) => /Capacity/i.test(r)));

  // Statutory doc expiry before trip end
  const expiringRes = evaluateVehicleEligibility({
    vehicle: baseVehicles[4],
    booking: targetBooking,
    allBookings: [targetBooking],
  });
  assert.equal(expiringRes.eligible, false);
  assert.ok(expiringRes.blockingReasons.some((r) => /insurance expires/i.test(r)));
  assert.ok(expiringRes.blockingReasons.some((r) => /Contrôle Technique expires/i.test(r)));

  // Nearby vehicle that is busy on a conflicting 10:00 trip must be rejected as busy nearby
  const busyNearbyRes = evaluateVehicleEligibility({
    vehicle: baseVehicles[5], // LandCruiser right next to pickup (-1.97, 30.14)
    booking: targetBooking,
    allBookings: [conflictingSameDayBooking, targetBooking],
    turnaroundBufferHours: 1,
  });
  assert.equal(busyNearbyRes.eligible, false);
  assert.equal(busyNearbyRes.isBusyNearby, true);

  // Driver eligibility checks
  const busyDriver: Driver = {
    id: 'drv-busy',
    company_id: 'comp-kigali',
    branch_id: 'branch-kgl',
    name: 'Driver A',
    phone: '+250788200200',
    language: 'EN/RW',
    status: 'On Trip',
    shift_status: 'On Shift',
    license_number: 'DL-001',
    license_expiry: '2027-10-01',
    qualified_categories: ['LandCruiser', 'RAV4'],
    trips_completed: 50,
    rating: 4.8,
    notes: '',
  };
  const expiredDriver: Driver = {
    ...busyDriver,
    id: 'drv-expired',
    name: 'Driver Expired',
    status: 'Available',
    license_expiry: '2026-12-01',
  };
  const readyDriver: Driver = {
    ...busyDriver,
    id: 'drv-ready',
    name: 'Driver Ready',
    status: 'Available',
    license_expiry: '2027-12-31',
  };

  const busyDriverEval = evaluateDriverEligibility({
    driver: busyDriver,
    booking: targetBooking,
    vehicle: baseVehicles[5],
    allBookings: [conflictingSameDayBooking, targetBooking],
    turnaroundBufferHours: 1,
  });
  assert.equal(busyDriverEval.eligible, false);
  assert.ok(busyDriverEval.blockingReasons.some((r) => /already scheduled/i.test(r)));

  const expiredDriverEval = evaluateDriverEligibility({
    driver: expiredDriver,
    booking: targetBooking,
    vehicle: baseVehicles[5],
    allBookings: [targetBooking],
  });
  assert.equal(expiredDriverEval.eligible, false);
  assert.ok(expiredDriverEval.blockingReasons.some((r) => /license expired/i.test(r)));

  const readyDriverEval = evaluateDriverEligibility({
    driver: readyDriver,
    booking: targetBooking,
    vehicle: baseVehicles[5],
    allBookings: [targetBooking],
  });
  assert.equal(readyDriverEval.eligible, true);

  // SLA calculation: 20 minutes awaiting acceptance exceeds 15m threshold; Accepted has 0 waiting
  const nowMs = Date.parse('2026-12-20T09:20:00Z');
  const awaitingAssignment: DispatchAssignment = {
    id: 'da-1',
    company_id: 'comp-kigali',
    booking_id: targetBooking.id,
    vehicle_id: 'veh-lc-1',
    driver_id: 'drv-ready',
    service_type: 'Airport Pickup',
    status: 'Awaiting acceptance',
    assigned_by: 'Dispatcher',
    assigned_at: '2026-12-20T09:00:00Z',
    driver_can_view_customer_phone: true,
    updated_at: '2026-12-20T09:00:00Z',
  };
  const slaOverdue = computeAssignmentAckSla(awaitingAssignment, nowMs, 15);
  assert.equal(slaOverdue.isOverdue, true);
  assert.equal(slaOverdue.minutesWaiting, 20);

  const slaAccepted = computeAssignmentAckSla(
    { ...awaitingAssignment, status: 'Accepted' },
    nowMs,
    15
  );
  assert.equal(slaAccepted.isOverdue, false);
  assert.equal(slaAccepted.minutesWaiting, 0);
});

test('Scenario 4: financial math reconciles deposits, partial refunds, full refunds, and rejected expense exclusions', () => {
  const paidFull: PaymentRecord = {
    id: 'pay-1',
    booking_id: 'bk-1',
    customer_name: 'Client 1',
    amount_rwf: 300000,
    expected_amount_rwf: 300000,
    payment_method: 'MTN Mobile Money',
    date: '2026-12-05',
    status: 'Paid',
    created_at: '2026-12-05T10:00:00Z',
  };
  const partialDeposit: PaymentRecord = {
    id: 'pay-2',
    booking_id: 'bk-2',
    customer_name: 'Client 2',
    amount_rwf: 100000,
    expected_amount_rwf: 250000,
    payment_method: 'Bank Transfer',
    date: '2026-12-06',
    status: 'Partially Paid',
    created_at: '2026-12-06T10:00:00Z',
  };
  const fullRefund: PaymentRecord = {
    id: 'pay-3',
    booking_id: 'bk-3',
    customer_name: 'Client 3',
    amount_rwf: 200000,
    expected_amount_rwf: 200000,
    refund_amount_rwf: 200000,
    payment_method: 'Credit Card',
    date: '2026-12-07',
    status: 'Refunded',
    created_at: '2026-12-07T10:00:00Z',
  };
  const partialPolicyRefund: PaymentRecord = {
    id: 'pay-4',
    booking_id: 'bk-4',
    customer_name: 'Client 4',
    amount_rwf: 180000,
    expected_amount_rwf: 180000,
    refund_amount_rwf: 90000,
    payment_method: 'Airtel Money',
    date: '2026-12-08',
    status: 'Refunded',
    created_at: '2026-12-08T10:00:00Z',
  };

  assert.equal(getNetCollectedAmount(paidFull), 300000);
  assert.equal(getNetCollectedAmount(partialDeposit), 100000);
  assert.equal(getNetCollectedAmount(fullRefund), 0);
  assert.equal(getNetCollectedAmount(partialPolicyRefund), 90000);

  const expenses: ExpenseRecord[] = [
    {
      id: 'exp-paid',
      title: 'Fuel Refill',
      category: 'Fuel & Gas',
      amount_rwf: 50000,
      date: '2026-12-06',
      status: 'Paid',
      recorded_by: 'Accountant',
      created_at: '2026-12-06T12:00:00Z',
    },
    {
      id: 'exp-rejected',
      title: 'Duplicate Receipt Rejected',
      category: 'Other',
      amount_rwf: 95000,
      date: '2026-12-06',
      status: 'Rejected',
      recorded_by: 'Staff',
      created_at: '2026-12-06T12:00:00Z',
    },
  ];

  const analytics = computeBusinessAnalytics(
    {
      vehicles: [baseVehicles[0]],
      drivers: [],
      bookings: [],
      payments: [paidFull, partialDeposit, fullRefund, partialPolicyRefund],
      expenses,
      maintenance: [],
      customers: [],
    },
    {
      period: 'this_month',
      referenceDate: '2026-12-10',
      revenueBasis: 'collected',
    }
  );

  // Collected = 300,000 + 100,000 + 0 + (180,000 - 90,000) = 490,000 RWF
  assert.equal(analytics.summary.collectedRevenueRwf, 490000);
  // Refunded = 200,000 + 90,000 = 290,000 RWF across 2 records
  assert.equal(analytics.summary.refundedAmountRwf, 290000);
  assert.equal(analytics.summary.refundedCount, 2);
  // Expenses exclude Rejected 95,000 RWF and count Paid 50,000 RWF
  assert.equal(analytics.summary.operatingExpensesRwf, 50000);
  assert.equal(analytics.summary.rejectedExpensesRwf, 95000);
  assert.equal(analytics.summary.rejectedExpensesCount, 1);
  // Operating Profit = 490,000 - 50,000 = 440,000 RWF
  assert.equal(analytics.summary.operatingProfitRwf, 440000);
});

test('Scenario 5: bulk vehicle CSV import validates plates/categories/plan limits and CSV export neutralizes formula injection', () => {
  const csvInput = [
    'plate_number,model_name,category,daily_rate_rwf,seating_capacity,location,insurance_expiry,controle_technique_expiry',
    'rae 301 b,"Toyota Land Cruiser, Prado",Land Cruiser,185000,7,Kigali HQ,2027-05-01,2027-04-01',
    'RAE 101 A,Duplicate Existing Plate,RAV4,75000,5,Kigali HQ,2027-05-01,2027-04-01',
    'RAE 302 C,Zero Rate Car,Sedan,0,5,Kigali HQ,2027-05-01,2027-04-01',
    'RAE 303 D,Executive Sedan,Luxury Sedan,120000,4,Airport Branch,2027-05-01,2027-04-01',
    'RAE 304 E,Over Limit Coaster,Bus,260000,30,Kigali HQ,2027-05-01,2027-04-01',
  ].join('\n');

  const parsed = parseVehicleCsvImport(csvInput, {
    existingPlates: ['RAE 101 A'],
    companyId: 'comp-kigali',
    remainingPlanSlots: 2,
  });

  assert.equal(parsed.totalDataRows, 5);
  assert.equal(parsed.validRows.length, 2);
  assert.equal(parsed.validRows[0].plate_number, 'RAE 301 B');
  assert.equal(parsed.validRows[0].model_name, 'Toyota Land Cruiser, Prado');
  assert.equal(parsed.validRows[0].category, 'LandCruiser');
  assert.equal(parsed.validRows[1].plate_number, 'RAE 303 D');
  assert.equal(parsed.validRows[1].category, 'Luxury Sedan');

  assert.equal(parsed.errors.length, 3);
  assert.match(parsed.errors[0].reason, /Duplicate plate/);
  assert.match(parsed.errors[1].reason, /greater than 0/);
  assert.match(parsed.errors[2].reason, /Subscription vehicle limit/);

  const exported = buildCompanyCsvExport(
    [
      { plate: '=cmd|"/c calc"!A0', notes: '+SUM(A1:A2)', client: '-alert', tag: '@evil', ok: 'Safe, Value' },
    ],
    [
      { key: 'plate', header: 'Plate' },
      { key: 'notes', header: 'Notes' },
      { key: 'client', header: 'Client' },
      { key: 'tag', header: 'Tag' },
      { key: 'ok', header: 'OK' },
    ]
  );

  const lines = exported.split('\n');
  assert.equal(lines[0], 'Plate,Notes,Client,Tag,OK');
  assert.ok(lines[1].startsWith('"\'=cmd|""/c calc""!A0"'));
  assert.ok(lines[1].includes("'+SUM(A1:A2)"));
  assert.ok(lines[1].includes("'-alert"));
  assert.ok(lines[1].includes("'@evil"));
  assert.ok(lines[1].includes('"Safe, Value"'));
});
