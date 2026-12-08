import React, { useMemo, useState } from 'react';
import {
  Booking,
  CanonicalDispatchStatus,
  Company,
  CompanySettings,
  DispatchAssignment,
  Driver,
  DriverInAppNotification,
  DriverShiftStatus,
  User,
  Vehicle,
} from '../types';
import { ACTIVE_DISPATCH_STATUSES, DISPATCH_STATUS_TRANSITIONS } from '../services/dispatchEngine';
import { formatHumanDateRange } from '../utils/dates';
import { useI18n } from '../utils/i18n';
import {
  AlertTriangle,
  Bell,
  Car,
  Check,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  MessageSquare,
  Navigation,
  Phone,
  ShieldCheck,
  X,
} from 'lucide-react';

interface DriverPortalViewProps {
  drivers: Driver[];
  vehicles: Vehicle[];
  bookings: Booking[];
  dispatchAssignments: DispatchAssignment[];
  driverNotifications: DriverInAppNotification[];
  currentUser: User;
  currentCompany: Company;
  settings: CompanySettings;
  onToggleDriverShift: (driverId: string, shiftStatus: DriverShiftStatus) => void;
  onToggleLocationSharing: (
    driverId: string,
    enabled: boolean,
    coords?: { lat: number; lng: number }
  ) => { ok: boolean; error?: string };
  onRespondToAssignment: (params: {
    assignmentId: string;
    decision: 'accept' | 'reject';
    rejectionReason?: string;
  }) => { success: boolean; error?: string };
  onAdvanceDispatchStatus: (params: {
    assignmentId: string;
    nextStatus: CanonicalDispatchStatus;
    note?: string;
  }) => { success: boolean; error?: string };
  onReportDelayOrIncident: (params: {
    assignmentId: string;
    delayMinutes?: number;
    delayReason?: string;
    incidentReport?: string;
    tripNotes?: string;
    vehicleBreakdown?: boolean;
  }) => void;
  onMarkNotificationRead: (notificationId: string) => void;
}

const NEXT_STEP_MAP: Partial<Record<CanonicalDispatchStatus, { next: CanonicalDispatchStatus; label: string }>> = {
  Accepted: { next: 'En route', label: 'Start En Route' },
  'En route': { next: 'Arrived', label: 'Mark Arrived at Pickup' },
  Arrived: { next: 'Passenger onboard', label: 'Confirm Passenger Onboard' },
  'Passenger onboard': { next: 'In progress', label: 'Start Trip' },
  'In progress': { next: 'Completed', label: 'Complete Trip' },
};

export const DriverPortalView: React.FC<DriverPortalViewProps> = ({
  drivers,
  vehicles,
  bookings,
  dispatchAssignments,
  driverNotifications,
  currentUser,
  currentCompany,
  settings,
  onToggleDriverShift,
  onToggleLocationSharing,
  onRespondToAssignment,
  onAdvanceDispatchStatus,
  onReportDelayOrIncident,
  onMarkNotificationRead,
}) => {
  const { tr } = useI18n();

  const defaultDriverId = useMemo(() => {
    if (currentUser.driver_id && drivers.some((d) => d.id === currentUser.driver_id)) {
      return currentUser.driver_id;
    }
    const emailMatch = drivers.find(
      (d) => d.email && d.email.toLowerCase() === currentUser.email.toLowerCase()
    );
    return emailMatch?.id || drivers[0]?.id || '';
  }, [currentUser, drivers]);

  const [selectedDriverId, setSelectedDriverId] = useState<string>(defaultDriverId);
  const activeDriver =
    drivers.find((d) => d.id === selectedDriverId) ||
    drivers.find((d) => d.id === defaultDriverId) ||
    drivers[0];

  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Delay / Incident / Note inputs per active assignment
  const [incidentOpenId, setIncidentOpenId] = useState<string | null>(null);
  const [delayMinutes, setDelayMinutes] = useState<number>(15);
  const [delayReason, setDelayReason] = useState('');
  const [incidentText, setIncidentText] = useState('');
  const [tripNoteText, setTripNoteText] = useState('');

  const driverAssignments = useMemo(() => {
    if (!activeDriver) return [];
    return dispatchAssignments.filter((a) => a.driver_id === activeDriver.id);
  }, [dispatchAssignments, activeDriver]);

  const pendingAssignments = driverAssignments.filter(
    (a) => a.status === 'Awaiting acceptance' || a.status === 'Assigned'
  );
  const activeTrips = driverAssignments.filter(
    (a) =>
      ACTIVE_DISPATCH_STATUSES.includes(a.status) &&
      a.status !== 'Awaiting acceptance' &&
      a.status !== 'Assigned'
  );
  const historyTrips = driverAssignments.filter((a) =>
    ['Completed', 'Rejected', 'Cancelled', 'Failed'].includes(a.status)
  );

  const myNotifications = useMemo(() => {
    if (!activeDriver) return [];
    return driverNotifications.filter((n) => n.driver_id === activeDriver.id);
  }, [driverNotifications, activeDriver]);

  const unreadNotifs = myNotifications.filter((n) => !n.is_read);
  const policy = settings.location_tracking_policy || 'Shift Only';

  const showFeedback = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  if (!activeDriver) {
    return (
      <div className="max-w-xl mx-auto bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-8 text-center space-y-2 kf-card">
        <Car className="w-8 h-8 mx-auto text-slate-400" />
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">No driver profile linked</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Add a driver in the Drivers section to use the mobile driver interface.
        </p>
      </div>
    );
  }

  const handleToggleGps = () => {
    const nextEnabled = !activeDriver.location_sharing_enabled;
    const res = onToggleLocationSharing(activeDriver.id, nextEnabled);
    if (!res.ok) {
      showFeedback('err', res.error || 'Could not update location sharing.');
    } else {
      showFeedback(
        'ok',
        nextEnabled ? 'Live location sharing enabled under company shift policy.' : 'Location sharing paused.'
      );
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5 pb-12">
      {/* Header & Driver Preview Selector (helpful for Dispatchers/Owners previewing mobile) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="kf-page-title text-[28px] sm:text-[34px] text-[#111B21] dark:text-white">
            {tr('Driver Mobile Portal')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {currentCompany.name} · Mobile dispatch & trip execution
          </p>
        </div>

        {currentUser.role !== 'driver' && drivers.length > 1 && (
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
              View as:
            </label>
            <select
              value={activeDriver.id}
              onChange={(e) => setSelectedDriverId(e.target.value)}
              className="bg-white dark:bg-[#1a2438] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white outline-none"
            >
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.shift_status || d.status})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-2 border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200'
          }`}
        >
          {feedback.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 1. Shift & Location Privacy Control Card */}
      <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-4 sm:p-5 space-y-4 kf-card">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Driver Duty Status
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
              {activeDriver.name}
            </h2>
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {activeDriver.phone} · License {activeDriver.license_number}
            </p>
          </div>

          <span
            className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${
              activeDriver.shift_status === 'On Shift'
                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                : activeDriver.shift_status === 'On Break'
                ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {activeDriver.shift_status || activeDriver.status}
          </span>
        </div>

        {/* Thumb-friendly 44px Shift Selector */}
        <div className="grid grid-cols-3 gap-2">
          {(['On Shift', 'On Break', 'Off Shift'] as DriverShiftStatus[]).map((st) => {
            const isSelected = (activeDriver.shift_status || 'On Shift') === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => onToggleDriverShift(activeDriver.id, st)}
                className={`min-h-[44px] rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  isSelected
                    ? st === 'On Shift'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : st === 'On Break'
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-slate-800 text-white border-slate-800 dark:bg-slate-700'
                    : 'bg-slate-50 dark:bg-[#151e30] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {st}
              </button>
            );
          })}
        </div>

        {/* Explicit Visible Location Sharing Disclosure & Toggle */}
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#151e30] border border-slate-200/80 dark:border-slate-700/75 flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <Navigation
              className={`w-4 h-4 mt-0.5 shrink-0 ${
                activeDriver.location_sharing_enabled
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-400'
              }`}
            />
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <span>Live Location Sharing</span>
                <span className="font-normal text-slate-500 dark:text-slate-400">
                  ({policy})
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {activeDriver.location_sharing_enabled
                  ? 'Visible to Dispatch while policy permits. You can pause at end of shift.'
                  : 'Paused — turn on during shift to share position with Dispatch.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleToggleGps}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold shrink-0 cursor-pointer transition-colors ${
              activeDriver.location_sharing_enabled
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-white dark:bg-[#1a2438] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            {activeDriver.location_sharing_enabled ? 'Sharing On' : 'Share Off'}
          </button>
        </div>
      </div>

      {/* 2. Unread Driver In-App Inbox */}
      {unreadNotifs.length > 0 && (
        <div className="bg-white dark:bg-[#1a2438] border border-amber-200 dark:border-amber-500/35 rounded-2xl overflow-hidden kf-card">
          <div className="px-4 py-3 bg-amber-50/70 dark:bg-amber-500/10 border-b border-amber-200/70 dark:border-amber-500/25 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
              <Bell className="w-4 h-4" />
              <span>Dispatch Alerts ({unreadNotifs.length})</span>
            </div>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-700/50">
            {unreadNotifs.slice(0, 4).map((n) => (
              <div key={n.id} className="px-4 py-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white">{n.title}</div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{n.message}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onMarkNotificationRead(n.id)}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Incoming Assignments Awaiting Acceptance */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Incoming Assignments ({pendingAssignments.length})
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Accept or decline with reason
          </span>
        </div>

        {pendingAssignments.length === 0 ? (
          <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 text-center text-xs text-slate-500 dark:text-slate-400 kf-card">
            No pending assignments awaiting your response.
          </div>
        ) : (
          pendingAssignments.map((asg) => {
            const bk = bookings.find((b) => b.id === asg.booking_id);
            const veh = vehicles.find((v) => v.id === asg.vehicle_id);
            const isRejectOpen = rejectingId === asg.id;

            return (
              <div
                key={asg.id}
                className="bg-white dark:bg-[#1a2438] border-2 border-amber-400/70 dark:border-amber-500/50 rounded-2xl p-4 sm:p-5 space-y-3.5 kf-card"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-mono font-semibold text-amber-700 dark:text-amber-300">
                      #{asg.booking_id} · {asg.service_type}
                    </span>
                    <h4 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                      {bk?.client_name || 'Guest'}
                    </h4>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300">
                    {asg.status}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#151e30] p-3 rounded-xl">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Pickup: {bk?.pickup_location || bk?.destination || 'Kigali'}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>
                      {bk ? formatHumanDateRange(bk.start_date, bk.end_date) : 'Today'}{' '}
                      {bk?.pickup_time ? `(${bk.pickup_time})` : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Car className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>
                      {veh?.model_name} (<strong className="font-mono">{veh?.plate_number}</strong>)
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>Destination: {bk?.destination || 'Kigali'}</span>
                  </div>
                </div>

                {asg.driver_can_view_customer_phone && bk?.client_phone ? (
                  <div className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Guest Phone:</span>
                    <a
                      href={`tel:${bk.client_phone}`}
                      className="font-mono font-bold text-slate-900 dark:text-white underline"
                    >
                      {bk.client_phone}
                    </a>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Guest phone masked by company policy until authorized</span>
                  </div>
                )}

                {!isRejectOpen ? (
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setRejectingId(asg.id);
                        setRejectReason('');
                      }}
                      className="min-h-[44px] rounded-xl border border-rose-200 dark:border-rose-500/40 bg-rose-50/70 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                      <span>Reject</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const res = onRespondToAssignment({
                          assignmentId: asg.id,
                          decision: 'accept',
                        });
                        if (res.success) showFeedback('ok', 'Assignment accepted! Ready to drive.');
                      }}
                      className="min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>Accept Trip</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5 pt-1 border-t border-slate-200 dark:border-slate-700/75">
                    <label className="block text-xs font-semibold text-rose-700 dark:text-rose-300">
                      Reason for declining (returns trip to dispatch queue):
                    </label>
                    <input
                      type="text"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="e.g. Shift ending, vehicle fuel check, traffic delay..."
                      className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-900 dark:text-white outline-none"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setRejectingId(null)}
                        className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={!rejectReason.trim()}
                        onClick={() => {
                          const res = onRespondToAssignment({
                            assignmentId: asg.id,
                            decision: 'reject',
                            rejectionReason: rejectReason.trim(),
                          });
                          if (res.success) {
                            setRejectingId(null);
                            showFeedback('ok', 'Declined and returned to Dispatch queue.');
                          }
                        }}
                        className="min-h-[40px] px-4 rounded-xl bg-rose-600 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                      >
                        Confirm Rejection
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* 4. Active Trips Execution */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white px-1">
          Active Trips ({activeTrips.length})
        </h3>

        {activeTrips.length === 0 ? (
          <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 text-center text-xs text-slate-500 dark:text-slate-400 kf-card">
            No accepted trips currently active.
          </div>
        ) : (
          activeTrips.map((asg) => {
            const bk = bookings.find((b) => b.id === asg.booking_id);
            const veh = vehicles.find((v) => v.id === asg.vehicle_id);
            const nextAction = NEXT_STEP_MAP[asg.status];
            const availableTransitions = DISPATCH_STATUS_TRANSITIONS[asg.status] || [];
            const isIncidentOpen = incidentOpenId === asg.id;

            return (
              <div
                key={asg.id}
                className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-4 sm:p-5 space-y-4 kf-card"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      #{asg.booking_id} · {veh?.plate_number} ({veh?.model_name})
                    </div>
                    <h4 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                      {bk?.client_name || 'Passenger'} → {bk?.destination}
                    </h4>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 shrink-0">
                    {asg.status}
                  </span>
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                  <div>
                    Pickup: <strong className="text-slate-900 dark:text-white">{bk?.pickup_location || bk?.destination}</strong>
                    {bk?.pickup_time ? ` at ${bk.pickup_time}` : ''}
                  </div>
                  {asg.driver_can_view_customer_phone && bk?.client_phone && (
                    <div>
                      Phone:{' '}
                      <a href={`tel:${bk.client_phone}`} className="font-mono font-semibold accent-text underline">
                        {bk.client_phone}
                      </a>
                    </div>
                  )}
                  {asg.delay_minutes && asg.delay_minutes > 0 && (
                    <div className="text-amber-700 dark:text-amber-300 font-medium">
                      Reported delay: +{asg.delay_minutes}m ({asg.delay_reason || 'Traffic / Flight'})
                    </div>
                  )}
                </div>

                {/* Sequential Next Step Action */}
                <div className="flex flex-wrap items-center gap-2">
                  {nextAction && (
                    <button
                      type="button"
                      onClick={() => {
                        const res = onAdvanceDispatchStatus({
                          assignmentId: asg.id,
                          nextStatus: nextAction.next,
                        });
                        if (res.success) showFeedback('ok', `Status updated to "${nextAction.next}".`);
                      }}
                      className="flex-1 min-h-[44px] px-4 rounded-xl accent-bg font-bold text-sm hover:opacity-95 cursor-pointer"
                    >
                      {nextAction.label}
                    </button>
                  )}

                  {availableTransitions.includes('Failed') && (
                    <button
                      type="button"
                      onClick={() => {
                        const res = onAdvanceDispatchStatus({
                          assignmentId: asg.id,
                          nextStatus: 'Failed',
                          note: 'Marked failed by driver in field',
                        });
                        if (res.success) showFeedback('err', 'Trip marked Failed; dispatch alerted.');
                      }}
                      className="min-h-[44px] px-3.5 rounded-xl border border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-semibold cursor-pointer"
                    >
                      Issue / Failed
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setIncidentOpenId(isIncidentOpen ? null : asg.id);
                      setDelayMinutes(asg.delay_minutes || 15);
                      setDelayReason(asg.delay_reason || '');
                      setIncidentText(asg.incident_report || '');
                      setTripNoteText(asg.trip_notes || '');
                    }}
                    className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Delay / Note</span>
                  </button>
                </div>

                {isIncidentOpen && (
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Delay (minutes)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={240}
                          value={delayMinutes}
                          onChange={(e) => setDelayMinutes(Number(e.target.value))}
                          className="w-full bg-white dark:bg-[#1a2438] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 text-slate-900 dark:text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Delay Reason
                        </label>
                        <input
                          type="text"
                          value={delayReason}
                          onChange={(e) => setDelayReason(e.target.value)}
                          placeholder="Traffic, airport customs, weather..."
                          className="w-full bg-white dark:bg-[#1a2438] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Incident Report (optional)
                      </label>
                      <input
                        type="text"
                        value={incidentText}
                        onChange={(e) => setIncidentText(e.target.value)}
                        placeholder="Vehicle issue, tire puncture, guest no-show..."
                        className="w-full bg-white dark:bg-[#1a2438] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 text-slate-900 dark:text-white"
                      />
                    </div>

                    <label className="flex items-center gap-2 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={/breakdown|mechanical|immobile|towing/i.test(incidentText)}
                        onChange={(e) => {
                          if (e.target.checked && !/breakdown|mechanical/i.test(incidentText)) {
                            setIncidentText((prev) =>
                              prev.trim()
                                ? `Mechanical breakdown: ${prev.trim()}`
                                : 'Mechanical breakdown — replacement vehicle needed immediately'
                            );
                          }
                        }}
                        className="accent-rose-600"
                      />
                      <span className="font-semibold">
                        Vehicle mechanical breakdown (ground vehicle & alert dispatch)
                      </span>
                    </label>

                    <div>
                      <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Trip Notes
                      </label>
                      <textarea
                        rows={2}
                        value={tripNoteText}
                        onChange={(e) => setTripNoteText(e.target.value)}
                        placeholder="Add odometer or drop-off details..."
                        className="w-full bg-white dark:bg-[#1a2438] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 text-slate-900 dark:text-white"
                      />
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setIncidentOpenId(null)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        Close
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const isBreakdown = /breakdown|mechanical|immobile|towing/i.test(incidentText);
                          onReportDelayOrIncident({
                            assignmentId: asg.id,
                            delayMinutes: delayMinutes || undefined,
                            delayReason: delayReason.trim() || undefined,
                            incidentReport: incidentText.trim() || undefined,
                            tripNotes: tripNoteText.trim() || undefined,
                            vehicleBreakdown: isBreakdown,
                          });
                          setIncidentOpenId(null);
                          showFeedback(
                            isBreakdown ? 'err' : 'ok',
                            isBreakdown
                              ? 'Breakdown logged — vehicle grounded and dispatch alerted for replacement.'
                              : 'Update recorded to Dispatch timeline.'
                          );
                        }}
                        className="px-3.5 py-1.5 rounded-lg accent-bg font-semibold cursor-pointer"
                      >
                        Save Report
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* 5. Assignment History */}
      <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl overflow-hidden kf-card">
        <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-700/75 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Assignment History ({historyTrips.length})
          </h3>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {activeDriver.trips_completed} lifetime trips
          </span>
        </div>
        {historyTrips.length === 0 ? (
          <div className="p-5 text-center text-xs text-slate-500 dark:text-slate-400">
            No completed or declined assignments recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-700/50">
            {historyTrips.slice(0, 10).map((asg) => {
              const bk = bookings.find((b) => b.id === asg.booking_id);
              const veh = vehicles.find((v) => v.id === asg.vehicle_id);
              return (
                <div key={asg.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">
                      #{asg.booking_id} · {bk?.client_name || 'Guest'} ({bk?.destination || 'Kigali'})
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {veh?.plate_number} · {asg.service_type}
                      {asg.rejection_reason ? ` · Declined: ${asg.rejection_reason}` : ''}
                      {asg.trip_notes ? ` · ${asg.trip_notes}` : ''}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md font-semibold shrink-0 ${
                      asg.status === 'Completed'
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {asg.status}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
