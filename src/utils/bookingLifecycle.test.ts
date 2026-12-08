import test from 'node:test';
import assert from 'node:assert/strict';
import type { Booking, Driver, PaymentRecord, Vehicle, VehicleLock } from '../types';
import {
  checkBookingCollision,
  findConflictingLockSlot,
  synthesizeBookingsFromVehicleLocks,
} from './collision';
import {
  DISPATCH_STATUS_TRANSITIONS,
  evaluateDriverEligibility,
  evaluateVehicleEligibility,
  isValidDispatchTransition,
} from '../services/dispatchEngine';
import { computeBusinessAnalytics } from './reportsAnalytics';
import {
  createDefaultCompanyTemplates,
  createDefaultNotificationRules,
  resolveNotificationDispatchPlan,
} from '../services/notificationEngine';

test('End-to-end lifecycle: booking -> availability lock -> confirmation -> dispatch -> completion -> payment reconciliation -> financial reports -> customer notification', () => {
  const companyId = 'comp-test-01';
  const companyName = 'Kigali Mobility Ltd';

  const vehicle: Vehicle = {
    id: 'veh-txl-01',
    company_id: companyId,
    plate_number: 'RAE 410K',
    model_name: 'Toyota Land Cruiser Prado TX-L',
    category: 'LandCruiser',
    seating_capacity: 5,
    fuel_type: 'Diesel',
    transmission: 'Automatic',
    daily_rate_rwf: 180000,
    status: 'Available',
    location: 'Kigali Airport (KIA)',
    year: 2023,
    current_odometer_km: 34000,
  };

  const driver: Driver = {
    id: 'drv-01',
    company_id: companyId,
    name: 'Jean Bosco Habimana',
    phone: '+250 788 555 010',
    email: 'jb.habimana@kigalimobility.rw',
    license_number: 'DL-RW-99881',
    language: 'EN/RW',
    status: 'Available',
    shift_status: 'On Shift',
    rating: 4.9,
    trips_completed: 42,
    qualified_categories: ['LandCruiser', 'RAV4'],
    notes: 'VIP airport chauffeur',
  };

  // 1. Customer books a vehicle (initially Pending Dispatch)
  const booking: Booking = {
    id: 'bk-e2e-1001',
    company_id: companyId,
    client_name: 'Claire Uwimana',
    client_email: 'claire.uwimana@example.rw',
    client_phone: '+250 788 123 999',
    vehicle_id: vehicle.id,
    driver_id: 'unassigned',
    start_date: '2026-12-10',
    end_date: '2026-12-12',
    total_rwf: 540000,
    destination: 'Kigali Airport -> Kigali Serena Hotel',
    status: 'Pending Dispatch',
    dispatch_status: 'Unassigned',
    source: 'Storefront',
    payment_status: 'Pending Payment',
    payment_method: 'MTN Mobile Money',
    created_at: '2026-12-06T10:00:00.000Z',
  };

  // 2. Availability updates via vehicle_locks and collision guard
  const activeLocks: VehicleLock[] = [
    {
      vehicle_id: vehicle.id,
      company_id: companyId,
      updated_at: '2026-12-06T10:00:00.000Z',
      slots: {
        [booking.id]: {
          start_date: booking.start_date,
          end_date: booking.end_date,
          status: booking.status,
        },
      },
    },
  ];

  assert.equal(
    findConflictingLockSlot('2026-12-11', '2026-12-13', activeLocks[0].slots),
    booking.id
  );
  const publicSyntheticBookings = synthesizeBookingsFromVehicleLocks(activeLocks);
  assert.equal(publicSyntheticBookings.length, 1);
  assert.equal(
    checkBookingCollision(vehicle.id, '2026-12-11', '2026-12-12', publicSyntheticBookings).hasCollision,
    true
  );

  // 3. Booking is confirmed & Customer receives confirmation notification
  const confirmedBooking: Booking = {
    ...booking,
    status: 'Confirmed',
  };
  const rules = createDefaultNotificationRules(companyId);
  const templates = createDefaultCompanyTemplates(companyId, companyName);

  const confirmPlan = resolveNotificationDispatchPlan({
    companyId,
    companyName,
    eventKey: 'booking.confirmed',
    recipientName: confirmedBooking.client_name,
    recipientEmail: confirmedBooking.client_email,
    variables: {
      booking_id: confirmedBooking.id,
      vehicle_model: vehicle.model_name,
      plate_number: vehicle.plate_number,
      start_date: confirmedBooking.start_date,
      end_date: confirmedBooking.end_date,
      pickup_location: 'Kigali Airport',
      pickup_time: '14:00',
      destination: confirmedBooking.destination,
    },
    rules,
    templates,
    bookingId: confirmedBooking.id,
  });
  assert.equal(confirmPlan.shouldSendEmail, true);
  assert.ok(confirmPlan.rendered?.subject.includes(confirmedBooking.id));

  // 4. Dispatch checks vehicle & driver eligibility and assigns driver
  const vehEligibility = evaluateVehicleEligibility({
    vehicle,
    booking: confirmedBooking,
    allBookings: [confirmedBooking],
    vehicleLocks: activeLocks,
  });
  assert.equal(vehEligibility.eligible, true);

  const drvEligibility = evaluateDriverEligibility({
    driver,
    booking: confirmedBooking,
    vehicle,
    allBookings: [confirmedBooking],
  });
  assert.equal(drvEligibility.eligible, true);

  const dispatchAssignedPlan = resolveNotificationDispatchPlan({
    companyId,
    companyName,
    eventKey: 'dispatch.assigned',
    recipientName: driver.name,
    recipientEmail: driver.email,
    variables: {
      driver_name: driver.name,
      booking_id: confirmedBooking.id,
      service_type: 'Airport Pickup',
      vehicle_model: vehicle.model_name,
      plate_number: vehicle.plate_number,
      pickup_location: 'Kigali Airport',
      pickup_time: '14:00',
      destination: confirmedBooking.destination,
      start_date: confirmedBooking.start_date,
    },
    rules,
    templates,
    bookingId: confirmedBooking.id,
  });
  assert.equal(dispatchAssignedPlan.shouldSendEmail, true);
  assert.equal(dispatchAssignedPlan.shouldSendInApp, true);

  // 5. Driver advances through full canonical dispatch lifecycle until Completed
  const lifecycleSequence = [
    'Unassigned',
    'Awaiting acceptance',
    'Accepted',
    'En route',
    'Arrived',
    'Passenger onboard',
    'In progress',
    'Completed',
  ] as const;

  for (let i = 0; i < lifecycleSequence.length - 1; i++) {
    const from = lifecycleSequence[i];
    const to = lifecycleSequence[i + 1];
    assert.equal(
      isValidDispatchTransition(from, to),
      true,
      `Expected valid transition from ${from} -> ${to} (allowed: ${DISPATCH_STATUS_TRANSITIONS[from].join(', ')})`
    );
  }

  const completedBooking: Booking = {
    ...confirmedBooking,
    driver_id: driver.id,
    status: 'Completed',
    dispatch_status: 'Completed',
  };

  // Lock slot releases once trip is Completed
  const releasedLocks: VehicleLock[] = [
    {
      ...activeLocks[0],
      slots: {
        [booking.id]: {
          start_date: booking.start_date,
          end_date: booking.end_date,
          status: 'Completed',
        },
      },
    },
  ];
  assert.equal(
    findConflictingLockSlot('2026-12-10', '2026-12-12', releasedLocks[0].slots),
    null
  );
  assert.equal(synthesizeBookingsFromVehicleLocks(releasedLocks).length, 0);

  // 6. Financial reports before payment vs after payment reconciliation
  const unpaidAnalytics = computeBusinessAnalytics(
    {
      vehicles: [vehicle],
      drivers: [driver],
      bookings: [completedBooking],
      payments: [],
      expenses: [],
      maintenance: [],
      customers: [],
    },
    { period: 'this_month', referenceDate: '2026-12-12' }
  );
  assert.equal(unpaidAnalytics.summary.completedBookingsCount, 1);
  assert.equal(unpaidAnalytics.summary.collectedRevenueRwf, 0);
  assert.equal(unpaidAnalytics.summary.outstandingBalanceRwf, 540000);

  // Payment is reconciled to Paid
  const reconciledBooking: Booking = {
    ...completedBooking,
    payment_status: 'Fully Paid',
  };
  const reconciledPayment: PaymentRecord = {
    id: 'pay-e2e-1001',
    company_id: companyId,
    booking_id: reconciledBooking.id,
    customer_name: reconciledBooking.client_name,
    customer_phone: reconciledBooking.client_phone,
    amount_rwf: reconciledBooking.total_rwf,
    expected_amount_rwf: reconciledBooking.total_rwf,
    payment_method: 'MTN Mobile Money',
    date: '2026-12-12',
    status: 'Paid',
    ebm_receipt_number: 'EBM-2026-991001',
    created_at: '2026-12-12T16:00:00.000Z',
  };

  // 7. Financial reports update immediately on reconciliation
  const paidAnalytics = computeBusinessAnalytics(
    {
      vehicles: [vehicle],
      drivers: [driver],
      bookings: [reconciledBooking],
      payments: [reconciledPayment],
      expenses: [],
      maintenance: [],
      customers: [],
    },
    { period: 'this_month', referenceDate: '2026-12-12' }
  );
  assert.equal(paidAnalytics.summary.completedBookingsCount, 1);
  assert.equal(paidAnalytics.summary.collectedRevenueRwf, 540000);
  assert.equal(paidAnalytics.summary.outstandingBalanceRwf, 0);
  assert.equal(paidAnalytics.summary.operatingProfitRwf, 540000);

  // 8. Customer receives trip completion & payment confirmation notifications
  const tripCompletedPlan = resolveNotificationDispatchPlan({
    companyId,
    companyName,
    eventKey: 'trip.completed',
    recipientName: reconciledBooking.client_name,
    recipientEmail: reconciledBooking.client_email,
    variables: {
      booking_id: reconciledBooking.id,
      destination: reconciledBooking.destination,
    },
    rules,
    templates,
    bookingId: reconciledBooking.id,
  });
  assert.equal(tripCompletedPlan.shouldSendEmail, true);
  assert.ok(tripCompletedPlan.rendered?.subject.includes(reconciledBooking.id));

  const paymentReceiptPlan = resolveNotificationDispatchPlan({
    companyId,
    companyName,
    eventKey: 'payment.confirmed',
    recipientName: reconciledBooking.client_name,
    recipientEmail: reconciledBooking.client_email,
    variables: {
      booking_id: reconciledBooking.id,
      amount_rwf: '540,000 RWF',
      payment_method: reconciledPayment.payment_method,
    },
    rules,
    templates,
    bookingId: reconciledBooking.id,
  });
  assert.equal(paymentReceiptPlan.shouldSendEmail, true);
  assert.ok(paymentReceiptPlan.rendered?.bodyText.includes('540,000 RWF'));
});
