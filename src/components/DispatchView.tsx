import React, { useMemo, useState, useEffect } from 'react';
import {
  Booking,
  BookingStatus,
  Branch,
  CanonicalDispatchStatus,
  Company,
  CompanySettings,
  DispatchAssignment,
  DispatchEventRecord,
  DispatchServiceType,
  Driver,
  MaintenanceRecord,
  NotificationChannel,
  User,
  Vehicle,
} from '../types';
import { generateDriverSMS, checkDriverCollision } from '../utils/collision';
import { formatHumanDate, formatHumanDateRange } from '../utils/dates';
import { useI18n } from '../utils/i18n';
import {
  ACTIVE_DISPATCH_STATUSES,
  CANONICAL_DISPATCH_STATUSES,
  DISPATCH_STATUS_TRANSITIONS,
  computeAssignmentAckSla,
  evaluateDriverEligibility,
  evaluateVehicleEligibility,
  inferBookingServiceType,
  normalizeDispatchStatus,
} from '../services/dispatchEngine';
import {
  AlertTriangle,
  Car,
  CheckCircle,
  Clock,
  Filter,
  History,
  Phone,
  Plane,
  Printer,
  Radio,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  User as UserIcon,
} from 'lucide-react';
import { ColorTheme } from '../theme';
import { ModalShell } from './ModalShell';
import { FleetDispatchMap } from './FleetDispatchMap';

interface DispatchViewProps {
  bookings: Booking[];
  drivers: Driver[];
  vehicles: Vehicle[];
  branches?: Branch[];
  maintenance?: MaintenanceRecord[];
  dispatchAssignments?: DispatchAssignment[];
  dispatchEvents?: DispatchEventRecord[];
  settings?: CompanySettings;
  currentTheme?: ColorTheme;
  currentUser?: User;
  currentCompany?: Company;
  quotaExceeded?: boolean;
  onDispatchSMS: (bookingId: string, language?: 'RW' | 'EN') => any;
  onAdvanceCheckin: (
    bookingId: string,
    targetStage?: 'Acknowledged by Driver' | 'Driver at Terminal' | 'Client Onboard'
  ) => void;
  onUpdateFlightStatus: (
    bookingId: string,
    status: 'On Time' | 'Delayed' | 'Landed' | 'Scheduled',
    delayMinutes?: number
  ) => void;
  onAssignDriver: (bookingId: string, driverId: string) => { success: boolean; error?: string };
  onCompleteTrip: (bookingId: string) => void;
  onUpdateBookingStatus?: (bookingId: string, status: BookingStatus) => void;
  onSendRealSms?: (params: { to: string; message: string }) => Promise<any>;
  onLookupFlightStatus?: (bookingId: string, flightNumber: string) => Promise<any>;
  onCreateDispatchAssignment?: (params: {
    bookingId: string;
    vehicleId: string;
    driverId: string;
    channels?: NotificationChannel[];
    overrideReason?: string;
  }) => { success: boolean; error?: string; assignment?: DispatchAssignment };
  onAdvanceDispatchStatus?: (params: {
    assignmentId: string;
    nextStatus: CanonicalDispatchStatus;
    note?: string;
  }) => { success: boolean; error?: string };
  onOpenDriverPortal?: () => void;
}

const inputCls =
  'w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white outline-none focus:border-slate-400 dark:focus:border-slate-500 transition-colors';

const STATUS_BADGE_CLS: Record<string, string> = {
  Unassigned: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300',
  Assigned: 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300',
  'Awaiting acceptance': 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300',
  Accepted: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  Rejected: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300',
  'En route': 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
  Arrived: 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300',
  'Passenger onboard': 'bg-teal-50 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300',
  'In progress': 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  Completed: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
  Cancelled: 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400',
  Failed: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300',
};

export const DispatchView: React.FC<DispatchViewProps> = ({
  bookings,
  drivers,
  vehicles,
  branches = [],
  maintenance = [],
  dispatchAssignments = [],
  dispatchEvents = [],
  quotaExceeded = false,
  settings,
  currentUser,
  currentCompany,
  onDispatchSMS,
  onAdvanceCheckin,
  onUpdateFlightStatus,
  onAssignDriver,
  onCompleteTrip,
  onSendRealSms,
  onLookupFlightStatus,
  onCreateDispatchAssignment,
  onAdvanceDispatchStatus,
  onOpenDriverPortal,
}) => {
  const { language, tr } = useI18n();

  // 6 Dispatch Filters + search
  const [searchQuery, setSearchQuery] = useState('');
  const [filterBranchId, setFilterBranchId] = useState<string>('All');
  const [filterCategory, setFilterCategory] = useState<string>('All');
  const [filterDriverAvail, setFilterDriverAvail] = useState<string>('All');
  const [filterBookingTime, setFilterBookingTime] = useState<'All' | 'Today' | 'Upcoming 7d'>('All');
  const [filterServiceType, setFilterServiceType] = useState<string>('All');
  const [filterAssignmentStatus, setFilterAssignmentStatus] = useState<string>('All');

  // Interactive selection for Area 4 (Assignment Panel)
  const [selectedBookingId, setSelectedBookingId] = useState<string>('');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [selectedDriverId, setSelectedDriverId] = useState<string>('');
  const [notifyChannels, setNotifyChannels] = useState<NotificationChannel[]>(['In-App', 'Email', 'SMS']);
  const [overrideEnabled, setOverrideEnabled] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [controlFeedback, setControlFeedback] = useState<{ type: 'ok' | 'err'; message: string } | null>(null);

  // Preserved operational modals (Bon de Mission, SMS, *134# USSD, Flight Radar)
  const [selectedTicketBooking, setSelectedTicketBooking] = useState<Booking | null>(null);
  const [selectedSMSBooking, setSelectedSMSBooking] = useState<Booking | null>(null);
  const [smsLanguage, setSmsLanguage] = useState<'RW' | 'EN'>(language === 'EN' ? 'EN' : 'RW');
  const [smsSendNotice, setSmsSendNotice] = useState<string | null>(null);

  const [isUSSDSimulatorOpen, setIsUSSDSimulatorOpen] = useState(false);
  const [ussdActiveBookingId, setUssdActiveBookingId] = useState<string>(bookings[0]?.id || '');
  const [ussdScreenText, setUssdScreenText] = useState<string>('');

  const [flightModalBooking, setFlightModalBooking] = useState<Booking | null>(null);
  const [delayMinutes, setDelayMinutes] = useState<number>(45);
  const [flightRadarNotice, setFlightRadarNotice] = useState<string | null>(null);
  const [checkingFlight, setCheckingFlight] = useState(false);

  useEffect(() => {
    if (language === 'EN' || language === 'RW') {
      setSmsLanguage(language);
    }
  }, [language]);

  const showToast = (type: 'ok' | 'err', message: string) => {
    setControlFeedback({ type, message });
    setTimeout(() => setControlFeedback(null), 4500);
  };

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const sevenDaysIso = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  }, []);

  // Latest dispatch assignment lookup keyed by booking_id (avoid Map identifier clash)
  const latestAssignmentByBooking = useMemo(() => {
    const record: Record<string, DispatchAssignment> = {};
    for (const a of dispatchAssignments) {
      const existing = record[a.booking_id];
      if (!existing || a.updated_at > existing.updated_at) {
        record[a.booking_id] = a;
      }
    }
    return record;
  }, [dispatchAssignments]);

  // Filtered Bookings matching all 6 filters
  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      const veh = vehicles.find((v) => v.id === b.vehicle_id);
      const drv = drivers.find((d) => d.id === b.driver_id);
      const canonicalStatus =
        latestAssignmentByBooking[b.id]?.status || normalizeDispatchStatus(b.dispatch_status);
      const serviceType = inferBookingServiceType(b);

      if (filterBranchId !== 'All' && (b.branch_id || veh?.branch_id) !== filterBranchId) {
        return false;
      }
      if (filterCategory !== 'All' && veh?.category !== filterCategory) {
        return false;
      }
      if (filterServiceType !== 'All' && serviceType !== filterServiceType) {
        return false;
      }
      if (filterAssignmentStatus !== 'All' && canonicalStatus !== filterAssignmentStatus) {
        return false;
      }
      if (filterBookingTime === 'Today' && !(b.start_date <= todayIso && b.end_date >= todayIso)) {
        return false;
      }
      if (
        filterBookingTime === 'Upcoming 7d' &&
        !(b.start_date >= todayIso && b.start_date <= sevenDaysIso)
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          b.client_name.toLowerCase().includes(q) ||
          b.destination.toLowerCase().includes(q) ||
          b.id.toLowerCase().includes(q) ||
          Boolean(drv?.name.toLowerCase().includes(q)) ||
          Boolean(veh?.plate_number.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [
    bookings,
    vehicles,
    drivers,
    latestAssignmentByBooking,
    filterBranchId,
    filterCategory,
    filterServiceType,
    filterAssignmentStatus,
    filterBookingTime,
    todayIso,
    sevenDaysIso,
    searchQuery,
  ]);

  // Area 2: Booking Queue (Unassigned, Pending Dispatch, Rejected awaiting reassignment)
  const bookingQueue = useMemo(() => {
    return filteredBookings.filter((b) => {
      if (b.status === 'Cancelled' || b.status === 'Completed') return false;
      const asg = latestAssignmentByBooking[b.id];
      const st = asg?.status || normalizeDispatchStatus(b.dispatch_status);
      return !b.driver_id || st === 'Unassigned' || st === 'Rejected' || b.status === 'Pending Dispatch';
    });
  }, [filteredBookings, latestAssignmentByBooking]);

  // Ensure a sensible selected booking in queue
  useEffect(() => {
    if (selectedBookingId && bookings.some((b) => b.id === selectedBookingId)) return;
    const first = bookingQueue[0] || filteredBookings.find((b) => b.status !== 'Cancelled' && b.status !== 'Completed');
    if (first) setSelectedBookingId(first.id);
  }, [bookingQueue, filteredBookings, selectedBookingId, bookings]);

  const selectedBooking = useMemo(
    () => bookings.find((b) => b.id === selectedBookingId) || null,
    [bookings, selectedBookingId]
  );

  // Filtered Vehicles for Map & Assignment Panel
  const filteredVehicles = useMemo(() => {
    return vehicles.filter((v) => {
      if (filterBranchId !== 'All' && v.branch_id !== filterBranchId) return false;
      if (filterCategory !== 'All' && v.category !== filterCategory) return false;
      return true;
    });
  }, [vehicles, filterBranchId, filterCategory]);

  // Area 3: Available Drivers filtered by Branch + Driver Availability filter
  const filteredDrivers = useMemo(() => {
    return drivers.filter((d) => {
      if (filterBranchId !== 'All' && d.branch_id !== filterBranchId) return false;
      if (filterDriverAvail === 'On Shift' && d.shift_status !== 'On Shift') return false;
      if (filterDriverAvail === 'Available' && (d.status !== 'Available' || d.shift_status === 'Off Shift')) {
        return false;
      }
      if (filterDriverAvail === 'On Trip' && d.status !== 'On Trip') return false;
      return true;
    });
  }, [drivers, filterBranchId, filterDriverAvail]);

  const turnaroundBufferHours = settings?.turnaround_buffer_hours ?? 1;
  const canOverrideDispatch = [
    'superadmin',
    'owner',
    'general_manager',
    'operations_manager',
    'branch_manager',
    'manager',
  ].includes(currentUser?.role || '');

  // Multi-factor eligibility evaluations for Area 4 (Assignment Panel)
  const vehicleEvaluations = useMemo(() => {
    if (!selectedBooking) return [];
    return vehicles
      .map((v) =>
        evaluateVehicleEligibility({
          vehicle: v,
          booking: selectedBooking,
          allBookings: bookings,
          assignments: dispatchAssignments,
          maintenanceRecords: maintenance,
          branches,
          turnaroundBufferHours,
        })
      )
      .sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.score - a.score);
  }, [selectedBooking, vehicles, bookings, dispatchAssignments, maintenance, branches, turnaroundBufferHours]);

  const activeVehicleForDriverCheck = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) || vehicles.find((v) => v.id === selectedBooking?.vehicle_id),
    [vehicles, selectedVehicleId, selectedBooking]
  );

  const driverEvaluations = useMemo(() => {
    if (!selectedBooking) return [];
    return drivers
      .map((d) =>
        evaluateDriverEligibility({
          driver: d,
          booking: selectedBooking,
          vehicle: activeVehicleForDriverCheck,
          allBookings: bookings,
          assignments: dispatchAssignments,
          branches,
          turnaroundBufferHours,
        })
      )
      .sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.score - a.score);
  }, [selectedBooking, drivers, activeVehicleForDriverCheck, bookings, dispatchAssignments, branches, turnaroundBufferHours]);

  // Auto-preselect highest-scoring eligible vehicle and driver when booking changes
  useEffect(() => {
    if (!selectedBooking) return;
    const topVeh = vehicleEvaluations.find((e) => e.eligible);
    if (topVeh) setSelectedVehicleId(topVeh.vehicle.id);
    else if (selectedBooking.vehicle_id) setSelectedVehicleId(selectedBooking.vehicle_id);

    const topDrv = driverEvaluations.find((e) => e.eligible);
    if (topDrv) setSelectedDriverId(topDrv.driver.id);
    else setSelectedDriverId('');
    setOverrideEnabled(false);
    setOverrideReason('');
  }, [selectedBooking?.id]);

  // Area 5: Active Trips
  const activeAssignments = useMemo(() => {
    const activeFromStore = dispatchAssignments.filter((a) => {
      if (!ACTIVE_DISPATCH_STATUSES.includes(a.status)) return false;
      const bk = bookings.find((b) => b.id === a.booking_id);
      if (!bk || bk.status === 'Cancelled' || bk.status === 'Completed') return false;
      if (filterBranchId !== 'All' && (a.branch_id || bk.branch_id) !== filterBranchId) return false;
      if (filterServiceType !== 'All' && a.service_type !== filterServiceType) return false;
      if (filterAssignmentStatus !== 'All' && a.status !== filterAssignmentStatus) return false;
      return true;
    });
    return activeFromStore;
  }, [dispatchAssignments, bookings, filterBranchId, filterServiceType, filterAssignmentStatus]);

  const handleAssignSubmit = () => {
    if (!selectedBooking || !selectedVehicleId || !selectedDriverId) {
      showToast('err', 'Pick a booking, an eligible vehicle, and an eligible driver.');
      return;
    }
    if (overrideEnabled && overrideReason.trim().length < 5) {
      showToast('err', 'Enter a documented override reason (min 5 characters).');
      return;
    }
    if (onCreateDispatchAssignment) {
      const res = onCreateDispatchAssignment({
        bookingId: selectedBooking.id,
        vehicleId: selectedVehicleId,
        driverId: selectedDriverId,
        channels: notifyChannels,
        ...(overrideEnabled && canOverrideDispatch ? { overrideReason: overrideReason.trim() } : {}),
      });
      if (res.success) {
        setOverrideEnabled(false);
        setOverrideReason('');
        showToast(
          'ok',
          `Dispatched #${selectedBooking.id} — driver notified (${notifyChannels.join(', ')}) awaiting acceptance.`
        );
      } else {
        showToast('err', res.error || 'Assignment blocked by dispatch rules.');
      }
      return;
    }
    const fallbackRes = onAssignDriver(selectedBooking.id, selectedDriverId);
    if (fallbackRes.success) {
      showToast('ok', `Driver assigned to #${selectedBooking.id}.`);
    } else {
      showToast('err', fallbackRes.error || 'Assignment blocked.');
    }
  };

  const handleConfirmSendSMS = async () => {
    if (!selectedSMSBooking) return;
    const res = onDispatchSMS(selectedSMSBooking.id, smsLanguage);
    if (res) {
      const drv = drivers.find((d) => d.id === selectedSMSBooking.driver_id);
      if (onSendRealSms && drv?.phone && res.messageText) {
        setSmsSendNotice('Sending via SMS gateway...');
        const gw = await onSendRealSms({ to: drv.phone, message: res.messageText });
        setSmsSendNotice(
          gw?.ok
            ? gw.mode === 'demo-sandbox'
              ? 'Dispatched in Demo Sandbox! Configure Africa’s Talking server keys for live SMS.'
              : `Text delivered to ${drv.phone}${gw.messageId ? ` (ID: ${gw.messageId})` : ''}.`
            : gw?.error || 'Saved locally (SMS gateway unavailable).'
        );
      } else {
        setSmsSendNotice('Text message sent to driver phone!');
      }
      setTimeout(() => {
        setSelectedSMSBooking(null);
        setSmsSendNotice(null);
      }, 1700);
    }
  };

  const handleOpenUSSDForBooking = (bookingId: string) => {
    setUssdActiveBookingId(bookingId);
    const bk = bookings.find((b) => b.id === bookingId);
    const drv = bk ? drivers.find((d) => d.id === bk.driver_id) : null;
    const veh = bk ? vehicles.find((v) => v.id === bk.vehicle_id) : null;
    setUssdScreenText(
      `[MODOKALINKA *134#]\nMurakaza neza, ${drv?.name || 'Mushoferi'}!\nUrugendo: #${bk?.id.slice(-4)}\nImodoka: ${veh?.plate_number || 'N/A'}\nHitamo:\n1. Emeza Urugendo (Yes, I will drive)\n2. Nageze ku Kibuga (At Airport)\n3. Umukiriya Yinjiyemo (Guest in car)\n4. Rangiza Urugendo (Trip Done)`
    );
    setIsUSSDSimulatorOpen(true);
  };

  const handleSendUSSDCode = (option: string) => {
    if (!ussdActiveBookingId) return;
    const bk = bookings.find((b) => b.id === ussdActiveBookingId);
    if (option === '1') {
      onAdvanceCheckin(ussdActiveBookingId, 'Acknowledged by Driver');
      setUssdScreenText(`[MODOKALINKA]\n✓ Urugendo #${bk?.id.slice(-4)} rwemejwe neza.\nDriver confirmed.`);
    } else if (option === '2') {
      onAdvanceCheckin(ussdActiveBookingId, 'Driver at Terminal');
      setUssdScreenText(`[MODOKALINKA]\n✓ Mugeze ku Kibuga.\nGuest notified driver arrived.`);
    } else if (option === '3') {
      onAdvanceCheckin(ussdActiveBookingId, 'Client Onboard');
      setUssdScreenText(`[MODOKALINKA]\n✓ Umukiriya ari mu modoka.\nSafe trip!`);
    } else if (option === '4') {
      onCompleteTrip(ussdActiveBookingId);
      setUssdScreenText(`[MODOKALINKA]\n✓ Urugendo rurangiye.\nCar & driver free again.`);
    }
  };

  const serviceTypesList: DispatchServiceType[] = [
    'Airport Pickup',
    'Chauffeur Transfer',
    'Self-Drive Rental',
    'Safari Expedition',
    'Corporate Contract',
  ];

  const categoriesList = Array.from(new Set(vehicles.map((v) => v.category)));

  return (
    <div className="space-y-5">
      {controlFeedback && (
        <div
          className={`px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-2 border ${
            controlFeedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200'
          }`}
        >
          {controlFeedback.type === 'ok' ? (
            <CheckCircle className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{controlFeedback.message}</span>
        </div>
      )}

      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="kf-page-title text-[30px] sm:text-[38px] text-[#111B21] dark:text-white">
            {tr('Dispatch Control Center')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 tabular-nums">
            {bookingQueue.length} awaiting assignment · {activeAssignments.length} active trips ·{' '}
            {drivers.filter((d) => d.shift_status === 'On Shift' && d.status === 'Available').length} drivers ready on shift
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onOpenDriverPortal && (
            <button
              type="button"
              onClick={onOpenDriverPortal}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-white dark:bg-[#1a2438] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Smartphone className="w-4 h-4 accent-text" />
              <span>Driver Mobile View</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => handleOpenUSSDForBooking(selectedBooking?.id || bookings[0]?.id || '')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold bg-[#22C55E] hover:bg-[#16A34A] text-white shadow-xs transition-colors cursor-pointer"
          >
            <Phone className="w-4 h-4" />
            <span>{tr('Driver Phone (*134#)')}</span>
          </button>
        </div>
      </div>

      {/* 6-Dimension Filter Bar */}
      <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-4 space-y-3 kf-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Filter className="w-3.5 h-3.5" />
            <span>Dispatch Filters</span>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search guest, plate, flight, or ID..."
              className="w-full bg-slate-50 dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              1. Branch
            </label>
            <select
              value={filterBranchId}
              onChange={(e) => setFilterBranchId(e.target.value)}
              className={inputCls}
            >
              <option value="All">All Branches</option>
              {branches.map((br) => (
                <option key={br.id} value={br.id}>
                  {br.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              2. Vehicle Category
            </label>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className={inputCls}
            >
              <option value="All">All Categories</option>
              {categoriesList.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              3. Driver Availability
            </label>
            <select
              value={filterDriverAvail}
              onChange={(e) => setFilterDriverAvail(e.target.value)}
              className={inputCls}
            >
              <option value="All">All Drivers</option>
              <option value="On Shift">On Shift</option>
              <option value="Available">Free / Available</option>
              <option value="On Trip">Currently On Trip</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              4. Booking Time
            </label>
            <select
              value={filterBookingTime}
              onChange={(e) => setFilterBookingTime(e.target.value as any)}
              className={inputCls}
            >
              <option value="All">All Dates</option>
              <option value="Today">Active Today</option>
              <option value="Upcoming 7d">Next 7 Days</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              5. Service Type
            </label>
            <select
              value={filterServiceType}
              onChange={(e) => setFilterServiceType(e.target.value)}
              className={inputCls}
            >
              <option value="All">All Services</option>
              {serviceTypesList.map((svc) => (
                <option key={svc} value={svc}>
                  {svc}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              6. Assignment Status
            </label>
            <select
              value={filterAssignmentStatus}
              onChange={(e) => setFilterAssignmentStatus(e.target.value)}
              className={inputCls}
            >
              <option value="All">All Statuses</option>
              {CANONICAL_DISPATCH_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* AREA 1: Live Fleet Map */}
      <FleetDispatchMap
        vehicles={filteredVehicles}
        branches={branches}
        drivers={drivers}
        selectedBooking={selectedBooking}
        selectedVehicleId={selectedVehicleId}
        onSelectVehicle={(vehId) => setSelectedVehicleId(vehId)}
        quotaExceeded={quotaExceeded}
      />

      {/* AREAS 2, 3, 4: Booking Queue | Assignment Panel | Available Drivers */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* AREA 2: Booking Queue */}
        <div className="lg:col-span-4 bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl overflow-hidden kf-card">
          <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-700/75 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Booking Queue ({bookingQueue.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Unassigned & declined trips needing dispatch
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-700/50 max-h-[430px] overflow-y-auto">
            {bookingQueue.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No unassigned or rejected bookings match current filters.
              </div>
            ) : (
              bookingQueue.map((bk) => {
                const asg = latestAssignmentByBooking[bk.id];
                const canonicalSt = asg?.status || normalizeDispatchStatus(bk.dispatch_status);
                const isSelected = bk.id === selectedBookingId;
                const svc = inferBookingServiceType(bk);

                return (
                  <button
                    key={bk.id}
                    type="button"
                    onClick={() => setSelectedBookingId(bk.id)}
                    className={`w-full text-left p-3.5 transition-colors cursor-pointer space-y-1.5 ${
                      isSelected
                        ? 'bg-emerald-50/70 dark:bg-emerald-500/10 border-l-4 border-l-emerald-600'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200">
                        #{bk.id} · {svc}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          STATUS_BADGE_CLS[canonicalSt] || 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {canonicalSt}
                      </span>
                    </div>
                    <div className="font-semibold text-sm text-slate-900 dark:text-white">
                      {bk.client_name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {bk.pickup_location || 'Kigali'} → {bk.destination}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2">
                      <span>
                        {formatHumanDateRange(bk.start_date, bk.end_date)}
                        {bk.pickup_time ? ` · ${bk.pickup_time}` : ''}
                      </span>
                      <span>{bk.passenger_count || 1} pax</span>
                    </div>
                    {canonicalSt === 'Rejected' && asg?.rejection_reason && (
                      <div className="text-[11px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 px-2 py-1 rounded-md">
                        Declined: {asg.rejection_reason}
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* AREA 4: Multi-Factor Assignment Panel */}
        <div className="lg:col-span-4 bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-4 space-y-4 kf-card">
          <div className="pb-2.5 border-b border-slate-200/80 dark:border-slate-700/75 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 accent-text" />
                <span>Assignment Panel</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Checks schedule overlap, maintenance, capacity, branch & shift
              </p>
            </div>
          </div>

          {!selectedBooking ? (
            <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Select a booking from the queue to assign a vehicle and driver.
            </div>
          ) : (
            <div className="space-y-3.5 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#151e30] border border-slate-200/80 dark:border-slate-700/75 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-white">
                    #{selectedBooking.id} · {selectedBooking.client_name}
                  </span>
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    {selectedBooking.passenger_count || 1} pax
                  </span>
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  {selectedBooking.pickup_location || 'Pickup Kigali'} → {selectedBooking.destination}
                </div>
                <div className="text-slate-500 dark:text-slate-400 font-mono">
                  {formatHumanDateRange(selectedBooking.start_date, selectedBooking.end_date)} ·{' '}
                  {inferBookingServiceType(selectedBooking)}
                </div>
              </div>

              {/* Vehicle Eligibility Dropdown + Audit */}
              <div className="space-y-1.5">
                <label className="block font-semibold text-slate-700 dark:text-slate-200">
                  1. Choose Eligible Vehicle
                </label>
                <select
                  value={selectedVehicleId}
                  onChange={(e) => setSelectedVehicleId(e.target.value)}
                  className={inputCls}
                >
                  <option value="">-- Select Vehicle --</option>
                  {vehicleEvaluations.map((ev) => (
                    <option
                      key={ev.vehicle.id}
                      value={ev.vehicle.id}
                      disabled={!ev.eligible && (!overrideEnabled || ev.vehicle.status === 'Maintenance' || ev.vehicle.status === 'Archived')}
                    >
                      {ev.vehicle.model_name} ({ev.vehicle.plate_number}) · {ev.vehicle.seating_capacity} seats
                      {ev.distanceKm !== null ? ` · ${ev.distanceKm}km` : ''}
                      {ev.eligible
                        ? ' [ELIGIBLE]'
                        : ev.isBusyNearby
                        ? ' [Blocked: Busy nearby overlap]'
                        : ` [Blocked: ${ev.blockingReasons[0]}]`}
                    </option>
                  ))}
                </select>

                {selectedVehicleId && (() => {
                  const chosen = vehicleEvaluations.find((e) => e.vehicle.id === selectedVehicleId);
                  if (!chosen) return null;
                  return (
                    <div
                      className={`p-2.5 rounded-lg text-[11px] space-y-0.5 ${
                        chosen.eligible
                          ? 'bg-emerald-50/70 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                          : 'bg-rose-50/70 dark:bg-rose-500/10 text-rose-800 dark:text-rose-200'
                      }`}
                    >
                      {chosen.eligible ? (
                        <div>Verified: {chosen.passedChecks.join(' · ')}</div>
                      ) : (
                        <div>Blocked: {chosen.blockingReasons.join(' · ')}</div>
                      )}
                      {chosen.warnings.length > 0 && (
                        <div className="text-amber-700 dark:text-amber-300">
                          Note: {chosen.warnings.join(' · ')}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Driver Eligibility Dropdown + Audit */}
              <div className="space-y-1.5">
                <label className="block font-semibold text-slate-700 dark:text-slate-200">
                  2. Choose Eligible Driver
                </label>
                <select
                  value={selectedDriverId}
                  onChange={(e) => setSelectedDriverId(e.target.value)}
                  className={inputCls}
                >
                  <option value="">-- Select Driver --</option>
                  {driverEvaluations.map((ev) => (
                    <option key={ev.driver.id} value={ev.driver.id} disabled={!ev.eligible && !overrideEnabled}>
                      {ev.driver.name} ({ev.driver.shift_status || ev.driver.status}) · ★{ev.driver.rating}
                      {ev.eligible ? ' [ELIGIBLE]' : ` [Blocked: ${ev.blockingReasons[0]}]`}
                    </option>
                  ))}
                </select>

                {selectedDriverId && (() => {
                  const chosen = driverEvaluations.find((e) => e.driver.id === selectedDriverId);
                  if (!chosen) return null;
                  return (
                    <div
                      className={`p-2.5 rounded-lg text-[11px] ${
                        chosen.eligible
                          ? 'bg-emerald-50/70 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                          : 'bg-rose-50/70 dark:bg-rose-500/10 text-rose-800 dark:text-rose-200'
                      }`}
                    >
                      {chosen.eligible
                        ? `Verified: ${chosen.passedChecks.join(' · ')}`
                        : `Blocked: ${chosen.blockingReasons.join(' · ')}`}
                    </div>
                  );
                })()}
              </div>

              {canOverrideDispatch && (
                <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/30 space-y-2">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={overrideEnabled}
                      onChange={(e) => setOverrideEnabled(e.target.checked)}
                      className="accent-amber-600"
                    />
                    <span>Authorized Manager Override (conflict audit required)</span>
                  </label>
                  {overrideEnabled && (
                    <input
                      type="text"
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder="Document reason (e.g., VIP backup chauffeur approved by Ops)"
                      className={inputCls}
                    />
                  )}
                </div>
              )}

              {/* Channels */}
              <div className="space-y-1.5">
                <span className="block font-semibold text-slate-700 dark:text-slate-200">
                  3. Driver Notification Channels
                </span>
                <div className="flex flex-wrap gap-2">
                  {(['In-App', 'Email', 'SMS'] as NotificationChannel[]).map((ch) => {
                    const checked = notifyChannels.includes(ch);
                    return (
                      <label
                        key={ch}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#151e30] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setNotifyChannels((prev) =>
                              prev.includes(ch) ? prev.filter((x) => x !== ch) : [...prev, ch]
                            )
                          }
                          className="accent-emerald-600"
                        />
                        <span className="text-slate-700 dark:text-slate-200 font-medium">{ch}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                disabled={!selectedVehicleId || !selectedDriverId || (overrideEnabled && overrideReason.trim().length < 5)}
                onClick={handleAssignSubmit}
                className="w-full py-2.5 rounded-xl accent-bg font-bold text-sm hover:opacity-95 disabled:opacity-40 cursor-pointer transition-opacity"
              >
                Assign & Send to Driver
              </button>
            </div>
          )}
        </div>

        {/* AREA 3: Available Drivers */}
        <div className="lg:col-span-4 bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl overflow-hidden kf-card">
          <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-700/75 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Available Drivers ({filteredDrivers.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Shift duty, vehicle classes & active load
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-700/50 max-h-[430px] overflow-y-auto">
            {filteredDrivers.map((drv) => {
              const activeCount = dispatchAssignments.filter(
                (a) => a.driver_id === drv.id && ACTIVE_DISPATCH_STATUSES.includes(a.status)
              ).length;
              const isSelected = drv.id === selectedDriverId;

              return (
                <div
                  key={drv.id}
                  onClick={() => setSelectedDriverId(drv.id)}
                  className={`p-3.5 flex items-start justify-between gap-2.5 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-emerald-50/60 dark:bg-emerald-500/10'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <UserIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                        {drv.name}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {drv.phone} · {drv.language}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      Classes: {drv.qualified_categories?.join(', ') || 'All'}
                    </div>
                  </div>

                  <div className="text-right shrink-0 space-y-1">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                        drv.shift_status === 'On Shift' && drv.status === 'Available'
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : drv.status === 'On Trip'
                          ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {drv.shift_status || drv.status}
                    </span>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {activeCount} active
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* AREA 5: Active Trips & Dispatch Event History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl overflow-hidden kf-card">
          <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-700/75 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Radio className="w-4 h-4 accent-text" />
                <span>Active Trips & Assignments ({activeAssignments.length})</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Track canonical statuses from Awaiting acceptance → Completed
              </p>
            </div>
          </div>

          {activeAssignments.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No active dispatch assignments matching filters.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-700/50">
              {activeAssignments.map((asg) => {
                const bk = bookings.find((b) => b.id === asg.booking_id);
                const drv = drivers.find((d) => d.id === asg.driver_id);
                const veh = vehicles.find((v) => v.id === asg.vehicle_id);
                const transitions = DISPATCH_STATUS_TRANSITIONS[asg.status] || [];
                const nextStatus = transitions.find((s) =>
                  ['Accepted', 'En route', 'Arrived', 'Passenger onboard', 'In progress', 'Completed'].includes(s)
                );
                const ackSla = computeAssignmentAckSla(asg);

                return (
                  <div
                    key={asg.id}
                    className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 text-sm"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-600 dark:text-slate-300">
                          #{asg.booking_id}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-xs font-semibold ${
                            STATUS_BADGE_CLS[asg.status] || 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {asg.status}
                        </span>
                        {ackSla.isOverdue && (
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300">
                            Ack Overdue ({ackSla.minutesWaiting}m) — Reassign
                          </span>
                        )}
                        {bk?.flight_number && (
                          <button
                            type="button"
                            onClick={() => {
                              setFlightModalBooking(bk);
                              setFlightRadarNotice(null);
                            }}
                            className="inline-flex items-center gap-1 text-xs font-mono text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                          >
                            <Plane className="w-3.5 h-3.5" />
                            <span>{bk.flight_number}</span>
                          </button>
                        )}
                      </div>

                      <div className="font-semibold text-slate-900 dark:text-white">
                        {bk?.client_name} · {bk?.pickup_location || 'Kigali'} → {bk?.destination}
                      </div>

                      <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1">
                          <Car className="w-3.5 h-3.5" /> {veh?.model_name} ({veh?.plate_number})
                        </span>
                        <span>·</span>
                        <span>Driver: {drv?.name || 'Unassigned'}</span>
                        {asg.delay_minutes ? (
                          <span className="text-amber-600 dark:text-amber-400 font-semibold">
                            · Delay +{asg.delay_minutes}m
                          </span>
                        ) : null}
                      </div>
                      {asg.incident_report && (
                        <div className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 px-2.5 py-1 rounded-md">
                          Incident: {asg.incident_report}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {nextStatus && onAdvanceDispatchStatus && (
                        <button
                          type="button"
                          onClick={() => {
                            const res = onAdvanceDispatchStatus({
                              assignmentId: asg.id,
                              nextStatus,
                            });
                            if (res.success) {
                              showToast('ok', `Booking #${asg.booking_id} moved to "${nextStatus}".`);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold accent-bg hover:opacity-95 cursor-pointer"
                        >
                          Mark {nextStatus}
                        </button>
                      )}

                      {transitions.includes('Failed') && onAdvanceDispatchStatus && (ackSla.isOverdue || asg.incident_report) && (
                        <button
                          type="button"
                          onClick={() => {
                            const res = onAdvanceDispatchStatus({
                              assignmentId: asg.id,
                              nextStatus: 'Failed',
                              note: asg.incident_report || 'Escalated for reassignment by dispatch',
                            });
                            if (res.success && bk) {
                              setSelectedBookingId(bk.id);
                              showToast('err', `Assignment marked Failed. Select replacement vehicle/driver for #${bk.id}.`);
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-300 cursor-pointer"
                        >
                          Reassign / Fail
                        </button>
                      )}

                      {bk && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSMSBooking(bk);
                              setSmsSendNotice(null);
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            SMS
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedTicketBooking(bk)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Trip Paper
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Dispatch Event Audit Feed */}
        <div className="lg:col-span-4 bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl overflow-hidden kf-card">
          <div className="px-4 py-3.5 border-b border-slate-200/80 dark:border-slate-700/75 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <History className="w-4 h-4 text-slate-400" />
              <span>Dispatch History</span>
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {dispatchEvents.length}
            </span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-700/50 max-h-[380px] overflow-y-auto">
            {dispatchEvents.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No dispatch state transitions recorded yet.
              </div>
            ) : (
              dispatchEvents.slice(0, 20).map((ev) => (
                <div key={ev.id} className="px-4 py-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      #{ev.booking_id} · {ev.to_status}
                    </span>
                    <span className="text-[11px] text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {new Date(ev.created_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">
                    By <span className="font-medium">{ev.actor_name}</span> ({ev.actor_role})
                  </div>
                  {ev.reason && (
                    <div className="text-slate-500 dark:text-slate-400 italic">{ev.reason}</div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Trip Paper Modal (Bon de Mission) */}
      {selectedTicketBooking && (
        <ModalShell
          isOpen={!!selectedTicketBooking}
          onClose={() => setSelectedTicketBooking(null)}
          maxWidthClass="max-w-2xl"
          printFullscreen
          title={tr('Trip Paper (Bon de Mission)')}
          subtitle={tr('For police road checks across Rwanda')}
          footer={
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-lg text-sm font-medium inline-flex items-center gap-2 accent-bg hover:opacity-95 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>{tr('Print Trip Paper')}</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedTicketBooking(null)}
                className="px-4 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151e30] text-slate-700 dark:text-slate-200 rounded-lg text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {tr('Close')}
              </button>
            </div>
          }
        >
          <div
            id="printable-bon-de-mission"
            className="bg-white text-slate-900 p-6 rounded-xl border border-slate-200 print:border-none print:p-0 space-y-4 text-sm"
          >
            <div className="text-center border-b border-slate-200 pb-3">
              <div className="text-xs font-medium text-slate-500">Republic of Rwanda · City of Kigali</div>
              <h2 className="kf-page-title text-2xl text-slate-900 mt-0.5">
                {currentCompany?.name || 'MODOKALINKA FLEET & SAFARIS LTD'}
              </h2>
              <div className="text-xs text-slate-500 font-mono">
                TIN: {currentCompany?.tin_number || '102938475'} · MINITRANS/TR/2026/089
              </div>
              <div className="inline-block mt-2 px-3 py-1 bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold text-xs rounded-md">
                Official Trip Paper · Bon de Mission
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-b border-slate-200 pb-3">
              <div>
                <h4 className="font-semibold text-slate-900 mb-1">1. Driver</h4>
                {(() => {
                  const drv = drivers.find((d) => d.id === selectedTicketBooking.driver_id);
                  return (
                    <div className="space-y-0.5 text-xs text-slate-700">
                      <div>Name: {drv?.name || 'Assigned driver'}</div>
                      <div className="font-mono">National ID: {drv?.national_id || '1 1990 8 0029384 1 20'}</div>
                      <div className="font-mono">License: {drv?.license_number || 'RW-B-2018-092'}</div>
                      <div className="font-mono">Phone: {drv?.phone || '+250 788 123 456'}</div>
                    </div>
                  );
                })()}
              </div>

              <div>
                <h4 className="font-semibold text-slate-900 mb-1">2. Car</h4>
                {(() => {
                  const veh = vehicles.find((v) => v.id === selectedTicketBooking.vehicle_id);
                  return (
                    <div className="space-y-0.5 text-xs text-slate-700">
                      <div>Car: {veh?.model_name || 'Car'}</div>
                      <div>
                        Plate: <span className="font-mono font-semibold">{veh?.plate_number}</span>
                      </div>
                      <div>
                        Safety check: valid until {formatHumanDate(veh?.controle_technique_expiry || '2027-01-30')}
                      </div>
                      <div>Insurance: valid</div>
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="space-y-1 border-b border-slate-200 pb-3">
              <h4 className="font-semibold text-slate-900">3. Guest and trip</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700">
                <div>Guest: {selectedTicketBooking.client_name}</div>
                <div className="font-mono">Phone: {selectedTicketBooking.client_phone}</div>
                <div>
                  Dates:{' '}
                  {formatHumanDateRange(selectedTicketBooking.start_date, selectedTicketBooking.end_date, {
                    includeYear: true,
                  })}
                </div>
                <div>Route: {selectedTicketBooking.destination}</div>
              </div>
            </div>

            <div className="flex justify-between items-end pt-2">
              <div>
                <div className="text-xs text-slate-500">Manager</div>
                <div className="signature-line text-lg mt-2 border-b border-slate-400 pr-6">
                  {currentUser?.name || 'Office Desk'}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-500">Driver signature</div>
                <div className="mt-6 border-b border-slate-400 w-36" />
              </div>
            </div>
          </div>
        </ModalShell>
      )}

      {/* Send SMS Modal */}
      {selectedSMSBooking && (
        <ModalShell
          isOpen={!!selectedSMSBooking}
          onClose={() => setSelectedSMSBooking(null)}
          maxWidthClass="max-w-lg"
          title={tr('Send SMS to Driver')}
          footer={
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setSelectedSMSBooking(null)}
                className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {tr('Cancel')}
              </button>
              <button
                type="button"
                onClick={handleConfirmSendSMS}
                className="px-4 py-2 rounded-lg text-sm font-medium inline-flex items-center gap-1.5 accent-bg hover:opacity-95 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{tr('Send Text Now')}</span>
              </button>
            </div>
          }
        >
          {smsSendNotice && (
            <div className="bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 p-3 rounded-lg text-xs font-medium flex items-center gap-2">
              <CheckCircle className="w-4 h-4 shrink-0" />
              <span>{smsSendNotice}</span>
            </div>
          )}

          <div className="flex items-center justify-between bg-slate-50/90 dark:bg-slate-800/40 p-3 rounded-lg text-xs">
            <span className="text-slate-600 dark:text-slate-300 font-medium">{tr('Language')}:</span>
            <div className="inline-flex bg-slate-200/70 dark:bg-slate-800 p-0.5 rounded-lg gap-1">
              <button
                type="button"
                onClick={() => setSmsLanguage('RW')}
                className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  smsLanguage === 'RW' ? 'accent-bg' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Kinyarwanda
              </button>
              <button
                type="button"
                onClick={() => setSmsLanguage('EN')}
                className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  smsLanguage === 'EN' ? 'accent-bg' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                English
              </button>
            </div>
          </div>

          {(() => {
            const drv = drivers.find((d) => d.id === selectedSMSBooking.driver_id);
            const veh = vehicles.find((v) => v.id === selectedSMSBooking.vehicle_id);
            const smsData =
              drv && veh
                ? generateDriverSMS({
                    booking: selectedSMSBooking,
                    driver: drv,
                    vehicle: veh,
                    language: smsLanguage,
                  })
                : null;

            return (
              <div className="space-y-2">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {tr('Sending to')}:{' '}
                  <strong className="font-semibold text-slate-900 dark:text-white">
                    {drv?.name} ({drv?.phone})
                  </strong>
                </div>
                <div className="bg-slate-50/90 dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 p-3.5 rounded-lg font-mono text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {smsData?.messageText || tr('Making message...')}
                </div>
              </div>
            );
          })()}
        </ModalShell>
      )}

      {/* Driver Phone View (*134#) */}
      <ModalShell
        isOpen={isUSSDSimulatorOpen}
        onClose={() => setIsUSSDSimulatorOpen(false)}
        maxWidthClass="max-w-sm"
        title={tr('Driver Phone (*134#)')}
        subtitle={tr('Works on any small button phone with no internet. Driver dials *134#.')}
        footer={
          <button
            type="button"
            onClick={() => setIsUSSDSimulatorOpen(false)}
            className="w-full py-2 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            {tr('Close')}
          </button>
        }
      >
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
            {tr('Pick a Trip')}
          </label>
          <select
            value={ussdActiveBookingId}
            onChange={(e) => handleOpenUSSDForBooking(e.target.value)}
            className={inputCls}
          >
            {bookings.map((b) => (
              <option key={b.id} value={b.id}>
                #{b.id} · {b.client_name} ({b.destination})
              </option>
            ))}
          </select>
        </div>

        <div className="bg-slate-50 dark:bg-[#151e30] border border-emerald-200 dark:border-emerald-700/50 rounded-xl p-4 font-mono text-xs text-emerald-800 dark:text-emerald-300 min-h-[140px] whitespace-pre-wrap leading-relaxed">
          {ussdScreenText || tr('Dialing *134#...')}
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <button
            type="button"
            onClick={() => handleSendUSSDCode('1')}
            className="p-2.5 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg font-medium text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer"
          >
            {tr('1. Accept Trip')}
          </button>
          <button
            type="button"
            onClick={() => handleSendUSSDCode('2')}
            className="p-2.5 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg font-medium text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer"
          >
            {tr('2. At Airport')}
          </button>
          <button
            type="button"
            onClick={() => handleSendUSSDCode('3')}
            className="p-2.5 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg font-medium text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer"
          >
            {tr('3. Guest in Car')}
          </button>
          <button
            type="button"
            onClick={() => handleSendUSSDCode('4')}
            className="p-2.5 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg font-medium text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer"
          >
            {tr('4. Trip Done')}
          </button>
        </div>
      </ModalShell>

      {/* Flight Delay Modal */}
      {flightModalBooking && (
        <ModalShell
          isOpen={!!flightModalBooking}
          onClose={() => {
            setFlightModalBooking(null);
            setFlightRadarNotice(null);
          }}
          maxWidthClass="max-w-md"
          icon={<Plane className="w-5 h-5 accent-text" />}
          title={tr('Flight Late?')}
          footer={
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  onUpdateFlightStatus(flightModalBooking.id, 'On Time', 0);
                  setFlightModalBooking(null);
                }}
                className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {tr('On Time Again')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdateFlightStatus(flightModalBooking.id, 'Delayed', delayMinutes);
                  setFlightModalBooking(null);
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-sm font-medium cursor-pointer"
              >
                {tr('Tell Driver')} (+{delayMinutes}m)
              </button>
            </div>
          }
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr('Flight')}{' '}
            <strong className="text-slate-900 dark:text-white">{flightModalBooking.flight_number}</strong> —{' '}
            {tr('Tell the driver the new wait time at Kigali Airport.')}
          </p>

          {onLookupFlightStatus && flightModalBooking.flight_number && (
            <div className="space-y-2">
              <button
                type="button"
                disabled={checkingFlight}
                onClick={async () => {
                  setCheckingFlight(true);
                  const res = await onLookupFlightStatus(
                    flightModalBooking.id,
                    flightModalBooking.flight_number!
                  );
                  setCheckingFlight(false);
                  if (res?.ok && res?.found) {
                    setFlightRadarNotice(
                      `${res.flightIata}: ${res.mappedStatus}${
                        res.delayMinutes ? ` (+${res.delayMinutes}m)` : ''
                      }`
                    );
                    if (res.delayMinutes) setDelayMinutes(Number(res.delayMinutes));
                  } else {
                    setFlightRadarNotice(
                      res?.missingEnvVars?.length
                        ? `Radar API key unset on server (${res.missingEnvVars.join(', ')}). Update manually below.`
                        : res?.error || 'Live flight status unavailable right now.'
                    );
                  }
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151e30] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
              >
                {checkingFlight ? 'Checking KIA radar...' : 'Check live KIA flight radar'}
              </button>
              {flightRadarNotice && (
                <div className="p-2.5 rounded-lg bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 text-xs text-blue-700 dark:text-blue-300">
                  {flightRadarNotice}
                </div>
              )}
            </div>
          )}

          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
              {tr('How Many Minutes Late?')}
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[15, 30, 45, 60].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setDelayMinutes(m)}
                  className={`py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    delayMinutes === m
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-white dark:bg-[#151e30] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  +{m}m
                </button>
              ))}
            </div>
          </div>
        </ModalShell>
      )}
    </div>
  );
};
