import React, { useState } from 'react';
import {
  Vehicle,
  Driver,
  Booking,
  ActivityLog,
  User,
  Company,
  PaymentRecord,
  OwnerPrivacyModeLevel,
} from '../types';
import { formatRwf } from '../utils/collision';
import { formatExpiryStatus, formatHumanDateRange, getTodayIso } from '../utils/dates';
import { MaintenanceDueAlert } from '../utils/maintenanceAlerts';
import { CATEGORY_DEFAULT_IMAGES } from '../utils/vehicleImages';
import {
  Plane,
  Send,
  CheckCircle2,
  ExternalLink,
  PhoneCall,
  Check,
  Smartphone,
  Car,
  Users,
  DollarSign,
  AlertTriangle,
  ShieldCheck,
  ArrowUpRight,
  Calendar,
  Plus,
  CreditCard,
  Receipt,
  Wrench,
  Zap,
  ChevronDown,
} from 'lucide-react';
import { ColorTheme } from '../theme';
import { useI18n } from '../utils/i18n';
import { canAccessTab, getPrivacyVisibility } from '../utils/rbac';

interface OverviewViewProps {
  vehicles: Vehicle[];
  drivers: Driver[];
  bookings: Booking[];
  payments?: PaymentRecord[];
  logs: ActivityLog[];
  currentTheme?: ColorTheme;
  currentUser?: User;
  currentCompany?: Company;
  ownerPrivacyMode?: boolean;
  privacyMode?: OwnerPrivacyModeLevel;
  onOpenNewBooking: () => void;
  onOpenStorefront: () => void;
  onSelectBookingForDispatch: (bookingId: string) => void;
  onAcknowledgeCheckin: (bookingId: string) => void;
  onNavigateTab?: (tab: string) => void;
  onQuickAction?: (action: 'payment' | 'expense' | 'maintenance' | 'booking') => void;
  maintenanceDueAlerts?: MaintenanceDueAlert[];
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  vehicles,
  drivers,
  bookings,
  payments = [],
  logs,
  currentUser,
  currentCompany,
  ownerPrivacyMode = false,
  privacyMode,
  onOpenNewBooking,
  onOpenStorefront,
  onSelectBookingForDispatch,
  onAcknowledgeCheckin,
  onNavigateTab,
  onQuickAction,
  maintenanceDueAlerts = [],
}) => {
  const { formatMoney, tr } = useI18n();
  const [filterMode, setFilterMode] = useState<'all' | 'today' | 'airport' | 'safari'>('all');
  const [quickClusterOpen, setQuickClusterOpen] = useState<boolean>(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= 768
  );
  const todayIso = getTodayIso();

  const availableVehicles = vehicles.filter((v) => v.status === 'Available');
  const bookedVehicles = vehicles.filter((v) => v.status === 'Booked');
  const maintenanceVehicles = vehicles.filter((v) => v.status === 'Maintenance');

  const availableDrivers = drivers.filter((d) => d.status === 'Available');
  const onTripDrivers = drivers.filter((d) => d.status === 'On Trip');
  const offDutyDrivers = drivers.filter((d) => d.status === 'Off Duty');

  const activeBookings = bookings.filter((b) => b.status === 'Confirmed' || b.status === 'In Progress');
  const nonCancelledBookings = bookings.filter((b) => b.status !== 'Cancelled');
  const totalRevenueRwf = nonCancelledBookings.reduce((sum, b) => sum + b.total_rwf, 0);

  const collectedPaymentsRwf = payments
    .filter((p) => p.status === 'Paid' || p.status === 'Partially Paid')
    .reduce((sum, p) => sum + (p.amount_rwf || 0), 0);
  const depositPaidRwf =
    payments.length > 0
      ? collectedPaymentsRwf
      : nonCancelledBookings.reduce((sum, b) => {
          if (b.payment_status === 'Fully Paid') return sum + b.total_rwf;
          if (b.payment_status === 'Deposit Paid (MoMo)') return sum + (b.deposit_rwf || 0);
          return sum;
        }, 0);

  const fleetUtilizationRate = Math.round((bookedVehicles.length / (vehicles.length || 1)) * 100);

  const userRole = currentUser?.role || 'owner';
  const isDriverView = userRole === 'driver';
  const canSeeReports = canAccessTab(userRole, 'reports');
  const privacyVis = getPrivacyVisibility(userRole, privacyMode, ownerPrivacyMode);
  const hideFinancials = !canSeeReports || privacyVis.hideRevenueAndProfit;

  const filteredBookings = bookings.filter((b) => {
    if (isDriverView && currentUser?.driver_id) {
      if (b.driver_id !== currentUser.driver_id) return false;
    }
    if (filterMode === 'today') {
      return b.start_date <= todayIso && b.end_date >= todayIso;
    }
    if (filterMode === 'airport') {
      return Boolean(b.flight_number) || b.destination.toLowerCase().includes('airport');
    }
    if (filterMode === 'safari') {
      return (
        b.destination.toLowerCase().includes('volcanoes') ||
        b.destination.toLowerCase().includes('akagera') ||
        b.destination.toLowerCase().includes('nyungwe') ||
        b.destination.toLowerCase().includes('musanze')
      );
    }
    return true;
  });

  const driverNextBooking =
    bookings.find(
      (b) =>
        b.status !== 'Completed' &&
        b.status !== 'Cancelled' &&
        (!currentUser?.driver_id || b.driver_id === currentUser.driver_id)
    ) || null;
  const driverNextVehicle = driverNextBooking
    ? vehicles.find((v) => v.id === driverNextBooking.vehicle_id) || null
    : null;
  const airportFlightBookings = bookings
    .filter((b) => Boolean(b.flight_number) && b.status !== 'Cancelled')
    .slice(0, 5);

  const unassignedBookings = bookings.filter((b) => !b.driver_id || b.driver_id === 'Pending');
  const delayedFlightBookings = bookings.filter((b) => b.flight_status === 'Delayed');

  const complianceAlerts = vehicles
    .map((v) => {
      const ins = formatExpiryStatus(v.insurance_expiry);
      const ct = formatExpiryStatus(v.controle_technique_expiry);
      if (ins.level === 'problem' || ins.level === 'attention') {
        return {
          vehicle: v,
          message: `Insurance for ${v.plate_number}: ${ins.text.toLowerCase()}.`,
          level: ins.level,
        };
      }
      if (ct.level === 'problem' || ct.level === 'attention') {
        return {
          vehicle: v,
          message: `Safety check for ${v.plate_number}: ${ct.text.toLowerCase()}.`,
          level: ct.level,
        };
      }
      return null;
    })
    .filter((item): item is { vehicle: Vehicle; message: string; level: 'attention' | 'problem' } => Boolean(item))
    .slice(0, 2);

  const attentionCount =
    maintenanceVehicles.length +
    maintenanceDueAlerts.length +
    delayedFlightBookings.length +
    (unassignedBookings.length > 0 ? 1 : 0) +
    complianceAlerts.length;

  const hasAttentionItems = !isDriverView && attentionCount > 0;

  const [showOnboarding, setShowOnboarding] = useState(true);

  const setupSteps = [
    {
      id: 'cars',
      step: 'Step 1',
      title: tr('Add your cars'),
      desc: tr('Publish fleet cars, plates & daily rates.'),
      done: vehicles.length > 0,
      action: () => onNavigateTab?.('vehicles'),
    },
    {
      id: 'drivers',
      step: 'Step 2',
      title: tr('Register drivers'),
      desc: tr('Add phone numbers for instant SMS trips.'),
      done: drivers.length > 0,
      action: () => onNavigateTab?.('drivers'),
    },
    {
      id: 'booking',
      step: 'Step 3',
      title: tr('Record first trip'),
      desc: tr('Reserve a vehicle with collision protection.'),
      done: bookings.length > 0,
      action: () => onOpenNewBooking(),
    },
    {
      id: 'settings',
      step: 'Step 4',
      title: tr('Company & MoMo setup'),
      desc: tr('Verify TIN, payment number & SMS rules.'),
      done: Boolean(currentCompany?.tin_number && currentCompany?.phone),
      action: () => onNavigateTab?.('settings'),
    },
    {
      id: 'storefront',
      step: 'Step 5',
      title: tr('Share booking link'),
      desc: tr('Let tourists and firms book online 24/7.'),
      done: bookings.some((b) => b.id.startsWith('BK-WEB')) || vehicles.length >= 4,
      action: () => onOpenStorefront(),
    },
  ];
  const completedStepsCount = setupSteps.filter((s) => s.done).length;
  const setupProgressPct = Math.round((completedStepsCount / setupSteps.length) * 100);

  return (
    <div className="space-y-6">
      {/* Page Title Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="kf-page-title text-[32px] sm:text-[42px] text-[#111B21] dark:text-white">
            {isDriverView ? tr('Your Trips Today') : tr('Fleet Overview')}
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-300 mt-1">
            {currentCompany ? currentCompany.name : 'ModokaLinka'} ·{' '}
            {isDriverView
              ? tr('See your pickup times, guest names, and airport flight updates.')
              : tr('See which cars are free, who is driving, and how much money you made.')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenStorefront}
            className="px-4 py-2.5 text-sm font-bold rounded-xl bg-white dark:bg-[#1a2438] text-[#111B21] dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors inline-flex items-center gap-2 shadow-xs whitespace-nowrap cursor-pointer"
          >
            <span>{tr('Booking Website')}</span>
            <ExternalLink className="w-4 h-4 text-slate-400" />
          </button>

          {!isDriverView && (
            <button
              type="button"
              onClick={onOpenNewBooking}
              className="px-5 py-2.5 text-sm font-bold rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-white transition-colors inline-flex items-center gap-1.5 shadow-xs whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{tr('New Booking')}</span>
            </button>
          )}
        </div>
      </div>

      {/* 1. 4-Card Modern KPI Grid (Big Bold Figures + Soft Pastel Icon Tiles) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div
          onClick={() => onNavigateTab?.('vehicles')}
          className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 sm:p-6 kf-card cursor-pointer hover:border-slate-300 dark:hover:border-slate-600 transition-all flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <Car className="w-5 h-5" />
                </span>
                <span className="text-sm font-semibold text-slate-600 dark:text-slate-300 truncate">
                  {tr('Cars on Trips')}
                </span>
              </div>
              <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0" />
            </div>

            <div className="kf-kpi-number text-[30px] sm:text-[36px] text-[#111B21] dark:text-white mt-4">
              {bookedVehicles.length}{' '}
              <span className="text-base font-semibold text-slate-400 dark:text-slate-400">
                / {vehicles.length} ({fleetUtilizationRate}%)
              </span>
            </div>
          </div>

          <div className="mt-3 pt-3 border-b-2 border-sky-500/70 pb-1.5 flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>
              {availableVehicles.length} {tr('free')} · {maintenanceVehicles.length} {tr('Repairs').toLowerCase()}
            </span>
          </div>
        </div>

        <div
          onClick={() => canSeeReports && onNavigateTab?.('reports')}
          className={`bg-white dark:bg-[#1a2438] border-2 border-emerald-400/70 dark:border-emerald-500/50 rounded-2xl p-5 sm:p-6 kf-card transition-all flex flex-col justify-between ${
            canSeeReports ? 'cursor-pointer hover:border-emerald-500' : ''
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <DollarSign className="w-5 h-5" />
                </span>
                <span className="text-sm font-semibold text-slate-600 dark:text-slate-300 truncate">
                  {tr('Money Earned')}
                </span>
              </div>
              {canSeeReports && <ArrowUpRight className="w-4 h-4 text-emerald-500 shrink-0" />}
            </div>

            <div className="kf-kpi-number text-[28px] sm:text-[34px] text-[#059669] dark:text-emerald-400 mt-4 truncate">
              {hideFinancials ? '••••••' : formatMoney(totalRevenueRwf)}
            </div>
          </div>

          <div className="mt-3 pt-3 border-b-2 border-emerald-500 pb-1.5 flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            {hideFinancials ? (
              <span>{tr('Protected by Owner Privacy Mode')}</span>
            ) : (
              <span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  {formatMoney(depositPaidRwf)}
                </span>{' '}
                {tr('Paid').toLowerCase()}
              </span>
            )}
          </div>
        </div>

        <div
          onClick={() => onNavigateTab?.('drivers')}
          className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 sm:p-6 kf-card cursor-pointer hover:border-slate-300 dark:hover:border-slate-600 transition-all flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </span>
                <span className="text-sm font-semibold text-slate-600 dark:text-slate-300 truncate">
                  {tr('Drivers Ready')}
                </span>
              </div>
              <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0" />
            </div>

            <div className="kf-kpi-number text-[30px] sm:text-[36px] text-[#111B21] dark:text-white mt-4">
              {availableDrivers.length}{' '}
              <span className="text-base font-semibold text-slate-400 dark:text-slate-400">/ {drivers.length}</span>
            </div>
          </div>

          <div className="mt-3 pt-3 border-b-2 border-violet-500/70 pb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            {onTripDrivers.length} {tr('driving')} · {offDutyDrivers.length} {tr('off duty')}
          </div>
        </div>

        <div
          onClick={() => onNavigateTab?.(maintenanceVehicles.length > 0 ? 'maintenance' : 'vehicles')}
          className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 sm:p-6 kf-card cursor-pointer hover:border-slate-300 dark:hover:border-slate-600 transition-all flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    attentionCount > 0
                      ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400'
                      : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {attentionCount > 0 ? (
                    <AlertTriangle className="w-5 h-5" />
                  ) : (
                    <ShieldCheck className="w-5 h-5" />
                  )}
                </span>
                <span className="text-sm font-semibold text-slate-600 dark:text-slate-300 truncate">
                  {tr('Needs attention')}
                </span>
              </div>
              <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0" />
            </div>

            <div className="kf-kpi-number text-[30px] sm:text-[36px] text-[#111B21] dark:text-white mt-4">
              {attentionCount}{' '}
              <span className="text-base font-semibold text-slate-400 dark:text-slate-400">
                {attentionCount === 1 ? tr('item') : tr('items')}
              </span>
            </div>
          </div>

          <div
            className={`mt-3 pt-3 border-b-2 pb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 ${
              attentionCount > 0 ? 'border-rose-500/75' : 'border-emerald-500/75'
            }`}
          >
            {attentionCount > 0
              ? tr('Repairs, flights, drivers & papers')
              : tr('All fleet checks & flights normal')}
          </div>
        </div>
      </div>

      {/* Guided Fleet Setup Progress Card */}
      {!isDriverView && showOnboarding && (
        <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-6 sm:p-7 kf-card space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#075E54] dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-1 rounded-lg">
                  {tr('Fleet Setup')}
                </span>
                <span className="text-sm font-bold text-[#111B21] dark:text-white">
                  {completedStepsCount} {tr('of')} {setupSteps.length} {tr('Steps Complete')}
                </span>
              </div>
              <h2 className="font-display text-2xl sm:text-[28px] font-black tracking-tight text-[#111B21] dark:text-white mt-2">
                {tr('Set up your fleet workspace for automated bookings & MoMo')}
              </h2>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="w-36 sm:w-48 h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#22C55E] transition-all duration-300"
                  style={{ width: `${setupProgressPct}%` }}
                />
              </div>
              <span className="text-sm font-mono font-bold text-[#059669] dark:text-emerald-400 tabular-nums">
                {setupProgressPct}%
              </span>
              <button
                type="button"
                onClick={() => setShowOnboarding(false)}
                className="text-xs font-semibold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {tr('Hide')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {setupSteps.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.action}
                className={`text-left p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                  item.done
                    ? 'bg-emerald-50/55 dark:bg-emerald-500/10 border-emerald-200/80 dark:border-emerald-500/30'
                    : 'bg-slate-50/70 dark:bg-[#151e30] border-slate-200/80 dark:border-slate-700/75 hover:border-emerald-400 dark:hover:border-emerald-500/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {item.step}
                  </span>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                      item.done
                        ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {item.done ? tr('Ready') : tr('Pending')}
                  </span>
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">{item.title}</div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 2. Needs Attention Panel */}
      {hasAttentionItems && (
        <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl kf-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-700/70 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {tr('Needs attention')}
              </h2>
            </div>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {attentionCount} action{attentionCount === 1 ? '' : 's'}
            </span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-700/60">
            {maintenanceVehicles.map((v) => (
              <div
                key={`maint-${v.id}`}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
              >
                <span className="flex items-center gap-2.5 text-slate-700 dark:text-slate-200">
                  <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
                  <span>
                    <strong className="font-bold text-slate-900 dark:text-white">
                      {v.model_name} ({v.plate_number})
                    </strong>{' '}
                    is in the garage. Nobody can book it.
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateTab?.('maintenance')}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 shrink-0 transition-colors cursor-pointer"
                >
                  See repairs
                </button>
              </div>
            ))}

            {delayedFlightBookings.map((bk) => (
              <div
                key={`flight-${bk.id}`}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
              >
                <span className="flex items-center gap-2.5 text-slate-700 dark:text-slate-200">
                  <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
                  <span>
                    <strong className="font-bold text-slate-900 dark:text-white">
                      Flight {bk.flight_number}
                    </strong>{' '}
                    is {bk.flight_delay_minutes || 35} minutes late. {bk.client_name} is waiting at pickup.
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => onSelectBookingForDispatch(bk.id)}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold accent-tint accent-text hover:opacity-90 shrink-0 cursor-pointer"
                >
                  Send SMS
                </button>
              </div>
            ))}

            {unassignedBookings.length > 0 && (
              <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                <span className="flex items-center gap-2.5 text-slate-700 dark:text-slate-200">
                  <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                  <span>
                    <strong className="font-bold text-slate-900 dark:text-white">
                      {unassignedBookings.length} booking(s)
                    </strong>{' '}
                    still need a driver before the trip starts.
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateTab?.('dispatch')}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 shrink-0 transition-colors cursor-pointer"
                >
                  Pick driver
                </button>
              </div>
            )}

            {maintenanceDueAlerts.map((alert) => {
              const isSevere = alert.severity === 'overdue' || alert.severity === 'urgent';
              return (
                <div
                  key={alert.id}
                  className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <span className="flex items-start gap-2.5 text-slate-700 dark:text-slate-200 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${
                        isSevere ? 'bg-rose-500' : 'bg-amber-500'
                      }`}
                    />
                    <span className="min-w-0">
                      <strong className="font-bold text-slate-900 dark:text-white">
                        {alert.modelName} ({alert.plateNumber})
                      </strong>{' '}
                      <span>— {alert.reasonSummary}</span>
                      <span className="ml-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        {tr('Auto-email alert active')}
                      </span>
                    </span>
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onNavigateTab?.('maintenance')}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/25 shrink-0 transition-colors cursor-pointer"
                    >
                      {tr('Schedule Repair')}
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateTab?.('vehicles')}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 shrink-0 transition-colors cursor-pointer"
                    >
                      {tr('Open car')}
                    </button>
                  </div>
                </div>
              );
            })}

            {complianceAlerts.map((item) => (
              <div
                key={`comp-${item.vehicle.id}`}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
              >
                <span className="flex items-center gap-2.5 text-slate-700 dark:text-slate-200">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      item.level === 'problem' ? 'bg-red-500' : 'bg-amber-500'
                    }`}
                  />
                  <span>{item.message}</span>
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateTab?.('vehicles')}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 shrink-0 transition-colors cursor-pointer"
                >
                  Open car
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Driver Active Trip View */}
      {isDriverView && (
        <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl kf-card p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-base font-bold text-emerald-600 dark:text-emerald-400">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <span>{tr('Your Next Trip')}</span>
            </div>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {driverNextBooking?.pickup_location || currentCompany?.city || 'Kigali'}
            </span>
          </div>

          {driverNextBooking ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#151e30] border border-slate-100 dark:border-slate-700/70">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Guest and route</div>
                  <div className="font-bold text-slate-900 dark:text-white text-lg mt-1">
                    {driverNextBooking.client_name}
                  </div>
                  <div className="text-sm mt-1 font-semibold accent-text">
                    {driverNextBooking.pickup_location || 'Pickup'} → {driverNextBooking.destination}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#151e30] border border-slate-100 dark:border-slate-700/70">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Your car</div>
                  <div className="font-bold text-slate-900 dark:text-white text-lg mt-1">
                    {driverNextVehicle?.model_name || 'Assigned Vehicle'}
                  </div>
                  <div className="text-sm text-slate-500 dark:text-slate-400 font-mono mt-1">
                    {driverNextVehicle?.plate_number || 'Pending'}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#151e30] border border-slate-100 dark:border-slate-700/70">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {driverNextBooking.flight_number ? 'Flight schedule' : 'Pickup schedule'}
                  </div>
                  <div className="font-bold text-amber-600 dark:text-amber-400 flex items-center gap-2 text-lg mt-1">
                    {driverNextBooking.flight_number ? (
                      <>
                        <Plane className="w-4 h-4" />
                        <span className="font-mono">
                          {driverNextBooking.flight_number}
                          {driverNextBooking.flight_status === 'Delayed'
                            ? ` · ${driverNextBooking.flight_delay_minutes || 30}m late`
                            : ` · ${driverNextBooking.flight_status || 'Scheduled'}`}
                        </span>
                      </>
                    ) : (
                      <span className="font-mono text-slate-900 dark:text-white">
                        {formatHumanDateRange(driverNextBooking.start_date, driverNextBooking.end_date)}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {driverNextBooking.pickup_time ? `Pickup at ${driverNextBooking.pickup_time}` : `Status: ${driverNextBooking.status}`}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onAcknowledgeCheckin(driverNextBooking.id)}
                    className="px-4 py-2.5 rounded-xl text-sm font-bold accent-bg hover:opacity-95 inline-flex items-center gap-2 shadow-xs cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>{tr('Open Trip Check-in')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigateTab?.('driver-portal')}
                    className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Smartphone className="w-4 h-4 accent-text" />
                    <span>{tr('Open Driver Portal')}</span>
                  </button>
                </div>

                {currentCompany?.phone && (
                  <div className="text-sm text-slate-500 dark:text-slate-400 flex items-center gap-2">
                    <PhoneCall className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span className="font-mono">Office: {currentCompany.phone}</span>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm text-slate-500 dark:text-slate-400">
              <span>{tr('No active trip assignments scheduled right now.')}</span>
              <button
                type="button"
                onClick={() => onNavigateTab?.('driver-portal')}
                className="px-4 py-2 rounded-xl text-xs font-bold accent-bg cursor-pointer"
              >
                {tr('Open Driver Portal')}
              </button>
            </div>
          )}
        </div>
      )}

      {/* 3. Bookings & Dispatch Table Card */}
      <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl kf-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {tr('Bookings')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {filteredBookings.length} {tr('Bookings').toLowerCase()} shown
            </p>
          </div>

          <div className="inline-flex items-center bg-slate-100 dark:bg-[#151e30] p-1 rounded-xl border border-slate-200/60 dark:border-slate-700/60 overflow-x-auto">
            {(
              [
                { id: 'all', label: tr('All') },
                { id: 'today', label: tr('Today') },
                { id: 'airport', label: tr('Airport') },
                { id: 'safari', label: tr('Safaris') },
              ] as const
            ).map((tab) => {
              const active = filterMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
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
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50/80 dark:bg-[#151e30] border-b border-slate-200/80 dark:border-slate-700/75 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-3 px-5">Guest</th>
                <th className="py-3 px-4">Car & Driver</th>
                <th className="py-3 px-4">Dates</th>
                <th className="py-3 px-4 text-right">Price</th>
                <th className="py-3 px-5 text-right">Driver SMS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
              {filteredBookings.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 px-5 text-center text-sm text-slate-500 dark:text-slate-400">
                    No bookings match this filter.
                  </td>
                </tr>
              ) : (
                filteredBookings.map((b) => {
                  const vehicle = vehicles.find((v) => v.id === b.vehicle_id);
                  const driver = drivers.find((d) => d.id === b.driver_id);
                  const thumb = vehicle?.image_url || CATEGORY_DEFAULT_IMAGES[vehicle?.category || 'LandCruiser'];

                  return (
                    <tr
                      key={b.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-700/30 transition-colors"
                    >
                      <td className="py-3.5 px-5 align-middle">
                        <div className="font-semibold text-slate-900 dark:text-white">{b.client_name}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{b.destination}</div>
                      </td>

                      <td className="py-3.5 px-4 align-middle">
                        <div className="flex items-center gap-3">
                          <img
                            src={thumb}
                            alt={vehicle?.model_name || 'Car'}
                            referrerPolicy="no-referrer"
                            className="w-11 h-8 rounded-md object-cover bg-slate-100 dark:bg-[#151e30] shrink-0 border border-slate-200/70 dark:border-slate-700"
                          />
                          <div className="min-w-0">
                            <div className="text-slate-900 dark:text-white font-semibold truncate">
                              {vehicle?.model_name || 'No car yet'}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              <span className="font-mono">{vehicle?.plate_number || '—'}</span>
                              {' · '}
                              <span>{driver?.name || 'No driver'}</span>
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-middle">
                        <div className="text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {formatHumanDateRange(b.start_date, b.end_date)}
                        </div>
                        {b.flight_number && (
                          <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                            {b.flight_number}
                            {b.flight_status === 'Delayed' && (
                              <span className="text-red-600 dark:text-red-400 font-semibold ml-1.5">
                                +{b.flight_delay_minutes || 35}m late
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-middle text-right whitespace-nowrap">
                        <div className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                          {formatRwf(b.total_rwf)}
                        </div>
                        <div className="text-xs text-emerald-600 dark:text-emerald-400 mt-0.5">{b.payment_status}</div>
                      </td>

                      <td className="py-3.5 px-5 align-middle text-right whitespace-nowrap">
                        {b.dispatch_status === 'Not Sent' && (
                          <button
                            type="button"
                            onClick={() => onSelectBookingForDispatch(b.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl accent-bg hover:opacity-95 transition-opacity shadow-xs"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Send SMS</span>
                          </button>
                        )}
                        {b.dispatch_status === 'Dispatched (SMS)' && (
                          <div className="inline-flex flex-col items-end gap-1">
                            <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                              SMS sent
                            </span>
                            <button
                              type="button"
                              onClick={() => onAcknowledgeCheckin(b.id)}
                              className="text-xs font-semibold accent-text hover:underline"
                            >
                              Mark ready
                            </button>
                          </div>
                        )}
                        {b.dispatch_status === 'Acknowledged by Driver' && (
                          <span className="inline-flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>Driver ready</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Secondary Panels: Airport Flights & Recent Updates */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl kf-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-700/75 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white font-display">
              Kigali airport flights
            </h2>
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              Schedule feed
            </span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-700/60 text-sm">
            {airportFlightBookings.length === 0 ? (
              <div className="px-5 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {tr('No airport flight pickups scheduled yet. Add a flight number when creating an airport pickup booking.')}
              </div>
            ) : (
              airportFlightBookings.map((fb) => (
                <div key={fb.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">
                      {fb.flight_number} · {fb.client_name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {fb.flight_origin ? `${fb.flight_origin} → ` : ''}{fb.destination}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold whitespace-nowrap tabular-nums ${
                      fb.flight_status === 'Delayed'
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {fb.flight_status === 'Delayed'
                      ? `${fb.flight_delay_minutes || 30}m late`
                      : fb.flight_status || 'On time'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl kf-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-700/75">
            <h2 className="text-base font-bold text-slate-900 dark:text-white font-display">Recent updates</h2>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-700/60 max-h-60 overflow-y-auto text-sm">
            {logs.map((log) => (
              <div key={log.id} className="px-5 py-3.5 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">{log.action}</span>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">{log.timestamp}</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{log.details}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Floating Quick Action Button Cluster */}
      {(() => {
        const quickActions = [
          ...(canAccessTab(userRole, 'payments')
            ? [
                {
                  id: 'payment' as const,
                  label: tr('Record Payment'),
                  icon: CreditCard,
                  accentClass: 'text-emerald-600 dark:text-emerald-400',
                  onTrigger: () =>
                    onQuickAction ? onQuickAction('payment') : onNavigateTab?.('payments'),
                },
              ]
            : []),
          ...(canAccessTab(userRole, 'expenses')
            ? [
                {
                  id: 'expense' as const,
                  label: tr('Add Expense'),
                  icon: Receipt,
                  accentClass: 'text-amber-600 dark:text-amber-400',
                  onTrigger: () =>
                    onQuickAction ? onQuickAction('expense') : onNavigateTab?.('expenses'),
                },
              ]
            : []),
          ...(canAccessTab(userRole, 'maintenance')
            ? [
                {
                  id: 'maintenance' as const,
                  label: tr('Schedule Maintenance'),
                  icon: Wrench,
                  accentClass: 'text-sky-600 dark:text-sky-400',
                  onTrigger: () =>
                    onQuickAction ? onQuickAction('maintenance') : onNavigateTab?.('maintenance'),
                },
              ]
            : []),
          ...(!isDriverView
            ? [
                {
                  id: 'booking' as const,
                  label: tr('New Booking'),
                  icon: Plus,
                  accentClass: 'text-slate-700 dark:text-slate-200',
                  onTrigger: () =>
                    onQuickAction ? onQuickAction('booking') : onOpenNewBooking(),
                },
              ]
            : []),
        ];

        if (quickActions.length === 0) return null;

        return (
          <div
            role="region"
            aria-label={tr('Quick Actions')}
            className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-30 flex flex-col items-end gap-2 print:hidden"
          >
            {quickClusterOpen && (
              <div className="w-60 rounded-2xl bg-white/95 dark:bg-[#1a2438]/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 shadow-lg p-1.5 space-y-0.5">
                <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-slate-100 dark:border-slate-700/70">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {tr('Quick Actions')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuickClusterOpen(false)}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    aria-label={tr('Collapse quick actions')}
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>

                {quickActions.map((act) => {
                  const Icon = act.icon;
                  return (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => {
                        if (typeof window !== 'undefined' && window.innerWidth < 768) {
                          setQuickClusterOpen(false);
                        }
                        act.onTrigger();
                      }}
                      className="w-full min-h-[42px] px-2.5 py-2 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center justify-between gap-2.5 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-500"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className={`w-4 h-4 shrink-0 ${act.accentClass}`} />
                        <span className="truncate">{act.label}</span>
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={() => setQuickClusterOpen((prev) => !prev)}
              aria-expanded={quickClusterOpen}
              className="min-h-[44px] px-4 py-2.5 rounded-2xl accent-bg shadow-lg text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer hover:opacity-95 transition-all focus-visible:outline-2 focus-visible:outline-emerald-500"
            >
              <Zap className="w-4 h-4 shrink-0" />
              <span>{tr('Quick Actions')}</span>
            </button>
          </div>
        );
      })()}
    </div>
  );
};
