import React, { useState, useMemo, useEffect } from 'react';
import { Booking, Driver, Vehicle, BookingStatus, PaymentStatus, Company } from '../types';
import {
  Send,
  Plane,
  Search,
  X,
  Printer,
  Plus,
  CalendarCheck,
  Car,
  DollarSign,
  Clock,
  CalendarClock,
  ShieldAlert,
  ShieldCheck,
  WifiOff,
  RefreshCw,
  Trash2,
  Share2,
} from 'lucide-react';
import { ColorTheme } from '../theme';
import { useI18n } from '../utils/i18n';
import { formatHumanDate, formatHumanDateRange } from '../utils/dates';
import { checkBookingCollision, checkDriverCollision, calculateDays } from '../utils/collision';
import { isSelfDriveBookingMode } from '../utils/selfDriveVerification';
import { ModalShell } from './ModalShell';
import { SelfDriveVerificationBadge, LicenseReviewModal } from './LicenseReviewModal';
import { TripPassShareModal } from './TripPassShareModal';
import type { QueuedBookingEntry, FlushQueueSummary } from '../services/offlineBookingQueue';

interface BookingsViewProps {
  bookings: Booking[];
  vehicles: Vehicle[];
  drivers: Driver[];
  currentCompany?: Company;
  currentTheme?: ColorTheme;
  onOpenNewBooking: () => void;
  onSelectBookingForDispatch: (bookingId: string) => void;
  onAcknowledgeCheckin: (bookingId: string) => void;
  onUpdateBookingStatus: (id: string, status: BookingStatus) => void;
  onUpdateFlightStatus: (
    bookingId: string,
    flightStatus: 'On Time' | 'Delayed' | 'Landed' | 'Scheduled'
  ) => void;
  onUpdateBooking?: (id: string, updates: Partial<Booking>) => void;
  onDeleteBooking?: (id: string) => void;
  onRescheduleBooking?: (
    bookingId: string,
    nextVehicleId: string,
    nextStartDate: string,
    nextEndDate: string,
    reason?: string,
    overrideTotalRwf?: number,
    nextPickupTime?: string
  ) => Promise<{ success: boolean; error?: string }> | { success: boolean; error?: string };
  onAssignDriver?: (bookingId: string, driverId: string) => { success: boolean; error?: string };
  onLookupFlightStatus?: (bookingId: string, flightNumber: string) => Promise<any>;
  onOpenDispatchCenter?: () => void;
  initialSearchHint?: { query: string; nonce: number } | null;
  queuedBookings?: QueuedBookingEntry[];
  isSyncingQueue?: boolean;
  onSyncQueue?: () => Promise<FlushQueueSummary | void>;
  onDiscardQueuedBooking?: (queueId: string) => Promise<void> | void;
}

export const BookingsView: React.FC<BookingsViewProps> = ({
  bookings,
  vehicles,
  drivers,
  currentCompany,
  onOpenNewBooking,
  onSelectBookingForDispatch,
  onAcknowledgeCheckin,
  onUpdateBookingStatus,
  onUpdateFlightStatus,
  onUpdateBooking,
  onDeleteBooking: _onDeleteBooking,
  onRescheduleBooking,
  onLookupFlightStatus,
  onOpenDispatchCenter,
  initialSearchHint,
  queuedBookings = [],
  isSyncingQueue = false,
  onSyncQueue,
  onDiscardQueuedBooking,
}) => {
  const { formatMoney, tr } = useI18n();
  const [filterStatus, setFilterStatus] = useState<string>('All');
  const [filterPayment, setFilterPayment] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (initialSearchHint?.nonce) {
      setFilterStatus('All');
      setFilterPayment('All');
      setSearchQuery(initialSearchHint.query);
    }
  }, [initialSearchHint]);
  const [selectedBookingDetails, setSelectedBookingDetails] = useState<Booking | null>(null);
  const [licenseReviewBookingId, setLicenseReviewBookingId] = useState<string | null>(null);
  const [sharePassTarget, setSharePassTarget] = useState<Booking | null>(null);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancellationReason, setCancellationReason] = useState('');
  const [flightLookupNotice, setFlightLookupNotice] = useState<string | null>(null);
  const [flightLookupLoading, setFlightLookupLoading] = useState(false);

  // Reschedule Modal state
  const [reschedulingBooking, setReschedulingBooking] = useState<Booking | null>(null);
  const [rescheduleVehicleId, setRescheduleVehicleId] = useState('');
  const [rescheduleStartDate, setRescheduleStartDate] = useState('');
  const [rescheduleEndDate, setRescheduleEndDate] = useState('');
  const [reschedulePickupTime, setReschedulePickupTime] = useState('09:00');
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);
  const [isRescheduling, setIsRescheduling] = useState(false);

  const openRescheduleModal = (b: Booking) => {
    setReschedulingBooking(b);
    setRescheduleVehicleId(b.vehicle_id);
    setRescheduleStartDate(b.start_date);
    setRescheduleEndDate(b.end_date);
    setReschedulePickupTime(b.pickup_time || '09:00');
    setRescheduleReason('');
    setRescheduleError(null);
  };

  const handleConfirmCancelBooking = (b: Booking) => {
    const trimmedReason = cancellationReason.trim();
    if (onUpdateBooking) {
      onUpdateBooking(b.id, {
        status: 'Cancelled',
        ...(trimmedReason ? { cancellation_reason: trimmedReason } : {}),
      });
    }
    onUpdateBookingStatus(b.id, 'Cancelled');
    setSelectedBookingDetails(null);
    setConfirmCancelId(null);
    setCancellationReason('');
  };

  const activeVehiclesForReschedule = useMemo(
    () => vehicles.filter((v) => v.status !== 'Archived' && !v.is_archived),
    [vehicles]
  );

  const rescheduleCollision = useMemo(() => {
    if (!reschedulingBooking) return { hasCollision: false, conflictReason: undefined };
    const schedOpts = {
      pickupTime: reschedulePickupTime,
      serviceType: reschedulingBooking.service_type,
      destination: reschedulingBooking.destination,
      turnaroundBufferHours: 1,
    };
    const vehConflict = checkBookingCollision(
      rescheduleVehicleId,
      rescheduleStartDate,
      rescheduleEndDate,
      bookings,
      reschedulingBooking.id,
      undefined,
      schedOpts
    );
    if (vehConflict.hasCollision) return vehConflict;
    if (reschedulingBooking.driver_id && reschedulingBooking.driver_id !== 'unassigned') {
      const drvConflict = checkDriverCollision(
        reschedulingBooking.driver_id,
        rescheduleStartDate,
        rescheduleEndDate,
        bookings,
        reschedulingBooking.id,
        schedOpts
      );
      if (drvConflict.hasCollision) {
        return {
          hasCollision: true,
          conflictReason: `Assigned driver has a conflict (${drvConflict.conflictingBooking?.client_name || 'existing trip'}) on those dates.`,
        };
      }
    }
    return { hasCollision: false, conflictReason: undefined };
  }, [reschedulingBooking, rescheduleVehicleId, rescheduleStartDate, rescheduleEndDate, reschedulePickupTime, bookings]);

  const rescheduleVehicle = vehicles.find((v) => v.id === rescheduleVehicleId);
  const rescheduleDays =
    rescheduleStartDate && rescheduleEndDate
      ? Math.max(1, calculateDays(rescheduleStartDate, rescheduleEndDate))
      : 1;
  const rescheduleTotalRwf = rescheduleVehicle
    ? rescheduleDays * rescheduleVehicle.daily_rate_rwf
    : reschedulingBooking?.total_rwf || 0;
  const reschedulePriceDeltaRwf = reschedulingBooking
    ? rescheduleTotalRwf - (reschedulingBooking.total_rwf || 0)
    : 0;

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reschedulingBooking || !onRescheduleBooking || isRescheduling) return;
    setRescheduleError(null);
    if (!rescheduleStartDate || !rescheduleEndDate || rescheduleStartDate > rescheduleEndDate) {
      setRescheduleError('Return date must be on or after pickup date.');
      return;
    }
    if (rescheduleCollision.hasCollision) {
      setRescheduleError(rescheduleCollision.conflictReason || 'Selected schedule conflicts with another booking.');
      return;
    }
    setIsRescheduling(true);
    try {
      const result = await onRescheduleBooking(
        reschedulingBooking.id,
        rescheduleVehicleId,
        rescheduleStartDate,
        rescheduleEndDate,
        rescheduleReason.trim() || undefined,
        rescheduleTotalRwf,
        reschedulePickupTime || undefined
      );
      if (result.success) {
        if (selectedBookingDetails?.id === reschedulingBooking.id) {
          setSelectedBookingDetails((prev) =>
            prev
              ? {
                  ...prev,
                  vehicle_id: rescheduleVehicleId,
                  start_date: rescheduleStartDate,
                  end_date: rescheduleEndDate,
                  pickup_time: reschedulePickupTime || prev.pickup_time,
                  total_rwf: rescheduleTotalRwf,
                }
              : null
          );
        }
        setReschedulingBooking(null);
      } else {
        setRescheduleError(result.error || 'Could not reschedule booking.');
      }
    } catch (err) {
      setRescheduleError(err instanceof Error ? err.message : 'Could not reschedule booking.');
    } finally {
      setIsRescheduling(false);
    }
  };

  const metrics = useMemo(() => {
    const total = bookings.length;
    const confirmed = bookings.filter((b) => b.status === 'Confirmed').length;
    const inProgress = bookings.filter((b) => b.status === 'In Progress').length;
    const completed = bookings.filter((b) => b.status === 'Completed').length;
    const totalRevenueRwf = bookings
      .filter((b) => b.status !== 'Cancelled')
      .reduce((sum, b) => sum + b.total_rwf, 0);
    const pendingBalanceRwf = bookings
      .filter((b) => b.status !== 'Cancelled' && b.payment_status === 'Pending Payment')
      .reduce((sum, b) => sum + b.total_rwf, 0);

    return { total, confirmed, inProgress, completed, totalRevenueRwf, pendingBalanceRwf };
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (filterStatus !== 'All' && b.status !== filterStatus) return false;
      if (filterPayment !== 'All' && b.payment_status !== filterPayment) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchClient = b.client_name.toLowerCase().includes(q);
        const matchId = b.id.toLowerCase().includes(q);
        const matchDest = b.destination.toLowerCase().includes(q);
        const matchFlight = b.flight_number?.toLowerCase().includes(q);
        const vehicle = vehicles.find((v) => v.id === b.vehicle_id);
        const matchPlate = vehicle?.plate_number.toLowerCase().includes(q);
        const driver = drivers.find((d) => d.id === b.driver_id);
        const matchDriver = driver?.name.toLowerCase().includes(q);
        if (!matchClient && !matchId && !matchDest && !matchFlight && !matchPlate && !matchDriver) {
          return false;
        }
      }
      return true;
    });
  }, [bookings, vehicles, drivers, filterStatus, filterPayment, searchQuery]);

  const handleUpdatePaymentStatus = (bookingId: string, payment_status: PaymentStatus) => {
    if (onUpdateBooking) {
      onUpdateBooking(bookingId, { payment_status });
      if (selectedBookingDetails?.id === bookingId) {
        setSelectedBookingDetails({ ...selectedBookingDetails, payment_status });
      }
    }
  };

  const statusTabs: { value: string; label: string }[] = [
    { value: 'All', label: `${tr('All')} (${bookings.length})` },
    { value: 'Pending Dispatch', label: `${tr('Pending')} (${bookings.filter((b) => b.status === 'Pending Dispatch').length})` },
    { value: 'Confirmed', label: `${tr('Booked')} (${bookings.filter((b) => b.status === 'Confirmed').length})` },
    { value: 'In Progress', label: `${tr('On trip')} (${bookings.filter((b) => b.status === 'In Progress').length})` },
    { value: 'Completed', label: `${tr('Done')} (${bookings.filter((b) => b.status === 'Completed').length})` },
    { value: 'Cancelled', label: `${tr('Cancelled')} (${bookings.filter((b) => b.status === 'Cancelled').length})` },
  ];

  const getStatusDotClass = (status: BookingStatus) => {
    if (status === 'In Progress') return 'bg-amber-500';
    if (status === 'Completed') return 'bg-emerald-500';
    if (status === 'Cancelled') return 'bg-rose-500';
    return 'bg-blue-500';
  };

  const getStatusTextClass = (status: BookingStatus) => {
    if (status === 'In Progress') return 'text-amber-700 dark:text-amber-400';
    if (status === 'Completed') return 'text-emerald-700 dark:text-emerald-400';
    if (status === 'Cancelled') return 'text-rose-700 dark:text-rose-400';
    return 'text-blue-700 dark:text-blue-400';
  };

  return (
    <div className="space-y-6">
      {/* Page Title Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="kf-page-title text-[32px] sm:text-[40px] text-[#111B21] dark:text-white">
            {tr('Bookings')}
          </h1>
          <p className="text-[15px] text-slate-600 dark:text-slate-400 mt-1">
            {tr('All customer trips, dates, prices, and payments in one simple list.')}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenNewBooking}
          className="bg-[#22C55E] hover:bg-[#16A34A] text-white inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-bold transition-colors shrink-0 shadow-sm whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>{tr('New Booking')}</span>
        </button>
      </div>

      {/* Offline Background Sync Queue Banner */}
      {queuedBookings.length > 0 && (
        <div className="rounded-2xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-600/40 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-amber-900 dark:text-amber-100">
              <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                {queuedBookings.length}{' '}
                {queuedBookings.length === 1 ? 'booking queued' : 'bookings queued'} in offline IndexedDB storage
              </span>
              {queuedBookings.some((q) => q.status === 'conflict') && (
                <span className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-semibold">
                  {queuedBookings.filter((q) => q.status === 'conflict').length} conflict
                </span>
              )}
            </div>
            {onSyncQueue && (
              <button
                type="button"
                disabled={isSyncingQueue || (typeof navigator !== 'undefined' && navigator.onLine === false)}
                onClick={() => void onSyncQueue()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingQueue ? 'animate-spin' : ''}`} />
                <span>{isSyncingQueue ? 'Syncing...' : 'Sync Now'}</span>
              </button>
            )}
          </div>
          {queuedBookings.some((q) => q.status === 'conflict' || q.status === 'failed') && (
            <div className="space-y-1.5 pt-1">
              {queuedBookings
                .filter((q) => q.status === 'conflict' || q.status === 'failed')
                .map((q) => (
                  <div
                    key={q.queueId}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs bg-white/90 dark:bg-[#151e30] border border-rose-200 dark:border-rose-500/30 rounded-lg px-3 py-2"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {q.bookingData.client_name}
                      </span>{' '}
                      <span className="text-slate-500 dark:text-slate-400">
                        ({q.bookingData.start_date} – {q.bookingData.end_date})
                      </span>
                      {q.lastError && (
                        <span className="text-rose-700 dark:text-rose-300 ml-2">
                          · {q.lastError}
                        </span>
                      )}
                    </div>
                    {onDiscardQueuedBooking && (
                      <button
                        type="button"
                        onClick={() => void onDiscardQueuedBooking(q.queueId)}
                        className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 hover:underline font-medium shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Discard</span>
                      </button>
                    )}
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* 4-Card KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#1a2438] border border-[#E9EDEF] dark:border-slate-700/75 rounded-2xl p-5 kf-card">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{tr('All bookings')}</span>
            <span className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <CalendarCheck className="w-4 h-4" />
            </span>
          </div>
          <div className="kf-kpi-number text-[30px] sm:text-[36px] text-[#111B21] dark:text-white mt-2.5">
            {metrics.total}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            {metrics.confirmed} booked · {metrics.completed} done
          </p>
        </div>

        <div className="bg-white dark:bg-[#1a2438] border border-[#E9EDEF] dark:border-slate-700/75 rounded-2xl p-5 kf-card">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{tr('On trip')}</span>
            <span className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Car className="w-4 h-4" />
            </span>
          </div>
          <div className="kf-kpi-number text-[30px] sm:text-[36px] text-amber-600 dark:text-amber-400 mt-2.5">
            {metrics.inProgress}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Active trips out on the road
          </p>
        </div>

        <div className="bg-white dark:bg-[#1a2438] border border-[#E9EDEF] dark:border-slate-700/75 rounded-2xl p-5 kf-card">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{tr('Total money')}</span>
            <span className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <DollarSign className="w-4 h-4" />
            </span>
          </div>
          <div className="kf-kpi-number text-[26px] sm:text-[32px] text-[#059669] dark:text-emerald-400 mt-2.5">
            {formatMoney(metrics.totalRevenueRwf)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Active & completed bookings
          </p>
        </div>

        <div className="bg-white dark:bg-[#1a2438] border border-[#E9EDEF] dark:border-slate-700/75 rounded-2xl p-5 kf-card">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{tr('Still unpaid')}</span>
            <span className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="kf-kpi-number text-[26px] sm:text-[32px] text-rose-600 dark:text-rose-400 mt-2.5">
            {formatMoney(metrics.pendingBalanceRwf)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Pending customer payment
          </p>
        </div>
      </div>

      {/* Bookings Table Card */}
      <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl overflow-hidden kf-card">
        {/* Segmented Filter Tabs & Search */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-700/75">
          <div className="inline-flex items-center bg-slate-100 dark:bg-[#151e30] p-1 rounded-xl overflow-x-auto">
            {statusTabs.map((tab) => {
              const active = filterStatus === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setFilterStatus(tab.value)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={tr('Search customer, plate, flight or place')}
                className="bg-slate-50/70 dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-sm rounded-xl pl-9 pr-8 py-1.5 w-64 outline-none focus:bg-white dark:focus:bg-[#151e30] focus:border-slate-400 dark:focus:border-slate-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              value={filterPayment}
              onChange={(e) => setFilterPayment(e.target.value)}
              className="bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-medium rounded-lg px-3 py-2 outline-none cursor-pointer"
            >
              <option value="All">{tr('All payments')}</option>
              <option value="Fully Paid">{tr('Fully paid')}</option>
              <option value="Deposit Paid (MoMo)">{tr('Deposit paid')}</option>
              <option value="Pending Payment">{tr('Unpaid')}</option>
            </select>
          </div>
        </div>

        {/* Clean Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm min-w-[920px]">
            <thead>
              <tr className="bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-200/80 dark:border-slate-700/75 text-left text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">{tr('Customer')}</th>
                <th className="py-3 px-4">{tr('Car & driver')}</th>
                <th className="py-3 px-4">{tr('Trip & flight')}</th>
                <th className="py-3 px-4 text-right">{tr('Total')}</th>
                <th className="py-3 px-4">{tr('Status')}</th>
                <th className="py-3 px-4 text-right">{tr('Action')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredBookings.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 px-4 text-center text-slate-500 dark:text-slate-400">
                    {tr('No bookings match your search.')}
                  </td>
                </tr>
              ) : (
                filteredBookings.map((b) => {
                  const vehicle = vehicles.find((v) => v.id === b.vehicle_id);
                  const driver = drivers.find((d) => d.id === b.driver_id);
                  const queuedEntry = queuedBookings.find((q) => q.bookingId === b.id);

                  return (
                    <tr
                      key={b.id}
                      onClick={() => {
                        setSelectedBookingDetails(b);
                        setConfirmCancelId(null);
                      }}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 align-top cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-4" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setSelectedBookingDetails(b)}
                            className="font-mono text-xs font-semibold accent-text hover:underline"
                          >
                            #{b.id}
                          </button>
                          {queuedEntry && (
                            <span
                              title={queuedEntry.lastError || 'Saved offline in IndexedDB queue'}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                queuedEntry.status === 'conflict'
                                  ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                  : queuedEntry.status === 'syncing'
                                  ? 'bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300'
                                  : 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              {queuedEntry.status === 'conflict'
                                ? 'Sync Conflict'
                                : queuedEntry.status === 'syncing'
                                ? 'Syncing...'
                                : 'Queued Offline'}
                            </span>
                          )}
                        </div>
                        <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                          {b.client_name}
                        </div>
                        <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {b.client_phone}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {vehicle?.model_name || 'No car'}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                          {vehicle?.plate_number && (
                            <span className="font-mono text-xs bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-slate-700 dark:text-slate-300">
                              {vehicle.plate_number}
                            </span>
                          )}
                          {isSelfDriveBookingMode({
                            rentalMode: b.rental_mode,
                            serviceType: b.service_type,
                          }) ? (
                            <SelfDriveVerificationBadge
                              booking={b}
                              compact
                              onClick={(e) => {
                                e.stopPropagation();
                                setLicenseReviewBookingId(b.id);
                              }}
                            />
                          ) : driver ? (
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              {driver.name}
                            </span>
                          ) : (
                            <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 inline-flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 inline-block" />
                              <span>{tr('No driver')}</span>
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4" onClick={(e) => e.stopPropagation()}>
                        <div className="text-slate-900 dark:text-white font-medium">
                          {b.destination}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-2 flex-wrap">
                          <span>{formatHumanDateRange(b.start_date, b.end_date)}</span>
                          {b.flight_number && (
                            <span className="inline-flex items-center gap-1.5">
                              <Plane className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                                {b.flight_number}
                              </span>
                              <select
                                value={b.flight_status || 'Scheduled'}
                                onChange={(e) =>
                                  onUpdateFlightStatus(
                                    b.id,
                                    e.target.value as 'On Time' | 'Delayed' | 'Landed' | 'Scheduled'
                                  )
                                }
                                className="bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs rounded-md px-1.5 py-0.5 outline-none cursor-pointer"
                              >
                                <option value="Scheduled">Scheduled</option>
                                <option value="On Time">On time</option>
                                <option value="Delayed">Late</option>
                                <option value="Landed">Landed</option>
                              </select>
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                          {formatMoney(b.total_rwf)}
                        </div>
                        <div className="mt-1">
                          <select
                            value={b.payment_status}
                            onChange={(e) =>
                              handleUpdatePaymentStatus(b.id, e.target.value as PaymentStatus)
                            }
                            className="bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs rounded-md px-2 py-0.5 outline-none cursor-pointer"
                          >
                            <option value="Fully Paid">Fully paid</option>
                            <option value="Deposit Paid (MoMo)">Deposit paid</option>
                            <option value="Pending Payment">Unpaid</option>
                          </select>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${getStatusDotClass(b.status)}`} />
                          <select
                            value={b.status}
                            onChange={(e) =>
                              onUpdateBookingStatus(b.id, e.target.value as BookingStatus)
                            }
                            className={`bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-xs font-medium rounded-lg px-2.5 py-1.5 outline-none cursor-pointer ${getStatusTextClass(b.status)}`}
                          >
                            <option value="Pending Dispatch">Pending</option>
                            <option value="Confirmed">Booked</option>
                            <option value="In Progress">On trip</option>
                            <option value="Completed">Done</option>
                            <option value="Cancelled">Cancelled</option>
                          </select>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBookingDetails(b);
                              setConfirmCancelId(null);
                            }}
                            className="accent-text text-xs font-medium hover:underline"
                          >
                            {tr('Details')}
                          </button>

                          {b.status === 'Pending Dispatch' && (
                            <button
                              type="button"
                              onClick={() => onUpdateBookingStatus(b.id, 'Confirmed')}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                            >
                              {tr('Confirm')}
                            </button>
                          )}

                          {onRescheduleBooking &&
                            b.status !== 'Cancelled' &&
                            b.status !== 'Completed' && (
                              <button
                                type="button"
                                onClick={() => openRescheduleModal(b)}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151e30] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1"
                              >
                                <CalendarClock className="w-3.5 h-3.5" />
                                <span>{tr('Reschedule')}</span>
                              </button>
                            )}

                          {b.status !== 'Cancelled' &&
                            b.status !== 'Completed' &&
                            (!b.driver_id ||
                              b.driver_id === 'unassigned' ||
                              b.dispatch_status === 'Unassigned' ||
                              b.dispatch_status === 'Not Sent') && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenDispatchCenter
                                    ? onOpenDispatchCenter()
                                    : onSelectBookingForDispatch(b.id)
                                }
                                className="accent-bg inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium hover:opacity-95"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>{tr('Dispatch')}</span>
                              </button>
                            )}

                          {b.dispatch_status === 'Dispatched (SMS)' && (
                            <button
                              type="button"
                              onClick={() => onAcknowledgeCheckin(b.id)}
                              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151e30] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              {tr('Mark ready')}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Booking Details Modal */}
      {selectedBookingDetails && (
        <ModalShell
          isOpen={!!selectedBookingDetails}
          onClose={() => {
            setSelectedBookingDetails(null);
            setIsReceiptOpen(false);
            setConfirmCancelId(null);
            setFlightLookupNotice(null);
          }}
          maxWidthClass="max-w-2xl"
          title={selectedBookingDetails.client_name}
          subtitle={
            <div className="space-y-1">
              <div className="flex items-center gap-2.5 text-xs">
                <span className="font-mono font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 accent-text">
                  #{selectedBookingDetails.id}
                </span>
                <span className={`inline-flex items-center gap-1.5 font-medium ${getStatusTextClass(selectedBookingDetails.status)}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${getStatusDotClass(selectedBookingDetails.status)}`} />
                  <span>{selectedBookingDetails.status}</span>
                </span>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                <span className="font-mono">{selectedBookingDetails.client_phone}</span>
                <span>·</span>
                <span>{selectedBookingDetails.client_email}</span>
              </div>
            </div>
          }
          headerActions={
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSharePassTarget(selectedBookingDetails)}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 cursor-pointer"
                title={tr('Share digital trip pass')}
              >
                <Share2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{tr('Share Pass')}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsReceiptOpen(!isReceiptOpen)}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                title="Show receipt"
              >
                <Printer className="w-4 h-4" />
              </button>
            </div>
          }
          bodyClassName="p-5 sm:p-6 space-y-5 text-sm"
          footer={
            <div className="flex flex-wrap items-center justify-between gap-3">
              {selectedBookingDetails.status !== 'Cancelled' &&
              selectedBookingDetails.status !== 'Completed' ? (
                confirmCancelId === selectedBookingDetails.id ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={cancellationReason}
                      onChange={(e) => setCancellationReason(e.target.value)}
                      placeholder={
                        selectedBookingDetails.status === 'Pending Dispatch'
                          ? 'Rejection reason (optional)'
                          : 'Cancellation reason (optional)'
                      }
                      className="bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100 outline-none w-52"
                    />
                    <button
                      type="button"
                      onClick={() => handleConfirmCancelBooking(selectedBookingDetails)}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium cursor-pointer"
                    >
                      {selectedBookingDetails.status === 'Pending Dispatch'
                        ? 'Confirm Reject'
                        : 'Confirm Cancel'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmCancelId(null);
                        setCancellationReason('');
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Keep
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmCancelId(selectedBookingDetails.id);
                      setCancellationReason('');
                    }}
                    className="text-sm font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    {selectedBookingDetails.status === 'Pending Dispatch'
                      ? 'Reject request'
                      : 'Cancel booking'}
                  </button>
                )
              ) : (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedBookingDetails.cancellation_reason
                    ? `Cancelled: ${selectedBookingDetails.cancellation_reason}`
                    : selectedBookingDetails.status}
                </span>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                {onRescheduleBooking &&
                  selectedBookingDetails.status !== 'Cancelled' &&
                  selectedBookingDetails.status !== 'Completed' && (
                    <button
                      type="button"
                      onClick={() => openRescheduleModal(selectedBookingDetails)}
                      className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <CalendarClock className="w-4 h-4" />
                      <span>Reschedule</span>
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => setIsReceiptOpen(!isReceiptOpen)}
                  className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {isReceiptOpen ? 'Hide receipt' : 'Show receipt'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSelectBookingForDispatch(selectedBookingDetails.id);
                    setSelectedBookingDetails(null);
                  }}
                  className="accent-bg px-4 py-2 text-sm font-medium rounded-lg hover:opacity-95 cursor-pointer"
                >
                  Send driver SMS
                </button>
              </div>
            </div>
          }
        >
          {/* Key Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-lg bg-slate-50/90 dark:bg-slate-800/40">
              <span className="text-xs text-slate-500 dark:text-slate-400 block">Total price</span>
              <p className="text-sm font-semibold font-mono text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {formatMoney(selectedBookingDetails.total_rwf)}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50/90 dark:bg-slate-800/40">
              <span className="text-xs text-slate-500 dark:text-slate-400 block">Payment</span>
              <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
                {selectedBookingDetails.payment_status}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50/90 dark:bg-slate-800/40">
              <span className="text-xs text-slate-500 dark:text-slate-400 block">Method</span>
              <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                {selectedBookingDetails.payment_method}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50/90 dark:bg-slate-800/40">
              <span className="text-xs text-slate-500 dark:text-slate-400 block">Trip dates</span>
              <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                {formatHumanDate(selectedBookingDetails.start_date)}
              </p>
            </div>
          </div>

          {/* Vehicle & Driver Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(() => {
              const vehicle = vehicles.find((v) => v.id === selectedBookingDetails.vehicle_id);
              return (
                <div className="p-4 bg-slate-50/90 dark:bg-slate-800/40 rounded-xl space-y-1">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Car</div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {vehicle?.model_name || 'Car'}
                  </div>
                  <div className="flex items-center justify-between text-xs pt-0.5">
                    <span className="font-mono accent-text font-semibold">
                      {vehicle?.plate_number}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">{vehicle?.location}</span>
                  </div>
                </div>
              );
            })()}

            {(() => {
              const liveBooking =
                bookings.find((item) => item.id === selectedBookingDetails.id) || selectedBookingDetails;
              const driver = drivers.find((d) => d.id === liveBooking.driver_id);
              const isSelfDrive = isSelfDriveBookingMode({
                rentalMode: liveBooking.rental_mode,
                serviceType: liveBooking.service_type,
              });
              if (isSelfDrive) {
                return (
                  <div className="p-4 bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/75 rounded-xl space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        Self-Drive (Customer Drives)
                      </span>
                      <SelfDriveVerificationBadge booking={liveBooking} showDocNumber={false} />
                    </div>
                    <div className="text-xs text-slate-700 dark:text-slate-200 space-y-0.5">
                      <div>
                        License:{' '}
                        <strong className="font-mono">
                          {liveBooking.driver_license_number || 'Missing'}
                        </strong>
                        {liveBooking.driver_license_expiry && (
                          <span className="text-slate-500 dark:text-slate-400 font-mono">
                            {' '}
                            (Exp: {liveBooking.driver_license_expiry})
                          </span>
                        )}
                      </div>
                      <div>
                        ID / Passport:{' '}
                        <strong className="font-mono">
                          {liveBooking.customer_id_number || 'Missing'}
                        </strong>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLicenseReviewBookingId(liveBooking.id)}
                      className="mt-1 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 text-xs font-semibold cursor-pointer"
                    >
                      {tr('Review License Docs')}
                    </button>
                  </div>
                );
              }
              return (
                <div className="p-4 bg-slate-50/90 dark:bg-slate-800/40 rounded-xl space-y-1">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Driver</div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {driver?.name || 'No driver yet'}
                  </div>
                  <div className="flex items-center justify-between text-xs pt-0.5">
                    <span className="font-mono text-slate-500 dark:text-slate-400">{driver?.phone}</span>
                    <span className="font-mono text-slate-500 dark:text-slate-400">{driver?.rating || 5.0} / 5</span>
                  </div>
                </div>
              );
            })()}
          </div>

          {(() => {
            const liveBooking =
              bookings.find((item) => item.id === selectedBookingDetails.id) || selectedBookingDetails;
            if (!liveBooking.driver_license_photo_url) return null;
            return (
              <div
                onClick={() => setLicenseReviewBookingId(liveBooking.id)}
                className="p-3.5 rounded-xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/75 flex items-center justify-between gap-4 cursor-pointer hover:bg-slate-100/70 dark:hover:bg-slate-800/70 transition-colors"
              >
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Uploaded Driving License Photo
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Click to inspect full document photo and verify against customer ID.
                  </div>
                </div>
                <img
                  src={liveBooking.driver_license_photo_url}
                  alt="Customer driving license"
                  className="w-32 h-20 object-cover rounded-lg border border-slate-200 dark:border-slate-700 shrink-0"
                />
              </div>
            );
          })()}

          {selectedBookingDetails.flight_number && (
            <div className="p-3.5 rounded-lg bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 space-y-2 text-xs">
              <div className="flex items-center justify-between font-semibold text-blue-700 dark:text-blue-300">
                <span className="inline-flex items-center gap-1.5">
                  <Plane className="w-4 h-4" />
                  <span>Airport flight</span>
                </span>
                <span className="font-mono">{selectedBookingDetails.flight_number}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-slate-700 dark:text-slate-200">
                <span>
                  From <strong className="font-semibold">{selectedBookingDetails.flight_origin || 'Entebbe'}</strong> · Status:{' '}
                  <strong className="font-semibold">{selectedBookingDetails.flight_status || 'On Time'}</strong>
                </span>
                {onLookupFlightStatus && (
                  <button
                    type="button"
                    disabled={flightLookupLoading}
                    onClick={async () => {
                      setFlightLookupLoading(true);
                      const res = await onLookupFlightStatus(
                        selectedBookingDetails.id,
                        selectedBookingDetails.flight_number!
                      );
                      setFlightLookupLoading(false);
                      if (res?.ok && res?.found) {
                        setSelectedBookingDetails((prev) =>
                          prev
                            ? {
                                ...prev,
                                flight_status: res.mappedStatus,
                                flight_delay_minutes: res.delayMinutes || undefined,
                              }
                            : prev
                        );
                        setFlightLookupNotice(
                          `Live KIA status: ${res.mappedStatus}${res.delayMinutes ? ` (+${res.delayMinutes}m)` : ''}`
                        );
                      } else {
                        setFlightLookupNotice(
                          res?.missingEnvVars?.length
                            ? `Flight radar key unset (${res.missingEnvVars.join(', ')}).`
                            : res?.error || 'Could not reach flight radar right now.'
                        );
                      }
                    }}
                    className="px-2.5 py-1 rounded-md bg-white dark:bg-[#151e30] border border-blue-200 dark:border-blue-500/30 font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-100/60 dark:hover:bg-blue-500/20 disabled:opacity-50"
                  >
                    {flightLookupLoading ? 'Checking...' : 'Check KIA flight'}
                  </button>
                )}
              </div>
              {flightLookupNotice && (
                <div className="text-blue-800 dark:text-blue-200 font-medium">
                  {flightLookupNotice}
                </div>
              )}
            </div>
          )}

          {isReceiptOpen && (
            <div className="p-5 bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-xl space-y-3 font-mono text-sm">
              <div className="text-center border-b border-slate-200 dark:border-slate-700/75 pb-3">
                <h4 className="font-semibold text-base text-slate-900 dark:text-white">Payment receipt</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {currentCompany?.name || 'ModokaLinka'} · TIN {currentCompany?.tin_number || 'Pending'}
                </p>
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Customer:</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {selectedBookingDetails.client_name}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Booking:</span>
                  <span>#{selectedBookingDetails.id}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Trip:</span>
                  <span className="truncate max-w-[260px]">{selectedBookingDetails.destination}</span>
                </div>
              </div>

              <div className="border-t border-b border-dashed border-slate-200 dark:border-slate-700 py-3 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span>{formatMoney(Math.round(selectedBookingDetails.total_rwf / 1.18))}</span>
                </div>
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>Tax (18%):</span>
                  <span>
                    {formatMoney(Math.round(selectedBookingDetails.total_rwf - selectedBookingDetails.total_rwf / 1.18))}
                  </span>
                </div>
                <div className="flex justify-between font-semibold text-sm text-slate-900 dark:text-white pt-1">
                  <span>Total paid:</span>
                  <span>{formatMoney(selectedBookingDetails.total_rwf)}</span>
                </div>
              </div>
            </div>
          )}
        </ModalShell>
      )}

      {/* Reschedule Booking Modal */}
      {reschedulingBooking && (
        <ModalShell
          isOpen={!!reschedulingBooking}
          onClose={() => {
            setReschedulingBooking(null);
            setRescheduleError(null);
          }}
          asForm
          onSubmit={handleRescheduleSubmit}
          maxWidthClass="max-w-lg"
          title={`Reschedule #${reschedulingBooking.id}`}
          subtitle={`${reschedulingBooking.client_name} · ${reschedulingBooking.destination}`}
          bodyClassName="p-5 sm:p-6 space-y-4 text-sm"
          footer={
            <div className="flex items-center justify-between gap-3">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                New total:{' '}
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {formatMoney(rescheduleTotalRwf)}
                </span>{' '}
                ({rescheduleDays} {rescheduleDays === 1 ? 'day' : 'days'})
                {reschedulePriceDeltaRwf !== 0 && (
                  <span
                    className={`ml-1.5 font-mono font-semibold ${
                      reschedulePriceDeltaRwf > 0
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    ({reschedulePriceDeltaRwf > 0 ? '+' : ''}
                    {formatMoney(reschedulePriceDeltaRwf)})
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setReschedulingBooking(null)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={rescheduleCollision.hasCollision || isRescheduling}
                  className={`px-4 py-2 rounded-xl text-sm font-semibold ${
                    rescheduleCollision.hasCollision || isRescheduling
                      ? 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed'
                      : 'accent-bg hover:opacity-95'
                  }`}
                >
                  {isRescheduling ? 'Saving...' : 'Save schedule'}
                </button>
              </div>
            </div>
          }
        >
          {rescheduleCollision.hasCollision ? (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200 flex items-start gap-2 text-xs">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{rescheduleCollision.conflictReason}</span>
            </div>
          ) : (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200 flex items-center gap-2 text-xs">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                {rescheduleVehicle?.model_name || 'Vehicle'} and driver schedule are clear for{' '}
                {formatHumanDate(rescheduleStartDate)} – {formatHumanDate(rescheduleEndDate)}.
              </span>
            </div>
          )}

          {rescheduleError && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200 text-xs">
              {rescheduleError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Vehicle
            </label>
            <select
              value={rescheduleVehicleId}
              onChange={(e) => setRescheduleVehicleId(e.target.value)}
              className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white outline-none"
            >
              {activeVehiclesForReschedule.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.model_name} ({v.plate_number}) — {formatMoney(v.daily_rate_rwf)}/day
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                New pickup date
              </label>
              <input
                type="date"
                required
                value={rescheduleStartDate}
                onChange={(e) => setRescheduleStartDate(e.target.value)}
                className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm font-mono text-slate-900 dark:text-white outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                New return date
              </label>
              <input
                type="date"
                required
                value={rescheduleEndDate}
                onChange={(e) => setRescheduleEndDate(e.target.value)}
                className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm font-mono text-slate-900 dark:text-white outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Pickup time
              </label>
              <input
                type="time"
                value={reschedulePickupTime}
                onChange={(e) => setReschedulePickupTime(e.target.value)}
                className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm font-mono text-slate-900 dark:text-white outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Reschedule reason (optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Flight moved or client extended stay"
              value={rescheduleReason}
              onChange={(e) => setRescheduleReason(e.target.value)}
              className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white outline-none"
            />
          </div>
        </ModalShell>
      )}

      {/* Self-Drive License Review Modal */}
      {(() => {
        const targetBooking = licenseReviewBookingId
          ? bookings.find((b) => b.id === licenseReviewBookingId) || null
          : null;
        const targetVehicle = targetBooking
          ? vehicles.find((v) => v.id === targetBooking.vehicle_id) || null
          : null;
        return (
          <LicenseReviewModal
            isOpen={!!targetBooking}
            booking={targetBooking}
            vehicle={targetVehicle}
            onClose={() => setLicenseReviewBookingId(null)}
            onUpdateBooking={(id, updates) => {
              if (onUpdateBooking) {
                onUpdateBooking(id, updates);
              }
              setSelectedBookingDetails((prev) =>
                prev && prev.id === id ? { ...prev, ...updates } : prev
              );
            }}
          />
        );
      })()}

      <TripPassShareModal
        isOpen={!!sharePassTarget}
        onClose={() => setSharePassTarget(null)}
        booking={sharePassTarget}
        vehicle={
          sharePassTarget
            ? vehicles.find((v) => v.id === sharePassTarget.vehicle_id) || null
            : null
        }
        company={currentCompany}
      />
    </div>
  );
};
