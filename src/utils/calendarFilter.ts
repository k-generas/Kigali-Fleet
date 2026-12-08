import { Booking, BookingStatus, MaintenanceRecord, Vehicle, VehicleCategory } from '../types';
import { datesOverlap } from './collision';

export const CALENDAR_BOOKING_STATUSES: BookingStatus[] = [
  'Confirmed',
  'Pending Dispatch',
  'In Progress',
  'Completed',
  'Cancelled',
];

export const CALENDAR_VEHICLE_CATEGORIES: VehicleCategory[] = [
  'LandCruiser',
  'RAV4',
  'Coaster',
  'Safari Van',
  'Luxury Sedan',
];

export type StatusVisibilityMap = Record<BookingStatus, boolean>;
export type CategoryVisibilityMap = Record<VehicleCategory, boolean>;

export function createDefaultStatusVisibility(): StatusVisibilityMap {
  return {
    Confirmed: true,
    'Pending Dispatch': true,
    'In Progress': true,
    Completed: true,
    Cancelled: false,
  };
}

export function createAllStatusVisibility(visible = true): StatusVisibilityMap {
  return {
    Confirmed: visible,
    'Pending Dispatch': visible,
    'In Progress': visible,
    Completed: visible,
    Cancelled: visible,
  };
}

export function createDefaultCategoryVisibility(): CategoryVisibilityMap {
  return {
    LandCruiser: true,
    RAV4: true,
    Coaster: true,
    'Safari Van': true,
    'Luxury Sedan': true,
  };
}

export interface CalendarFilterOptions {
  visibleStatuses: StatusVisibilityMap;
  visibleCategories: CategoryVisibilityMap;
  showMaintenance: boolean;
  viewMode: 'Fleet' | 'Booked';
  selectedCarId: string;
  searchQuery: string;
  monthStartStr: string;
  monthEndStr: string;
}

export function filterCalendarVehicles(
  vehicles: Vehicle[],
  bookings: Booking[],
  maintenance: MaintenanceRecord[],
  options: CalendarFilterOptions,
  getSearchText?: (v: Vehicle) => string
): Vehicle[] {
  const activeVehicles = vehicles.filter((v) => v.status !== 'Archived' && !v.is_archived);
  if (options.selectedCarId !== 'all') {
    const selected = activeVehicles.find((v) => v.id === options.selectedCarId);
    return selected ? [selected] : [];
  }

  const trimmedQuery = options.searchQuery.trim().toLowerCase();

  return activeVehicles.filter((v) => {
    if (!options.visibleCategories[v.category]) return false;

    if (options.viewMode === 'Booked') {
      const hasVisibleBookings = bookings.some(
        (b) =>
          b.vehicle_id === v.id &&
          options.visibleStatuses[b.status] &&
          datesOverlap(options.monthStartStr, options.monthEndStr, b.start_date, b.end_date)
      );
      const hasVisibleMaintenance =
        options.showMaintenance &&
        maintenance.some(
          (m) =>
            m.vehicle_id === v.id &&
            m.status !== 'Completed' &&
            datesOverlap(
              options.monthStartStr,
              options.monthEndStr,
              m.start_date,
              m.expected_completion_date || m.start_date
            )
        );
      if (!hasVisibleBookings && !hasVisibleMaintenance) return false;
    }

    if (trimmedQuery) {
      const extra = getSearchText ? getSearchText(v).toLowerCase() : '';
      const matches =
        v.model_name.toLowerCase().includes(trimmedQuery) ||
        v.plate_number.toLowerCase().includes(trimmedQuery) ||
        v.category.toLowerCase().includes(trimmedQuery) ||
        extra.includes(trimmedQuery);
      if (!matches) return false;
    }

    return true;
  });
}

export function filterVehicleMonthBookings(
  bookings: Booking[],
  vehicleId: string,
  monthStartStr: string,
  monthEndStr: string,
  visibleStatuses: StatusVisibilityMap
): Booking[] {
  return bookings
    .filter(
      (b) =>
        b.vehicle_id === vehicleId &&
        Boolean(visibleStatuses[b.status]) &&
        datesOverlap(monthStartStr, monthEndStr, b.start_date, b.end_date)
    )
    .sort((a, b) => a.start_date.localeCompare(b.start_date));
}
