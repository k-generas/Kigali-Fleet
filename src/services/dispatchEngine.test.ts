import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeGpsStaleness,
  evaluateDriverEligibility,
  evaluateVehicleEligibility,
  inferBookingServiceType,
  isValidDispatchTransition,
  normalizeDispatchStatus,
} from './dispatchEngine';
import { Booking, Branch, DispatchAssignment, Driver, Vehicle } from '../types';

const kigaliBranch: Branch = {
  id: 'br-kgl-hq',
  company_id: 'comp-1',
  name: 'Kigali Airport Desk',
  city: 'Kigali',
  address: 'KG 17 Ave',
  lat: -1.9686,
  lng: 30.1395,
  service_zones: ['Kigali', 'Airport', 'Musanze'],
  is_default: true,
};

const airportBooking: Booking = {
  id: 'bk-airport-1',
  company_id: 'comp-1',
  branch_id: 'br-kgl-hq',
  client_name: 'Claire Uwimana',
  client_email: 'claire@example.rw',
  client_phone: '+250 788 111 222',
  vehicle_id: 'veh-nearby-busy',
  driver_id: '',
  start_date: '2026-12-15',
  end_date: '2026-12-16',
  total_rwf: 180000,
  service_type: 'Airport Pickup',
  passenger_count: 4,
  pickup_location: 'Kigali International Airport',
  pickup_lat: -1.9686,
  pickup_lng: 30.1395,
  flight_number: 'WB 402',
  destination: 'Kigali Marriott Hotel',
  status: 'Pending Dispatch',
  dispatch_status: 'Unassigned',
  payment_status: 'Deposit Paid (MoMo)',
  payment_method: 'MTN Mobile Money',
  created_at: '2026-12-01T08:00:00Z',
};

const overlappingBooking: Booking = {
  ...airportBooking,
  id: 'bk-existing-overlap',
  vehicle_id: 'veh-nearby-busy',
  driver_id: 'drv-busy',
  status: 'Confirmed',
  dispatch_status: 'In progress',
};

const nearbyBusyVehicle: Vehicle = {
  id: 'veh-nearby-busy',
  company_id: 'comp-1',
  branch_id: 'br-kgl-hq',
  category: 'LandCruiser',
  model_name: 'Land Cruiser Prado (Busy Nearby)',
  plate_number: 'RAD 100A',
  daily_rate_rwf: 180000,
  status: 'Booked',
  transmission: 'Automatic',
  fuel_type: 'Diesel',
  seating_capacity: 7,
  current_odometer_km: 50000,
  location: 'Airport Terminal Loop',
  lat: -1.9689,
  lng: 30.1392,
  location_updated_at: new Date().toISOString(),
  permitted_services: ['Airport Pickup', 'Chauffeur Transfer'],
};

const eligibleFurtherVehicle: Vehicle = {
  id: 'veh-further-free',
  company_id: 'comp-1',
  branch_id: 'br-kgl-hq',
  category: 'LandCruiser',
  model_name: 'Land Cruiser Prado (Free)',
  plate_number: 'RAD 200B',
  daily_rate_rwf: 180000,
  status: 'Available',
  transmission: 'Automatic',
  fuel_type: 'Diesel',
  seating_capacity: 7,
  current_odometer_km: 32000,
  location: 'Kigali Heights',
  lat: -1.9536,
  lng: 30.0929,
  location_updated_at: new Date().toISOString(),
  permitted_services: ['Airport Pickup', 'Chauffeur Transfer'],
};

test('normalizeDispatchStatus preserves canonical statuses and maps legacy strings', () => {
  assert.equal(normalizeDispatchStatus('Dispatched (SMS)'), 'Awaiting acceptance');
  assert.equal(normalizeDispatchStatus('Driver at Terminal'), 'Arrived');
  assert.equal(normalizeDispatchStatus('Client Onboard'), 'Passenger onboard');
  assert.equal(normalizeDispatchStatus('Rejected'), 'Rejected');
  assert.equal(normalizeDispatchStatus(undefined), 'Unassigned');
});

test('isValidDispatchTransition enforces state machine boundaries', () => {
  assert.equal(isValidDispatchTransition('Awaiting acceptance', 'Accepted'), true);
  assert.equal(isValidDispatchTransition('Awaiting acceptance', 'Rejected'), true);
  assert.equal(isValidDispatchTransition('Awaiting acceptance', 'Completed'), false);
  assert.equal(isValidDispatchTransition('Accepted', 'En route'), true);
  assert.equal(isValidDispatchTransition('En route', 'Arrived'), true);
  assert.equal(isValidDispatchTransition('Arrived', 'Passenger onboard'), true);
  assert.equal(isValidDispatchTransition('Passenger onboard', 'In progress'), true);
  assert.equal(isValidDispatchTransition('In progress', 'Completed'), true);
  assert.equal(isValidDispatchTransition('Completed', 'En route'), false);
});

test('evaluateVehicleEligibility blocks nearby vehicles with overlapping bookings', () => {
  const allBookings = [airportBooking, overlappingBooking];

  const busyRes = evaluateVehicleEligibility({
    vehicle: nearbyBusyVehicle,
    booking: airportBooking,
    allBookings,
    branches: [kigaliBranch],
  });
  assert.equal(busyRes.eligible, false);
  assert.equal(busyRes.isBusyNearby, true);
  assert.ok(busyRes.blockingReasons.length >= 1);

  const freeRes = evaluateVehicleEligibility({
    vehicle: eligibleFurtherVehicle,
    booking: airportBooking,
    allBookings,
    branches: [kigaliBranch],
  });
  assert.equal(freeRes.eligible, true);
  assert.ok(freeRes.score > busyRes.score);
});

test('evaluateVehicleEligibility checks capacity and maintenance status', () => {
  const smallMaintenanceCar: Vehicle = {
    ...eligibleFurtherVehicle,
    id: 'veh-small',
    seating_capacity: 2,
    status: 'Maintenance',
  };
  const res = evaluateVehicleEligibility({
    vehicle: smallMaintenanceCar,
    booking: airportBooking,
    allBookings: [airportBooking],
    branches: [kigaliBranch],
  });
  assert.equal(res.eligible, false);
  assert.ok(res.blockingReasons.some((r) => r.includes('Maintenance') || r.includes('maintenance')));
  assert.ok(res.blockingReasons.some((r) => r.includes('Capacity')));
});

test('evaluateDriverEligibility blocks off-shift, expired license, and overlapping assignments', () => {
  const offShiftDriver: Driver = {
    id: 'drv-off',
    name: 'Off Shift Driver',
    phone: '+250 788 000 001',
    language: 'EN',
    status: 'Available',
    shift_status: 'Off Shift',
    license_number: 'DL-1',
    license_expiry: '2026-01-01',
    qualified_categories: ['RAV4'],
    trips_completed: 10,
    rating: 4.5,
    notes: '',
  };

  const blocked = evaluateDriverEligibility({
    driver: offShiftDriver,
    booking: airportBooking,
    vehicle: eligibleFurtherVehicle,
    allBookings: [airportBooking],
    branches: [kigaliBranch],
  });
  assert.equal(blocked.eligible, false);
  assert.ok(blocked.blockingReasons.some((r) => r.includes('Off Shift')));
  assert.ok(blocked.blockingReasons.some((r) => r.includes('expired')));
  assert.ok(blocked.blockingReasons.some((r) => r.includes('LandCruiser')));

  const activeAsg: DispatchAssignment = {
    id: 'asg-1',
    company_id: 'comp-1',
    booking_id: overlappingBooking.id,
    vehicle_id: eligibleFurtherVehicle.id,
    driver_id: 'drv-busy',
    service_type: 'Airport Pickup',
    status: 'In progress',
    assigned_by: 'Dispatcher',
    assigned_at: '2026-12-14T10:00:00Z',
    driver_can_view_customer_phone: true,
    updated_at: '2026-12-14T10:00:00Z',
  };

  const readyDriver: Driver = {
    id: 'drv-ready',
    branch_id: 'br-kgl-hq',
    name: 'Ready Chauffeur',
    phone: '+250 788 000 002',
    language: 'EN/RW',
    status: 'Available',
    shift_status: 'On Shift',
    license_number: 'DL-2',
    license_expiry: '2028-12-31',
    qualified_categories: ['LandCruiser', 'RAV4'],
    qualified_services: ['Airport Pickup'],
    trips_completed: 50,
    rating: 4.9,
    notes: '',
  };

  const passed = evaluateDriverEligibility({
    driver: readyDriver,
    booking: airportBooking,
    vehicle: eligibleFurtherVehicle,
    allBookings: [airportBooking, overlappingBooking],
    assignments: [activeAsg],
    branches: [kigaliBranch],
  });
  assert.equal(passed.eligible, true);
});

test('computeGpsStaleness flags old GPS reports', () => {
  const now = new Date('2026-12-10T12:00:00Z').getTime();
  const fresh = computeGpsStaleness('2026-12-10T11:50:00Z', now, 30);
  assert.equal(fresh.hasGps, true);
  assert.equal(fresh.isStale, false);

  const stale = computeGpsStaleness('2026-12-10T10:00:00Z', now, 30);
  assert.equal(stale.hasGps, true);
  assert.equal(stale.isStale, true);

  const missing = computeGpsStaleness(undefined, now, 30);
  assert.equal(missing.hasGps, false);
  assert.equal(missing.isStale, true);
});

test('inferBookingServiceType infers service type cleanly when unspecified', () => {
  const inferred = inferBookingServiceType({
    ...airportBooking,
    service_type: undefined,
    driver_id: 'drv-1',
    flight_number: 'WB 402',
  });
  assert.equal(inferred, 'Airport Pickup');
});
