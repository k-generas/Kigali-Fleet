import { Booking, BookingStatus, Driver, Vehicle, VehicleCategory, MaintenanceRecord, VehicleLock, VehicleLockSlot } from '../types';
import { formatCurrency } from './i18n';

/**
 * Checks whether two inclusive date strings (YYYY-MM-DD) overlap
 */
export function datesOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  return startA <= endB && endA >= startB;
}

export function parseTimeToMinutes(timeStr?: string): number | null {
  if (!timeStr) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (!Number.isInteger(hours) || !Number.isInteger(mins) || hours < 0 || hours > 23 || mins < 0 || mins > 59) {
    return null;
  }
  return hours * 60 + mins;
}

export function estimateBookingDurationMinutes(
  serviceType?: Booking['service_type'],
  destination?: string
): number {
  if (serviceType === 'Self-Drive Rental') return 24 * 60;
  if (serviceType === 'Safari Expedition') return 8 * 60;
  if (serviceType === 'Corporate Contract') return 4 * 60;
  if (serviceType === 'Airport Pickup' || serviceType === 'Chauffeur Transfer') return 120;
  const destLower = (destination || '').toLowerCase();
  if (destLower.includes('park') || destLower.includes('safari') || destLower.includes('nyungwe')) {
    return 8 * 60;
  }
  return 120;
}

export function formatMinutesAsClock(totalMins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMins)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export interface SchedulingWindow {
  startDate: string;
  endDate: string;
  pickupTime?: string;
  serviceType?: Booking['service_type'];
  destination?: string;
}

export function schedulingWindowsOverlap(
  a: SchedulingWindow,
  b: SchedulingWindow,
  turnaroundBufferHours = 1
): boolean {
  if (!datesOverlap(a.startDate, a.endDate, b.startDate, b.endDate)) return false;

  const isSameSingleDay =
    a.startDate === a.endDate &&
    b.startDate === b.endDate &&
    a.startDate === b.startDate;

  const aMins = parseTimeToMinutes(a.pickupTime);
  const bMins = parseTimeToMinutes(b.pickupTime);

  const neitherSelfDrive =
    a.serviceType !== 'Self-Drive Rental' && b.serviceType !== 'Self-Drive Rental';

  if (isSameSingleDay && aMins !== null && bMins !== null && neitherSelfDrive) {
    const bufferMins = Math.max(0, Math.round(turnaroundBufferHours * 60));
    const aEnd = aMins + estimateBookingDurationMinutes(a.serviceType, a.destination) + bufferMins;
    const bEnd = bMins + estimateBookingDurationMinutes(b.serviceType, b.destination) + bufferMins;
    return aMins < bEnd && bMins < aEnd;
  }

  return true;
}

/**
 * Checks a vehicle lock's slot map for an active overlapping reservation.
 * Returns the conflicting slot booking ID or null when the requested window is free.
 */
export function findConflictingLockSlot(
  startDate: string,
  endDate: string,
  slots: Record<string, VehicleLockSlot> | undefined,
  excludeBookingId?: string
): string | null {
  if (!slots || !startDate || !endDate) return null;
  for (const [bookingId, slot] of Object.entries(slots)) {
    if (!slot) continue;
    if (excludeBookingId && bookingId === excludeBookingId) continue;
    if (slot.status === 'Cancelled' || slot.status === 'Completed') continue;
    if (datesOverlap(startDate, endDate, slot.start_date, slot.end_date)) {
      return bookingId;
    }
  }
  return null;
}

/**
 * Converts public PII-free /vehicle_locks documents into synthetic Booking intervals
 * so storefront availability UI blocks booked dates without reading private /bookings docs.
 */
export function synthesizeBookingsFromVehicleLocks(locks: VehicleLock[]): Booking[] {
  const result: Booking[] = [];
  for (const lock of locks) {
    if (!lock?.vehicle_id || !lock?.slots) continue;
    for (const [bookingId, slot] of Object.entries(lock.slots)) {
      if (!slot || slot.status === 'Cancelled' || slot.status === 'Completed') continue;
      result.push({
        id: bookingId,
        company_id: lock.company_id,
        client_name: 'Booked Guest',
        client_email: '',
        client_phone: '',
        vehicle_id: lock.vehicle_id,
        driver_id: 'unassigned',
        start_date: slot.start_date,
        end_date: slot.end_date,
        total_rwf: 0,
        destination: 'Reserved',
        status: (slot.status as BookingStatus) || 'Confirmed',
        dispatch_status: 'Not Sent',
        payment_status: 'Deposit Paid (MoMo)',
        payment_method: 'MTN Mobile Money',
        created_at: lock.updated_at || '',
      });
    }
  }
  return result;
}

export interface CollisionResult {
  hasCollision: boolean;
  conflictingBooking?: Booking;
  conflictingMaintenance?: MaintenanceRecord;
  conflictReason?: string;
}

export interface CollisionCheckOptions {
  pickupTime?: string;
  serviceType?: Booking['service_type'];
  destination?: string;
  turnaroundBufferHours?: number;
}

/**
 * Checks if a vehicle has any conflicting bookings or maintenance down-time in the given date/time range.
 * Collision-Guarded Booking Architecture: Verifies physical inventory, active bookings, turnaround buffers, and garage servicing.
 */
export function checkBookingCollision(
  vehicleId: string,
  startDate: string,
  endDate: string,
  existingBookings: Booking[],
  excludeBookingId?: string,
  maintenanceRecords?: MaintenanceRecord[],
  options?: CollisionCheckOptions
): CollisionResult {
  if (!vehicleId || !startDate || !endDate) {
    return { hasCollision: false };
  }

  if (startDate > endDate) {
    return {
      hasCollision: true,
      conflictReason: 'Pickup date cannot be after return date.',
    };
  }

  // 1. Check against active & scheduled garage maintenance records
  if (maintenanceRecords && maintenanceRecords.length > 0) {
    const conflictingMaintenance = maintenanceRecords.find((m) => {
      if (m.vehicle_id !== vehicleId) return false;
      if (m.status === 'Completed') return false;
      const mStart = m.start_date;
      const mEnd = m.expected_completion_date || m.start_date;
      return datesOverlap(startDate, endDate, mStart, mEnd);
    });

    if (conflictingMaintenance) {
      return {
        hasCollision: true,
        conflictingMaintenance,
        conflictReason: `Vehicle is grounded in garage (${conflictingMaintenance.garage_name} - ${conflictingMaintenance.service_type}) from ${conflictingMaintenance.start_date} to ${conflictingMaintenance.expected_completion_date}.`,
      };
    }
  }

  const turnaroundHours = options?.turnaroundBufferHours ?? 1;

  // 2. Check against active vehicle bookings (with same-day time + turnaround check when applicable)
  const conflicting = existingBookings.find((b) => {
    if (excludeBookingId && b.id === excludeBookingId) return false;
    if (b.vehicle_id !== vehicleId) return false;
    if (b.status === 'Cancelled' || b.status === 'Completed') return false;

    return schedulingWindowsOverlap(
      {
        startDate,
        endDate,
        pickupTime: options?.pickupTime,
        serviceType: options?.serviceType,
        destination: options?.destination,
      },
      {
        startDate: b.start_date,
        endDate: b.end_date,
        pickupTime: b.pickup_time,
        serviceType: b.service_type,
        destination: b.destination,
      },
      turnaroundHours
    );
  });

  if (conflicting) {
    const timeNote =
      conflicting.start_date === conflicting.end_date && conflicting.pickup_time
        ? ` (${conflicting.pickup_time} + ${turnaroundHours}h turnaround)`
        : '';
    return {
      hasCollision: true,
      conflictingBooking: conflicting,
      conflictReason: `Vehicle is already booked by ${conflicting.client_name} from ${conflicting.start_date} to ${conflicting.end_date}${timeNote}.`,
    };
  }

  return { hasCollision: false };
}

/**
 * Checks if a driver has any conflicting bookings in the given date/time range.
 * Driver Coordination: Prevents assigning the same driver to simultaneous or overlapping turnaround trips.
 */
export function checkDriverCollision(
  driverId: string,
  startDate: string,
  endDate: string,
  existingBookings: Booking[],
  excludeBookingId?: string,
  options?: CollisionCheckOptions
): { hasCollision: boolean; conflictingBooking?: Booking; conflictReason?: string } {
  if (!driverId || driverId === 'unassigned' || !startDate || !endDate) {
    return { hasCollision: false };
  }

  const turnaroundHours = options?.turnaroundBufferHours ?? 1;

  const conflicting = existingBookings.find((b) => {
    if (excludeBookingId && b.id === excludeBookingId) return false;
    if (b.driver_id !== driverId) return false;
    if (b.status === 'Cancelled' || b.status === 'Completed') return false;

    return schedulingWindowsOverlap(
      {
        startDate,
        endDate,
        pickupTime: options?.pickupTime,
        serviceType: options?.serviceType,
        destination: options?.destination,
      },
      {
        startDate: b.start_date,
        endDate: b.end_date,
        pickupTime: b.pickup_time,
        serviceType: b.service_type,
        destination: b.destination,
      },
      turnaroundHours
    );
  });

  if (conflicting) {
    const timeNote =
      conflicting.start_date === conflicting.end_date && conflicting.pickup_time
        ? ` at ${conflicting.pickup_time} (requires ${turnaroundHours}h turnaround)`
        : '';
    return {
      hasCollision: true,
      conflictingBooking: conflicting,
      conflictReason: `Driver is already scheduled with ${conflicting.client_name} on ${conflicting.start_date}${
        conflicting.end_date !== conflicting.start_date ? ` – ${conflicting.end_date}` : ''
      }${timeNote}.`,
    };
  }

  return { hasCollision: false };
}

export interface CategoryAvailability {
  category: VehicleCategory;
  totalInFleet: number;
  availableCount: number;
  availableVehicles: Vehicle[];
  hasInventory: boolean;
  lowestDailyRateRwf: number;
}

/**
 * Queries physical inventory for a specific category across date range.
 * Returns only physical vehicles with zero collisions, not archived, and not in maintenance.
 */
export function getAvailableVehiclesForClass(
  category: VehicleCategory,
  startDate: string,
  endDate: string,
  vehicles: Vehicle[],
  existingBookings: Booking[],
  maintenanceRecords?: MaintenanceRecord[],
  options?: CollisionCheckOptions
): Vehicle[] {
  return vehicles.filter((v) => {
    if (v.category !== category) return false;
    if (v.status === 'Maintenance' || v.status === 'Archived' || v.is_archived) return false;

    // Check collision against all existing active bookings and active maintenance
    const collision = checkBookingCollision(
      v.id,
      startDate,
      endDate,
      existingBookings,
      undefined,
      maintenanceRecords,
      options
    );
    return !collision.hasCollision;
  });
}

/**
 * Recommends alternative available operational vehicles when the selected unit has a collision or fails readiness.
 */
export function findAlternativeAvailableVehicles(params: {
  startDate: string;
  endDate: string;
  pickupTime?: string;
  serviceType?: Booking['service_type'];
  destination?: string;
  turnaroundBufferHours?: number;
  preferredCategory?: VehicleCategory;
  passengerCount?: number;
  excludeVehicleId?: string;
  vehicles: Vehicle[];
  existingBookings: Booking[];
  maintenanceRecords?: MaintenanceRecord[];
}): Vehicle[] {
  const {
    startDate,
    endDate,
    pickupTime,
    serviceType,
    destination,
    turnaroundBufferHours,
    preferredCategory,
    passengerCount = 1,
    excludeVehicleId,
    vehicles,
    existingBookings,
    maintenanceRecords,
  } = params;

  const candidates = vehicles.filter((v) => {
    if (excludeVehicleId && v.id === excludeVehicleId) return false;
    if (v.status === 'Maintenance' || v.status === 'Archived' || v.is_archived) return false;
    if ((v.seating_capacity || 4) < passengerCount) return false;
    if (v.insurance_expiry && v.insurance_expiry < endDate) return false;
    if (v.controle_technique_expiry && v.controle_technique_expiry < endDate) return false;

    const collision = checkBookingCollision(
      v.id,
      startDate,
      endDate,
      existingBookings,
      undefined,
      maintenanceRecords,
      { pickupTime, serviceType, destination, turnaroundBufferHours }
    );
    return !collision.hasCollision;
  });

  return candidates.sort((a, b) => {
    const aSameCat = preferredCategory && a.category === preferredCategory ? 1 : 0;
    const bSameCat = preferredCategory && b.category === preferredCategory ? 1 : 0;
    if (aSameCat !== bSameCat) return bSameCat - aSameCat;
    const aAvail = a.status === 'Available' ? 1 : 0;
    const bAvail = b.status === 'Available' ? 1 : 0;
    if (aAvail !== bAvail) return bAvail - aAvail;
    return (a.daily_rate_rwf || 0) - (b.daily_rate_rwf || 0);
  });
}

/**
 * Summarizes availability across all vehicle classes for a requested date range.
 * Powers the public booking wizard and provides instant alternative recommendations.
 */
export function getCategoryAvailabilitySummary(
  startDate: string,
  endDate: string,
  vehicles: Vehicle[],
  existingBookings: Booking[],
  maintenanceRecords?: MaintenanceRecord[]
): CategoryAvailability[] {
  const categories: VehicleCategory[] = ['LandCruiser', 'RAV4', 'Coaster', 'Safari Van', 'Luxury Sedan'];

  return categories.map((cat) => {
    const matchingVehicles = vehicles.filter((v) => v.category === cat && v.status !== 'Maintenance');
    const available = getAvailableVehiclesForClass(cat, startDate, endDate, vehicles, existingBookings, maintenanceRecords);
    const rates = matchingVehicles.map((v) => v.daily_rate_rwf);
    const lowestRate = rates.length > 0 ? Math.min(...rates) : 0;

    return {
      category: cat,
      totalInFleet: matchingVehicles.length,
      availableCount: available.length,
      availableVehicles: available,
      hasInventory: available.length > 0,
      lowestDailyRateRwf: lowestRate,
    };
  });
}

/**
 * Calculates number of rental days between two YYYY-MM-DD dates (inclusive)
 */
export function calculateDays(startDate: string, endDate: string): number {
  if (!startDate || !endDate || startDate > endDate) return 1;
  const start = new Date(startDate).getTime();
  const end = new Date(endDate).getTime();
  const diffTime = Math.abs(end - start);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1; // inclusive of start and end day
  return Math.max(1, diffDays);
}

/**
 * Formats amounts using active global currency (RWF or USD)
 */
export function formatRwf(amount: number): string {
  return formatCurrency(amount);
}

/**
 * Generates automated SMS dispatch notification for drivers via Africa's Talking API
 * Supports both Kinyarwanda and English per SaaS proposal
 */
export function generateDriverSMS({
  driver,
  vehicle,
  booking,
  language = 'RW',
}: {
  driver: Driver;
  vehicle: Vehicle;
  booking: Booking;
  language?: 'RW' | 'EN';
}): {
  recipientPhone: string;
  senderId: string;
  messageText: string;
  ussdPrompt: string;
} {
  const isKinyarwanda = language === 'RW' || (driver.language === 'RW' && language !== 'EN');

  let messageText = '';
  let ussdPrompt = '';

  if (isKinyarwanda) {
    messageText = `[MODOKALINKA] Muraho ${driver.name}, mwahawe urugendo rushya!
Umukiriya: ${booking.client_name}
Imodoka: ${vehicle.model_name} (${vehicle.plate_number})
Aho kujya: ${booking.destination}
${booking.flight_number ? `Indege: ${booking.flight_number} (${booking.flight_status || 'On Time'})` : ''}
Amatariki: ${booking.start_date} kugeza ${booking.end_date}
Kanda *134# kwemeza ko mwakiriye uru rugendo.`;

    ussdPrompt = `Kanda *134*${booking.id.slice(-4)}# kwemeza urugendo.`;
  } else {
    messageText = `[MODOKALINKA] Hello ${driver.name}, you have a confirmed dispatch!
Client: ${booking.client_name}
Vehicle: ${vehicle.model_name} (${vehicle.plate_number})
Destination: ${booking.destination}
${booking.flight_number ? `Flight: ${booking.flight_number} (${booking.flight_status || 'On Time'})` : ''}
Dates: ${booking.start_date} to ${booking.end_date}
Dial *134# or reply 'CONFIRM ${booking.id.slice(-4)}' to acknowledge.`;

    ussdPrompt = `Dial *134*${booking.id.slice(-4)}# to confirm receipt.`;
  }

  return {
    recipientPhone: driver.phone,
    senderId: 'MODOKALINKA',
    messageText,
    ussdPrompt,
  };
}

/**
 * Generates automated flight delay alert SMS to chauffeur via Africa's Talking
 */
export function generateFlightDelaySMS({
  driver,
  booking,
  delayMinutes,
  language = 'RW',
}: {
  driver: Driver;
  booking: Booking;
  delayMinutes: number;
  language?: 'RW' | 'EN';
}): {
  recipientPhone: string;
  senderId: string;
  messageText: string;
} {
  const isKinyarwanda = language === 'RW' || (driver.language === 'RW' && language !== 'EN');

  let messageText = '';
  if (isKinyarwanda) {
    messageText = `[MODOKALINKA] AMAKURU MASHYA Y'INDEGE:
Indege ${booking.flight_number} y'umukiriya ${booking.client_name} yakerereweho iminota ${delayMinutes}.
Igihe cyo kugera kuri KIA cyahinduwe. Mutegereze amakuru mashya kuri *134#. Ntimujye ku kibuga mbere y'igihe.`;
  } else {
    messageText = `[MODOKALINKA] FLIGHT DELAY UPDATE:
Flight ${booking.flight_number} for client ${booking.client_name} is delayed by ${delayMinutes} mins at Kigali International Airport.
Terminal arrival window adjusted. Dial *134# for updated ETA. Do not dispatch early to terminal.`;
  }

  return {
    recipientPhone: driver.phone,
    senderId: 'MODOKALINKA',
    messageText,
  };
}

