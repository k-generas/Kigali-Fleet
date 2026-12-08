import {
  Booking,
  Branch,
  CanonicalDispatchStatus,
  DispatchAssignment,
  DispatchEventRecord,
  DispatchServiceType,
  DispatchStatus,
  Driver,
  LegacyDispatchStatus,
  MaintenanceRecord,
  UserRole,
  Vehicle,
  VehicleLock,
} from '../types';
import {
  checkBookingCollision,
  checkDriverCollision,
  findConflictingLockSlot,
  schedulingWindowsOverlap,
} from '../utils/collision';
import { generateUniqueId } from '../utils/id';

export const CANONICAL_DISPATCH_STATUSES: CanonicalDispatchStatus[] = [
  'Unassigned',
  'Assigned',
  'Awaiting acceptance',
  'Accepted',
  'Rejected',
  'En route',
  'Arrived',
  'Passenger onboard',
  'In progress',
  'Completed',
  'Cancelled',
  'Failed',
];

export const ACTIVE_DISPATCH_STATUSES: CanonicalDispatchStatus[] = [
  'Assigned',
  'Awaiting acceptance',
  'Accepted',
  'En route',
  'Arrived',
  'Passenger onboard',
  'In progress',
];

const LEGACY_TO_CANONICAL_MAP: Record<LegacyDispatchStatus, CanonicalDispatchStatus> = {
  'Not Sent': 'Unassigned',
  'Dispatched (SMS)': 'Awaiting acceptance',
  'Acknowledged by Driver': 'Accepted',
  'Driver at Terminal': 'Arrived',
  'Client Onboard': 'Passenger onboard',
};

const CANONICAL_TO_LEGACY_MAP: Record<CanonicalDispatchStatus, LegacyDispatchStatus> = {
  Unassigned: 'Not Sent',
  Assigned: 'Dispatched (SMS)',
  'Awaiting acceptance': 'Dispatched (SMS)',
  Accepted: 'Acknowledged by Driver',
  Rejected: 'Not Sent',
  'En route': 'Acknowledged by Driver',
  Arrived: 'Driver at Terminal',
  'Passenger onboard': 'Client Onboard',
  'In progress': 'Client Onboard',
  Completed: 'Client Onboard',
  Cancelled: 'Not Sent',
  Failed: 'Not Sent',
};

export function normalizeDispatchStatus(status?: DispatchStatus | null): CanonicalDispatchStatus {
  if (!status) return 'Unassigned';
  if ((CANONICAL_DISPATCH_STATUSES as string[]).includes(status)) {
    return status as CanonicalDispatchStatus;
  }
  if (status in LEGACY_TO_CANONICAL_MAP) {
    return LEGACY_TO_CANONICAL_MAP[status as LegacyDispatchStatus];
  }
  return 'Unassigned';
}

export function toLegacyDispatchStatus(status: CanonicalDispatchStatus): LegacyDispatchStatus {
  return CANONICAL_TO_LEGACY_MAP[status] || 'Not Sent';
}

export const DISPATCH_STATUS_TRANSITIONS: Record<CanonicalDispatchStatus, CanonicalDispatchStatus[]> = {
  Unassigned: ['Assigned', 'Awaiting acceptance', 'Cancelled'],
  Assigned: ['Awaiting acceptance', 'Accepted', 'Rejected', 'Cancelled', 'Failed'],
  'Awaiting acceptance': ['Accepted', 'Rejected', 'Assigned', 'Cancelled', 'Failed'],
  Accepted: ['En route', 'Arrived', 'Cancelled', 'Failed', 'Assigned'],
  Rejected: ['Unassigned', 'Assigned', 'Awaiting acceptance', 'Cancelled'],
  'En route': ['Arrived', 'Passenger onboard', 'In progress', 'Cancelled', 'Failed'],
  Arrived: ['Passenger onboard', 'In progress', 'Cancelled', 'Failed'],
  'Passenger onboard': ['In progress', 'Completed', 'Failed', 'Cancelled'],
  'In progress': ['Completed', 'Failed', 'Cancelled'],
  Completed: [],
  Cancelled: ['Unassigned'],
  Failed: ['Unassigned', 'Assigned'],
};

export function isValidDispatchTransition(
  fromStatus: CanonicalDispatchStatus,
  toStatus: CanonicalDispatchStatus
): boolean {
  if (fromStatus === toStatus) return true;
  return (DISPATCH_STATUS_TRANSITIONS[fromStatus] || []).includes(toStatus);
}

export function inferBookingServiceType(booking: Booking): DispatchServiceType {
  if (booking.service_type) return booking.service_type;
  if (booking.rental_mode === 'Self-Drive' || !booking.driver_id) return 'Self-Drive Rental';
  if (booking.flight_number || booking.destination.toLowerCase().includes('airport')) {
    return 'Airport Pickup';
  }
  const dest = booking.destination.toLowerCase();
  if (dest.includes('nyungwe') || dest.includes('volcano') || dest.includes('akagera') || dest.includes('kivu')) {
    return 'Safari Expedition';
  }
  if (booking.source === 'Corporate RFP') return 'Corporate Contract';
  return 'Chauffeur Transfer';
}

export function haversineDistanceKm(
  lat1?: number,
  lng1?: number,
  lat2?: number,
  lng2?: number
): number | null {
  if (
    typeof lat1 !== 'number' ||
    typeof lng1 !== 'number' ||
    typeof lat2 !== 'number' ||
    typeof lng2 !== 'number' ||
    !Number.isFinite(lat1) ||
    !Number.isFinite(lng1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lng2)
  ) {
    return null;
  }
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function computeGpsStaleness(
  updatedAt?: string,
  nowMs: number = Date.now(),
  staleThresholdMinutes: number = 30
): { hasGps: boolean; minutesAgo: number | null; isStale: boolean; label: string } {
  if (!updatedAt) {
    return {
      hasGps: false,
      minutesAgo: null,
      isStale: true,
      label: 'No GPS report yet',
    };
  }
  const ts = new Date(updatedAt).getTime();
  if (!Number.isFinite(ts)) {
    return {
      hasGps: false,
      minutesAgo: null,
      isStale: true,
      label: 'Invalid GPS timestamp',
    };
  }
  const minutesAgo = Math.max(0, Math.round((nowMs - ts) / 60000));
  const isStale = minutesAgo > staleThresholdMinutes;
  const label =
    minutesAgo < 2
      ? 'Reported just now'
      : minutesAgo < 60
      ? `Last GPS ${minutesAgo}m ago`
      : minutesAgo < 1440
      ? `Last GPS ${Math.round(minutesAgo / 60)}h ago`
      : `Last GPS ${Math.round(minutesAgo / 1440)}d ago`;
  return { hasGps: true, minutesAgo, isStale, label };
}

export interface VehicleEligibilityResult {
  vehicle: Vehicle;
  eligible: boolean;
  score: number;
  distanceKm: number | null;
  isBusyNearby: boolean;
  blockingReasons: string[];
  passedChecks: string[];
  warnings: string[];
}

export function evaluateVehicleEligibility(params: {
  vehicle: Vehicle;
  booking: Booking;
  allBookings: Booking[];
  assignments?: DispatchAssignment[];
  maintenanceRecords?: MaintenanceRecord[];
  vehicleLocks?: VehicleLock[];
  branches?: Branch[];
  turnaroundBufferHours?: number;
}): VehicleEligibilityResult {
  const {
    vehicle,
    booking,
    allBookings,
    assignments = [],
    maintenanceRecords = [],
    vehicleLocks = [],
    branches = [],
    turnaroundBufferHours = 1,
  } = params;

  const blockingReasons: string[] = [];
  const passedChecks: string[] = [];
  const warnings: string[] = [];

  const serviceType = inferBookingServiceType(booking);
  const passengerCount = booking.passenger_count || 1;
  const bookingBranchId = booking.branch_id;
  const vehicleBranch = branches.find((b) => b.id === vehicle.branch_id);

  // 1. Operational, Archive & Maintenance Lock Check
  const activeMaintenance = maintenanceRecords.filter(
    (m) =>
      m.vehicle_id === vehicle.id &&
      (m.status === 'In Garage' || m.status === 'Awaiting Parts')
  );
  if (vehicle.status === 'Archived' || vehicle.is_archived) {
    blockingReasons.push('Vehicle is archived and retired from active fleet');
  } else if (vehicle.status === 'Maintenance' || activeMaintenance.length > 0) {
    blockingReasons.push(
      activeMaintenance[0]
        ? `Grounded in maintenance (${activeMaintenance[0].service_type} at ${activeMaintenance[0].garage_name})`
        : 'Vehicle is currently marked under Maintenance'
    );
  } else {
    passedChecks.push('Operational (no active maintenance lock)');
  }

  // 1b. Statutory Document Expiry Check (Insurance & Contrôle Technique)
  const tripEnd = booking.end_date || booking.start_date;
  if (vehicle.insurance_expiry && vehicle.insurance_expiry < tripEnd) {
    blockingReasons.push(`Vehicle insurance expires on ${vehicle.insurance_expiry} (before trip ends ${tripEnd})`);
  }
  if (vehicle.controle_technique_expiry && vehicle.controle_technique_expiry < tripEnd) {
    blockingReasons.push(`Contrôle Technique expires on ${vehicle.controle_technique_expiry} (before trip ends ${tripEnd})`);
  }

  // 2. Time-Range Booking & Lock Collision Check (critical: blocks busy nearby vehicles!)
  const vehicleLock = vehicleLocks.find((l) => l.vehicle_id === vehicle.id);
  const rawLockConflictId = findConflictingLockSlot(
    booking.start_date,
    booking.end_date,
    vehicleLock?.slots,
    booking.id
  );
  const lockBookingRecord = rawLockConflictId
    ? allBookings.find((b) => b.id === rawLockConflictId)
    : undefined;
  const lockConflictId =
    rawLockConflictId &&
    (!lockBookingRecord ||
      schedulingWindowsOverlap(
        {
          startDate: booking.start_date,
          endDate: booking.end_date,
          pickupTime: booking.pickup_time,
          serviceType: booking.service_type,
          destination: booking.destination,
        },
        {
          startDate: lockBookingRecord.start_date,
          endDate: lockBookingRecord.end_date,
          pickupTime: lockBookingRecord.pickup_time,
          serviceType: lockBookingRecord.service_type,
          destination: lockBookingRecord.destination,
        },
        turnaroundBufferHours
      ))
      ? rawLockConflictId
      : null;

  const collision = checkBookingCollision(
    vehicle.id,
    booking.start_date,
    booking.end_date,
    allBookings,
    booking.id,
    maintenanceRecords,
    {
      pickupTime: booking.pickup_time,
      serviceType: booking.service_type,
      destination: booking.destination,
      turnaroundBufferHours,
    }
  );
  const activeAssignmentOverlap = assignments.find((a) => {
    if (a.vehicle_id !== vehicle.id || a.booking_id === booking.id) return false;
    if (!ACTIVE_DISPATCH_STATUSES.includes(a.status)) return false;
    const otherBooking = allBookings.find((b) => b.id === a.booking_id);
    if (!otherBooking) return true;
    return schedulingWindowsOverlap(
      {
        startDate: booking.start_date,
        endDate: booking.end_date,
        pickupTime: booking.pickup_time,
        serviceType: booking.service_type,
        destination: booking.destination,
      },
      {
        startDate: otherBooking.start_date,
        endDate: otherBooking.end_date,
        pickupTime: otherBooking.pickup_time,
        serviceType: otherBooking.service_type,
        destination: otherBooking.destination,
      },
      turnaroundBufferHours
    );
  });

  const hasBookingCollision =
    collision.hasCollision || Boolean(activeAssignmentOverlap) || Boolean(lockConflictId);
  if (hasBookingCollision) {
    blockingReasons.push(
      collision.conflictReason ||
        (lockConflictId ? `Locked by booking slot ${lockConflictId}` : undefined) ||
        `Assigned to another active dispatch (${activeAssignmentOverlap?.booking_id})`
    );
  } else {
    passedChecks.push(`Available ${booking.start_date} to ${booking.end_date}`);
  }

  // 3. Seating Capacity Check
  if ((vehicle.seating_capacity || 4) < passengerCount) {
    blockingReasons.push(
      `Capacity ${vehicle.seating_capacity} seats is below ${passengerCount} requested passengers`
    );
  } else {
    passedChecks.push(`Capacity ${vehicle.seating_capacity} seats fits ${passengerCount} pax`);
  }

  // 4. Service Suitability Check
  if (
    vehicle.permitted_services &&
    vehicle.permitted_services.length > 0 &&
    !vehicle.permitted_services.includes(serviceType)
  ) {
    blockingReasons.push(`Vehicle category not configured for ${serviceType}`);
  } else {
    passedChecks.push(`Suitable for ${serviceType}`);
  }

  // 5. Branch / Permitted Zone Check
  if (bookingBranchId && vehicle.branch_id && bookingBranchId !== vehicle.branch_id) {
    const destLower = (booking.destination || '').toLowerCase();
    const coversZone =
      vehicleBranch?.service_zones.some((z) => destLower.includes(z.toLowerCase())) || false;
    if (!coversZone) {
      blockingReasons.push(
        `Stationed at branch ${vehicleBranch?.name || vehicle.branch_id}, outside requested branch`
      );
    } else {
      warnings.push(`Cross-branch vehicle (${vehicleBranch?.name}) covers destination zone`);
    }
  } else {
    passedChecks.push('Branch / operating zone aligned');
  }

  // 6. Distance & GPS Freshness (Tie-breaker only — never overrides booking collision!)
  const pickupLat = booking.pickup_lat ?? branches.find((b) => b.id === bookingBranchId)?.lat ?? -1.9686;
  const pickupLng = booking.pickup_lng ?? branches.find((b) => b.id === bookingBranchId)?.lng ?? 30.1395;
  const distanceKm = haversineDistanceKm(vehicle.lat, vehicle.lng, pickupLat, pickupLng);
  const staleness = computeGpsStaleness(vehicle.location_updated_at);
  if (staleness.isStale) {
    warnings.push(staleness.label);
  }

  const isBusyNearby =
    hasBookingCollision && distanceKm !== null && distanceKm <= 10;

  let score = blockingReasons.length === 0 ? 100 : 0;
  if (blockingReasons.length === 0) {
    if (distanceKm !== null) {
      score += Math.max(0, 30 - Math.min(30, Math.round(distanceKm * 1.5)));
    }
    if (!staleness.isStale) score += 10;
    if (bookingBranchId && vehicle.branch_id === bookingBranchId) score += 15;
    if (vehicle.id === booking.vehicle_id) score += 20; // Requested category/unit bonus
  }

  return {
    vehicle,
    eligible: blockingReasons.length === 0,
    score,
    distanceKm,
    isBusyNearby,
    blockingReasons,
    passedChecks,
    warnings,
  };
}

export interface DriverEligibilityResult {
  driver: Driver;
  eligible: boolean;
  score: number;
  distanceKm: number | null;
  blockingReasons: string[];
  passedChecks: string[];
  warnings: string[];
}

export function evaluateDriverEligibility(params: {
  driver: Driver;
  booking: Booking;
  vehicle?: Vehicle;
  allBookings: Booking[];
  assignments?: DispatchAssignment[];
  branches?: Branch[];
  turnaroundBufferHours?: number;
}): DriverEligibilityResult {
  const {
    driver,
    booking,
    vehicle,
    allBookings,
    assignments = [],
    branches = [],
    turnaroundBufferHours = 1,
  } = params;

  const blockingReasons: string[] = [];
  const passedChecks: string[] = [];
  const warnings: string[] = [];
  const serviceType = inferBookingServiceType(booking);

  // 1. Shift & Duty Status
  if (driver.shift_status === 'Off Shift') {
    blockingReasons.push('Driver has not started shift (Off Shift)');
  } else if (driver.status === 'Off Duty' || driver.status === 'On Leave' || driver.status === 'Rest Day') {
    blockingReasons.push(`Driver marked ${driver.status}`);
  } else {
    passedChecks.push(`On duty (${driver.shift_status || driver.status})`);
  }

  // 2. Existing Booking & Active Dispatch Assignment Collision (time + turnaround buffer)
  const driverCollision = checkDriverCollision(
    driver.id,
    booking.start_date,
    booking.end_date,
    allBookings,
    booking.id,
    {
      pickupTime: booking.pickup_time,
      serviceType: booking.service_type,
      destination: booking.destination,
      turnaroundBufferHours,
    }
  );
  const activeAssignmentOverlap = assignments.find((a) => {
    if (a.driver_id !== driver.id || a.booking_id === booking.id) return false;
    if (!ACTIVE_DISPATCH_STATUSES.includes(a.status)) return false;
    const otherBooking = allBookings.find((b) => b.id === a.booking_id);
    if (!otherBooking) return true;
    return schedulingWindowsOverlap(
      {
        startDate: booking.start_date,
        endDate: booking.end_date,
        pickupTime: booking.pickup_time,
        serviceType: booking.service_type,
        destination: booking.destination,
      },
      {
        startDate: otherBooking.start_date,
        endDate: otherBooking.end_date,
        pickupTime: otherBooking.pickup_time,
        serviceType: otherBooking.service_type,
        destination: otherBooking.destination,
      },
      turnaroundBufferHours
    );
  });
  if (driverCollision.hasCollision || activeAssignmentOverlap) {
    blockingReasons.push(
      driverCollision.conflictReason ||
        `Driver already has active assignment (${activeAssignmentOverlap?.booking_id})`
    );
  } else {
    passedChecks.push('Free during requested trip dates & turnaround window');
  }

  // 3. License Expiry
  if (driver.license_expiry && driver.license_expiry < booking.start_date) {
    blockingReasons.push(`Driver license expired on ${driver.license_expiry}`);
  } else {
    passedChecks.push('License verified');
  }

  // 4. Vehicle Category Qualification
  if (
    vehicle &&
    driver.qualified_categories &&
    driver.qualified_categories.length > 0 &&
    !driver.qualified_categories.includes(vehicle.category)
  ) {
    blockingReasons.push(`Not qualified for ${vehicle.category} class`);
  } else if (vehicle) {
    passedChecks.push(`Qualified for ${vehicle.category}`);
  }

  // 5. Service Suitability
  if (
    driver.qualified_services &&
    driver.qualified_services.length > 0 &&
    !driver.qualified_services.includes(serviceType)
  ) {
    warnings.push(`Not specialized for ${serviceType}`);
  } else {
    passedChecks.push(`Cleared for ${serviceType}`);
  }

  // 6. Branch Check
  if (booking.branch_id && driver.branch_id && booking.branch_id !== driver.branch_id) {
    warnings.push('Assigned to a different home branch');
  }

  const pickupLat = booking.pickup_lat ?? branches.find((b) => b.id === booking.branch_id)?.lat ?? -1.9686;
  const pickupLng = booking.pickup_lng ?? branches.find((b) => b.id === booking.branch_id)?.lng ?? 30.1395;
  const distanceKm = haversineDistanceKm(driver.lat, driver.lng, pickupLat, pickupLng);

  let score = blockingReasons.length === 0 ? 100 : 0;
  if (blockingReasons.length === 0) {
    score += Math.round((driver.rating || 4.5) * 5);
    if (vehicle && driver.assigned_vehicle_id === vehicle.id) score += 15;
    if (booking.branch_id && driver.branch_id === booking.branch_id) score += 10;
    if (distanceKm !== null) score += Math.max(0, 15 - Math.min(15, Math.round(distanceKm)));
    if (driver.shift_status === 'On Shift') score += 10;
  }

  return {
    driver,
    eligible: blockingReasons.length === 0,
    score,
    distanceKm,
    blockingReasons,
    passedChecks,
    warnings,
  };
}

export function buildDispatchEventRecord(params: {
  companyId: string;
  bookingId: string;
  assignmentId?: string;
  vehicleId?: string;
  driverId?: string;
  eventType: DispatchEventRecord['event_type'];
  fromStatus?: CanonicalDispatchStatus;
  toStatus: CanonicalDispatchStatus;
  actorName: string;
  actorRole: UserRole | 'system';
  reason?: string;
  metadata?: string;
}): DispatchEventRecord {
  const now = new Date().toISOString();
  return {
    id: generateUniqueId('de'),
    company_id: params.companyId,
    assignment_id: params.assignmentId,
    booking_id: params.bookingId,
    vehicle_id: params.vehicleId,
    driver_id: params.driverId,
    event_type: params.eventType,
    from_status: params.fromStatus,
    to_status: params.toStatus,
    actor_name: params.actorName,
    actor_role: params.actorRole,
    reason: params.reason,
    metadata: params.metadata,
    created_at: now,
  };
}

export function computeAssignmentAckSla(
  assignment: DispatchAssignment,
  nowMs: number = Date.now(),
  slaMinutes: number = 15
): { isOverdue: boolean; minutesWaiting: number } {
  if (assignment.status !== 'Awaiting acceptance' && assignment.status !== 'Assigned') {
    return { isOverdue: false, minutesWaiting: 0 };
  }
  const assignedMs = new Date(assignment.assigned_at || assignment.updated_at).getTime();
  if (!Number.isFinite(assignedMs)) {
    return { isOverdue: false, minutesWaiting: 0 };
  }
  const minutesWaiting = Math.max(0, Math.round((nowMs - assignedMs) / 60000));
  return {
    isOverdue: minutesWaiting >= slaMinutes,
    minutesWaiting,
  };
}
