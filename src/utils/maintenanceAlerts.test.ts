import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPendingMaintenanceAlertDispatches,
  evaluateMaintenanceDueAlerts,
  MAINTENANCE_DATE_THRESHOLD_DAYS,
  MAINTENANCE_MILEAGE_THRESHOLD_KM,
  resolveMaintenanceAlertRecipients,
  wasMaintenanceAlertRecentlySent,
} from './maintenanceAlerts';
import { Company, EmailDeliveryRecord, MaintenanceRecord, User, Vehicle } from '../types';

const makeVehicle = (overrides: Partial<Vehicle> = {}): Vehicle => ({
  id: 'veh-1',
  company_id: 'comp-1',
  branch_id: 'branch-hq',
  category: 'RAV4',
  model_name: 'Toyota RAV4 AWD',
  plate_number: 'RAD 101 A',
  daily_rate_rwf: 85000,
  status: 'Available',
  transmission: 'Automatic',
  fuel_type: 'Petrol',
  seating_capacity: 5,
  current_odometer_km: 49500,
  next_service_km: 50000,
  location: 'Kigali HQ',
  ...overrides,
});

const makeMaintenance = (overrides: Partial<MaintenanceRecord> = {}): MaintenanceRecord => ({
  id: 'mnt-1',
  company_id: 'comp-1',
  vehicle_id: 'veh-1',
  vehicle_plate: 'RAD 101 A',
  vehicle_model: 'Toyota RAV4 AWD',
  service_type: 'Oil & Filter Change',
  garage_name: 'Kigali Toyota Center',
  garage_location: 'Remera',
  description: 'Routine oil service',
  start_date: '2026-12-16',
  expected_completion_date: '2026-12-17',
  odometer_at_service_km: 49500,
  next_service_due_km: 55000,
  cost_rwf: 120000,
  status: 'Scheduled',
  created_at: '2026-12-01T08:00:00Z',
  ...overrides,
});

test('evaluateMaintenanceDueAlerts enforces 500 km mileage boundaries accurately', () => {
  assert.equal(MAINTENANCE_MILEAGE_THRESHOLD_KM, 500);
  assert.equal(MAINTENANCE_DATE_THRESHOLD_DAYS, 7);

  const far = makeVehicle({ id: 'veh-far', current_odometer_km: 49499, next_service_km: 50000 }); // 501 km
  const edge = makeVehicle({ id: 'veh-edge', plate_number: 'RAD 500 E', current_odometer_km: 49500, next_service_km: 50000 }); // 500 km
  const urgent = makeVehicle({ id: 'veh-urg', plate_number: 'RAD 200 U', current_odometer_km: 49800, next_service_km: 50000 }); // 200 km
  const overdueZero = makeVehicle({ id: 'veh-zero', plate_number: 'RAD 000 Z', current_odometer_km: 50000, next_service_km: 50000 }); // 0 km
  const overduePast = makeVehicle({ id: 'veh-past', plate_number: 'RAD 050 P', current_odometer_km: 50050, next_service_km: 50000 }); // -50 km

  const alerts = evaluateMaintenanceDueAlerts([far, edge, urgent, overdueZero, overduePast], [], {
    refDateIso: '2026-12-09',
  });

  assert.equal(alerts.some((a) => a.vehicleId === 'veh-far'), false);

  const edgeAlert = alerts.find((a) => a.vehicleId === 'veh-edge');
  assert.ok(edgeAlert);
  assert.equal(edgeAlert.triggerType, 'mileage');
  assert.equal(edgeAlert.severity, 'warning');
  assert.equal(edgeAlert.kmRemaining, 500);

  const urgentAlert = alerts.find((a) => a.vehicleId === 'veh-urg');
  assert.ok(urgentAlert);
  assert.equal(urgentAlert.severity, 'urgent');
  assert.equal(urgentAlert.kmRemaining, 200);

  const zeroAlert = alerts.find((a) => a.vehicleId === 'veh-zero');
  assert.ok(zeroAlert);
  assert.equal(zeroAlert.severity, 'overdue');

  const pastAlert = alerts.find((a) => a.vehicleId === 'veh-past');
  assert.ok(pastAlert);
  assert.equal(pastAlert.severity, 'overdue');
  assert.equal(pastAlert.kmRemaining, -50);
  assert.match(pastAlert.reasonSummary, /overdue by 50 km/);
});

test('evaluateMaintenanceDueAlerts detects 7-day scheduled maintenance and controle technique dates plus combined triggers', () => {
  const veh8d = makeVehicle({ id: 'veh-8d', plate_number: 'RAD 008 D', next_service_km: 60000 });
  const veh7d = makeVehicle({ id: 'veh-7d', plate_number: 'RAD 007 D', next_service_km: 60000 });
  const veh2d = makeVehicle({ id: 'veh-2d', plate_number: 'RAD 002 D', next_service_km: 60000 });
  const vehOverdue = makeVehicle({ id: 'veh-ov', plate_number: 'RAD 001 O', next_service_km: 60000 });
  const vehCt = makeVehicle({
    id: 'veh-ct',
    plate_number: 'RAG 334 C',
    next_service_km: 90000,
    controle_technique_expiry: '2026-12-10',
  });
  const vehBoth = makeVehicle({
    id: 'veh-both',
    plate_number: 'RAD 999 B',
    current_odometer_km: 49700,
    next_service_km: 50000,
  });

  const records: MaintenanceRecord[] = [
    makeMaintenance({ id: 'm-8', vehicle_id: 'veh-8d', start_date: '2026-12-17', status: 'Scheduled' }),
    makeMaintenance({ id: 'm-7', vehicle_id: 'veh-7d', start_date: '2026-12-16', status: 'Scheduled' }),
    makeMaintenance({ id: 'm-2', vehicle_id: 'veh-2d', start_date: '2026-12-11', status: 'Scheduled' }),
    makeMaintenance({ id: 'm-ov', vehicle_id: 'veh-ov', start_date: '2026-12-07', status: 'Scheduled' }),
    makeMaintenance({ id: 'm-both', vehicle_id: 'veh-both', start_date: '2026-12-12', status: 'Scheduled' }),
  ];

  const alerts = evaluateMaintenanceDueAlerts(
    [veh8d, veh7d, veh2d, vehOverdue, vehCt, vehBoth],
    records,
    { refDateIso: '2026-12-09' }
  );

  assert.equal(alerts.some((a) => a.vehicleId === 'veh-8d'), false);

  const a7 = alerts.find((a) => a.vehicleId === 'veh-7d');
  assert.equal(a7?.triggerType, 'date');
  assert.equal(a7?.severity, 'warning');
  assert.equal(a7?.daysRemaining, 7);

  const a2 = alerts.find((a) => a.vehicleId === 'veh-2d');
  assert.equal(a2?.severity, 'urgent');
  assert.equal(a2?.daysRemaining, 2);

  const aOv = alerts.find((a) => a.vehicleId === 'veh-ov');
  assert.equal(aOv?.severity, 'overdue');
  assert.equal(aOv?.daysRemaining, -2);

  const aCt = alerts.find((a) => a.vehicleId === 'veh-ct');
  assert.equal(aCt?.triggerType, 'date');
  assert.equal(aCt?.daysRemaining, 1);
  assert.equal(aCt?.severity, 'urgent');

  const aBoth = alerts.find((a) => a.vehicleId === 'veh-both');
  assert.equal(aBoth?.triggerType, 'both');
  assert.equal(aBoth?.kmRemaining, 300);
  assert.equal(aBoth?.daysRemaining, 3);
});

test('evaluateMaintenanceDueAlerts skips Archived and in-Maintenance vehicles and falls back to MaintenanceRecord next_service_due_km', () => {
  const inMaint = makeVehicle({ id: 'v-m', status: 'Maintenance', current_odometer_km: 50000, next_service_km: 50000 });
  const archived = makeVehicle({ id: 'v-a', status: 'Archived', is_archived: true, current_odometer_km: 50000, next_service_km: 50000 });
  const fallbackVeh = makeVehicle({
    id: 'v-fb',
    plate_number: 'RAC 777 F',
    current_odometer_km: 54600,
    next_service_km: undefined,
  });

  const alerts = evaluateMaintenanceDueAlerts(
    [inMaint, archived, fallbackVeh],
    [
      makeMaintenance({
        id: 'm-comp',
        vehicle_id: 'v-fb',
        status: 'Completed',
        next_service_due_km: 55000,
        actual_completion_date: '2026-10-01',
      }),
    ],
    { refDateIso: '2026-12-09' }
  );

  assert.deepEqual(
    alerts.map((a) => a.vehicleId),
    ['v-fb']
  );
  assert.equal(alerts[0].kmRemaining, 400);
});

test('resolveMaintenanceAlertRecipients filters roles/branches/status and falls back to company email', () => {
  const company: Pick<Company, 'id' | 'name' | 'email'> = {
    id: 'comp-1',
    name: 'Kigali Fleet',
    email: 'ops@kigalifleet.rw',
  };

  const users: User[] = [
    { id: 'u1', company_id: 'comp-1', name: 'Owner', email: 'owner@kigalifleet.rw', phone: '+250788000001', role: 'owner' },
    { id: 'u2', company_id: 'comp-1', name: 'Mechanic', email: 'mech@kigalifleet.rw', phone: '+250788000002', role: 'mechanic' },
    { id: 'u3', company_id: 'comp-1', name: 'Driver', email: 'drv@kigalifleet.rw', phone: '+250788000003', role: 'driver' },
    { id: 'u4', company_id: 'comp-1', name: 'Suspended Ops', email: 'susp@kigalifleet.rw', phone: '+250788000004', role: 'operations_manager', status: 'Suspended' },
    { id: 'u5', company_id: 'comp-1', name: 'Airport BM', email: 'bm-air@kigalifleet.rw', phone: '+250788000005', role: 'branch_manager', branch_id: 'branch-airport' },
    { id: 'u6', company_id: 'comp-1', name: 'HQ BM', email: 'bm-hq@kigalifleet.rw', phone: '+250788000006', role: 'branch_manager', branch_id: 'branch-hq' },
    { id: 'u7', company_id: 'comp-other', name: 'Other Co', email: 'other@co.rw', phone: '+250788000007', role: 'owner' },
  ];

  const hqRecipients = resolveMaintenanceAlertRecipients(users, company, 'branch-hq');
  assert.deepEqual(
    hqRecipients.map((r) => r.email).sort(),
    ['bm-hq@kigalifleet.rw', 'mech@kigalifleet.rw', 'owner@kigalifleet.rw']
  );

  const fallback = resolveMaintenanceAlertRecipients([], company, 'branch-hq');
  assert.deepEqual(fallback, [
    { name: 'Kigali Fleet Fleet Team', email: 'ops@kigalifleet.rw', role: 'owner' },
  ]);
});

test('buildPendingMaintenanceAlertDispatches deduplicates against fingerprints and recent Sent email logs', () => {
  const company: Pick<Company, 'id' | 'name' | 'email'> = {
    id: 'comp-1',
    name: 'Kigali Fleet',
    email: 'ops@kigalifleet.rw',
  };
  const users: User[] = [
    { id: 'u1', company_id: 'comp-1', name: 'Owner', email: 'owner@kigalifleet.rw', phone: '+250788000001', role: 'owner' },
    { id: 'u2', company_id: 'comp-1', name: 'Mechanic', email: 'mech@kigalifleet.rw', phone: '+250788000002', role: 'mechanic' },
  ];

  const vehicle = makeVehicle({ id: 'veh-1', plate_number: 'RAD 450 B', current_odometer_km: 49700, next_service_km: 50000 });
  const alerts = evaluateMaintenanceDueAlerts([vehicle], [], { refDateIso: '2026-12-09' });
  assert.equal(alerts.length, 1);
  const alert = alerts[0];

  const nowMs = Date.parse('2026-12-09T10:00:00Z');
  const recentLogForOwner: EmailDeliveryRecord = {
    id: 'em-1',
    company_id: 'comp-1',
    event_key: 'fleet.maintenance_reminder',
    recipient_group: 'Employee',
    recipient_name: 'Owner',
    recipient_email: 'owner@kigalifleet.rw',
    sender_display: 'Kigali Fleet',
    sender_address: 'alerts@modokalinka.com',
    reply_to_email: 'ops@kigalifleet.rw',
    subject: 'Maintenance reminder: Toyota RAV4 AWD (RAD 450 B)',
    body_preview: 'Target next service: 50,000 km',
    status: 'Sent',
    provider: 'Resend API',
    retry_count: 0,
    max_retries: 3,
    created_at: '2026-12-08T09:00:00Z',
    updated_at: '2026-12-08T09:00:00Z',
  };

  // Owner already notified in recent logs, mechanic not notified yet
  const pending1 = buildPendingMaintenanceAlertDispatches({
    alerts,
    users,
    company,
    emailLogs: [recentLogForOwner],
    sentFingerprints: new Set(),
    nowMs,
  });
  assert.equal(pending1.length, 1);
  assert.deepEqual(
    pending1[0].recipients.map((r) => r.email),
    ['mech@kigalifleet.rw']
  );

  // Failed email should allow retry
  const failedLogForMech: EmailDeliveryRecord = {
    ...recentLogForOwner,
    id: 'em-2',
    recipient_email: 'mech@kigalifleet.rw',
    status: 'Failed',
  };
  assert.equal(
    wasMaintenanceAlertRecentlySent(alert, 'mech@kigalifleet.rw', [failedLogForMech], new Set(), nowMs),
    false
  );

  // Fingerprint prevents resend completely
  const sentFp = new Set([`${alert.id}::mech@kigalifleet.rw`]);
  const pending2 = buildPendingMaintenanceAlertDispatches({
    alerts,
    users,
    company,
    emailLogs: [recentLogForOwner],
    sentFingerprints: sentFp,
    nowMs,
  });
  assert.equal(pending2.length, 0);
});
