import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Wrench,
  ShieldCheck,
  FileCheck2,
  Droplets,
  AlertTriangle,
  CalendarDays,
  Plus,
  ExternalLink,
  Clock,
} from 'lucide-react';
import { MaintenanceRecord, ServiceType, Vehicle } from '../types';
import { daysDiffFromRef, formatHumanDate, getTodayIso } from '../utils/dates';
import { useI18n } from '../utils/i18n';

export type ScheduleEventCategory = 'oil_service' | 'insurance' | 'rra_inspection';

export interface MaintenanceScheduleEvent {
  id: string;
  date: string; // YYYY-MM-DD
  category: ScheduleEventCategory;
  title: string;
  subtitle: string;
  vehicleId: string;
  vehiclePlate: string;
  vehicleModel: string;
  daysFromToday: number;
  urgency: 'overdue' | 'soon' | 'upcoming' | 'done';
  maintenanceRecord?: MaintenanceRecord;
  vehicle?: Vehicle;
  recommendedServiceType: ServiceType;
}

interface MaintenanceScheduleCalendarProps {
  vehicles: Vehicle[];
  maintenance: MaintenanceRecord[];
  onScheduleServiceForVehicle: (params: {
    vehicleId: string;
    serviceType: ServiceType;
    startDate: string;
    description: string;
    status: 'Scheduled' | 'In Garage';
  }) => void;
  onViewWorkOrder: (record: MaintenanceRecord) => void;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function getCategoryMeta(category: ScheduleEventCategory) {
  if (category === 'oil_service') {
    return {
      label: 'Oil & Service',
      icon: Droplets,
      chipBg: 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/35 text-amber-800 dark:text-amber-200',
      dot: 'bg-amber-500',
      activeFilter: 'bg-amber-600 text-white border-amber-600',
    };
  }
  if (category === 'insurance') {
    return {
      label: 'Insurance',
      icon: ShieldCheck,
      chipBg: 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-500/35 text-indigo-800 dark:text-indigo-200',
      dot: 'bg-indigo-500',
      activeFilter: 'bg-indigo-600 text-white border-indigo-600',
    };
  }
  return {
    label: 'RRA Inspection',
    icon: FileCheck2,
    chipBg: 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/35 text-emerald-800 dark:text-emerald-200',
    dot: 'bg-emerald-500',
    activeFilter: 'bg-emerald-600 text-white border-emerald-600',
  };
}

function computeUrgency(
  daysFromToday: number,
  isDone?: boolean
): MaintenanceScheduleEvent['urgency'] {
  if (isDone) return 'done';
  if (daysFromToday < 0) return 'overdue';
  if (daysFromToday <= 14) return 'soon';
  return 'upcoming';
}

function formatDueBadge(event: MaintenanceScheduleEvent): string {
  if (event.urgency === 'done') return 'Completed';
  if (event.daysFromToday < 0) {
    const d = Math.abs(event.daysFromToday);
    return `Overdue ${d}d`;
  }
  if (event.daysFromToday === 0) return 'Due today';
  return `In ${event.daysFromToday}d`;
}

export const MaintenanceScheduleCalendar: React.FC<MaintenanceScheduleCalendarProps> = ({
  vehicles,
  maintenance,
  onScheduleServiceForVehicle,
  onViewWorkOrder,
}) => {
  const { tr } = useI18n();
  const todayIso = useMemo(() => getTodayIso(), []);
  const initialDate = useMemo(() => new Date(`${todayIso}T00:00:00`), [todayIso]);

  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [selectedDateIso, setSelectedDateIso] = useState(todayIso);
  const [categoryFilter, setCategoryFilter] = useState<'all' | ScheduleEventCategory>('all');

  const allEvents = useMemo<MaintenanceScheduleEvent[]>(() => {
    const items: MaintenanceScheduleEvent[] = [];
    const activeVehicles = vehicles.filter((v) => !v.is_archived && v.status !== 'Archived');
    const vehicleMap = new Map(vehicles.map((v) => [v.id, v]));

    // 1. Oil Changes & Maintenance Records
    for (const rec of maintenance) {
      const dateStr = (rec.start_date || rec.expected_completion_date || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) continue;
      const days = daysDiffFromRef(dateStr, todayIso) ?? 0;
      const isDone = rec.status === 'Completed';
      const isOil = rec.service_type === 'Oil & Filter Change';
      const veh = vehicleMap.get(rec.vehicle_id);
      items.push({
        id: `mnt-${rec.id}`,
        date: dateStr,
        category: 'oil_service',
        title: isOil ? `Oil Change · ${rec.vehicle_plate}` : `${rec.service_type} · ${rec.vehicle_plate}`,
        subtitle: `${rec.vehicle_model} • ${rec.garage_name || 'Garage'} • ${rec.status}`,
        vehicleId: rec.vehicle_id,
        vehiclePlate: rec.vehicle_plate,
        vehicleModel: rec.vehicle_model,
        daysFromToday: days,
        urgency: computeUrgency(days, isDone),
        maintenanceRecord: rec,
        vehicle: veh,
        recommendedServiceType: rec.service_type,
      });
    }

    // 2. Insurance Renewals & RRA / Contrôle Technique Expiry
    for (const veh of activeVehicles) {
      if (veh.insurance_expiry && /^\d{4}-\d{2}-\d{2}$/.test(veh.insurance_expiry.slice(0, 10))) {
        const insDate = veh.insurance_expiry.slice(0, 10);
        const days = daysDiffFromRef(insDate, todayIso) ?? 0;
        items.push({
          id: `ins-${veh.id}-${insDate}`,
          date: insDate,
          category: 'insurance',
          title: `Insurance Renewal · ${veh.plate_number}`,
          subtitle: `${veh.model_name} • Policy expires ${formatHumanDate(insDate)}`,
          vehicleId: veh.id,
          vehiclePlate: veh.plate_number,
          vehicleModel: veh.model_name,
          daysFromToday: days,
          urgency: computeUrgency(days),
          vehicle: veh,
          recommendedServiceType: 'General Inspection',
        });
      }

      if (
        veh.controle_technique_expiry &&
        /^\d{4}-\d{2}-\d{2}$/.test(veh.controle_technique_expiry.slice(0, 10))
      ) {
        const ctDate = veh.controle_technique_expiry.slice(0, 10);
        const days = daysDiffFromRef(ctDate, todayIso) ?? 0;
        items.push({
          id: `ct-${veh.id}-${ctDate}`,
          date: ctDate,
          category: 'rra_inspection',
          title: `RRA Inspection · ${veh.plate_number}`,
          subtitle: `${veh.model_name} • Contrôle Technique expires ${formatHumanDate(ctDate)}`,
          vehicleId: veh.id,
          vehiclePlate: veh.plate_number,
          vehicleModel: veh.model_name,
          daysFromToday: days,
          urgency: computeUrgency(days),
          vehicle: veh,
          recommendedServiceType: 'Contrôle Technique Prep',
        });
      }
    }

    return items.sort((a, b) => a.date.localeCompare(b.date));
  }, [vehicles, maintenance, todayIso]);

  const filteredEvents = useMemo(() => {
    if (categoryFilter === 'all') return allEvents;
    return allEvents.filter((e) => e.category === categoryFilter);
  }, [allEvents, categoryFilter]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, MaintenanceScheduleEvent[]>();
    for (const ev of filteredEvents) {
      const list = map.get(ev.date) || [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [filteredEvents]);

  const monthKeyPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
  const monthSummary = useMemo(() => {
    const inMonth = allEvents.filter((e) => e.date.startsWith(monthKeyPrefix));
    return {
      oil: inMonth.filter((e) => e.category === 'oil_service').length,
      insurance: inMonth.filter((e) => e.category === 'insurance').length,
      rra: inMonth.filter((e) => e.category === 'rra_inspection').length,
      overdue: allEvents.filter((e) => e.urgency === 'overdue').length,
    };
  }, [allEvents, monthKeyPrefix]);

  const upcomingThirtyDays = useMemo(
    () =>
      filteredEvents
        .filter((e) => e.urgency !== 'done' && e.daysFromToday <= 30)
        .sort((a, b) => a.daysFromToday - b.daysFromToday)
        .slice(0, 12),
    [filteredEvents]
  );

  // Calendar grid cells (Monday-first)
  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const jsDay = firstOfMonth.getDay(); // 0 = Sun
    const mondayOffset = (jsDay + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthLastDay = new Date(viewYear, viewMonth, 0).getDate();

    const cells: Array<{
      dateIso: string;
      dayNum: number;
      inCurrentMonth: boolean;
    }> = [];

    for (let i = mondayOffset - 1; i >= 0; i--) {
      const d = prevMonthLastDay - i;
      const prevDate = new Date(viewYear, viewMonth - 1, d);
      cells.push({
        dateIso: toIsoDate(prevDate.getFullYear(), prevDate.getMonth(), d),
        dayNum: d,
        inCurrentMonth: false,
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        dateIso: toIsoDate(viewYear, viewMonth, d),
        dayNum: d,
        inCurrentMonth: true,
      });
    }

    const remainder = cells.length % 7;
    if (remainder > 0) {
      const nextCount = 7 - remainder;
      for (let d = 1; d <= nextCount; d++) {
        const nextDate = new Date(viewYear, viewMonth + 1, d);
        cells.push({
          dateIso: toIsoDate(nextDate.getFullYear(), nextDate.getMonth(), d),
          dayNum: d,
          inCurrentMonth: false,
        });
      }
    }

    return cells;
  }, [viewYear, viewMonth]);

  const selectedDayEvents = eventsByDate.get(selectedDateIso) || [];

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const jumpToDate = (iso: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
    const d = new Date(`${iso}T00:00:00`);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setSelectedDateIso(iso);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar: Month Navigation & Category Filters */}
      <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-4 sm:p-5 kf-card space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-[#151e30]">
              <button
                type="button"
                onClick={goPrevMonth}
                aria-label="Previous month"
                className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => jumpToDate(todayIso)}
                className="px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 border-x border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
              >
                {tr('Today')}
              </button>
              <button
                type="button"
                onClick={goNextMonth}
                aria-label="Next month"
                className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#111B21] dark:text-white font-display">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </h2>
            {monthSummary.overdue > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-bold">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>{monthSummary.overdue} overdue</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `All (${allEvents.filter((e) => e.date.startsWith(monthKeyPrefix)).length})` },
                { id: 'oil_service', label: `Oil & Service (${monthSummary.oil})` },
                { id: 'insurance', label: `Insurance (${monthSummary.insurance})` },
                { id: 'rra_inspection', label: `RRA Inspection (${monthSummary.rra})` },
              ] as const
            ).map((chip) => {
              const active = categoryFilter === chip.id;
              const activeCls =
                chip.id === 'all'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                  : getCategoryMeta(chip.id).activeFilter;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setCategoryFilter(chip.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    active
                      ? activeCls
                      : 'bg-white dark:bg-[#151e30] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Color Legend */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-700/60 pt-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            Oil changes & garage service
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
            Insurance renewals
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            Technical inspection (RRA / Contrôle Technique)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
            Overdue alert
          </span>
        </div>
      </div>

      {/* Main Split: Calendar Grid + Selected Day Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* 7-Column Calendar Grid */}
        <div className="xl:col-span-8 bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl overflow-hidden kf-card">
          <div className="grid grid-cols-7 border-b border-slate-200/80 dark:border-slate-700/75 bg-slate-50/90 dark:bg-[#151e30]">
            {WEEKDAYS.map((wd) => (
              <div
                key={wd}
                className="py-2.5 px-1 sm:px-2 text-center text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-700/60">
            {calendarCells.map((cell) => {
              const dayEvents = eventsByDate.get(cell.dateIso) || [];
              const isToday = cell.dateIso === todayIso;
              const isSelected = cell.dateIso === selectedDateIso;
              const hasOverdue = dayEvents.some((e) => e.urgency === 'overdue');
              const visibleEvents = dayEvents.slice(0, 2);
              const overflowCount = dayEvents.length - visibleEvents.length;

              return (
                <button
                  key={cell.dateIso}
                  type="button"
                  onClick={() => setSelectedDateIso(cell.dateIso)}
                  className={`min-h-[76px] sm:min-h-[108px] p-1.5 sm:p-2 text-left flex flex-col gap-1 transition-colors cursor-pointer align-top focus:outline-none ${
                    !cell.inCurrentMonth
                      ? 'bg-slate-50/70 dark:bg-[#111927]/60 text-slate-400 dark:text-slate-600'
                      : 'bg-white dark:bg-[#1a2438] hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  } ${
                    isSelected
                      ? 'ring-2 ring-inset ring-emerald-500 bg-emerald-50/30 dark:bg-emerald-500/10'
                      : ''
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${
                        isToday
                          ? 'bg-emerald-600 text-white'
                          : cell.inCurrentMonth
                          ? 'text-slate-800 dark:text-slate-200'
                          : 'text-slate-400 dark:text-slate-600'
                      }`}
                    >
                      {cell.dayNum}
                    </span>
                    {hasOverdue && (
                      <span
                        className="w-2 h-2 rounded-full bg-rose-500 shrink-0"
                        title="Overdue item on this date"
                      />
                    )}
                  </div>

                  {/* Desktop pills */}
                  <div className="hidden sm:flex flex-col gap-1 w-full">
                    {visibleEvents.map((ev) => {
                      const meta = getCategoryMeta(ev.category);
                      const pillCls =
                        ev.urgency === 'overdue'
                          ? 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-200'
                          : meta.chipBg;
                      return (
                        <div
                          key={ev.id}
                          title={ev.title}
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold leading-tight truncate ${pillCls}`}
                        >
                          {ev.category === 'oil_service'
                            ? ev.vehiclePlate
                            : ev.category === 'insurance'
                            ? `INS ${ev.vehiclePlate}`
                            : `RRA ${ev.vehiclePlate}`}
                        </div>
                      );
                    })}
                    {overflowCount > 0 && (
                      <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 px-1">
                        +{overflowCount} more
                      </div>
                    )}
                  </div>

                  {/* Mobile dots */}
                  {dayEvents.length > 0 && (
                    <div className="flex sm:hidden flex-wrap gap-1 mt-auto pt-1">
                      {dayEvents.slice(0, 4).map((ev) => {
                        const meta = getCategoryMeta(ev.category);
                        return (
                          <span
                            key={ev.id}
                            className={`w-2 h-2 rounded-full ${
                              ev.urgency === 'overdue' ? 'bg-rose-500' : meta.dot
                            }`}
                          />
                        );
                      })}
                      {dayEvents.length > 4 && (
                        <span className="text-[9px] font-bold text-slate-500">
                          +{dayEvents.length - 4}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Details Panel */}
        <div className="xl:col-span-4 space-y-4">
          <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl overflow-hidden kf-card">
            <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-700/75 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <CalendarDays className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Selected Day</span>
                </div>
                <h3 className="text-base font-extrabold text-[#111B21] dark:text-white mt-0.5 truncate">
                  {formatHumanDate(selectedDateIso)}
                </h3>
              </div>
              {vehicles.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onScheduleServiceForVehicle({
                      vehicleId: vehicles[0].id,
                      serviceType: 'Oil & Filter Change',
                      startDate: selectedDateIso,
                      description: '',
                      status: 'Scheduled',
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shrink-0 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Plan</span>
                </button>
              )}
            </div>

            {selectedDayEvents.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <Wrench className="w-6 h-6 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  No oil changes, insurance, or RRA inspections due.
                </p>
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  Click any marked day or press Plan to schedule service.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-700/60">
                {selectedDayEvents.map((ev) => {
                  const meta = getCategoryMeta(ev.category);
                  const Icon = meta.icon;
                  return (
                    <div key={ev.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${
                              ev.urgency === 'overdue'
                                ? 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/35 text-rose-600 dark:text-rose-300'
                                : meta.chipBg
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                              {ev.title}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              {ev.subtitle}
                            </div>
                          </div>
                        </div>

                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                            ev.urgency === 'overdue'
                              ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                              : ev.urgency === 'soon'
                              ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                              : ev.urgency === 'done'
                              ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {formatDueBadge(ev)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pl-10">
                        {ev.maintenanceRecord ? (
                          <button
                            type="button"
                            onClick={() => onViewWorkOrder(ev.maintenanceRecord!)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Open Work Order</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onScheduleServiceForVehicle({
                                vehicleId: ev.vehicleId,
                                serviceType: ev.recommendedServiceType,
                                startDate: ev.date >= todayIso ? ev.date : todayIso,
                                description:
                                  ev.category === 'rra_inspection'
                                    ? `Prepare ${ev.vehiclePlate} for RRA Contrôle Technique renewal (expires ${ev.date}).`
                                    : `Insurance renewal check for ${ev.vehiclePlate} (expires ${ev.date}).`,
                                status: ev.daysFromToday <= 0 ? 'In Garage' : 'Scheduled',
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <Wrench className="w-3 h-3" />
                            <span>
                              {ev.category === 'rra_inspection'
                                ? 'Schedule Inspection Prep'
                                : 'Log Renewal Job'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Upcoming Next 30 Days & Overdue */}
          <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl overflow-hidden kf-card">
            <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-700/75 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <Clock className="w-3.5 h-3.5 text-amber-500" />
                <span>Next 30 Days & Overdue</span>
              </div>
              <span className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400">
                {upcomingThirtyDays.length}
              </span>
            </div>

            {upcomingThirtyDays.length === 0 ? (
              <div className="p-5 text-xs text-slate-500 dark:text-slate-400 text-center">
                Everything is up to date for the next 30 days.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-700/60 max-h-[300px] overflow-y-auto">
                {upcomingThirtyDays.map((ev) => {
                  const meta = getCategoryMeta(ev.category);
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => jumpToDate(ev.date)}
                      className="w-full px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                            ev.urgency === 'overdue' ? 'bg-rose-500' : meta.dot
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {ev.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {formatHumanDate(ev.date)} · {meta.label}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${
                          ev.urgency === 'overdue'
                            ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                            : 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {formatDueBadge(ev)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
