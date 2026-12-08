import test from 'node:test';
import assert from 'node:assert/strict';
import { fuzzyMatchScore, searchGlobalEntities } from './fuzzySearch';
import { Booking, Customer, Driver, Vehicle } from '../types';

const sampleVehicles: Vehicle[] = [
  {
    id: 'veh-1',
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
    id: 'veh-2',
    category: 'RAV4',
    model_name: 'Toyota RAV4 AWD',
    plate_number: 'RAC 812 K',
    daily_rate_rwf: 75000,
    status: 'Available',
    transmission: 'Automatic',
    fuel_type: 'Petrol',
    seating_capacity: 5,
    current_odometer_km: 52180,
    location: 'Kigali Airport',
  },
];

const sampleBookings: Booking[] = [
  {
    id: 'BK-7821',
    booking_ref: 'KGF-2026-7821',
    client_name: 'Dr. Sarah Jenkins',
    client_email: 'sarah@unhcr.org',
    client_phone: '+250 788 123 456',
    vehicle_id: 'veh-1',
    driver_id: 'drv-1',
    start_date: '2026-12-08',
    end_date: '2026-12-10',
    total_rwf: 540000,
    flight_number: 'WB 402',
    destination: 'Musanze (Volcanoes NP)',
    status: 'Confirmed',
    dispatch_status: 'Dispatched (SMS)',
    payment_status: 'Deposit Paid (MoMo)',
    payment_method: 'MTN Mobile Money',
    created_at: '2026-12-01T08:00:00Z',
  },
];

const sampleCustomers: Customer[] = [
  {
    id: 'cust-1',
    name: 'Dr. Sarah Jenkins',
    phone: '+250 788 123 456',
    email: 'sarah@unhcr.org',
    category: 'NGO / Diplomatic',
    organization: 'UNHCR Rwanda',
    tin_number: '100998877',
    total_spent_rwf: 1200000,
    total_bookings_count: 3,
    outstanding_balance_rwf: 0,
    created_at: '2026-01-10T08:00:00Z',
  },
];

const sampleDrivers: Driver[] = [
  {
    id: 'drv-1',
    name: 'Jean-Paul Mugisha',
    phone: '+250 788 555 123',
    language: 'EN/RW',
    status: 'Available',
    license_number: 'DL-RWA-9921',
    trips_completed: 142,
    rating: 4.95,
    notes: 'Airport VIP',
  },
];

const samplePages = [
  { id: 'bookings', label: 'Bookings', hint: 'All customer trips, dates, prices' },
  { id: 'vehicles', label: 'Cars', hint: 'Fleet inventory and plate numbers' },
  { id: 'customers', label: 'Customers', hint: 'Guests and corporate accounts' },
];

test('fuzzyMatchScore matches spaceless plate numbers and minor typos', () => {
  assert.ok(fuzzyMatchScore('rad450b', 'RAD 450 B') > 0.9);
  assert.ok(fuzzyMatchScore('landcruser', 'Toyota Land Cruiser Prado TXL') > 0.55);
  assert.ok(fuzzyMatchScore('musanza', 'Musanze (Volcanoes NP)') > 0.55);
  assert.equal(fuzzyMatchScore('zzzzzz', 'Toyota RAV4'), 0);
});

test('searchGlobalEntities finds vehicles by plate, bookings across linked plates, and customers with typos', () => {
  // Spaceless plate search finds both the vehicle and the booking assigned to that vehicle
  const plateResults = searchGlobalEntities({
    query: 'rad450b',
    userRole: 'owner',
    vehicles: sampleVehicles,
    bookings: sampleBookings,
    customers: sampleCustomers,
    drivers: sampleDrivers,
    pages: samplePages,
  });
  assert.equal(plateResults.vehicles[0]?.item.id, 'veh-1');
  assert.equal(plateResults.bookings[0]?.item.id, 'BK-7821');

  // Typo customer search finds customer and booking
  const customerResults = searchGlobalEntities({
    query: 'srah jenkns',
    userRole: 'owner',
    vehicles: sampleVehicles,
    bookings: sampleBookings,
    customers: sampleCustomers,
    drivers: sampleDrivers,
    pages: samplePages,
  });
  assert.equal(customerResults.customers[0]?.item.id, 'cust-1');
  assert.equal(customerResults.bookings[0]?.item.id, 'BK-7821');

  // RBAC hides customers from driver role in global search
  const driverScoped = searchGlobalEntities({
    query: 'UNHCR',
    userRole: 'driver',
    vehicles: sampleVehicles,
    bookings: sampleBookings,
    customers: sampleCustomers,
    drivers: sampleDrivers,
    pages: samplePages,
  });
  assert.equal(driverScoped.customers.length, 0);
});
