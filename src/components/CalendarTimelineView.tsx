import React, { useState, useMemo, useEffect } from 'react';
import { Vehicle, Driver, Booking, VehicleCategory, BookingStatus, MaintenanceRecord } from '../types';
import { datesOverlap, checkDriverCollision, calculateDays } from '../utils/collision';
import { formatHumanDate, formatHumanDateRange, getTodayIso } from '../utils/dates';
import {
  CALENDAR_BOOKING_STATUSES,
  CALENDAR_VEHICLE_CATEGORIES,
  CategoryVisibilityMap,
  StatusVisibilityMap,
  createAllStatusVisibility,
  createDefaultCategoryVisibility,
  createDefaultStatusVisibility,
  filterCalendarVehicles,
  filterVehicleMonthBookings,
} from '../utils/calendarFilter';
import { useI18n, AppCurrency, USD_RATE } from '../utils/i18n';
import {
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Plane,
  X,
  Compass,
  Bus,
  Car,
  Sparkles,
  Mountain,
  Search,
  Ban,
  Phone,
  CheckCircle,
  SlidersHorizontal,
  Info,
  Calendar as CalendarIcon,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  Clock,
  Wrench,
  Check,
  AlertCircle,
} from 'lucide-react';
import { ColorTheme } from '../theme';
import { ModalShell } from './ModalShell';

interface CalendarTimelineViewProps {
  vehicles: Vehicle[];
  drivers: Driver[];
  bookings: Booking[];
  maintenance?: MaintenanceRecord[];
  currentTheme?: ColorTheme;
  onOpenBookingForVehicle: (vehicleId: string, date: string) => void;
  onAssignDriver: (bookingId: string, driverId: string) => { success: boolean; error?: string };
  onToggleMaintenance?: (vehicleId: string, notes?: string) => void;
  onUpdateBookingStatus?: (bookingId: string, status: BookingStatus) => void;
  onSelectBookingForDispatch?: (booking: Booking) => void;
}

export function getVehicleNickname(vehicle: Vehicle): { nickname: string; subtitle: string } {
  if (vehicle.category === 'LandCruiser') {
    if (vehicle.model_name.includes('V8')) {
      return { nickname: 'Black Stallion', subtitle: `${vehicle.model_name.split('(')[0].trim()} ${vehicle.year || 2024}` };
    }
    return { nickname: 'Karisimbi 4x4', subtitle: `${vehicle.model_name.split('(')[0].trim()} ${vehicle.year || 2023}` };
  }
  if (vehicle.category === 'RAV4') {
    if (vehicle.model_name.includes('Hybrid')) {
      return { nickname: 'Blanco Hybrid', subtitle: `Toyota RAV4 Hybrid ${vehicle.year || 2022}` };
    }
    return { nickname: 'Blueberry 4x4', subtitle: `Toyota RAV4 4x4 ${vehicle.year || 2023}` };
  }
  if (vehicle.category === 'Safari Van') {
    return { nickname: 'Casper Safari', subtitle: `Safari Land Cruiser ${vehicle.year || 2023}` };
  }
  if (vehicle.category === 'Coaster') {
    return { nickname: 'Clifford Bus', subtitle: `Toyota Coaster 30-Seat ${vehicle.year || 2023}` };
  }
  if (vehicle.category === 'Luxury Sedan') {
    return { nickname: 'Frost VIP', subtitle: `Mercedes-Benz E-Class ${vehicle.year || 2023}` };
  }
  const firstWord = vehicle.model_name.split(' ')[0] || 'Car';
  return { nickname: `${firstWord} #${vehicle.plate_number.slice(-3)}`, subtitle: vehicle.model_name };
}

export function getCategoryBadge(category: VehicleCategory) {
  switch (category) {
    case 'LandCruiser':
      return {
        label: 'Land Cruiser 4x4',
        shortLabel: '4x4 Safari',
        swatchClass: 'bg-slate-800 dark:bg-slate-200',
        icon: Mountain,
        badgeClass: 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700',
        blockClass: 'bg-blue-50 text-blue-700 border-blue-200',
      };
    case 'RAV4':
      return {
        label: 'RAV4 AWD',
        shortLabel: 'RAV4 AWD',
        swatchClass: 'bg-emerald-600',
        icon: Car,
        badgeClass: 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700',
        blockClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'Coaster':
      return {
        label: 'Coaster Bus (30-Seat)',
        shortLabel: 'Coaster 30P',
        swatchClass: 'bg-indigo-600',
        icon: Bus,
        badgeClass: 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700',
        blockClass: 'bg-blue-50 text-blue-700 border-blue-200',
      };
    case 'Safari Van':
      return {
        label: 'Safari Pop-Top',
        shortLabel: 'Pop-Top',
        swatchClass: 'bg-amber-500',
        icon: Compass,
        badgeClass: 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700',
        blockClass: 'bg-blue-50 text-blue-700 border-blue-200',
      };
    case 'Luxury Sedan':
      return {
        label: 'VIP Luxury Car',
        shortLabel: 'VIP Sedan',
        swatchClass: 'bg-violet-600',
        icon: Sparkles,
        badgeClass: 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700',
        blockClass: 'bg-blue-50 text-blue-700 border-blue-200',
      };
    default:
      return {
        label: category,
        shortLabel: category,
        swatchClass: 'bg-slate-500',
        icon: Car,
        badgeClass: 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700',
        blockClass: 'bg-slate-50 text-slate-700 border-slate-200',
      };
  }
}

export function getCategoryIcon(category: VehicleCategory) {
  return getCategoryBadge(category).icon;
}

function formatCompactMoney(amountRwf: number, currency: AppCurrency = 'RWF'): string {
  if (currency === 'USD') {
    if (amountRwf === 0) return '$0';
    const usd = Math.max(1, Math.round(amountRwf / USD_RATE));
    if (usd >= 1000) {
      const k = usd / 1000;
      return `$${Number.isInteger(k) ? k : k.toFixed(1)}k`;
    }
    return `$${usd}`;
  }
  if (amountRwf >= 1000000) {
    const m = amountRwf / 1000000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (amountRwf >= 1000) {
    return `${Math.round(amountRwf / 1000)}k`;
  }
  return `${amountRwf}`;
}

function formatDotDate(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

function formatShortBookingId(id: string): string {
  const digits = id.match(/(\d+)$/)?.[1];
  if (digits) return `ID ${digits}`;
  return `ID ${id.slice(-4).toUpperCase()}`;
}

type PlannerLegendStatus = 'Booking' | 'Reserved' | 'Rental' | 'Open' | 'Service' | 'Done';

function getBookingVisualCategory(bk: Booking): PlannerLegendStatus | 'Cancelled' {
  if (bk.status === 'Cancelled') return 'Cancelled';
  if (bk.status === 'Completed') return 'Done';
  if (bk.status === 'In Progress') return 'Rental';
  if (bk.status === 'Pending Dispatch') return 'Reserved';
  if (bk.status === 'Confirmed' && bk.payment_status === 'Pending Payment') return 'Open';
  return 'Booking';
}

function getDueBalanceRwf(bk: Booking): number {
  if (bk.payment_status === 'Fully Paid') return 0;
  if (bk.payment_status === 'Deposit Paid (MoMo)') return Math.round(bk.total_rwf * 0.5);
  return bk.total_rwf;
}

const LEGEND_META: Record<
  PlannerLegendStatus,
  {
    label: string;
    pillBg: string;
    barBg: string;
    iconColor: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  Booking: {
    label: 'Booking',
    pillBg: 'bg-[#1E88E5] text-white',
    barBg: 'bg-[#1E88E5] text-white',
    iconColor: 'text-[#1E88E5]',
    icon: Info,
  },
  Reserved: {
    label: 'Reserved',
    pillBg: 'bg-[#7C3AED] text-white',
    barBg: 'bg-[#7C3AED] text-white',
    iconColor: 'text-[#7C3AED]',
    icon: Clock,
  },
  Rental: {
    label: 'Rental',
    pillBg: 'bg-[#F97316] text-white',
    barBg: 'bg-[#F97316] text-white',
    iconColor: 'text-[#F97316]',
    icon: Car,
  },
  Open: {
    label: 'Open',
    pillBg: 'bg-[#D97706] text-white',
    barBg: 'bg-[#D97706] text-white',
    iconColor: 'text-[#D97706]',
    icon: AlertCircle,
  },
  Service: {
    label: 'In service',
    pillBg: 'bg-[#EF4444] text-white',
    barBg: 'bg-[#EF4444] text-white',
    iconColor: 'text-[#EF4444]',
    icon: Wrench,
  },
  Done: {
    label: 'Done',
    pillBg: 'bg-[#16A34A] text-white',
    barBg: 'bg-[#16A34A] text-white',
    iconColor: 'text-[#16A34A]',
    icon: Check,
  },
};

type TimelineItem =
  | {
      kind: 'booking';
      id: string;
      start_date: string;
      end_date: string;
      booking: Booking;
    }
  | {
      kind: 'maintenance';
      id: string;
      start_date: string;
      end_date: string;
      record: MaintenanceRecord;
    };

const ZOOM_COL_WIDTHS = [48, 66, 94, 134] as const;

export const CalendarTimelineView: React.FC<CalendarTimelineViewProps> = ({
  vehicles,
  drivers,
  bookings,
  maintenance = [],
  onOpenBookingForVehicle,
  onAssignDriver,
  onToggleMaintenance,
  onUpdateBookingStatus,
  onSelectBookingForDispatch,
}) => {
  const { currency, language, formatMoney, tr } = useI18n();

  const todayIso = useMemo(() => getTodayIso(), []);
  const [currentMonthDate, setCurrentMonthDate] = useState<Date>(() => {
    const [y, m] = getTodayIso().split('-').map(Number);
    return new Date(y, (m || 1) - 1, 1);
  });
  const [selectedAnchorDate, setSelectedAnchorDate] = useState<string>(() => getTodayIso());
  const [zoomLevel, setZoomLevel] = useState<number>(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 640) return 2;
    return 1;
  });
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [showGuideTip, setShowGuideTip] = useState<boolean>(false);

  const [viewMode, setViewMode] = useState<'Fleet' | 'Booked'>('Fleet');
  const [showFilters, setShowFilters] = useState<boolean>(false);
  const [selectedCarId, setSelectedCarId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [visibleStatuses, setVisibleStatuses] = useState<StatusVisibilityMap>(() =>
    createDefaultStatusVisibility()
  );
  const [visibleCategories, setVisibleCategories] = useState<CategoryVisibilityMap>(() =>
    createDefaultCategoryVisibility()
  );
  const [showMaintenanceBars, setShowMaintenanceBars] = useState<boolean>(true);
  const [legendFocus, setLegendFocus] = useState<PlannerLegendStatus | null>(null);

  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [assignmentNotice, setAssignmentNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isBlockVehicleModalOpen, setIsBlockVehicleModalOpen] = useState(false);
  const [blockSelectedVehicleId, setBlockSelectedVehicleId] = useState<string>(vehicles[0]?.id || '');
  const [blockReason, setBlockReason] = useState<string>('Police Safety Check');
  const [blockNotes, setBlockNotes] = useState<string>('');

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  const currentYear = currentMonthDate.getFullYear();
  const currentMonth = currentMonthDate.getMonth();
  const dateLocale = language === 'FR' ? 'fr-FR' : 'en-US';
  const monthName = currentMonthDate.toLocaleDateString(dateLocale, { month: 'long', year: 'numeric' });
  const shortMonthName = currentMonthDate.toLocaleDateString(dateLocale, { month: 'short' });

  const formattedAnchorDate = useMemo(() => {
    const parsed = new Date(`${selectedAnchorDate}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return monthName;
    const day = String(parsed.getDate()).padStart(2, '0');
    const mName = parsed.toLocaleDateString(dateLocale, { month: 'long', year: 'numeric' });
    return `${day} ${mName}`;
  }, [selectedAnchorDate, dateLocale, monthName]);

  const daysInMonth = useMemo(() => {
    return new Date(currentYear, currentMonth + 1, 0).getDate();
  }, [currentYear, currentMonth]);

  const daysList = useMemo(() => {
    const list: {
      dayIndex: number;
      dateStr: string;
      weekdayShort: string;
      dayDotMonth: string;
      isToday: boolean;
      isWeekend: boolean;
    }[] = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(currentYear, currentMonth, day);
      const padMonth = String(currentMonth + 1).padStart(2, '0');
      const padDay = String(day).padStart(2, '0');
      const dateStr = `${currentYear}-${padMonth}-${padDay}`;
      const weekdayShort = d.toLocaleDateString(dateLocale, { weekday: 'short' });
      const isWeekend = d.getDay() === 0 || d.getDay() === 6;
      const isToday = dateStr === todayIso;

      list.push({
        dayIndex: day,
        dateStr,
        weekdayShort,
        dayDotMonth: `${day}.${padMonth}`,
        isToday,
        isWeekend,
      });
    }
    return list;
  }, [currentYear, currentMonth, daysInMonth, dateLocale, todayIso]);

  const shiftMonth = (delta: number) => {
    const next = new Date(currentYear, currentMonth + delta, 1);
    setCurrentMonthDate(next);
    const padMonth = String(next.getMonth() + 1).padStart(2, '0');
    setSelectedAnchorDate(`${next.getFullYear()}-${padMonth}-01`);
  };

  const handleDatePickerChange = (val: string) => {
    if (!val) return;
    setSelectedAnchorDate(val);
    const parsed = new Date(`${val}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      setCurrentMonthDate(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
    }
  };

  const jumpToToday = () => {
    const today = getTodayIso();
    const [y, m] = today.split('-').map(Number);
    setCurrentMonthDate(new Date(y, (m || 1) - 1, 1));
    setSelectedAnchorDate(today);
  };

  const monthStartStr = daysList[0]?.dateStr || '';
  const monthEndStr = daysList[daysList.length - 1]?.dateStr || '';
  const dayColWidth = ZOOM_COL_WIDTHS[zoomLevel] ?? 66;
  const totalVisibleDays = Math.max(1, daysList.length);

  const vehicleStats = useMemo(() => {
    const map = new Map<string, { daysBooked: number; tripCount: number; ratePct: number }>();
    vehicles.forEach((veh) => {
      let daysCount = 0;
      daysList.forEach((d) => {
        const isBooked = bookings.some(
          (b) =>
            b.vehicle_id === veh.id &&
            b.status !== 'Cancelled' &&
            d.dateStr >= b.start_date &&
            d.dateStr <= b.end_date
        );
        if (isBooked) daysCount++;
      });
      const tripCount = bookings.filter(
        (b) =>
          b.vehicle_id === veh.id &&
          b.status !== 'Cancelled' &&
          datesOverlap(monthStartStr, monthEndStr, b.start_date, b.end_date)
      ).length;
      const ratePct = Math.round((daysCount / daysInMonth) * 100);
      map.set(veh.id, { daysBooked: daysCount, tripCount, ratePct });
    });
    return map;
  }, [vehicles, bookings, daysList, daysInMonth, monthStartStr, monthEndStr]);

  const activeVehicles = useMemo(
    () => vehicles.filter((v) => v.status !== 'Archived' && !v.is_archived),
    [vehicles]
  );

  const fleetMetrics = useMemo(() => {
    const activeTodayCount = activeVehicles.filter((v) =>
      bookings.some(
        (b) =>
          b.vehicle_id === v.id &&
          b.status !== 'Cancelled' &&
          todayIso >= b.start_date &&
          todayIso <= b.end_date
      )
    ).length;

    let totalFleetDaysBooked = 0;
    vehicleStats.forEach((stat) => {
      totalFleetDaysBooked += stat.daysBooked;
    });
    const totalPossibleFleetDays = activeVehicles.length * daysInMonth;
    const fleetUtilPct = totalPossibleFleetDays > 0 ? Math.round((totalFleetDaysBooked / totalPossibleFleetDays) * 100) : 0;

    return {
      activeTodayCount,
      totalVehicles: activeVehicles.length,
      fleetUtilPct,
    };
  }, [activeVehicles, bookings, vehicleStats, daysInMonth, todayIso]);

  const selectedCar = useMemo(() => {
    if (selectedCarId === 'all') return null;
    return activeVehicles.find((v) => v.id === selectedCarId) || null;
  }, [activeVehicles, selectedCarId]);

  const filteredVehicles = useMemo(() => {
    return filterCalendarVehicles(
      activeVehicles,
      bookings,
      maintenance,
      {
        visibleStatuses,
        visibleCategories,
        showMaintenance: showMaintenanceBars,
        viewMode,
        selectedCarId,
        searchQuery,
        monthStartStr,
        monthEndStr,
      },
      (v) => {
        const { nickname, subtitle } = getVehicleNickname(v);
        return `${nickname} ${subtitle}`;
      }
    );
  }, [
    activeVehicles,
    bookings,
    maintenance,
    visibleStatuses,
    visibleCategories,
    showMaintenanceBars,
    viewMode,
    selectedCarId,
    searchQuery,
    monthStartStr,
    monthEndStr,
  ]);

  const bookingStatusCounts = useMemo(() => {
    const counts: Record<BookingStatus, number> = {
      Confirmed: 0,
      'Pending Dispatch': 0,
      'In Progress': 0,
      Completed: 0,
      Cancelled: 0,
    };
    bookings.forEach((b) => {
      if (datesOverlap(monthStartStr, monthEndStr, b.start_date, b.end_date)) {
        counts[b.status] = (counts[b.status] || 0) + 1;
      }
    });
    return counts;
  }, [bookings, monthStartStr, monthEndStr]);

  const categoryCounts = useMemo(() => {
    const counts: Record<VehicleCategory, number> = {
      LandCruiser: 0,
      RAV4: 0,
      Coaster: 0,
      'Safari Van': 0,
      'Luxury Sedan': 0,
    };
    activeVehicles.forEach((v) => {
      counts[v.category] = (counts[v.category] || 0) + 1;
    });
    return counts;
  }, [activeVehicles]);

  const statusCounts = useMemo(() => {
    const monthBookings = bookings.filter((b) =>
      datesOverlap(monthStartStr, monthEndStr, b.start_date, b.end_date)
    );
    const monthMaintenance = maintenance.filter(
      (m) =>
        m.status !== 'Completed' &&
        datesOverlap(monthStartStr, monthEndStr, m.start_date, m.expected_completion_date || m.start_date)
    );

    const counts: Record<PlannerLegendStatus | 'Cancelled', number> = {
      Booking: 0,
      Reserved: 0,
      Rental: 0,
      Open: 0,
      Service: monthMaintenance.length,
      Done: 0,
      Cancelled: 0,
    };

    monthBookings.forEach((b) => {
      const cat = getBookingVisualCategory(b);
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return counts;
  }, [bookings, maintenance, monthStartStr, monthEndStr]);

  const detectedConflicts = useMemo(() => {
    const conflicts: { vehicle: Vehicle; bookings: [Booking, Booking] }[] = [];
    activeVehicles.forEach((veh) => {
      const vehBookings = bookings.filter((b) => b.vehicle_id === veh.id && b.status !== 'Cancelled');
      for (let i = 0; i < vehBookings.length; i++) {
        for (let j = i + 1; j < vehBookings.length; j++) {
          if (
            datesOverlap(
              vehBookings[i].start_date,
              vehBookings[i].end_date,
              vehBookings[j].start_date,
              vehBookings[j].end_date
            )
          ) {
            conflicts.push({ vehicle: veh, bookings: [vehBookings[i], vehBookings[j]] });
          }
        }
      }
    });
    return conflicts;
  }, [activeVehicles, bookings]);

  const hiddenStatusCount = CALENDAR_BOOKING_STATUSES.filter((s) => !visibleStatuses[s]).length;
  const hiddenCategoryCount = CALENDAR_VEHICLE_CATEGORIES.filter((c) => !visibleCategories[c]).length;
  const isCustomStatusVisibility =
    hiddenStatusCount !== 1 || visibleStatuses.Cancelled || !showMaintenanceBars;

  const activeFiltersCount =
    (viewMode !== 'Fleet' ? 1 : 0) +
    hiddenCategoryCount +
    (isCustomStatusVisibility ? 1 : 0) +
    (legendFocus ? 1 : 0) +
    (selectedCarId !== 'all' ? 1 : 0);

  const toggleStatusVisibility = (status: BookingStatus) => {
    setLegendFocus(null);
    setVisibleStatuses((prev) => ({ ...prev, [status]: !prev[status] }));
  };

  const toggleCategoryVisibility = (category: VehicleCategory) => {
    setSelectedCarId('all');
    setVisibleCategories((prev) => ({ ...prev, [category]: !prev[category] }));
  };

  const resetAllFilters = () => {
    setVisibleStatuses(createDefaultStatusVisibility());
    setVisibleCategories(createDefaultCategoryVisibility());
    setShowMaintenanceBars(true);
    setLegendFocus(null);
    setViewMode('Fleet');
    setSearchQuery('');
    setSelectedCarId('all');
  };

  const handleReassignDriver = (bookingId: string, driverId: string) => {
    setAssignmentNotice(null);
    const res = onAssignDriver(bookingId, driverId);
    if (res.success) {
      setAssignmentNotice({ type: 'success', message: 'Driver saved to this trip!' });
      const updated = bookings.find((b) => b.id === bookingId);
      if (updated) setSelectedBooking({ ...updated, driver_id: driverId });
    } else {
      setAssignmentNotice({ type: 'error', message: res.error || 'Could not assign driver.' });
    }
  };

  const handleConfirmBlockVehicle = () => {
    if (onToggleMaintenance && blockSelectedVehicleId) {
      const combinedNotes = `${blockReason}${blockNotes ? ` - ${blockNotes}` : ''}`;
      onToggleMaintenance(blockSelectedVehicleId, combinedNotes);
      setIsBlockVehicleModalOpen(false);
      setBlockNotes('');
    }
  };

  const leftColWidth = 205;

  return (
    <div className="space-y-5">
      {/* Page Title Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="kf-page-title text-[32px] sm:text-[40px] text-[#111B21] dark:text-white">
            Trip calendar
          </h1>
          <p className="text-[15px] text-slate-600 dark:text-slate-400 mt-1">
            Visual fleet planner for {monthName} · {fleetMetrics.activeTodayCount}/{fleetMetrics.totalVehicles} cars out today
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsBlockVehicleModalOpen(true)}
            className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-white dark:bg-[#1a2438] border border-[#E9EDEF] dark:border-slate-700 text-[#111B21] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-xs whitespace-nowrap"
          >
            {tr('Block a Car')}
          </button>
          <button
            type="button"
            onClick={() => onOpenBookingForVehicle(activeVehicles[0]?.id || '', selectedAnchorDate || todayIso)}
            className="px-5 py-2.5 rounded-xl text-sm font-bold bg-[#22C55E] hover:bg-[#16A34A] text-white shadow-sm transition-colors whitespace-nowrap"
          >
            + {tr('New Booking')}
          </button>
        </div>
      </div>

      {/* Fullscreen Backdrop */}
      {isFullscreen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/45 backdrop-blur-xs"
          onClick={() => setIsFullscreen(false)}
          aria-hidden="true"
        />
      )}

      {/* Main Planner Card */}
      <div
        className={
          isFullscreen
            ? 'fixed inset-3 sm:inset-5 z-50 flex flex-col bg-white dark:bg-[#1a2438] border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden shadow-2xl'
            : 'bg-white dark:bg-[#1a2438] border border-slate-200/90 dark:border-slate-700/75 rounded-2xl overflow-hidden kf-card'
        }
      >
        {/* Top Planner Toolbar (Status Legend Filters + Controls) */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-700/75 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#1a2438]">
          {/* Left: Info Button + Colorful Interactive Status Legend Focus Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowGuideTip((v) => !v)}
              className={`w-7 h-7 rounded-full border flex items-center justify-center transition-colors shrink-0 ${
                showGuideTip
                  ? 'border-blue-500 bg-blue-50 dark:bg-blue-500/20 text-blue-600 dark:text-blue-300'
                  : 'border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
              title="How to use the fleet planner"
              aria-label="Planner legend help"
              aria-expanded={showGuideTip}
            >
              <Info className="w-4 h-4" />
            </button>

            <div className="flex flex-wrap items-center gap-1.5">
              {(Object.keys(LEGEND_META) as PlannerLegendStatus[]).map((key) => {
                const meta = LEGEND_META[key];
                const isSelected = legendFocus === key;
                const isDimmed = legendFocus !== null && !isSelected;
                const count = statusCounts[key] || 0;

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setLegendFocus(isSelected ? null : key)}
                    className={`px-3 py-1 rounded-full text-xs font-bold tracking-tight transition-all whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 shadow-2xs ${
                      meta.pillBg
                    } ${
                      isSelected
                        ? 'ring-2 ring-offset-2 ring-slate-700 dark:ring-white dark:ring-offset-[#1a2438] scale-[1.03]'
                        : isDimmed
                        ? 'opacity-45 hover:opacity-85'
                        : 'hover:brightness-105'
                    }`}
                    title={`Focus on ${meta.label} (${count})`}
                  >
                    <span>{tr(meta.label)}</span>
                    {count > 0 && (
                      <span className="text-[10px] font-mono opacity-90 tabular-nums">({count})</span>
                    )}
                  </button>
                );
              })}

              {legendFocus !== null && (
                <button
                  type="button"
                  onClick={() => setLegendFocus(null)}
                  className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white px-2 py-1 underline"
                >
                  {tr('Show all')}
                </button>
              )}
            </div>
          </div>

          {/* Right: Filters + Date Picker + Zoom & Expand Controls */}
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() => setShowFilters((s) => !s)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                showFilters || activeFiltersCount > 0
                  ? 'border-blue-500 bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151e30] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
              aria-expanded={showFilters}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>
                {tr('Filters')}
                {activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}
              </span>
            </button>

            {/* Date Control Box matching [📅 01 November 2026] with month steppers */}
            <div className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-[#151e30] overflow-hidden shrink-0">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                className="px-2 py-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800 border-r border-slate-200 dark:border-slate-700"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              <label className="relative flex items-center gap-2 px-3 py-1.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60">
                <CalendarIcon className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap tabular-nums">
                  {formattedAnchorDate}
                </span>
                <input
                  type="date"
                  value={selectedAnchorDate}
                  onChange={(e) => handleDatePickerChange(e.target.value)}
                  className="sr-only"
                  aria-label="Jump to date"
                />
              </label>

              <button
                type="button"
                onClick={() => shiftMonth(1)}
                className="px-2 py-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800 border-l border-slate-200 dark:border-slate-700"
                aria-label="Next month"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Zoom In / Zoom Out / Expand */}
            <div className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-[#151e30] overflow-hidden shrink-0">
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.min(ZOOM_COL_WIDTHS.length - 1, z + 1))}
                disabled={zoomLevel >= ZOOM_COL_WIDTHS.length - 1}
                className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-35 border-r border-slate-200 dark:border-slate-700"
                title="Zoom in (wider day columns)"
                aria-label="Zoom in"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.max(0, z - 1))}
                disabled={zoomLevel <= 0}
                className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-35 border-r border-slate-200 dark:border-slate-700"
                title="Zoom out (fit more days)"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsFullscreen((f) => !f)}
                className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen planner'}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen planner'}
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* Optional Quick Guide Banner when (i) is clicked */}
        {showGuideTip && (
          <div className="px-5 py-2.5 border-b border-slate-200/80 dark:border-slate-700/75 bg-blue-50/70 dark:bg-blue-500/10 text-xs text-slate-700 dark:text-slate-200 flex flex-wrap items-center justify-between gap-2">
            <span>
              Toggle booking statuses or vehicle categories below to declutter peak hours · Click any empty square to book · Overlapping trips automatically stack into an <strong>Overbooking</strong> lane.
            </span>
            <button
              type="button"
              onClick={jumpToToday}
              className="font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              {tr('Jump to Today')}
            </button>
          </div>
        )}

        {/* Quick Visibility Toggles Bar (Booking Statuses & Vehicle Categories) */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-slate-200/80 dark:border-slate-700/75 bg-slate-50/60 dark:bg-[#151e30]/75 flex flex-col gap-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold uppercase tracking-wider text-[10px] text-slate-500 dark:text-slate-400 mr-1">
                {tr('Statuses')}:
              </span>
              {CALENDAR_BOOKING_STATUSES.map((status) => {
                const active = visibleStatuses[status];
                const count = bookingStatusCounts[status] || 0;
                const dotColor =
                  status === 'Confirmed'
                    ? 'bg-blue-500'
                    : status === 'Pending Dispatch'
                    ? 'bg-violet-500'
                    : status === 'In Progress'
                    ? 'bg-orange-500'
                    : status === 'Completed'
                    ? 'bg-emerald-500'
                    : 'bg-slate-400';

                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => toggleStatusVisibility(status)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-all whitespace-nowrap ${
                      active
                        ? 'bg-white dark:bg-[#1a2438] border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100 shadow-2xs'
                        : 'bg-transparent border-slate-200/80 dark:border-slate-700/60 text-slate-400 dark:text-slate-500 opacity-70 hover:opacity-100'
                    }`}
                    title={`Toggle ${status} bookings (${count})`}
                  >
                    <span className={`w-2 h-2 rounded-full ${active ? dotColor : 'bg-slate-300 dark:bg-slate-600'}`} />
                    <span>{status === 'Pending Dispatch' ? tr('Pending') : tr(status)}</span>
                    <span className="text-[10px] font-mono opacity-75 tabular-nums">({count})</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setShowMaintenanceBars((prev) => !prev)}
                aria-pressed={showMaintenanceBars}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-all whitespace-nowrap ${
                  showMaintenanceBars
                    ? 'bg-white dark:bg-[#1a2438] border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 shadow-2xs'
                    : 'bg-transparent border-slate-200/80 dark:border-slate-700/60 text-slate-400 dark:text-slate-500 opacity-70 hover:opacity-100'
                }`}
                title="Toggle in-service maintenance blocks"
              >
                <span className={`w-2 h-2 rounded-full ${showMaintenanceBars ? 'bg-rose-500' : 'bg-slate-300 dark:bg-slate-600'}`} />
                <span>{tr('Maintenance')}</span>
                <span className="text-[10px] font-mono opacity-75 tabular-nums">({statusCounts.Service})</span>
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setLegendFocus(null);
                  setShowMaintenanceBars(true);
                  setVisibleStatuses({
                    Confirmed: true,
                    'Pending Dispatch': true,
                    'In Progress': true,
                    Completed: false,
                    Cancelled: false,
                  });
                }}
                className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                {tr('Active Only')}
              </button>
              <span className="text-slate-300 dark:text-slate-600">|</span>
              <button
                type="button"
                onClick={() => {
                  setLegendFocus(null);
                  setShowMaintenanceBars(true);
                  setVisibleStatuses(createAllStatusVisibility(true));
                }}
                className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:underline whitespace-nowrap"
              >
                {tr('All Statuses')}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold uppercase tracking-wider text-[10px] text-slate-500 dark:text-slate-400 mr-1">
                {tr('Categories')}:
              </span>
              {CALENDAR_VEHICLE_CATEGORIES.map((category) => {
                const active = visibleCategories[category];
                const meta = getCategoryBadge(category);
                const count = categoryCounts[category] || 0;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => toggleCategoryVisibility(category)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-all whitespace-nowrap ${
                      active
                        ? 'bg-white dark:bg-[#1a2438] border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100 shadow-2xs'
                        : 'bg-transparent border-slate-200/80 dark:border-slate-700/60 text-slate-400 dark:text-slate-500 opacity-70 hover:opacity-100'
                    }`}
                    title={`Toggle ${meta.label} vehicles (${count})`}
                  >
                    <span className={`w-2 h-2 rounded-[2px] ${active ? meta.swatchClass : 'bg-slate-300 dark:bg-slate-600'}`} />
                    <span>{meta.shortLabel}</span>
                    <span className="text-[10px] font-mono opacity-75 tabular-nums">({count})</span>
                  </button>
                );
              })}
            </div>

            {(hiddenCategoryCount > 0 || activeFiltersCount > 0) && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="text-[11px] font-semibold accent-text hover:underline whitespace-nowrap"
              >
                {tr('Reset Filters')}
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Filters Drawer */}
        {showFilters && (
          <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-700/75 bg-slate-50/70 dark:bg-slate-800/30 space-y-3 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder={tr('Search car or plate...')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-lg pl-9 pr-7 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-blue-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <select
                value={selectedCarId}
                onChange={(e) => setSelectedCarId(e.target.value)}
                aria-label={tr('Select car')}
                className="bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg px-3 py-2 text-xs font-medium"
              >
                <option value="all">{tr('All Cars')} ({activeVehicles.length})</option>
                {activeVehicles.map((v) => {
                  const { nickname } = getVehicleNickname(v);
                  const st = vehicleStats.get(v.id);
                  return (
                    <option key={v.id} value={v.id}>
                      {nickname} · {v.plate_number} ({st?.ratePct ?? 0}%)
                    </option>
                  );
                })}
              </select>

              <div className="flex items-center gap-2">
                <select
                  value={viewMode}
                  onChange={(e) => setViewMode(e.target.value as 'Fleet' | 'Booked')}
                  className="flex-1 bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg px-3 py-2 text-xs font-medium"
                >
                  <option value="Fleet">{tr('All Cars')}</option>
                  <option value="Booked">{tr('Booked Only')}</option>
                </select>
                <button
                  type="button"
                  onClick={jumpToToday}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151e30] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold whitespace-nowrap"
                >
                  {tr('Today')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Conflict Alert Banner */}
        {detectedConflicts.length > 0 && (
          <div className="px-5 py-2.5 bg-rose-50 dark:bg-rose-500/15 border-b border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200 flex items-start gap-2 text-xs">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong className="font-semibold">{tr('Overbooking Detected!')}</strong>{' '}
              {detectedConflicts.map((c, idx) => (
                <span key={idx} className="ml-1">
                  {c.vehicle.model_name} ({c.vehicle.plate_number}): "{c.bookings[0].client_name}" & "{c.bookings[1].client_name}".
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Selected Car Focus Header */}
        {selectedCar && (
          <div className="px-5 py-2.5 border-b border-slate-200/80 dark:border-slate-700/75 bg-slate-50/80 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <span className="font-bold text-slate-900 dark:text-white uppercase">
                {selectedCar.model_name}
              </span>{' '}
              <span className="font-mono text-slate-500 dark:text-slate-400">{selectedCar.plate_number}</span>{' '}
              <span className="text-slate-500 dark:text-slate-400">
                · {formatMoney(selectedCar.daily_rate_rwf)} per day
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedCarId('all')}
              className="font-semibold accent-text hover:underline"
            >
              Show all cars
            </button>
          </div>
        )}

        {/* Horizontal Scrollable Planner Matrix */}
        <div className={`overflow-x-auto ${isFullscreen ? 'flex-1 overflow-y-auto' : ''}`}>
          <div style={{ minWidth: `${(selectedCar ? 0 : leftColWidth) + totalVisibleDays * dayColWidth}px` }}>
            {/* Sticky Header Row: Vehicle + DD.MM Columns */}
            <div className="flex border-b border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-[#151e30] sticky top-0 z-30">
              {!selectedCar && (
                <div
                  style={{ width: `${leftColWidth}px` }}
                  className="shrink-0 sticky left-0 z-30 bg-slate-50 dark:bg-[#151e30] px-4 py-3 border-r border-slate-200 dark:border-slate-700 flex items-center justify-center shadow-[4px_0_8px_-4px_rgba(15,23,42,0.06)]"
                >
                  <span className="text-sm font-bold text-slate-700 dark:text-slate-200 tracking-tight">
                    Vehicle
                  </span>
                </div>
              )}

              <div
                className="flex-1 min-w-0 grid"
                style={{ gridTemplateColumns: `repeat(${totalVisibleDays}, minmax(${dayColWidth}px, 1fr))` }}
              >
                {daysList.map((d) => (
                  <div
                    key={d.dateStr}
                    className={`py-2 px-1 text-center border-l border-slate-200/80 dark:border-slate-700/75 flex flex-col items-center justify-center ${
                      d.isToday
                        ? 'bg-sky-50/90 dark:bg-sky-500/15'
                        : d.isWeekend
                        ? 'bg-slate-100/60 dark:bg-slate-800/35'
                        : ''
                    }`}
                  >
                    <span
                      className={`text-[11px] font-medium leading-tight ${
                        d.isToday ? 'text-sky-700 dark:text-sky-300 font-bold' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {d.weekdayShort}
                    </span>
                    <span
                      className={`text-xs font-mono tabular-nums leading-tight mt-0.5 ${
                        d.isToday
                          ? 'text-sky-700 dark:text-sky-200 font-extrabold'
                          : 'text-slate-700 dark:text-slate-200 font-semibold'
                      }`}
                    >
                      {d.dayDotMonth}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Vehicle Rows + Dynamic Overbooking Lanes */}
            {filteredVehicles.length === 0 ? (
              <div className="p-12 text-center text-sm text-slate-500 dark:text-slate-400">
                {tr('No cars match your filters.')}{' '}
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="font-semibold accent-text hover:underline"
                >
                  {tr('Show all cars')}
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-200/85 dark:divide-slate-700/70">
                {filteredVehicles.map((vehicle) => {
                  const stats = vehicleStats.get(vehicle.id) || { daysBooked: 0, tripCount: 0, ratePct: 0 };
                  const catBadge = getCategoryBadge(vehicle.category);

                  const vehBookings = filterVehicleMonthBookings(
                    bookings,
                    vehicle.id,
                    monthStartStr,
                    monthEndStr,
                    visibleStatuses
                  ).filter((b) => {
                    if (!legendFocus) return true;
                    if (legendFocus === 'Service') return false;
                    return getBookingVisualCategory(b) === legendFocus;
                  });

                  const vehMaintenance =
                    showMaintenanceBars && (legendFocus === null || legendFocus === 'Service')
                      ? maintenance.filter(
                          (m) =>
                            m.vehicle_id === vehicle.id &&
                            m.status !== 'Completed' &&
                            datesOverlap(monthStartStr, monthEndStr, m.start_date, m.expected_completion_date || m.start_date)
                        )
                      : [];

                  // Pack timeline items into non-overlapping lanes (Lane 0 = primary row, Lane 1+ = Overbooking lane)
                  const allItems: TimelineItem[] = [
                    ...vehBookings.map((booking) => ({
                      kind: 'booking' as const,
                      id: booking.id,
                      start_date: booking.start_date,
                      end_date: booking.end_date,
                      booking,
                    })),
                    ...vehMaintenance.map((record) => ({
                      kind: 'maintenance' as const,
                      id: record.id,
                      start_date: record.start_date,
                      end_date: record.expected_completion_date || record.start_date,
                      record,
                    })),
                  ].sort((a, b) => a.start_date.localeCompare(b.start_date));

                  const lanes: TimelineItem[][] = [];
                  allItems.forEach((item) => {
                    let placed = false;
                    for (const lane of lanes) {
                      const collides = lane.some((existing) =>
                        datesOverlap(existing.start_date, existing.end_date, item.start_date, item.end_date)
                      );
                      if (!collides) {
                        lane.push(item);
                        placed = true;
                        break;
                      }
                    }
                    if (!placed) {
                      lanes.push([item]);
                    }
                  });
                  if (lanes.length === 0) lanes.push([]);

                  const isInMaintenanceNow = vehicle.status === 'Maintenance' || vehMaintenance.length > 0;
                  const statusDotClass = isInMaintenanceNow
                    ? 'bg-rose-500'
                    : stats.tripCount > 0
                    ? 'bg-emerald-500'
                    : 'bg-slate-400';

                  return (
                    <React.Fragment key={vehicle.id}>
                      {lanes.map((laneItems, laneIdx) => {
                        const isOverbookingLane = laneIdx > 0;
                        const rowHeightClass = selectedCar ? 'h-[76px]' : 'h-[72px]';

                        return (
                          <div
                            key={`${vehicle.id}-lane-${laneIdx}`}
                            className={`flex relative ${
                              isOverbookingLane ? 'bg-slate-100/75 dark:bg-slate-800/45 border-t border-slate-200 dark:border-slate-700/80' : ''
                            }`}
                          >
                            {/* Sticky Left Vehicle Cell */}
                            {!selectedCar && (
                              <button
                                type="button"
                                onClick={() => setSelectedCarId(vehicle.id)}
                                style={{ width: `${leftColWidth}px` }}
                                className={`shrink-0 sticky left-0 z-20 px-3 py-2 border-r border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center text-center transition-colors shadow-[4px_0_8px_-4px_rgba(15,23,42,0.06)] ${
                                  isOverbookingLane
                                    ? 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/70 dark:hover:bg-slate-700/70'
                                    : 'bg-white dark:bg-[#1a2438] hover:bg-slate-50 dark:hover:bg-slate-800/70'
                                }`}
                              >
                                {isOverbookingLane ? (
                                  <>
                                    <span className="text-[11px] font-extrabold uppercase tracking-tight text-slate-400 dark:text-slate-400 truncate max-w-full">
                                      {vehicle.model_name.split('(')[0].trim()}
                                    </span>
                                    <span className="text-xs font-extrabold text-blue-600 dark:text-blue-400 mt-0.5">
                                      Overbooking
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <span
                                      className="text-[12px] font-extrabold uppercase tracking-tight text-slate-800 dark:text-white truncate max-w-full leading-snug"
                                      title={vehicle.model_name}
                                    >
                                      {vehicle.model_name.split('(')[0].trim()}
                                    </span>
                                    <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
                                      <span className={`w-2 h-2 rounded-full ${statusDotClass}`} />
                                      <span>{stats.tripCount}</span>
                                      <span className="text-slate-300 dark:text-slate-600">·</span>
                                      <span>{formatCompactMoney(vehicle.daily_rate_rwf, currency)}/d</span>
                                    </div>
                                    <div className="mt-1 inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-slate-300/90 dark:border-slate-600 bg-white dark:bg-[#151e30] text-[10px] font-semibold text-slate-700 dark:text-slate-200 max-w-full">
                                      <span className={`w-2.5 h-2.5 rounded-[2px] shrink-0 ${catBadge.swatchClass}`} />
                                      <span className="truncate font-mono">{vehicle.plate_number}</span>
                                    </div>
                                  </>
                                )}
                              </button>
                            )}

                            {/* Timeline Grid Track */}
                            <div
                              className={`flex-1 min-w-0 grid relative ${rowHeightClass}`}
                              style={{
                                gridTemplateColumns: `repeat(${totalVisibleDays}, minmax(${dayColWidth}px, 1fr))`,
                              }}
                            >
                              {daysList.map((d) => (
                                <div
                                  key={d.dateStr}
                                  onClick={() => onOpenBookingForVehicle(vehicle.id, d.dateStr)}
                                  className={`h-full border-l border-slate-200/75 dark:border-slate-700/60 relative cursor-pointer hover:bg-blue-50/60 dark:hover:bg-blue-500/10 group/cell transition-colors ${
                                    d.isToday
                                      ? 'bg-sky-50/40 dark:bg-sky-500/5'
                                      : d.isWeekend
                                      ? 'bg-slate-50/80 dark:bg-slate-800/20'
                                      : ''
                                  }`}
                                  title={`Book ${vehicle.model_name} on ${formatHumanDate(d.dateStr)}`}
                                >
                                  <span className="opacity-0 group-hover/cell:opacity-100 absolute inset-0 flex items-center justify-center text-base font-bold text-blue-600 dark:text-blue-400 pointer-events-none">
                                    +
                                  </span>
                                </div>
                              ))}

                              {/* Capsule Bars in this Lane */}
                              {laneItems.map((item) => {
                                const effectiveStartStr = item.start_date < monthStartStr ? monthStartStr : item.start_date;
                                const effectiveEndStr = item.end_date > monthEndStr ? monthEndStr : item.end_date;

                                const startIndex = daysList.findIndex((d) => d.dateStr === effectiveStartStr);
                                const endIndex = daysList.findIndex((d) => d.dateStr === effectiveEndStr);
                                if (startIndex < 0 || endIndex < 0) return null;

                                const spanDays = Math.max(1, endIndex - startIndex + 1);
                                const leftPct = (startIndex / totalVisibleDays) * 100;
                                const widthPct = (spanDays / totalVisibleDays) * 100;
                                const approxBarPx = spanDays * dayColWidth;

                                const clippedLeft = item.start_date < monthStartStr;
                                const clippedRight = item.end_date > monthEndStr;
                                const radiusClass =
                                  clippedLeft && clippedRight
                                    ? 'rounded-md'
                                    : clippedLeft
                                    ? 'rounded-l-md rounded-r-full'
                                    : clippedRight
                                    ? 'rounded-l-full rounded-r-md'
                                    : 'rounded-full';

                                if (item.kind === 'maintenance') {
                                  const m = item.record;
                                  const meta = LEGEND_META.Service;
                                  const IconComp = meta.icon;

                                  return (
                                    <div
                                      key={`maint-${m.id}`}
                                      style={{
                                        left: `calc(${leftPct}% + 3px)`,
                                        width: `calc(${widthPct}% - 6px)`,
                                        top: '10px',
                                        bottom: '10px',
                                      }}
                                      className={`absolute z-10 ${radiusClass} ${meta.barBg} pl-2 pr-4 flex items-center gap-2.5 shadow-sm select-none overflow-hidden`}
                                      title={`In service: ${m.garage_name} · ${m.service_type} (${formatHumanDateRange(m.start_date, item.end_date)})`}
                                    >
                                      <span className="w-7 h-7 rounded-full bg-white flex items-center justify-center shrink-0 shadow-xs">
                                        <IconComp className={`w-3.5 h-3.5 ${meta.iconColor}`} />
                                      </span>
                                      <span className="text-xs font-extrabold whitespace-nowrap shrink-0">
                                        {tr('In service')}
                                      </span>
                                      {approxBarPx >= 180 && (
                                        <div className="flex flex-col text-[11px] leading-tight whitespace-nowrap opacity-95">
                                          <span className="font-semibold">From: {formatDotDate(m.start_date)}</span>
                                          <span className="font-semibold">To: {formatDotDate(item.end_date)}</span>
                                        </div>
                                      )}
                                      {approxBarPx >= 280 && (
                                        <div className="flex flex-col text-[11px] leading-tight truncate opacity-95">
                                          <span className="font-semibold">Garage:</span>
                                          <span className="truncate font-bold">{m.garage_name}</span>
                                        </div>
                                      )}
                                    </div>
                                  );
                                }

                                const bk = item.booking;
                                const visualCat = getBookingVisualCategory(bk);
                                const isCancelled = visualCat === 'Cancelled';
                                const meta = isCancelled ? null : LEGEND_META[visualCat];
                                const IconComp = meta ? meta.icon : X;
                                const barColorClass = meta ? meta.barBg : 'bg-slate-500 text-white opacity-85';
                                const iconTintClass = meta ? meta.iconColor : 'text-slate-600';

                                const dueBalanceRwf = getDueBalanceRwf(bk);
                                const assignedDriver = drivers.find((d) => d.id === bk.driver_id);
                                const driverLabel = assignedDriver ? assignedDriver.name : bk.client_name.split('(')[0].trim();
                                const totalDays = calculateDays(bk.start_date, bk.end_date);

                                return (
                                  <button
                                    key={bk.id}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedBooking(bk);
                                    }}
                                    style={{
                                      left: `calc(${leftPct}% + 3px)`,
                                      width: `calc(${widthPct}% - 6px)`,
                                      top: '10px',
                                      bottom: '10px',
                                    }}
                                    className={`absolute z-10 ${radiusClass} ${barColorClass} pl-2 pr-4 flex items-center gap-3 text-left shadow-sm hover:brightness-105 hover:shadow-md transition-all cursor-pointer select-none overflow-hidden`}
                                    title={`${formatShortBookingId(bk.id)} · ${bk.client_name} · ${formatHumanDateRange(
                                      bk.start_date,
                                      bk.end_date
                                    )} (${totalDays}d) · ${formatMoney(bk.total_rwf)}`}
                                  >
                                    {/* Circular White Icon Badge */}
                                    <span className="w-7 h-7 rounded-full bg-white flex items-center justify-center shrink-0 shadow-xs">
                                      <IconComp className={`w-3.5 h-3.5 ${iconTintClass}`} />
                                    </span>

                                    {/* Booking ID */}
                                    <span className="text-xs font-extrabold whitespace-nowrap shrink-0 tracking-tight">
                                      {formatShortBookingId(bk.id)}
                                    </span>

                                    {/* Compact Guest Name when bar is 2-day narrow */}
                                    {approxBarPx >= 110 && approxBarPx < 175 && (
                                      <span className="text-[11px] font-semibold truncate opacity-95">
                                        {bk.client_name.split(' ')[0]} · {formatCompactMoney(bk.total_rwf, currency)}
                                      </span>
                                    )}

                                    {/* Column 1: From / To */}
                                    {approxBarPx >= 175 && (
                                      <div className="flex flex-col text-[11px] leading-[1.25] whitespace-nowrap shrink-0 font-mono tabular-nums">
                                        <span>
                                          <strong className="font-bold">From:</strong> {formatDotDate(bk.start_date)}
                                        </span>
                                        <span>
                                          <strong className="font-bold">To:</strong> {formatDotDate(bk.end_date)}
                                        </span>
                                      </div>
                                    )}

                                    {/* Column 2: Total price */}
                                    {approxBarPx >= 260 && (
                                      <div className="flex flex-col text-[11px] leading-[1.25] whitespace-nowrap shrink-0">
                                        <span className="opacity-90 font-medium">Total price:</span>
                                        <span className="font-bold font-mono tabular-nums">
                                          {formatMoney(bk.total_rwf)}
                                        </span>
                                      </div>
                                    )}

                                    {/* Column 3: Due balance */}
                                    {approxBarPx >= 350 && (
                                      <div className="flex flex-col text-[11px] leading-[1.25] whitespace-nowrap shrink-0">
                                        <span className="opacity-90 font-medium">Due balance:</span>
                                        <span className="font-bold font-mono tabular-nums">
                                          {formatMoney(dueBalanceRwf)}
                                        </span>
                                      </div>
                                    )}

                                    {/* Column 4: Driver / Guest */}
                                    {approxBarPx >= 435 && (
                                      <div className="flex flex-col text-[11px] leading-[1.25] min-w-0 truncate">
                                        <span className="opacity-90 font-medium">
                                          {assignedDriver ? 'Driver:' : 'Client:'}
                                        </span>
                                        <span className="font-bold truncate">{driverLabel}</span>
                                      </div>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </React.Fragment>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Quiet Footer Strip */}
        <div className="px-5 py-2.5 border-t border-slate-200/80 dark:border-slate-700/75 bg-slate-50/70 dark:bg-[#151e30]/70 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-medium">
            Booked {fleetMetrics.fleetUtilPct}% in {shortMonthName} · {filteredVehicles.length} vehicles shown
          </span>
          <span className="hidden sm:inline">
            Click any empty cell to book · Click any capsule bar for full trip & driver controls
          </span>
        </div>
      </div>

      {/* Trip Details Modal */}
      {selectedBooking && (
        <ModalShell
          isOpen={true}
          onClose={() => {
            setSelectedBooking(null);
            setAssignmentNotice(null);
          }}
          maxWidthClass="max-w-lg"
          title={
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 accent-text">
                #{selectedBooking.id}
              </span>
              <span>{tr('Trip Details')}</span>
            </div>
          }
          subtitle={`${tr('Going to')}: ${selectedBooking.destination}`}
          bodyClassName="p-5 sm:p-6 space-y-4 text-sm"
          footer={
            <div className="flex flex-wrap items-center justify-between gap-2">
              {onSelectBookingForDispatch && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectBookingForDispatch(selectedBooking);
                    setSelectedBooking(null);
                  }}
                  className="px-4 py-2 rounded-lg text-sm font-medium inline-flex items-center gap-1.5 accent-bg hover:opacity-95"
                >
                  <Phone className="w-4 h-4" />
                  <span>{tr('Send Driver SMS')}</span>
                </button>
              )}

              {onUpdateBookingStatus && selectedBooking.status !== 'Completed' && (
                <button
                  type="button"
                  onClick={() => {
                    onUpdateBookingStatus(selectedBooking.id, 'Completed');
                    setSelectedBooking(null);
                  }}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium inline-flex items-center gap-1.5"
                >
                  <CheckCircle className="w-4 h-4" />
                  <span>{tr('Mark Trip Done')}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setSelectedBooking(null);
                  setAssignmentNotice(null);
                }}
                className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-sm font-medium ml-auto hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {tr('Close')}
              </button>
            </div>
          }
        >
          {assignmentNotice && (
            <div
              className={`p-3 rounded-lg text-xs font-medium ${
                assignmentNotice.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300'
              }`}
            >
              {assignmentNotice.message}
            </div>
          )}

          <div className="bg-slate-50/90 dark:bg-slate-800/40 rounded-xl p-4 grid grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-slate-400 dark:text-slate-500 block">{tr('Guest')}</span>
              <span className="text-slate-900 dark:text-white font-semibold mt-0.5 block">
                {selectedBooking.client_name}
              </span>
              <span className="font-mono text-slate-500 dark:text-slate-400">
                {selectedBooking.client_phone}
              </span>
            </div>
            <div>
              <span className="text-slate-400 dark:text-slate-500 block">{tr('Price')}</span>
              <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5 block tabular-nums">
                {formatMoney(selectedBooking.total_rwf)}
              </span>
              <span className="text-slate-500 dark:text-slate-400">
                {selectedBooking.status} · Due {formatMoney(getDueBalanceRwf(selectedBooking))}
              </span>
            </div>
            <div>
              <span className="text-slate-400 dark:text-slate-500 block">{tr('Dates')}</span>
              <span className="text-slate-800 dark:text-slate-200 mt-0.5 block">
                {formatHumanDateRange(selectedBooking.start_date, selectedBooking.end_date, { includeYear: true })} (
                {calculateDays(selectedBooking.start_date, selectedBooking.end_date)} days)
              </span>
            </div>
            <div>
              <span className="text-slate-400 dark:text-slate-500 block">{tr('Airport Flight')}</span>
              <span className="text-slate-800 dark:text-slate-200 mt-0.5 block">
                {selectedBooking.flight_number ? (
                  <span className="font-mono inline-flex items-center gap-1">
                    <Plane className="w-3.5 h-3.5 accent-text" />
                    {selectedBooking.flight_number} ({selectedBooking.flight_status || tr('On Time')})
                  </span>
                ) : (
                  tr('City Pickup')
                )}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
              {tr('Driver for This Trip')}
            </label>
            <select
              value={selectedBooking.driver_id}
              onChange={(e) => handleReassignDriver(selectedBooking.id, e.target.value)}
              className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg px-3 py-2 text-sm outline-none"
            >
              <option value="">-- {tr('No Driver')} ({tr('Self-Drive')}) --</option>
              {drivers.map((drv) => {
                const collision = checkDriverCollision(
                  drv.id,
                  selectedBooking.start_date,
                  selectedBooking.end_date,
                  bookings,
                  selectedBooking.id
                );

                return (
                  <option key={drv.id} value={drv.id} disabled={collision.hasCollision}>
                    {drv.name} ({drv.phone}) · {drv.language}
                    {collision.hasCollision
                      ? ` [${tr('Busy')}: ${collision.conflictingBooking?.client_name || tr('Booked')}]`
                      : ` [${tr('Free')}]`}
                  </option>
                );
              })}
            </select>
          </div>
        </ModalShell>
      )}

      {/* Block Car Modal */}
      {isBlockVehicleModalOpen && (
        <ModalShell
          isOpen={true}
          onClose={() => setIsBlockVehicleModalOpen(false)}
          maxWidthClass="max-w-md"
          icon={<Ban className="w-5 h-5 text-rose-600 dark:text-rose-400" />}
          title={tr('Block a Car')}
          bodyClassName="p-5 sm:p-6 space-y-4 text-sm"
          footer={
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsBlockVehicleModalOpen(false)}
                className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {tr('Cancel')}
              </button>
              <button
                type="button"
                onClick={handleConfirmBlockVehicle}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-sm font-medium inline-flex items-center gap-1.5"
              >
                <Ban className="w-4 h-4" />
                <span>{tr('Block Car Now')}</span>
              </button>
            </div>
          }
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr('Lock a car so nobody can book it while it is in the garage or being checked.')}
          </p>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">{tr('Choose Car')}</label>
            <select
              value={blockSelectedVehicleId}
              onChange={(e) => setBlockSelectedVehicleId(e.target.value)}
              className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg px-3 py-2 text-sm outline-none"
            >
              {activeVehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.model_name} ({v.plate_number}) · {tr(v.status)}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">{tr('Why is it blocked?')}</label>
            <select
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg px-3 py-2 text-sm outline-none"
            >
              <option value="Police Safety Check">{tr('Police Safety Check')}</option>
              <option value="Oil & Filter Service">{tr('Oil & Filter Service')}</option>
              <option value="Brakes & Wheel Repair">{tr('Brakes & Wheel Repair')}</option>
              <option value="New Tires">{tr('New Tires')}</option>
              <option value="Deep Wash & Inside Clean">{tr('Deep Wash & Inside Clean')}</option>
              <option value="Body Paint & Dent Repair">{tr('Body Paint & Dent Repair')}</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">{tr('Garage Name or Note')}</label>
            <input
              type="text"
              placeholder="e.g. Remera Inspection / Toyota Garage"
              value={blockNotes}
              onChange={(e) => setBlockNotes(e.target.value)}
              className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg px-3 py-2 text-sm outline-none"
            />
          </div>
        </ModalShell>
      )}
    </div>
  );
};
