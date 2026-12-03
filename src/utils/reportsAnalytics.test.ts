import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAnalyticsReportCsv,
  computeBusinessAnalytics,
  escapeCsvCell,
  suggestDefaultPeriod,
} from './reportsAnalytics';
import {
  canAccessTab,
  canApproveExpenses,
  canManagePrivacyMode,
  canViewPaymentsCollection,
  isFinancialFiguresRestricted,
} from './rbac';
import {
  Booking,
  Customer,
  Driver,
  ExpenseRecord,
  MaintenanceRecord,
  PaymentRecord,
  Vehicle,
} from '../types';

function makeFixture() {
  const vehicles: Vehicle[] = [
    {
      id: 'veh-1',
      category: 'LandCruiser',
      model_name: 'Toyota Land Cruiser Prado',
      plate_number: 'RAD 450 B',
      daily_rate_rwf: 180000,
      status: 'Available',
      transmission: 'Automatic',
      fuel_type: 'Diesel',
      seating_capacity: 7,
      current_odometer_km: 42000,
      location: 'Kigali City Center',
    },
    {
      id: 'veh-2',
      category: 'RAV4',
      model_name: 'Toyota RAV4 Hybrid',
      plate_number: 'RAC 812 K',
      daily_rate_rwf: 65000,
      status: 'Available',
      transmission: 'Automatic',
      fuel_type: 'Petrol',
      seating_capacity: 5,
      current_odometer_km: 28000,
      location: 'Kigali Airport Hub',
    },
  ];

  const drivers: Driver[] = [
    {
      id: 'drv-1',
      name: 'Jean Bosco',
      phone: '+250788111222',
      language: 'EN/RW',
      status: 'Available',
      license_number: 'DL-1001',
      trips_completed: 24,
      rating: 4.9,
      notes: 'Primary safari & airport driver',
    },
    {
      id: 'self-drive',
      name: 'Self-Drive (No Chauffeur)',
      phone: 'N/A',
      language: 'EN',
      status: 'Available',
      license_number: 'SELF',
      trips_completed: 0,
      rating: 5,
      notes: 'Self-drive bookings',
    },
  ];

  // November 2026 has 30 days.
  // veh-1 has two overlapping bookings Nov 2-6 and Nov 5-8 -> unique days = Nov 2,3,4,5,6,7,8 = 7 active days (no double count!)
  // veh-2 has maintenance Nov 10-12 -> 3 maintenance days.
  // veh-2 also has a Cancelled booking Nov 15-17 -> excluded from active days & billed revenue.
  const bookings: Booking[] = [
    {
      id: 'bk-1',
      client_name: 'Alice Mukamana',
      client_email: 'alice@example.com',
      client_phone: '+250 788 100 200',
      vehicle_id: 'veh-1',
      driver_id: 'drv-1',
      start_date: '2026-11-02',
      end_date: '2026-11-06',
      total_rwf: 900000,
      destination: 'Akagera Safari Park',
      status: 'Completed',
      dispatch_status: 'Acknowledged by Driver',
      payment_status: 'Fully Paid',
      payment_method: 'MTN Mobile Money',
      source: 'Storefront',
      created_at: '2026-11-01',
    },
    {
      id: 'bk-2',
      client_name: 'Alice Mukamana',
      client_email: 'ALICE@example.com',
      client_phone: '+250788100200',
      vehicle_id: 'veh-1',
      driver_id: 'self-drive',
      start_date: '2026-11-05',
      end_date: '2026-11-08',
      total_rwf: 500000,
      flight_number: 'WB 405',
      destination: 'Kigali Airport (KGL)',
      status: 'Confirmed',
      dispatch_status: 'Dispatched (SMS)',
      payment_status: 'Pending Payment',
      payment_method: 'Bank Transfer',
      source: 'Phone Call',
      created_at: '2026-11-04',
    },
    {
      id: 'bk-3',
      client_name: 'Bob Habimana',
      client_email: 'bob@example.com',
      client_phone: '+250 788 300 400',
      vehicle_id: 'veh-2',
      driver_id: 'drv-1',
      start_date: '2026-11-15',
      end_date: '2026-11-17',
      total_rwf: 195000,
      destination: 'City Meeting',
      status: 'Cancelled',
      dispatch_status: 'Not Sent',
      payment_status: 'Pending Payment',
      payment_method: 'MTN Mobile Money',
      source: 'Storefront',
      created_at: '2026-11-14',
    },
    // Prior month (October 2026) booking for Alice so Alice is a Returning customer in Nov 2026!
    {
      id: 'bk-oct',
      client_name: 'Alice Mukamana',
      client_email: 'alice@example.com',
      client_phone: '+250788100200',
      vehicle_id: 'veh-2',
      driver_id: 'drv-1',
      start_date: '2026-10-10',
      end_date: '2026-10-11',
      total_rwf: 130000,
      destination: 'Kigali City',
      status: 'Completed',
      dispatch_status: 'Acknowledged by Driver',
      payment_status: 'Fully Paid',
      payment_method: 'Credit Card',
      source: 'Walk-in',
      created_at: '2026-10-09',
    },
  ];

  const payments: PaymentRecord[] = [
    {
      id: 'PAY-1',
      booking_id: 'bk-1',
      customer_name: 'Alice Mukamana',
      amount_rwf: 900000,
      expected_amount_rwf: 900000,
      payment_method: 'MTN Mobile Money',
      date: '2026-11-02',
      status: 'Paid',
      created_at: '2026-11-02',
    },
    {
      id: 'PAY-2',
      booking_id: 'bk-2',
      customer_name: 'Alice Mukamana',
      amount_rwf: 100000,
      expected_amount_rwf: 500000,
      payment_method: 'Bank Transfer',
      date: '2026-11-05',
      status: 'Partially Paid',
      created_at: '2026-11-05',
    },
    {
      id: 'PAY-3-REFUND',
      booking_id: 'bk-3',
      customer_name: 'Bob Habimana',
      amount_rwf: 195000,
      expected_amount_rwf: 195000,
      payment_method: 'MTN Mobile Money',
      date: '2026-11-15',
      status: 'Refunded',
      created_at: '2026-11-15',
    },
    {
      id: 'PAY-OCT',
      booking_id: 'bk-oct',
      customer_name: 'Alice Mukamana',
      amount_rwf: 130000,
      expected_amount_rwf: 130000,
      payment_method: 'Credit Card',
      date: '2026-10-10',
      status: 'Paid',
      created_at: '2026-10-10',
    },
  ];

  const expenses: ExpenseRecord[] = [
    {
      id: 'EXP-1',
      title: 'Diesel Refill',
      category: 'Fuel & Gas',
      amount_rwf: 80000,
      date: '2026-11-03',
      vehicle_id: 'veh-1',
      status: 'Paid',
      recorded_by: 'Owner',
      created_at: '2026-11-03',
    },
    {
      id: 'EXP-2-REJECTED',
      title: 'Duplicate Claim',
      category: 'Other',
      amount_rwf: 500000,
      date: '2026-11-04',
      vehicle_id: 'veh-1',
      status: 'Rejected',
      recorded_by: 'Driver',
      created_at: '2026-11-04',
    },
  ];

  const maintenance: MaintenanceRecord[] = [
    {
      id: 'MNT-1',
      vehicle_id: 'veh-2',
      vehicle_plate: 'RAC 812 K',
      vehicle_model: 'Toyota RAV4 Hybrid',
      service_type: 'Brake System & Pads',
      garage_name: 'Kigali Auto',
      garage_location: 'Kigali',
      description: 'Front and rear pad replacement',
      start_date: '2026-11-10',
      expected_completion_date: '2026-11-12',
      actual_completion_date: '2026-11-12',
      odometer_at_service_km: 28000,
      next_service_due_km: 38000,
      cost_rwf: 120000,
      status: 'Completed',
      created_at: '2026-11-10',
    },
  ];

  const customers: Customer[] = [
    {
      id: 'cust-1',
      name: 'Alice Mukamana',
      phone: '+250788100200',
      email: 'alice@example.com',
      category: 'Corporate',
      total_spent_rwf: 1130000,
      total_bookings_count: 3,
      outstanding_balance_rwf: 400000,
      created_at: '2026-10-01',
    },
    {
      id: 'cust-2',
      name: 'Bob Habimana',
      phone: '+250788300400',
      email: 'bob@example.com',
      category: 'Individual',
      total_spent_rwf: 0,
      total_bookings_count: 0,
      outstanding_balance_rwf: 0,
      created_at: '2026-11-14',
    },
  ];

  return { vehicles, drivers, bookings, payments, expenses, maintenance, customers };
}

describe('reportsAnalytics engine', () => {
  it('merges overlapping vehicle trip days, counts garage downtime separately, and excludes cancelled bookings', () => {
    const data = makeFixture();
    const res = computeBusinessAnalytics(data, {
      period: 'custom',
      customStart: '2026-11-01',
      customEnd: '2026-11-30',
      revenueBasis: 'collected',
      referenceDate: '2026-11-30',
    });

    // 2 vehicles * 30 days = 60 capacity days
    assert.equal(res.summary.fleetCount, 2);
    assert.equal(res.summary.fleetCapacityDays, 60);
    // veh-1: Nov 2-6 union Nov 5-8 = 7 unique days; veh-2 cancelled Nov 15-17 excluded
    assert.equal(res.summary.activeTripDays, 7);
    // veh-2 maintenance Nov 10-12 = 3 downtime days
    assert.equal(res.summary.maintenanceDowntimeDays, 3);
    assert.equal(res.summary.availableFleetDays, 57);
    assert.equal(res.summary.idleDays, 50);
    // 7 / 60 = 11.7%
    assert.equal(res.summary.utilizationPct, 11.7);
    assert.equal(res.summary.cancelledBookingsCount, 1);
    assert.equal(res.summary.cancelledLostValueRwf, 195000);
  });

  it('excludes Refunded payments and Rejected expenses from collected revenue and operating profit', () => {
    const data = makeFixture();
    const res = computeBusinessAnalytics(data, {
      period: 'custom',
      customStart: '2026-11-01',
      customEnd: '2026-11-30',
      revenueBasis: 'collected',
      referenceDate: '2026-11-30',
    });

    // Collected cash = PAY-1 (900,000) + PAY-2 (100,000) = 1,000,000; PAY-3-REFUND (195,000) excluded!
    assert.equal(res.summary.collectedRevenueRwf, 1000000);
    assert.equal(res.summary.refundedCount, 1);
    assert.equal(res.summary.refundedAmountRwf, 195000);

    // Billed bookings = bk-1 (900,000) + bk-2 (500,000) = 1,400,000; bk-3 cancelled excluded
    assert.equal(res.summary.billedRevenueRwf, 1400000);

    // Unpaid balance from PAY-2 = 500,000 - 100,000 = 400,000 (Overdue)
    assert.equal(res.summary.outstandingBalanceRwf, 400000);
    assert.equal(res.summary.overdueInvoicesCount, 1);
    assert.equal(res.summary.overdueBalanceRwf, 400000);

    // Operating expenses = EXP-1 (80,000); EXP-2-REJECTED (500,000) excluded!
    assert.equal(res.summary.operatingExpensesRwf, 80000);
    assert.equal(res.summary.rejectedExpensesCount, 1);
    assert.equal(res.summary.rejectedExpensesRwf, 500000);
    assert.equal(res.summary.maintenanceCostRwf, 120000);
    assert.equal(res.summary.totalCostsRwf, 200000);

    // Operating profit (collected basis) = 1,000,000 - 200,000 = 800,000
    assert.equal(res.summary.operatingProfitRwf, 800000);
    assert.equal(res.summary.operatingMarginPct, 80);
  });

  it('classifies returning vs new customers using normalized email/phone across history', () => {
    const data = makeFixture();
    const res = computeBusinessAnalytics(data, {
      period: 'custom',
      customStart: '2026-11-01',
      customEnd: '2026-11-30',
      revenueBasis: 'collected',
      referenceDate: '2026-11-30',
    });

    // Alice booked in Oct 2026 and booked twice in Nov 2026 (mixed case email normalized) -> 1 distinct active returning customer in Nov
    // Bob only had a Cancelled booking in Nov -> excluded from non-cancelled customer trip activity
    assert.equal(res.summary.distinctCustomersInPeriod, 1);
    assert.equal(res.summary.returningCustomersInPeriod, 1);
    assert.equal(res.summary.newCustomersInPeriod, 0);
    assert.equal(res.summary.repeatCustomersOverall, 1);
    assert.equal(res.summary.repeatBookingRatePct, 100);
  });

  it('computes MoM growth when prior month exists and reports no_prior_data when absent', () => {
    const data = makeFixture();
    const resWithPrior = computeBusinessAnalytics(data, {
      period: 'this_month',
      revenueBasis: 'collected',
      referenceDate: '2026-11-30',
    });

    // Nov collected = 1,000,000 vs Oct collected = 130,000 -> +870,000 (+669.2%)
    assert.equal(resWithPrior.growth.mom.hasPriorData, true);
    assert.equal(resWithPrior.growth.mom.metrics.revenue.current, 1000000);
    assert.equal(resWithPrior.growth.mom.metrics.revenue.previous, 130000);
    assert.equal(resWithPrior.growth.mom.metrics.revenue.deltaAbs, 870000);
    assert.equal(resWithPrior.growth.mom.metrics.revenue.status, 'ok');

    // YoY has no Nov 2025 records -> explicit no_prior_data
    assert.equal(resWithPrior.growth.yoy.hasPriorData, false);
    assert.equal(resWithPrior.growth.yoy.metrics.revenue.status, 'no_prior_data');
    assert.equal(resWithPrior.growth.yoy.metrics.revenue.deltaPct, null);
  });

  it('suggestDefaultPeriod avoids empty default view when current month has no records', () => {
    const data = makeFixture();
    const picked = suggestDefaultPeriod(data, '2026-12-03');
    // Fixture data is Oct–Nov 2026 -> falls back cleanly from Dec (this_month) to this_quarter
    assert.equal(picked, 'this_quarter');
  });

  it('escapes CSV formula injection and builds RFC 4180 export cleanly', () => {
    assert.equal(escapeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
    assert.equal(escapeCsvCell('+250788123456'), `'+250788123456`);
    assert.equal(escapeCsvCell('Kigali, Rwanda'), '"Kigali, Rwanda"');

    const data = makeFixture();
    const res = computeBusinessAnalytics(data, {
      period: 'custom',
      customStart: '2026-11-01',
      customEnd: '2026-11-30',
      revenueBasis: 'collected',
      referenceDate: '2026-11-30',
    });
    const csv = buildAnalyticsReportCsv('=EvilCorp', res);
    assert.ok(csv.includes(`'=EvilCorp`));
    assert.ok(csv.includes('Operating Profit (RWF),800000'));
    assert.ok(csv.includes('RAD 450 B'));
  });
});

describe('RBAC and Owner Privacy Mode helpers', () => {
  it('gates sensitive tabs and financial permissions strictly by role', () => {
    assert.equal(canAccessTab('owner', 'reports'), true);
    assert.equal(canAccessTab('accountant', 'payments'), true);
    assert.equal(canAccessTab('receptionist', 'payments'), false);
    assert.equal(canAccessTab('driver', 'reports'), false);
    assert.equal(canAccessTab('mechanic', 'expenses'), false);
    assert.equal(canAccessTab('driver', 'expenses'), true);

    assert.equal(canViewPaymentsCollection('owner'), true);
    assert.equal(canViewPaymentsCollection('driver'), false);
    assert.equal(canApproveExpenses('accountant'), true);
    assert.equal(canApproveExpenses('driver'), false);

    assert.equal(canManagePrivacyMode('owner'), true);
    assert.equal(canManagePrivacyMode('manager'), false);
    assert.equal(isFinancialFiguresRestricted('manager', true), true);
    assert.equal(isFinancialFiguresRestricted('owner', true), false);
    assert.equal(isFinancialFiguresRestricted('manager', false), false);
  });
});
