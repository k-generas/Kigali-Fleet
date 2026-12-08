import {
  Booking,
  Customer,
  Driver,
  ExpenseRecord,
  MaintenanceRecord,
  PaymentRecord,
  Vehicle,
  VehicleCategory,
} from '../types';

export type ReportPeriodPreset =
  | 'this_month'
  | 'last_month'
  | 'last_30_days'
  | 'this_quarter'
  | 'this_year'
  | 'custom'
  | 'all_time';

export type RevenueBasis = 'collected' | 'billed';

export type ServiceClassification =
  | 'Airport Transfer'
  | 'Safari & Park Tours'
  | 'Group & Summit Charter'
  | 'Corporate & City Rental';

export interface ReportFilterOptions {
  period: ReportPeriodPreset;
  customStart?: string;
  customEnd?: string;
  branch?: string; // 'all' or exact Vehicle.location
  vehicleId?: string; // 'all' or vehicle id
  category?: 'all' | VehicleCategory;
  serviceType?: 'all' | ServiceClassification;
  revenueBasis?: RevenueBasis;
  referenceDate?: string; // YYYY-MM-DD override for deterministic testing
}

export interface AnalyticsInput {
  vehicles: Vehicle[];
  drivers: Driver[];
  bookings: Booking[];
  payments: PaymentRecord[];
  expenses: ExpenseRecord[];
  maintenance: MaintenanceRecord[];
  customers: Customer[];
}

export interface ResolvedPeriod {
  preset: ReportPeriodPreset;
  startDate: string;
  endDate: string;
  days: number;
  label: string;
  comparisonLabel: string;
  priorStartDate: string | null;
  priorEndDate: string | null;
}

export interface GrowthMetricDelta {
  key: string;
  label: string;
  unit: 'currency' | 'count' | 'percent';
  current: number;
  previous: number | null;
  deltaAbs: number | null;
  deltaPct: number | null;
  status: 'ok' | 'no_prior_data' | 'zero_base';
}

export interface GrowthSnapshot {
  label: string;
  currentRangeLabel: string;
  priorRangeLabel: string;
  hasPriorData: boolean;
  metrics: {
    revenue: GrowthMetricDelta;
    operatingProfit: GrowthMetricDelta;
    operatingCosts: GrowthMetricDelta;
    bookings: GrowthMetricDelta;
    completedTrips: GrowthMetricDelta;
    utilizationPct: GrowthMetricDelta;
    customers: GrowthMetricDelta;
  };
}

export interface MonthlyRevenuePoint {
  monthKey: string;
  label: string;
  recognizedRevenueRwf: number;
  collectedRevenueRwf: number;
  billedRevenueRwf: number;
  priorRevenueRwf: number | null;
}

export interface MonthlyProfitabilityPoint {
  monthKey: string;
  label: string;
  revenueRwf: number;
  expensesRwf: number;
  maintenanceRwf: number;
  totalCostsRwf: number;
  operatingProfitRwf: number;
  operatingMarginPct: number | null;
}

export interface MonthlyUtilizationPoint {
  monthKey: string;
  label: string;
  utilizationPct: number;
  activeTripDays: number;
  maintenanceDays: number;
  idleDays: number;
  availableDays: number;
}

export interface MonthlyBookingPoint {
  monthKey: string;
  label: string;
  total: number;
  completed: number;
  active: number;
  cancelled: number;
  completionRatePct: number | null;
  avgBookingValueRwf: number;
}

export interface MonthlyCustomerPoint {
  monthKey: string;
  label: string;
  newCustomers: number;
  returningCustomers: number;
  totalActive: number;
}

export interface ServiceShareRow {
  service: string;
  bookingsCount: number;
  billedRevenueRwf: number;
  sharePct: number;
  avgBookingValueRwf: number;
}

export interface VehicleAnalyticsRow {
  id: string;
  plateNumber: string;
  modelName: string;
  category: VehicleCategory;
  branch: string;
  dailyRateRwf: number;
  currentStatus: Vehicle['status'];
  bookingsCount: number;
  completedCount: number;
  cancelledCount: number;
  activeTripDays: number;
  maintenanceDays: number;
  availableDays: number;
  idleDays: number;
  utilizationPct: number;
  operationalUtilizationPct: number;
  billedRevenueRwf: number;
  collectedAllocatedRwf: number;
  directExpensesRwf: number;
  maintenanceCostRwf: number;
  totalDirectCostRwf: number;
  operatingProfitRwf: number;
  operatingMarginPct: number | null;
}

export interface DriverAnalyticsRow {
  id: string;
  name: string;
  phone: string;
  language: string;
  status: Driver['status'];
  rating: number;
  lifetimeTrips: number;
  periodBookingsCount: number;
  periodCompletedCount: number;
  periodCancelledCount: number;
  activeDays: number;
  revenueGeneratedRwf: number;
}

export interface BranchAnalyticsRow {
  branch: string;
  vehicleCount: number;
  bookingsCount: number;
  activeTripDays: number;
  capacityDays: number;
  utilizationPct: number;
  billedRevenueRwf: number;
  directCostsRwf: number;
  operatingProfitRwf: number;
}

export interface ExpenseCategoryRow {
  category: string;
  count: number;
  totalRwf: number;
  paidOrApprovedRwf: number;
  pendingRwf: number;
  sharePct: number;
}

export interface MaintenanceTypeRow {
  serviceType: string;
  count: number;
  costRwf: number;
  sharePct: number;
}

export interface PaymentChannelRow {
  channel: string;
  count: number;
  collectedRwf: number;
  sharePct: number;
}

export interface BusinessInsight {
  id: string;
  severity: 'positive' | 'warning' | 'risk' | 'info';
  title: string;
  detail: string;
  metricValue?: string;
  actionLabel?: string;
  targetTab?: string;
}

export interface BusinessAnalyticsResult {
  period: ResolvedPeriod;
  revenueBasis: RevenueBasis;
  isVehicleScoped: boolean;
  availableBranches: string[];
  summary: {
    collectedRevenueRwf: number;
    billedRevenueRwf: number;
    recognizedRevenueRwf: number;
    collectionRatePct: number | null;
    vatIncludedRwf: number;
    revenueExVatRwf: number;
    operatingExpensesRwf: number;
    approvedOrPaidExpensesRwf: number;
    pendingExpensesRwf: number;
    rejectedExpensesCount: number;
    rejectedExpensesRwf: number;
    maintenanceCostRwf: number;
    totalCostsRwf: number;
    operatingProfitRwf: number;
    operatingMarginPct: number | null;
    outstandingBalanceRwf: number;
    ledgerUnpaidRwf: number;
    unbilledBookingsRwf: number;
    overdueInvoicesCount: number;
    overdueBalanceRwf: number;
    refundedCount: number;
    refundedAmountRwf: number;
    fleetCount: number;
    fleetCapacityDays: number;
    activeTripDays: number;
    maintenanceDowntimeDays: number;
    availableFleetDays: number;
    idleDays: number;
    utilizationPct: number;
    operationalUtilizationPct: number;
    totalBookingsCount: number;
    completedBookingsCount: number;
    activeBookingsCount: number;
    cancelledBookingsCount: number;
    cancelledLostValueRwf: number;
    completionRatePct: number | null;
    cancellationRatePct: number | null;
    avgBookingValueRwf: number;
    distinctCustomersInPeriod: number;
    newCustomersInPeriod: number;
    returningCustomersInPeriod: number;
    repeatCustomersOverall: number;
    repeatBookingRatePct: number | null;
  };
  growth: {
    selectedVsPrior: GrowthSnapshot;
    mom: GrowthSnapshot;
    qoq: GrowthSnapshot;
    yoy: GrowthSnapshot;
  };
  charts: {
    revenueGrowth: MonthlyRevenuePoint[];
    bestMonth: MonthlyRevenuePoint | null;
    worstMonth: MonthlyRevenuePoint | null;
    profitabilitySeries: MonthlyProfitabilityPoint[];
    utilizationSeries: MonthlyUtilizationPoint[];
    bookingGrowthSeries: MonthlyBookingPoint[];
    sourceBreakdown: { source: string; count: number; billedRevenueRwf: number; sharePct: number }[];
    serviceRevenue: {
      byTripService: ServiceShareRow[];
      byDeliveryMode: ServiceShareRow[];
      byVehicleClass: ServiceShareRow[];
    };
    customerGrowthSeries: MonthlyCustomerPoint[];
    customerSegments: { segment: string; count: number; totalSpentRwf: number; sharePct: number }[];
  };
  reports: {
    vehiclePerformance: VehicleAnalyticsRow[];
    underperformingVehicles: VehicleAnalyticsRow[];
    driverPerformance: DriverAnalyticsRow[];
    branchPerformance: BranchAnalyticsRow[];
    paymentChannels: PaymentChannelRow[];
    outstandingRecords: {
      id: string;
      bookingId: string;
      customerName: string;
      date: string;
      expectedRwf: number;
      paidRwf: number;
      balanceRwf: number;
      status: string;
      isOverdue: boolean;
      paymentMethod: string;
    }[];
    refundedRecords: PaymentRecord[];
    expenseBreakdownByCategory: ExpenseCategoryRow[];
    maintenanceByType: MaintenanceTypeRow[];
    cancelledBookings: Booking[];
  };
  insights: BusinessInsight[];
}

const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export function parseIsoDay(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (match) {
    const y = Number(match[1]);
    const m = Number(match[2]);
    const d = Number(match[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${match[1]}-${match[2]}-${match[3]}`;
    }
    if (y > 0) return null;
  }
  const dt = new Date(trimmed);
  if (Number.isNaN(dt.getTime())) return null;
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function toUtcDayNumber(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

export function fromUtcDayNumber(dayNum: number): string {
  const dt = new Date(dayNum * 86400000);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getLastDayOfMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

function formatYmd(year: number, month1To12: number, day: number): string {
  return `${year}-${String(month1To12).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return monthKey;
  return `${MONTHS_SHORT[m - 1]} ${y}`;
}

function formatShortHuman(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  return `${d} ${MONTHS_SHORT[m - 1]} ${y}`;
}

export function getTodayYmd(referenceDate?: string): string {
  const parsed = parseIsoDay(referenceDate);
  if (parsed) return parsed;
  const now = new Date();
  return formatYmd(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function countOverlapDays(
  aStartYmd: string,
  aEndYmd: string,
  bStartYmd: string,
  bEndYmd: string
): number {
  const aS = toUtcDayNumber(aStartYmd);
  const aE = Math.max(aS, toUtcDayNumber(aEndYmd));
  const bS = toUtcDayNumber(bStartYmd);
  const bE = Math.max(bS, toUtcDayNumber(bEndYmd));
  const start = Math.max(aS, bS);
  const end = Math.min(aE, bE);
  return end >= start ? end - start + 1 : 0;
}

export function mergeIntervalDayCount(intervals: Array<{ start: number; end: number }>): number {
  if (intervals.length === 0) return 0;
  const sorted = [...intervals]
    .map((iv) => ({ start: Math.min(iv.start, iv.end), end: Math.max(iv.start, iv.end) }))
    .sort((a, b) => a.start - b.start);

  let total = 0;
  let curStart = sorted[0].start;
  let curEnd = sorted[0].end;

  for (let i = 1; i < sorted.length; i++) {
    const next = sorted[i];
    if (next.start <= curEnd + 1) {
      curEnd = Math.max(curEnd, next.end);
    } else {
      total += curEnd - curStart + 1;
      curStart = next.start;
      curEnd = next.end;
    }
  }
  total += curEnd - curStart + 1;
  return total;
}

/**
 * Counts days in `candidateIntervals` that do NOT overlap with `blockedIntervals`.
 */
function countNonOverlappingDays(
  candidateIntervals: Array<{ start: number; end: number }>,
  blockedIntervals: Array<{ start: number; end: number }>
): number {
  if (candidateIntervals.length === 0) return 0;
  const candDays = new Set<number>();
  for (const iv of candidateIntervals) {
    const s = Math.min(iv.start, iv.end);
    const e = Math.max(iv.start, iv.end);
    for (let d = s; d <= e; d++) candDays.add(d);
  }
  for (const iv of blockedIntervals) {
    const s = Math.min(iv.start, iv.end);
    const e = Math.max(iv.start, iv.end);
    for (let d = s; d <= e; d++) candDays.delete(d);
  }
  return candDays.size;
}

export function resolveReportPeriod(
  preset: ReportPeriodPreset,
  input: AnalyticsInput,
  options?: { customStart?: string; customEnd?: string; referenceDate?: string }
): ResolvedPeriod {
  const refYmd = getTodayYmd(options?.referenceDate);
  const [refY, refM] = refYmd.split('-').map(Number);

  if (preset === 'this_month') {
    const startDate = formatYmd(refY, refM, 1);
    const endDate = formatYmd(refY, refM, getLastDayOfMonth(refY, refM));
    const prevY = refM === 1 ? refY - 1 : refY;
    const prevM = refM === 1 ? 12 : refM - 1;
    const priorStartDate = formatYmd(prevY, prevM, 1);
    const priorEndDate = formatYmd(prevY, prevM, getLastDayOfMonth(prevY, prevM));
    return {
      preset,
      startDate,
      endDate,
      days: toUtcDayNumber(endDate) - toUtcDayNumber(startDate) + 1,
      label: formatMonthLabel(`${refY}-${String(refM).padStart(2, '0')}`),
      comparisonLabel: `vs ${formatMonthLabel(`${prevY}-${String(prevM).padStart(2, '0')}`)} (MoM)`,
      priorStartDate,
      priorEndDate,
    };
  }

  if (preset === 'last_month') {
    const curY = refM === 1 ? refY - 1 : refY;
    const curM = refM === 1 ? 12 : refM - 1;
    const startDate = formatYmd(curY, curM, 1);
    const endDate = formatYmd(curY, curM, getLastDayOfMonth(curY, curM));
    const prevY = curM === 1 ? curY - 1 : curY;
    const prevM = curM === 1 ? 12 : curM - 1;
    const priorStartDate = formatYmd(prevY, prevM, 1);
    const priorEndDate = formatYmd(prevY, prevM, getLastDayOfMonth(prevY, prevM));
    return {
      preset,
      startDate,
      endDate,
      days: toUtcDayNumber(endDate) - toUtcDayNumber(startDate) + 1,
      label: formatMonthLabel(`${curY}-${String(curM).padStart(2, '0')}`),
      comparisonLabel: `vs ${formatMonthLabel(`${prevY}-${String(prevM).padStart(2, '0')}`)} (MoM)`,
      priorStartDate,
      priorEndDate,
    };
  }

  if (preset === 'last_30_days') {
    const endNum = toUtcDayNumber(refYmd);
    const startNum = endNum - 29;
    const priorEndNum = startNum - 1;
    const priorStartNum = priorEndNum - 29;
    const startDate = fromUtcDayNumber(startNum);
    const endDate = fromUtcDayNumber(endNum);
    return {
      preset,
      startDate,
      endDate,
      days: 30,
      label: 'Last 30 Days',
      comparisonLabel: 'vs Prior 30 Days',
      priorStartDate: fromUtcDayNumber(priorStartNum),
      priorEndDate: fromUtcDayNumber(priorEndNum),
    };
  }

  if (preset === 'this_quarter') {
    const q = Math.floor((refM - 1) / 3) + 1;
    const qStartM = (q - 1) * 3 + 1;
    const qEndM = qStartM + 2;
    const startDate = formatYmd(refY, qStartM, 1);
    const endDate = formatYmd(refY, qEndM, getLastDayOfMonth(refY, qEndM));

    const prevQ = q === 1 ? 4 : q - 1;
    const prevQY = q === 1 ? refY - 1 : refY;
    const prevQStartM = (prevQ - 1) * 3 + 1;
    const prevQEndM = prevQStartM + 2;
    const priorStartDate = formatYmd(prevQY, prevQStartM, 1);
    const priorEndDate = formatYmd(prevQY, prevQEndM, getLastDayOfMonth(prevQY, prevQEndM));
    return {
      preset,
      startDate,
      endDate,
      days: toUtcDayNumber(endDate) - toUtcDayNumber(startDate) + 1,
      label: `Q${q} ${refY}`,
      comparisonLabel: `vs Q${prevQ} ${prevQY} (QoQ)`,
      priorStartDate,
      priorEndDate,
    };
  }

  if (preset === 'this_year') {
    const startDate = formatYmd(refY, 1, 1);
    const endDate = formatYmd(refY, 12, 31);
    const priorStartDate = formatYmd(refY - 1, 1, 1);
    const priorEndDate = formatYmd(refY - 1, 12, 31);
    return {
      preset,
      startDate,
      endDate,
      days: toUtcDayNumber(endDate) - toUtcDayNumber(startDate) + 1,
      label: `Year ${refY}`,
      comparisonLabel: `vs ${refY - 1} (YoY)`,
      priorStartDate,
      priorEndDate,
    };
  }

  if (preset === 'custom') {
    const cStart = parseIsoDay(options?.customStart) || fromUtcDayNumber(toUtcDayNumber(refYmd) - 29);
    const cEnd = parseIsoDay(options?.customEnd) || refYmd;
    const startDate = cStart <= cEnd ? cStart : cEnd;
    const endDate = cStart <= cEnd ? cEnd : cStart;
    const days = Math.max(1, toUtcDayNumber(endDate) - toUtcDayNumber(startDate) + 1);
    const priorEndNum = toUtcDayNumber(startDate) - 1;
    const priorStartNum = priorEndNum - (days - 1);
    return {
      preset,
      startDate,
      endDate,
      days,
      label: `${formatShortHuman(startDate)} – ${formatShortHuman(endDate)}`,
      comparisonLabel: `vs Prior ${days}d Window`,
      priorStartDate: fromUtcDayNumber(priorStartNum),
      priorEndDate: fromUtcDayNumber(priorEndNum),
    };
  }

  // 'all_time'
  const dates: string[] = [];
  input.bookings.forEach((b) => {
    const s = parseIsoDay(b.start_date);
    const e = parseIsoDay(b.end_date);
    if (s) dates.push(s);
    if (e) dates.push(e);
  });
  input.payments.forEach((p) => {
    const d = parseIsoDay(p.date);
    if (d) dates.push(d);
  });
  input.expenses.forEach((e) => {
    const d = parseIsoDay(e.date);
    if (d) dates.push(d);
  });
  input.maintenance.forEach((m) => {
    const s = parseIsoDay(m.start_date);
    if (s) dates.push(s);
  });

  if (dates.length === 0) {
    return {
      preset: 'all_time',
      startDate: formatYmd(refY, refM, 1),
      endDate: refYmd,
      days: toUtcDayNumber(refYmd) - toUtcDayNumber(formatYmd(refY, refM, 1)) + 1,
      label: 'All Time',
      comparisonLabel: 'No prior window (All Time)',
      priorStartDate: null,
      priorEndDate: null,
    };
  }

  dates.sort();
  const minDate = dates[0];
  const maxDate = dates[dates.length - 1] > refYmd ? dates[dates.length - 1] : refYmd;
  const days = Math.max(1, toUtcDayNumber(maxDate) - toUtcDayNumber(minDate) + 1);
  return {
    preset: 'all_time',
    startDate: minDate,
    endDate: maxDate,
    days,
    label: 'All Time',
    comparisonLabel: 'No prior window (All Time)',
    priorStartDate: null,
    priorEndDate: null,
  };
}

/**
 * Picks an intelligent initial period preset so companies with recent quarterly
 * activity do not greet owners with an empty month when records exist in the active quarter.
 */
export function suggestDefaultPeriod(input: AnalyticsInput, referenceDate?: string): ReportPeriodPreset {
  const hasAny =
    input.bookings.length > 0 ||
    input.payments.length > 0 ||
    input.expenses.length > 0 ||
    input.maintenance.length > 0;
  if (!hasAny) return 'this_month';

  const countInWindow = (startDate: string, endDate: string): number => {
    let n = 0;
    for (const b of input.bookings) {
      const s = parseIsoDay(b.start_date);
      if (s && s >= startDate && s <= endDate) n++;
    }
    for (const p of input.payments) {
      const d = parseIsoDay(p.date);
      if (d && d >= startDate && d <= endDate) n++;
    }
    for (const e of input.expenses) {
      const d = parseIsoDay(e.date);
      if (d && d >= startDate && d <= endDate) n++;
    }
    for (const m of input.maintenance) {
      const d = parseIsoDay(m.start_date);
      if (d && d >= startDate && d <= endDate) n++;
    }
    return n;
  };

  const month = resolveReportPeriod('this_month', input, { referenceDate });
  if (countInWindow(month.startDate, month.endDate) > 0) return 'this_month';

  const quarter = resolveReportPeriod('this_quarter', input, { referenceDate });
  if (countInWindow(quarter.startDate, quarter.endDate) > 0) return 'this_quarter';

  const year = resolveReportPeriod('this_year', input, { referenceDate });
  if (countInWindow(year.startDate, year.endDate) > 0) return 'this_year';

  return 'all_time';
}

export function classifyBookingService(
  booking: Booking,
  vehicle?: Vehicle
): ServiceClassification {
  const dest = (booking.destination || '').toLowerCase();
  const notes = (booking.notes || '').toLowerCase();
  const text = `${dest} ${notes}`;

  if (
    vehicle?.category === 'Safari Van' ||
    text.includes('akagera') ||
    text.includes('volcano') ||
    text.includes('nyungwe') ||
    text.includes('safari') ||
    text.includes('gorilla') ||
    text.includes('park') ||
    text.includes('game drive')
  ) {
    return 'Safari & Park Tours';
  }

  if (
    vehicle?.category === 'Coaster' ||
    text.includes('convention') ||
    text.includes('summit') ||
    text.includes('symposium') ||
    text.includes('delegat') ||
    text.includes('group')
  ) {
    return 'Group & Summit Charter';
  }

  if (
    (booking.flight_number && booking.flight_number.trim().length > 0) ||
    dest.includes('airport') ||
    dest.includes('kia') ||
    dest.includes('kanombe')
  ) {
    return 'Airport Transfer';
  }

  return 'Corporate & City Rental';
}

export function normalizeCustomerIdentity(
  name?: string,
  email?: string,
  phone?: string
): string {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (cleanEmail && cleanEmail.includes('@')) {
    return `email:${cleanEmail}`;
  }
  const digits = (phone || '').replace(/\D+/g, '');
  if (digits.length >= 8) {
    return `phone:${digits.slice(-9)}`;
  }
  const cleanName = (name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return `name:${cleanName || 'unknown'}`;
}

function getMonthRangeKeys(startDate: string, endDate: string): string[] {
  const [sY, sM] = startDate.split('-').map(Number);
  const [eY, eM] = endDate.split('-').map(Number);
  const keys: string[] = [];
  let y = sY;
  let m = sM;
  let guard = 0;
  while ((y < eY || (y === eY && m <= eM)) && guard < 60) {
    keys.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    guard += 1;
  }
  return keys;
}

export function getNetCollectedAmount(p: PaymentRecord): number {
  const paid = Math.max(0, p.amount_rwf || 0);
  if (p.status === 'Refunded') {
    if (
      typeof p.refund_amount_rwf === 'number' &&
      p.refund_amount_rwf >= 0 &&
      p.refund_amount_rwf < paid
    ) {
      return Math.max(0, paid - p.refund_amount_rwf);
    }
    return 0;
  }
  if (p.status === 'Paid' || p.status === 'Partially Paid') {
    const partialRefund = Math.max(0, p.refund_amount_rwf || 0);
    return Math.max(0, paid - partialRefund);
  }
  return 0;
}

function isCollectedPayment(p: PaymentRecord): boolean {
  return getNetCollectedAmount(p) > 0;
}

interface ScopedData {
  vehicles: Vehicle[];
  vehicleIds: Set<string>;
  vehicleMap: Map<string, Vehicle>;
  bookingMap: Map<string, Booking>;
  driverMap: Map<string, Driver>;
  isVehicleScoped: boolean;
}

function buildScope(input: AnalyticsInput, filters: ReportFilterOptions): ScopedData {
  const branchFilter = filters.branch && filters.branch !== 'all' ? filters.branch : null;
  const vehicleIdFilter = filters.vehicleId && filters.vehicleId !== 'all' ? filters.vehicleId : null;
  const categoryFilter = filters.category && filters.category !== 'all' ? filters.category : null;
  const serviceFilter = filters.serviceType && filters.serviceType !== 'all' ? filters.serviceType : null;

  const scopedVehicles = input.vehicles.filter((v) => {
    if (branchFilter && (v.location || '').trim() !== branchFilter) return false;
    if (vehicleIdFilter && v.id !== vehicleIdFilter) return false;
    if (categoryFilter && v.category !== categoryFilter) return false;
    return true;
  });

  const vehicleMap = new Map<string, Vehicle>();
  input.vehicles.forEach((v) => vehicleMap.set(v.id, v));

  const bookingMap = new Map<string, Booking>();
  input.bookings.forEach((b) => bookingMap.set(b.id, b));

  const driverMap = new Map<string, Driver>();
  input.drivers.forEach((d) => driverMap.set(d.id, d));

  return {
    vehicles: scopedVehicles,
    vehicleIds: new Set(scopedVehicles.map((v) => v.id)),
    vehicleMap,
    bookingMap,
    driverMap,
    isVehicleScoped: !!(branchFilter || vehicleIdFilter || categoryFilter || serviceFilter),
  };
}

interface WindowMetrics {
  hasAnyRecord: boolean;
  recognizedRevenueRwf: number;
  collectedRevenueRwf: number;
  billedRevenueRwf: number;
  operatingExpensesRwf: number;
  approvedOrPaidExpensesRwf: number;
  pendingExpensesRwf: number;
  rejectedExpensesCount: number;
  rejectedExpensesRwf: number;
  maintenanceCostRwf: number;
  totalCostsRwf: number;
  operatingProfitRwf: number;
  operatingMarginPct: number | null;
  totalBookingsCount: number;
  completedBookingsCount: number;
  activeBookingsCount: number;
  cancelledBookingsCount: number;
  cancelledLostValueRwf: number;
  utilizationPct: number;
  operationalUtilizationPct: number;
  activeTripDays: number;
  maintenanceDowntimeDays: number;
  availableFleetDays: number;
  idleDays: number;
  fleetCapacityDays: number;
  distinctCustomers: number;
  newCustomers: number;
  returningCustomers: number;
  bookingsInWindow: Booking[];
  paymentsInWindow: PaymentRecord[];
  expensesInWindow: ExpenseRecord[];
  maintenanceInWindow: MaintenanceRecord[];
}

function evaluateWindow(
  startDate: string,
  endDate: string,
  input: AnalyticsInput,
  scope: ScopedData,
  filters: ReportFilterOptions,
  customerFirstSeenMap: Map<string, string>
): WindowMetrics {
  const serviceFilter = filters.serviceType && filters.serviceType !== 'all' ? filters.serviceType : null;
  const revenueBasis: RevenueBasis = filters.revenueBasis === 'billed' ? 'billed' : 'collected';

  const windowBookings = input.bookings.filter((b) => {
    if (!scope.vehicleIds.has(b.vehicle_id)) return false;
    if (serviceFilter && classifyBookingService(b, scope.vehicleMap.get(b.vehicle_id)) !== serviceFilter) {
      return false;
    }
    const s = parseIsoDay(b.start_date);
    if (!s) return false;
    return s >= startDate && s <= endDate;
  });

  // Utilization bookings: any non-cancelled booking overlapping [startDate, endDate]
  const overlapBookings = input.bookings.filter((b) => {
    if (b.status === 'Cancelled') return false;
    if (!scope.vehicleIds.has(b.vehicle_id)) return false;
    if (serviceFilter && classifyBookingService(b, scope.vehicleMap.get(b.vehicle_id)) !== serviceFilter) {
      return false;
    }
    const bS = parseIsoDay(b.start_date);
    const bE = parseIsoDay(b.end_date) || bS;
    if (!bS || !bE) return false;
    return countOverlapDays(bS, bE, startDate, endDate) > 0;
  });

  const windowPayments = input.payments.filter((p) => {
    const d = parseIsoDay(p.date);
    if (!d || d < startDate || d > endDate) return false;
    if (!scope.isVehicleScoped) return true;
    const bk = scope.bookingMap.get(p.booking_id);
    if (!bk) return false;
    if (!scope.vehicleIds.has(bk.vehicle_id)) return false;
    if (serviceFilter && classifyBookingService(bk, scope.vehicleMap.get(bk.vehicle_id)) !== serviceFilter) {
      return false;
    }
    return true;
  });

  const windowExpenses = input.expenses.filter((e) => {
    const d = parseIsoDay(e.date);
    if (!d || d < startDate || d > endDate) return false;
    if (!scope.isVehicleScoped) return true;
    const linkedBooking = e.booking_id ? scope.bookingMap.get(e.booking_id) : undefined;
    const targetVehId = e.vehicle_id || linkedBooking?.vehicle_id;
    if (!targetVehId || !scope.vehicleIds.has(targetVehId)) return false;
    if (serviceFilter && linkedBooking && classifyBookingService(linkedBooking, scope.vehicleMap.get(targetVehId)) !== serviceFilter) {
      return false;
    }
    if (serviceFilter && !linkedBooking) return false;
    return true;
  });

  const windowMaintenance = input.maintenance.filter((m) => {
    const d = parseIsoDay(m.start_date);
    if (!d || d < startDate || d > endDate) return false;
    if (!scope.vehicleIds.has(m.vehicle_id)) return false;
    return true;
  });

  const overlapMaintenance = input.maintenance.filter((m) => {
    if (m.status === 'Scheduled') return false;
    if (!scope.vehicleIds.has(m.vehicle_id)) return false;
    const mS = parseIsoDay(m.start_date);
    const mE = parseIsoDay(m.actual_completion_date) || parseIsoDay(m.expected_completion_date) || mS;
    if (!mS || !mE) return false;
    return countOverlapDays(mS, mE, startDate, endDate) > 0;
  });

  const nonCancelledBookings = windowBookings.filter((b) => b.status !== 'Cancelled');
  const cancelledBookings = windowBookings.filter((b) => b.status === 'Cancelled');

  const billedRevenueRwf = nonCancelledBookings.reduce((sum, b) => sum + (b.total_rwf || 0), 0);
  const collectedRevenueRwf = windowPayments.reduce(
    (sum, p) => sum + getNetCollectedAmount(p),
    0
  );
  const recognizedRevenueRwf = revenueBasis === 'billed' ? billedRevenueRwf : collectedRevenueRwf;

  let operatingExpensesRwf = 0;
  let approvedOrPaidExpensesRwf = 0;
  let pendingExpensesRwf = 0;
  let rejectedExpensesCount = 0;
  let rejectedExpensesRwf = 0;

  for (const exp of windowExpenses) {
    if (exp.status === 'Rejected') {
      rejectedExpensesCount += 1;
      rejectedExpensesRwf += exp.amount_rwf || 0;
      continue;
    }
    operatingExpensesRwf += exp.amount_rwf || 0;
    if (exp.status === 'Approved' || exp.status === 'Paid') {
      approvedOrPaidExpensesRwf += exp.amount_rwf || 0;
    } else {
      pendingExpensesRwf += exp.amount_rwf || 0;
    }
  }

  const maintenanceCostRwf = windowMaintenance.reduce((sum, m) => sum + (m.cost_rwf || 0), 0);
  const totalCostsRwf = operatingExpensesRwf + maintenanceCostRwf;
  const operatingProfitRwf = recognizedRevenueRwf - totalCostsRwf;
  const operatingMarginPct =
    recognizedRevenueRwf > 0 ? Math.round((operatingProfitRwf / recognizedRevenueRwf) * 1000) / 10 : null;

  const completedBookingsCount = windowBookings.filter((b) => b.status === 'Completed').length;
  const activeBookingsCount = windowBookings.filter(
    (b) => b.status === 'Confirmed' || b.status === 'Pending Dispatch' || b.status === 'In Progress'
  ).length;
  const cancelledLostValueRwf = cancelledBookings.reduce((sum, b) => sum + (b.total_rwf || 0), 0);

  // Utilization day engine
  const winStartNum = toUtcDayNumber(startDate);
  const winEndNum = toUtcDayNumber(endDate);
  const windowDays = Math.max(1, winEndNum - winStartNum + 1);
  const fleetCapacityDays = scope.vehicles.length * windowDays;

  let activeTripDays = 0;
  let maintenanceDowntimeDays = 0;

  for (const v of scope.vehicles) {
    const tripIntervals = overlapBookings
      .filter((b) => b.vehicle_id === v.id)
      .map((b) => {
        const bS = toUtcDayNumber(parseIsoDay(b.start_date)!);
        const bE = toUtcDayNumber(parseIsoDay(b.end_date) || parseIsoDay(b.start_date)!);
        return { start: Math.max(winStartNum, bS), end: Math.min(winEndNum, bE) };
      })
      .filter((iv) => iv.end >= iv.start);

    const maintIntervals = overlapMaintenance
      .filter((m) => m.vehicle_id === v.id)
      .map((m) => {
        const mS = toUtcDayNumber(parseIsoDay(m.start_date)!);
        const mE = toUtcDayNumber(
          parseIsoDay(m.actual_completion_date) || parseIsoDay(m.expected_completion_date) || parseIsoDay(m.start_date)!
        );
        return { start: Math.max(winStartNum, mS), end: Math.min(winEndNum, mE) };
      })
      .filter((iv) => iv.end >= iv.start);

    activeTripDays += mergeIntervalDayCount(tripIntervals);
    maintenanceDowntimeDays += countNonOverlappingDays(maintIntervals, tripIntervals);
  }

  const availableFleetDays = Math.max(0, fleetCapacityDays - maintenanceDowntimeDays);
  const idleDays = Math.max(0, fleetCapacityDays - activeTripDays - maintenanceDowntimeDays);
  const utilizationPct =
    fleetCapacityDays > 0 ? Math.round((activeTripDays / fleetCapacityDays) * 1000) / 10 : 0;
  const operationalUtilizationPct =
    availableFleetDays > 0 ? Math.round((activeTripDays / availableFleetDays) * 1000) / 10 : 0;

  // Customer cohort in window
  const windowCustomerCounts = new Map<string, number>();
  for (const b of nonCancelledBookings) {
    const cid = normalizeCustomerIdentity(b.client_name, b.client_email, b.client_phone);
    windowCustomerCounts.set(cid, (windowCustomerCounts.get(cid) || 0) + 1);
  }

  let newCustomers = 0;
  let returningCustomers = 0;
  windowCustomerCounts.forEach((countInWin, cid) => {
    const firstSeen = customerFirstSeenMap.get(cid);
    if (firstSeen && firstSeen < startDate) {
      returningCustomers += 1;
    } else if (countInWin >= 2) {
      // Booked multiple times even if first appeared inside this window
      returningCustomers += 1;
    } else {
      newCustomers += 1;
    }
  });

  const hasAnyRecord =
    windowBookings.length > 0 ||
    windowPayments.length > 0 ||
    windowExpenses.length > 0 ||
    windowMaintenance.length > 0;

  return {
    hasAnyRecord,
    recognizedRevenueRwf,
    collectedRevenueRwf,
    billedRevenueRwf,
    operatingExpensesRwf,
    approvedOrPaidExpensesRwf,
    pendingExpensesRwf,
    rejectedExpensesCount,
    rejectedExpensesRwf,
    maintenanceCostRwf,
    totalCostsRwf,
    operatingProfitRwf,
    operatingMarginPct,
    totalBookingsCount: windowBookings.length,
    completedBookingsCount,
    activeBookingsCount,
    cancelledBookingsCount: cancelledBookings.length,
    cancelledLostValueRwf,
    utilizationPct,
    operationalUtilizationPct,
    activeTripDays,
    maintenanceDowntimeDays,
    availableFleetDays,
    idleDays,
    fleetCapacityDays,
    distinctCustomers: windowCustomerCounts.size,
    newCustomers,
    returningCustomers,
    bookingsInWindow: windowBookings,
    paymentsInWindow: windowPayments,
    expensesInWindow: windowExpenses,
    maintenanceInWindow: windowMaintenance,
  };
}

function buildDelta(
  key: string,
  label: string,
  unit: 'currency' | 'count' | 'percent',
  current: number,
  previous: number | null,
  hasPriorData: boolean
): GrowthMetricDelta {
  if (!hasPriorData || previous === null) {
    return {
      key,
      label,
      unit,
      current,
      previous: null,
      deltaAbs: null,
      deltaPct: null,
      status: 'no_prior_data',
    };
  }
  const deltaAbs = Math.round((current - previous) * 10) / 10;
  if (previous === 0) {
    return {
      key,
      label,
      unit,
      current,
      previous,
      deltaAbs,
      deltaPct: null,
      status: current === 0 ? 'ok' : 'zero_base',
    };
  }
  const deltaPct = Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
  return {
    key,
    label,
    unit,
    current,
    previous,
    deltaAbs,
    deltaPct,
    status: 'ok',
  };
}

function buildGrowthSnapshot(
  label: string,
  currentRangeLabel: string,
  priorRangeLabel: string,
  current: WindowMetrics,
  prior: WindowMetrics | null
): GrowthSnapshot {
  const hasPriorData = !!prior && prior.hasAnyRecord;
  return {
    label,
    currentRangeLabel,
    priorRangeLabel,
    hasPriorData,
    metrics: {
      revenue: buildDelta(
        'revenue',
        'Revenue',
        'currency',
        current.recognizedRevenueRwf,
        prior ? prior.recognizedRevenueRwf : null,
        hasPriorData
      ),
      operatingProfit: buildDelta(
        'operatingProfit',
        'Operating Profit',
        'currency',
        current.operatingProfitRwf,
        prior ? prior.operatingProfitRwf : null,
        hasPriorData
      ),
      operatingCosts: buildDelta(
        'operatingCosts',
        'Operating & Maint. Costs',
        'currency',
        current.totalCostsRwf,
        prior ? prior.totalCostsRwf : null,
        hasPriorData
      ),
      bookings: buildDelta(
        'bookings',
        'Total Bookings',
        'count',
        current.totalBookingsCount,
        prior ? prior.totalBookingsCount : null,
        hasPriorData
      ),
      completedTrips: buildDelta(
        'completedTrips',
        'Completed & Active Trips',
        'count',
        current.completedBookingsCount + current.activeBookingsCount,
        prior ? prior.completedBookingsCount + prior.activeBookingsCount : null,
        hasPriorData
      ),
      utilizationPct: buildDelta(
        'utilizationPct',
        'Fleet Utilization',
        'percent',
        current.utilizationPct,
        prior ? prior.utilizationPct : null,
        hasPriorData
      ),
      customers: buildDelta(
        'customers',
        'Active Customers',
        'count',
        current.distinctCustomers,
        prior ? prior.distinctCustomers : null,
        hasPriorData
      ),
    },
  };
}

export function computeBusinessAnalytics(
  input: AnalyticsInput,
  filters: ReportFilterOptions
): BusinessAnalyticsResult {
  const revenueBasis: RevenueBasis = filters.revenueBasis === 'billed' ? 'billed' : 'collected';
  const refYmd = getTodayYmd(filters.referenceDate);
  const period = resolveReportPeriod(filters.period, input, {
    customStart: filters.customStart,
    customEnd: filters.customEnd,
    referenceDate: refYmd,
  });

  const availableBranches = Array.from(
    new Set(
      input.vehicles
        .map((v) => (v.location || '').trim())
        .filter((loc) => loc.length > 0)
    )
  ).sort((a, b) => a.localeCompare(b));

  const scope = buildScope(input, filters);

  // Build global first-seen map for reliable New vs Returning customer classification
  const customerFirstSeenMap = new Map<string, string>();
  const customerTotalPriorCountMap = new Map<string, number>();

  for (const c of input.customers) {
    const cid = normalizeCustomerIdentity(c.name, c.email, c.phone);
    const created = parseIsoDay(c.created_at);
    if (created) {
      const existing = customerFirstSeenMap.get(cid);
      if (!existing || created < existing) customerFirstSeenMap.set(cid, created);
    }
    if ((c.total_bookings_count || 0) > 0) {
      customerTotalPriorCountMap.set(cid, Math.max(customerTotalPriorCountMap.get(cid) || 0, c.total_bookings_count));
    }
  }

  for (const b of input.bookings) {
    if (b.status === 'Cancelled') continue;
    const cid = normalizeCustomerIdentity(b.client_name, b.client_email, b.client_phone);
    const d = parseIsoDay(b.start_date) || parseIsoDay(b.created_at);
    if (d) {
      const existing = customerFirstSeenMap.get(cid);
      if (!existing || d < existing) customerFirstSeenMap.set(cid, d);
    }
    customerTotalPriorCountMap.set(cid, (customerTotalPriorCountMap.get(cid) || 0) + 1);
  }

  const currentWin = evaluateWindow(
    period.startDate,
    period.endDate,
    input,
    scope,
    filters,
    customerFirstSeenMap
  );

  const priorWin =
    period.priorStartDate && period.priorEndDate
      ? evaluateWindow(
          period.priorStartDate,
          period.priorEndDate,
          input,
          scope,
          filters,
          customerFirstSeenMap
        )
      : null;

  // Dedicated MoM, QoQ, YoY benchmarks anchored to reference/period end
  const anchorYmd = period.endDate > refYmd ? refYmd : period.endDate;
  const momPeriod = resolveReportPeriod('this_month', input, { referenceDate: anchorYmd });
  const qoqPeriod = resolveReportPeriod('this_quarter', input, { referenceDate: anchorYmd });
  const yoyPeriod = resolveReportPeriod('this_year', input, { referenceDate: anchorYmd });

  const momCur = evaluateWindow(momPeriod.startDate, momPeriod.endDate, input, scope, filters, customerFirstSeenMap);
  const momPrev = momPeriod.priorStartDate && momPeriod.priorEndDate
    ? evaluateWindow(momPeriod.priorStartDate, momPeriod.priorEndDate, input, scope, filters, customerFirstSeenMap)
    : null;

  const qoqCur = evaluateWindow(qoqPeriod.startDate, qoqPeriod.endDate, input, scope, filters, customerFirstSeenMap);
  const qoqPrev = qoqPeriod.priorStartDate && qoqPeriod.priorEndDate
    ? evaluateWindow(qoqPeriod.priorStartDate, qoqPeriod.priorEndDate, input, scope, filters, customerFirstSeenMap)
    : null;

  const yoyCur = evaluateWindow(yoyPeriod.startDate, yoyPeriod.endDate, input, scope, filters, customerFirstSeenMap);
  const yoyPrev = yoyPeriod.priorStartDate && yoyPeriod.priorEndDate
    ? evaluateWindow(yoyPeriod.priorStartDate, yoyPeriod.priorEndDate, input, scope, filters, customerFirstSeenMap)
    : null;

  // Revenue tax, outstanding, overdue, refunds
  const vatIncludedRwf = Math.round((currentWin.recognizedRevenueRwf * 18) / 118);
  const revenueExVatRwf = currentWin.recognizedRevenueRwf - vatIncludedRwf;
  const collectionRatePct =
    currentWin.billedRevenueRwf > 0
      ? Math.min(100, Math.round((currentWin.collectedRevenueRwf / currentWin.billedRevenueRwf) * 1000) / 10)
      : null;

  let ledgerUnpaidRwf = 0;
  let overdueInvoicesCount = 0;
  let overdueBalanceRwf = 0;
  let refundedCount = 0;
  let refundedAmountRwf = 0;

  const outstandingRecords: BusinessAnalyticsResult['reports']['outstandingRecords'] = [];
  const refundedRecords: PaymentRecord[] = [];
  const paidByBookingMap = new Map<string, number>();

  for (const p of currentWin.paymentsInWindow) {
    if (p.status === 'Refunded') {
      refundedCount += 1;
      const refundVal =
        typeof p.refund_amount_rwf === 'number' && p.refund_amount_rwf >= 0
          ? Math.min(p.amount_rwf || 0, p.refund_amount_rwf)
          : p.amount_rwf || 0;
      refundedAmountRwf += refundVal;
      refundedRecords.push(p);
      const retained = getNetCollectedAmount(p);
      if (retained > 0) {
        paidByBookingMap.set(p.booking_id, (paidByBookingMap.get(p.booking_id) || 0) + retained);
      }
      continue;
    }

    if ((p.refund_amount_rwf || 0) > 0) {
      refundedCount += 1;
      refundedAmountRwf += Math.min(p.amount_rwf || 0, p.refund_amount_rwf || 0);
      refundedRecords.push(p);
    }

    paidByBookingMap.set(
      p.booking_id,
      (paidByBookingMap.get(p.booking_id) || 0) + getNetCollectedAmount(p)
    );

    const expected = p.expected_amount_rwf || 0;
    const paid = p.amount_rwf || 0;
    const bal = Math.max(0, expected - paid);
    if (bal > 0) {
      ledgerUnpaidRwf += bal;
      const linkedBk = scope.bookingMap.get(p.booking_id);
      const bkEnd = parseIsoDay(linkedBk?.end_date);
      const isOverdue = p.status === 'Overdue' || (!!bkEnd && bkEnd < refYmd);
      if (isOverdue) {
        overdueInvoicesCount += 1;
        overdueBalanceRwf += bal;
      }
      outstandingRecords.push({
        id: p.id,
        bookingId: p.booking_id,
        customerName: p.customer_name,
        date: p.date,
        expectedRwf: expected,
        paidRwf: paid,
        balanceRwf: bal,
        status: p.status,
        isOverdue,
        paymentMethod: p.payment_method,
      });
    }
  }

  let unbilledBookingsRwf = 0;
  for (const b of currentWin.bookingsInWindow) {
    if (b.status === 'Cancelled') continue;
    const hasLedgerPayment = currentWin.paymentsInWindow.some((p) => p.booking_id === b.id) ||
      input.payments.some((p) => p.booking_id === b.id);
    if (!hasLedgerPayment && b.payment_status !== 'Fully Paid') {
      unbilledBookingsRwf += b.total_rwf || 0;
    }
  }

  const outstandingBalanceRwf = ledgerUnpaidRwf + unbilledBookingsRwf;

  const nonCancelledBookings = currentWin.bookingsInWindow.filter((b) => b.status !== 'Cancelled');
  const avgBookingValueRwf =
    nonCancelledBookings.length > 0
      ? Math.round(currentWin.billedRevenueRwf / nonCancelledBookings.length)
      : 0;
  const completionRatePct =
    currentWin.totalBookingsCount > 0
      ? Math.round(((currentWin.completedBookingsCount + currentWin.activeBookingsCount) / currentWin.totalBookingsCount) * 1000) / 10
      : null;
  const cancellationRatePct =
    currentWin.totalBookingsCount > 0
      ? Math.round((currentWin.cancelledBookingsCount / currentWin.totalBookingsCount) * 1000) / 10
      : null;

  // Repeat booking rate across matched bookings + customer ledger
  const allBookedCustomers = new Map<string, number>();
  for (const b of input.bookings) {
    if (b.status === 'Cancelled') continue;
    if (!scope.vehicleIds.has(b.vehicle_id)) continue;
    const cid = normalizeCustomerIdentity(b.client_name, b.client_email, b.client_phone);
    allBookedCustomers.set(cid, (allBookedCustomers.get(cid) || 0) + 1);
  }
  for (const c of input.customers) {
    const cid = normalizeCustomerIdentity(c.name, c.email, c.phone);
    if (!scope.isVehicleScoped && (c.total_bookings_count || 0) > (allBookedCustomers.get(cid) || 0)) {
      allBookedCustomers.set(cid, c.total_bookings_count || 0);
    }
  }
  let repeatCustomersOverall = 0;
  allBookedCustomers.forEach((cnt) => {
    if (cnt >= 2) repeatCustomersOverall += 1;
  });
  const repeatBookingRatePct =
    allBookedCustomers.size > 0
      ? Math.round((repeatCustomersOverall / allBookedCustomers.size) * 1000) / 10
      : null;

  // =========================================================================
  // Monthly Time-Series for Core Analytics Charts
  // =========================================================================
  const monthKeys = getMonthRangeKeys(period.startDate, period.endDate);
  const priorMonthKeys =
    period.priorStartDate && period.priorEndDate
      ? getMonthRangeKeys(period.priorStartDate, period.priorEndDate)
      : [];

  const revenueGrowth: MonthlyRevenuePoint[] = [];
  const profitabilitySeries: MonthlyProfitabilityPoint[] = [];
  const utilizationSeries: MonthlyUtilizationPoint[] = [];
  const bookingGrowthSeries: MonthlyBookingPoint[] = [];
  const customerGrowthSeries: MonthlyCustomerPoint[] = [];

  monthKeys.forEach((mKey, idx) => {
    const [mY, mM] = mKey.split('-').map(Number);
    const rawMonthStart = formatYmd(mY, mM, 1);
    const rawMonthEnd = formatYmd(mY, mM, getLastDayOfMonth(mY, mM));
    const clampedStart = rawMonthStart < period.startDate ? period.startDate : rawMonthStart;
    const clampedEnd = rawMonthEnd > period.endDate ? period.endDate : rawMonthEnd;

    const mMetrics = evaluateWindow(
      clampedStart,
      clampedEnd,
      input,
      scope,
      filters,
      customerFirstSeenMap
    );

    let priorRev: number | null = null;
    if (priorMonthKeys[idx]) {
      const [pmY, pmM] = priorMonthKeys[idx].split('-').map(Number);
      const pmStart = formatYmd(pmY, pmM, 1);
      const pmEnd = formatYmd(pmY, pmM, getLastDayOfMonth(pmY, pmM));
      const pMetrics = evaluateWindow(pmStart, pmEnd, input, scope, filters, customerFirstSeenMap);
      if (pMetrics.hasAnyRecord) {
        priorRev = pMetrics.recognizedRevenueRwf;
      }
    }

    const label = formatMonthLabel(mKey);

    revenueGrowth.push({
      monthKey: mKey,
      label,
      recognizedRevenueRwf: mMetrics.recognizedRevenueRwf,
      collectedRevenueRwf: mMetrics.collectedRevenueRwf,
      billedRevenueRwf: mMetrics.billedRevenueRwf,
      priorRevenueRwf: priorRev,
    });

    profitabilitySeries.push({
      monthKey: mKey,
      label,
      revenueRwf: mMetrics.recognizedRevenueRwf,
      expensesRwf: mMetrics.operatingExpensesRwf,
      maintenanceRwf: mMetrics.maintenanceCostRwf,
      totalCostsRwf: mMetrics.totalCostsRwf,
      operatingProfitRwf: mMetrics.operatingProfitRwf,
      operatingMarginPct: mMetrics.operatingMarginPct,
    });

    utilizationSeries.push({
      monthKey: mKey,
      label,
      utilizationPct: mMetrics.utilizationPct,
      activeTripDays: mMetrics.activeTripDays,
      maintenanceDays: mMetrics.maintenanceDowntimeDays,
      idleDays: mMetrics.idleDays,
      availableDays: mMetrics.availableFleetDays,
    });

    const mNonCancelled = mMetrics.bookingsInWindow.filter((b) => b.status !== 'Cancelled');
    bookingGrowthSeries.push({
      monthKey: mKey,
      label,
      total: mMetrics.totalBookingsCount,
      completed: mMetrics.completedBookingsCount,
      active: mMetrics.activeBookingsCount,
      cancelled: mMetrics.cancelledBookingsCount,
      completionRatePct:
        mMetrics.totalBookingsCount > 0
          ? Math.round(((mMetrics.completedBookingsCount + mMetrics.activeBookingsCount) / mMetrics.totalBookingsCount) * 1000) / 10
          : null,
      avgBookingValueRwf:
        mNonCancelled.length > 0 ? Math.round(mMetrics.billedRevenueRwf / mNonCancelled.length) : 0,
    });

    customerGrowthSeries.push({
      monthKey: mKey,
      label,
      newCustomers: mMetrics.newCustomers,
      returningCustomers: mMetrics.returningCustomers,
      totalActive: mMetrics.distinctCustomers,
    });
  });

  const nonZeroRevMonths = revenueGrowth.filter((m) => m.recognizedRevenueRwf > 0);
  const bestMonth =
    nonZeroRevMonths.length > 0
      ? [...nonZeroRevMonths].sort((a, b) => b.recognizedRevenueRwf - a.recognizedRevenueRwf)[0]
      : null;
  const worstMonth =
    nonZeroRevMonths.length > 1
      ? [...nonZeroRevMonths].sort((a, b) => a.recognizedRevenueRwf - b.recognizedRevenueRwf)[0]
      : null;

  // =========================================================================
  // Service Type Breakdown (#5)
  // =========================================================================
  const totalBilledNonCancelled = nonCancelledBookings.reduce((s, b) => s + (b.total_rwf || 0), 0);

  const tripServiceAcc = new Map<ServiceClassification, { count: number; rev: number }>();
  const serviceOrder: ServiceClassification[] = [
    'Safari & Park Tours',
    'Airport Transfer',
    'Group & Summit Charter',
    'Corporate & City Rental',
  ];
  serviceOrder.forEach((s) => tripServiceAcc.set(s, { count: 0, rev: 0 }));

  const deliveryModeAcc = new Map<string, { count: number; rev: number }>([
    ['Chauffeur-Driven', { count: 0, rev: 0 }],
    ['Self-Drive / Unassigned', { count: 0, rev: 0 }],
  ]);

  const classAcc = new Map<VehicleCategory, { count: number; rev: number }>([
    ['LandCruiser', { count: 0, rev: 0 }],
    ['RAV4', { count: 0, rev: 0 }],
    ['Coaster', { count: 0, rev: 0 }],
    ['Safari Van', { count: 0, rev: 0 }],
    ['Luxury Sedan', { count: 0, rev: 0 }],
  ]);

  const sourceAcc = new Map<string, { count: number; rev: number }>();

  for (const b of nonCancelledBookings) {
    const veh = scope.vehicleMap.get(b.vehicle_id);
    const svc = classifyBookingService(b, veh);
    const sCur = tripServiceAcc.get(svc)!;
    sCur.count += 1;
    sCur.rev += b.total_rwf || 0;

    const hasRealDriver =
      !!b.driver_id &&
      b.driver_id !== 'self-drive' &&
      b.driver_id !== 'unassigned' &&
      scope.driverMap.has(b.driver_id);
    const modeKey = hasRealDriver ? 'Chauffeur-Driven' : 'Self-Drive / Unassigned';
    const dCur = deliveryModeAcc.get(modeKey)!;
    dCur.count += 1;
    dCur.rev += b.total_rwf || 0;

    if (veh && classAcc.has(veh.category)) {
      const cCur = classAcc.get(veh.category)!;
      cCur.count += 1;
      cCur.rev += b.total_rwf || 0;
    }

    const srcKey = b.source || 'Direct / Unspecified';
    const srcCur = sourceAcc.get(srcKey) || { count: 0, rev: 0 };
    srcCur.count += 1;
    srcCur.rev += b.total_rwf || 0;
    sourceAcc.set(srcKey, srcCur);
  }

  const toServiceRows = (entries: Array<[string, { count: number; rev: number }]>) =>
    entries
      .map(([service, data]) => ({
        service,
        bookingsCount: data.count,
        billedRevenueRwf: data.rev,
        sharePct: totalBilledNonCancelled > 0 ? Math.round((data.rev / totalBilledNonCancelled) * 1000) / 10 : 0,
        avgBookingValueRwf: data.count > 0 ? Math.round(data.rev / data.count) : 0,
      }))
      .sort((a, b) => b.billedRevenueRwf - a.billedRevenueRwf);

  const sourceBreakdown = Array.from(sourceAcc.entries())
    .map(([source, data]) => ({
      source,
      count: data.count,
      billedRevenueRwf: data.rev,
      sharePct:
        nonCancelledBookings.length > 0
          ? Math.round((data.count / nonCancelledBookings.length) * 1000) / 10
          : 0,
    }))
    .sort((a, b) => b.count - a.count);

  // Customer segments
  const segmentMap = new Map<string, { count: number; spent: number }>();
  for (const c of input.customers) {
    const cur = segmentMap.get(c.category) || { count: 0, spent: 0 };
    cur.count += 1;
    cur.spent += c.total_spent_rwf || 0;
    segmentMap.set(c.category, cur);
  }
  const totalSegSpent = Array.from(segmentMap.values()).reduce((s, x) => s + x.spent, 0);
  const customerSegments = Array.from(segmentMap.entries())
    .map(([segment, data]) => ({
      segment,
      count: data.count,
      totalSpentRwf: data.spent,
      sharePct: totalSegSpent > 0 ? Math.round((data.spent / totalSegSpent) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.totalSpentRwf - a.totalSpentRwf);

  // =========================================================================
  // Detailed Vehicle, Driver, Branch, Expenses, Payments Reports
  // =========================================================================
  const pStartNum = toUtcDayNumber(period.startDate);
  const pEndNum = toUtcDayNumber(period.endDate);
  const serviceFilter = filters.serviceType && filters.serviceType !== 'all' ? filters.serviceType : null;

  const overlapBookingsPeriod = input.bookings.filter((b) => {
    if (b.status === 'Cancelled') return false;
    if (!scope.vehicleIds.has(b.vehicle_id)) return false;
    if (serviceFilter && classifyBookingService(b, scope.vehicleMap.get(b.vehicle_id)) !== serviceFilter) {
      return false;
    }
    const s = parseIsoDay(b.start_date);
    const e = parseIsoDay(b.end_date) || s;
    return !!s && !!e && countOverlapDays(s, e, period.startDate, period.endDate) > 0;
  });

  const overlapMaintPeriod = input.maintenance.filter((m) => {
    if (m.status === 'Scheduled') return false;
    if (!scope.vehicleIds.has(m.vehicle_id)) return false;
    const s = parseIsoDay(m.start_date);
    const e = parseIsoDay(m.actual_completion_date) || parseIsoDay(m.expected_completion_date) || s;
    return !!s && !!e && countOverlapDays(s, e, period.startDate, period.endDate) > 0;
  });

  const vehiclePerformance: VehicleAnalyticsRow[] = scope.vehicles
    .map((v) => {
      const vBookings = currentWin.bookingsInWindow.filter((b) => b.vehicle_id === v.id);
      const vNonCancelled = vBookings.filter((b) => b.status !== 'Cancelled');
      const vCompleted = vBookings.filter((b) => b.status === 'Completed').length;
      const vCancelled = vBookings.filter((b) => b.status === 'Cancelled').length;

      const tripIntervals = overlapBookingsPeriod
        .filter((b) => b.vehicle_id === v.id)
        .map((b) => {
          const bS = toUtcDayNumber(parseIsoDay(b.start_date)!);
          const bE = toUtcDayNumber(parseIsoDay(b.end_date) || parseIsoDay(b.start_date)!);
          return { start: Math.max(pStartNum, bS), end: Math.min(pEndNum, bE) };
        })
        .filter((iv) => iv.end >= iv.start);

      const maintIntervals = overlapMaintPeriod
        .filter((m) => m.vehicle_id === v.id)
        .map((m) => {
          const mS = toUtcDayNumber(parseIsoDay(m.start_date)!);
          const mE = toUtcDayNumber(
            parseIsoDay(m.actual_completion_date) || parseIsoDay(m.expected_completion_date) || parseIsoDay(m.start_date)!
          );
          return { start: Math.max(pStartNum, mS), end: Math.min(pEndNum, mE) };
        })
        .filter((iv) => iv.end >= iv.start);

      const activeTripDays = mergeIntervalDayCount(tripIntervals);
      const maintenanceDays = countNonOverlappingDays(maintIntervals, tripIntervals);
      const availableDays = Math.max(0, period.days - maintenanceDays);
      const idleDays = Math.max(0, period.days - activeTripDays - maintenanceDays);
      const utilizationPct = period.days > 0 ? Math.round((activeTripDays / period.days) * 1000) / 10 : 0;
      const operationalUtilizationPct =
        availableDays > 0 ? Math.round((activeTripDays / availableDays) * 1000) / 10 : 0;

      const billedRevenueRwf = vNonCancelled.reduce((sum, b) => sum + (b.total_rwf || 0), 0);

      let collectedAllocatedRwf = 0;
      for (const b of vNonCancelled) {
        collectedAllocatedRwf += paidByBookingMap.get(b.id) || 0;
      }

      const directExpensesRwf = currentWin.expensesInWindow
        .filter((e) => {
          if (e.status === 'Rejected') return false;
          const bkVehId = e.booking_id ? scope.bookingMap.get(e.booking_id)?.vehicle_id : undefined;
          return e.vehicle_id === v.id || bkVehId === v.id;
        })
        .reduce((sum, e) => sum + (e.amount_rwf || 0), 0);

      const maintenanceCostRwf = currentWin.maintenanceInWindow
        .filter((m) => m.vehicle_id === v.id)
        .reduce((sum, m) => sum + (m.cost_rwf || 0), 0);

      const totalDirectCostRwf = directExpensesRwf + maintenanceCostRwf;
      const operatingProfitRwf = billedRevenueRwf - totalDirectCostRwf;
      const operatingMarginPct =
        billedRevenueRwf > 0 ? Math.round((operatingProfitRwf / billedRevenueRwf) * 1000) / 10 : null;

      return {
        id: v.id,
        plateNumber: v.plate_number,
        modelName: v.model_name,
        category: v.category,
        branch: (v.location || 'Unassigned Hub').trim(),
        dailyRateRwf: v.daily_rate_rwf,
        currentStatus: v.status,
        bookingsCount: vNonCancelled.length,
        completedCount: vCompleted,
        cancelledCount: vCancelled,
        activeTripDays,
        maintenanceDays,
        availableDays,
        idleDays,
        utilizationPct,
        operationalUtilizationPct,
        billedRevenueRwf,
        collectedAllocatedRwf,
        directExpensesRwf,
        maintenanceCostRwf,
        totalDirectCostRwf,
        operatingProfitRwf,
        operatingMarginPct,
      };
    })
    .sort((a, b) => b.billedRevenueRwf - a.billedRevenueRwf || b.utilizationPct - a.utilizationPct);

  const underperformingVehicles = vehiclePerformance
    .filter((v) => v.bookingsCount === 0 || v.utilizationPct < 20)
    .sort((a, b) => a.utilizationPct - b.utilizationPct);

  // Driver performance (strictly from recorded bookings & driver profile)
  const driverPerformance: DriverAnalyticsRow[] = input.drivers
    .map((d) => {
      const dBookings = currentWin.bookingsInWindow.filter((b) => b.driver_id === d.id);
      const dNonCancelled = dBookings.filter((b) => b.status !== 'Cancelled');
      const dCompleted = dBookings.filter((b) => b.status === 'Completed').length;
      const dCancelled = dBookings.filter((b) => b.status === 'Cancelled').length;
      const rev = dNonCancelled.reduce((sum, b) => sum + (b.total_rwf || 0), 0);
      const activeIntervals = dNonCancelled
        .map((b) => {
          const bS = parseIsoDay(b.start_date);
          const bE = parseIsoDay(b.end_date) || bS;
          if (!bS || !bE) return null;
          return {
            start: Math.max(pStartNum, toUtcDayNumber(bS)),
            end: Math.min(pEndNum, toUtcDayNumber(bE)),
          };
        })
        .filter((iv): iv is { start: number; end: number } => !!iv && iv.end >= iv.start);

      return {
        id: d.id,
        name: d.name,
        phone: d.phone,
        language: d.language,
        status: d.status,
        rating: d.rating,
        lifetimeTrips: d.trips_completed,
        periodBookingsCount: dNonCancelled.length,
        periodCompletedCount: dCompleted,
        periodCancelledCount: dCancelled,
        activeDays: mergeIntervalDayCount(activeIntervals),
        revenueGeneratedRwf: rev,
      };
    })
    .sort((a, b) => b.revenueGeneratedRwf - a.revenueGeneratedRwf || b.periodBookingsCount - a.periodBookingsCount);

  // Branch / Hub performance (grouped from Vehicle.location)
  const branchAcc = new Map<string, VehicleAnalyticsRow[]>();
  for (const row of vehiclePerformance) {
    const list = branchAcc.get(row.branch) || [];
    list.push(row);
    branchAcc.set(row.branch, list);
  }
  const branchPerformance: BranchAnalyticsRow[] = Array.from(branchAcc.entries())
    .map(([branch, rows]) => {
      const capacityDays = rows.length * period.days;
      const activeTripDays = rows.reduce((s, r) => s + r.activeTripDays, 0);
      const billedRevenueRwf = rows.reduce((s, r) => s + r.billedRevenueRwf, 0);
      const directCostsRwf = rows.reduce((s, r) => s + r.totalDirectCostRwf, 0);
      return {
        branch,
        vehicleCount: rows.length,
        bookingsCount: rows.reduce((s, r) => s + r.bookingsCount, 0),
        activeTripDays,
        capacityDays,
        utilizationPct: capacityDays > 0 ? Math.round((activeTripDays / capacityDays) * 1000) / 10 : 0,
        billedRevenueRwf,
        directCostsRwf,
        operatingProfitRwf: billedRevenueRwf - directCostsRwf,
      };
    })
    .sort((a, b) => b.billedRevenueRwf - a.billedRevenueRwf);

  // Payment Channels (Collected Cash)
  const channelAcc = new Map<string, { count: number; amount: number }>();
  for (const p of currentWin.paymentsInWindow) {
    const netAmt = getNetCollectedAmount(p);
    if (netAmt <= 0) continue;
    const ch = p.payment_method || 'Other';
    const cur = channelAcc.get(ch) || { count: 0, amount: 0 };
    cur.count += 1;
    cur.amount += netAmt;
    channelAcc.set(ch, cur);
  }
  const paymentChannels: PaymentChannelRow[] = Array.from(channelAcc.entries())
    .map(([channel, data]) => ({
      channel,
      count: data.count,
      collectedRwf: data.amount,
      sharePct:
        currentWin.collectedRevenueRwf > 0
          ? Math.round((data.amount / currentWin.collectedRevenueRwf) * 1000) / 10
          : 0,
    }))
    .sort((a, b) => b.collectedRwf - a.collectedRwf);

  // Expense category breakdown
  const expCatAcc = new Map<string, { count: number; total: number; paidOrApproved: number; pending: number }>();
  for (const e of currentWin.expensesInWindow) {
    if (e.status === 'Rejected') continue;
    const cur = expCatAcc.get(e.category) || { count: 0, total: 0, paidOrApproved: 0, pending: 0 };
    cur.count += 1;
    cur.total += e.amount_rwf || 0;
    if (e.status === 'Approved' || e.status === 'Paid') cur.paidOrApproved += e.amount_rwf || 0;
    else cur.pending += e.amount_rwf || 0;
    expCatAcc.set(e.category, cur);
  }
  const expenseBreakdownByCategory: ExpenseCategoryRow[] = Array.from(expCatAcc.entries())
    .map(([category, data]) => ({
      category,
      count: data.count,
      totalRwf: data.total,
      paidOrApprovedRwf: data.paidOrApproved,
      pendingRwf: data.pending,
      sharePct:
        currentWin.operatingExpensesRwf > 0
          ? Math.round((data.total / currentWin.operatingExpensesRwf) * 1000) / 10
          : 0,
    }))
    .sort((a, b) => b.totalRwf - a.totalRwf);

  // Maintenance by service type
  const maintTypeAcc = new Map<string, { count: number; cost: number }>();
  for (const m of currentWin.maintenanceInWindow) {
    const cur = maintTypeAcc.get(m.service_type) || { count: 0, cost: 0 };
    cur.count += 1;
    cur.cost += m.cost_rwf || 0;
    maintTypeAcc.set(m.service_type, cur);
  }
  const maintenanceByType: MaintenanceTypeRow[] = Array.from(maintTypeAcc.entries())
    .map(([serviceType, data]) => ({
      serviceType,
      count: data.count,
      costRwf: data.cost,
      sharePct:
        currentWin.maintenanceCostRwf > 0
          ? Math.round((data.cost / currentWin.maintenanceCostRwf) * 1000) / 10
          : 0,
    }))
    .sort((a, b) => b.costRwf - a.costRwf);

  const cancelledBookings = currentWin.bookingsInWindow.filter((b) => b.status === 'Cancelled');

  // =========================================================================
  // Data-Grounded Business Insights & Recommendations
  // =========================================================================
  const insights: BusinessInsight[] = [];

  if (!currentWin.hasAnyRecord || scope.vehicles.length === 0) {
    insights.push({
      id: 'insufficient-data',
      severity: 'info',
      title: 'No recorded activity in this filter window',
      detail:
        'There are not enough bookings, payments, expenses, or workshop logs in the selected period and filter scope to generate recommendations. Widen the date range or record live activity.',
      actionLabel: 'Open Bookings',
      targetTab: 'bookings',
    });
  } else {
    const topVehicle = vehiclePerformance[0];
    if (topVehicle && topVehicle.billedRevenueRwf > 0 && currentWin.billedRevenueRwf > 0) {
      const share = Math.round((topVehicle.billedRevenueRwf / currentWin.billedRevenueRwf) * 100);
      insights.push({
        id: 'top-vehicle',
        severity: 'positive',
        title: `Top earner: ${topVehicle.modelName} (${topVehicle.plateNumber})`,
        detail: `Generated ${topVehicle.billedRevenueRwf.toLocaleString()} RWF (${share}% of billed fleet revenue) across ${topVehicle.bookingsCount} ${topVehicle.bookingsCount === 1 ? 'trip' : 'trips'} at ${topVehicle.utilizationPct}% utilization.`,
        metricValue: `${topVehicle.utilizationPct}% used`,
        actionLabel: 'View Cars',
        targetTab: 'vehicles',
      });
    }

    const zeroBookingVehicles = vehiclePerformance.filter((v) => v.bookingsCount === 0);
    if (zeroBookingVehicles.length > 0) {
      const plates = zeroBookingVehicles
        .slice(0, 3)
        .map((v) => `${v.plateNumber} (${v.idleDays}d idle)`)
        .join(', ');
      const extra = zeroBookingVehicles.length > 3 ? ` +${zeroBookingVehicles.length - 3} more` : '';
      insights.push({
        id: 'idle-fleet',
        severity: 'warning',
        title: `${zeroBookingVehicles.length} ${zeroBookingVehicles.length === 1 ? 'vehicle has' : 'vehicles have'} zero bookings in this period`,
        detail: `${plates}${extra}. Review daily pricing, workshop status, or publish availability on your booking storefront.`,
        metricValue: `${currentWin.idleDays} total idle days`,
        actionLabel: 'Manage Cars',
        targetTab: 'vehicles',
      });
    }

    if (outstandingBalanceRwf > 0) {
      insights.push({
        id: 'unpaid-receivables',
        severity: overdueInvoicesCount > 0 ? 'risk' : 'warning',
        title: `${outstandingBalanceRwf.toLocaleString()} RWF in unpaid customer balances`,
        detail:
          overdueInvoicesCount > 0
            ? `${overdueInvoicesCount} overdue ${overdueInvoicesCount === 1 ? 'invoice accounts' : 'invoices account'} for ${overdueBalanceRwf.toLocaleString()} RWF. Follow up via Mobile Money or bank settlement.`
            : 'Outstanding balances remain across active bookings and partial deposits. Collect remaining funds at handover return.',
        metricValue: overdueInvoicesCount > 0 ? `${overdueInvoicesCount} overdue` : 'Action needed',
        actionLabel: 'Collect Payments',
        targetTab: 'payments',
      });
    }

    const costRatio =
      currentWin.recognizedRevenueRwf > 0
        ? Math.round((currentWin.totalCostsRwf / currentWin.recognizedRevenueRwf) * 100)
        : null;
    const costHeavyVehicle = [...vehiclePerformance]
      .filter((v) => v.totalDirectCostRwf > 0)
      .sort((a, b) => b.totalDirectCostRwf - a.totalDirectCostRwf)[0];

    if (currentWin.operatingProfitRwf < 0) {
      insights.push({
        id: 'negative-operating-profit',
        severity: 'risk',
        title: 'Recorded operating & repair costs exceed recognized revenue',
        detail: `Total costs (${currentWin.totalCostsRwf.toLocaleString()} RWF) currently exceed recognized revenue (${currentWin.recognizedRevenueRwf.toLocaleString()} RWF) by ${Math.abs(currentWin.operatingProfitRwf).toLocaleString()} RWF.${costHeavyVehicle ? ` Highest direct cost vehicle: ${costHeavyVehicle.plateNumber} (${costHeavyVehicle.totalDirectCostRwf.toLocaleString()} RWF).` : ''}`,
        metricValue: `${currentWin.operatingProfitRwf.toLocaleString()} RWF`,
        actionLabel: 'Inspect Costs',
        targetTab: 'expenses',
      });
    } else if (costHeavyVehicle && costRatio !== null && costRatio >= 30) {
      insights.push({
        id: 'cost-concentration',
        severity: 'warning',
        title: `Operating & repair costs represent ${costRatio}% of revenue`,
        detail: `Highest vehicle cost center is ${costHeavyVehicle.modelName} (${costHeavyVehicle.plateNumber}) with ${costHeavyVehicle.totalDirectCostRwf.toLocaleString()} RWF in maintenance & direct expenses.`,
        metricValue: `${costHeavyVehicle.totalDirectCostRwf.toLocaleString()} RWF`,
        actionLabel: 'Check Repairs',
        targetTab: 'maintenance',
      });
    }

    if (refundedCount > 0) {
      insights.push({
        id: 'refund-leakage',
        severity: 'warning',
        title: `${refundedCount} refunded ${refundedCount === 1 ? 'transaction' : 'transactions'} (${refundedAmountRwf.toLocaleString()} RWF)`,
        detail: 'Refunded payments are excluded from collected cash. Review booking cancellation timing or policy compliance.',
        metricValue: `-${refundedAmountRwf.toLocaleString()} RWF`,
        actionLabel: 'Review Payments',
        targetTab: 'payments',
      });
    }

    if (currentWin.cancelledBookingsCount > 0) {
      insights.push({
        id: 'cancellation-drag',
        severity: (cancellationRatePct || 0) >= 15 ? 'risk' : 'warning',
        title: `${currentWin.cancelledBookingsCount} cancelled ${currentWin.cancelledBookingsCount === 1 ? 'booking' : 'bookings'} (${currentWin.cancelledLostValueRwf.toLocaleString()} RWF lost value)`,
        detail: `Cancellation rate is ${cancellationRatePct ?? 0}%. Requiring upfront Mobile Money deposits helps reduce late no-shows.`,
        metricValue: `${cancellationRatePct ?? 0}% rate`,
        actionLabel: 'Review Bookings',
        targetTab: 'bookings',
      });
    }

    if (repeatBookingRatePct !== null && allBookedCustomers.size >= 2) {
      insights.push({
        id: 'customer-retention',
        severity: repeatBookingRatePct >= 30 ? 'positive' : 'info',
        title: `Repeat customer rate: ${repeatBookingRatePct}% (${repeatCustomersOverall} of ${allBookedCustomers.size})`,
        detail:
          repeatBookingRatePct >= 30
            ? 'Healthy repeat client retention across corporate/returning guests. Keep priority turnaround and corporate billing active.'
            : 'Most clients have booked once so far. Follow up with completed guests and offer corporate Net-15/Net-30 packages.',
        metricValue: `${currentWin.returningCustomers} returning`,
        actionLabel: 'View Customers',
        targetTab: 'customers',
      });
    }

    if (insights.length < 2) {
      insights.push({
        id: 'small-sample-notice',
        severity: 'info',
        title: 'Early dataset — record more completed trips for deeper trend benchmarks',
        detail: 'As additional months of bookings, payments, and expenses accumulate, MoM/QoQ/YoY growth comparisons will sharpen automatically.',
      });
    }
  }

  return {
    period,
    revenueBasis,
    isVehicleScoped: scope.isVehicleScoped,
    availableBranches,
    summary: {
      collectedRevenueRwf: currentWin.collectedRevenueRwf,
      billedRevenueRwf: currentWin.billedRevenueRwf,
      recognizedRevenueRwf: currentWin.recognizedRevenueRwf,
      collectionRatePct,
      vatIncludedRwf,
      revenueExVatRwf,
      operatingExpensesRwf: currentWin.operatingExpensesRwf,
      approvedOrPaidExpensesRwf: currentWin.approvedOrPaidExpensesRwf,
      pendingExpensesRwf: currentWin.pendingExpensesRwf,
      rejectedExpensesCount: currentWin.rejectedExpensesCount,
      rejectedExpensesRwf: currentWin.rejectedExpensesRwf,
      maintenanceCostRwf: currentWin.maintenanceCostRwf,
      totalCostsRwf: currentWin.totalCostsRwf,
      operatingProfitRwf: currentWin.operatingProfitRwf,
      operatingMarginPct: currentWin.operatingMarginPct,
      outstandingBalanceRwf,
      ledgerUnpaidRwf,
      unbilledBookingsRwf,
      overdueInvoicesCount,
      overdueBalanceRwf,
      refundedCount,
      refundedAmountRwf,
      fleetCount: scope.vehicles.length,
      fleetCapacityDays: currentWin.fleetCapacityDays,
      activeTripDays: currentWin.activeTripDays,
      maintenanceDowntimeDays: currentWin.maintenanceDowntimeDays,
      availableFleetDays: currentWin.availableFleetDays,
      idleDays: currentWin.idleDays,
      utilizationPct: currentWin.utilizationPct,
      operationalUtilizationPct: currentWin.operationalUtilizationPct,
      totalBookingsCount: currentWin.totalBookingsCount,
      completedBookingsCount: currentWin.completedBookingsCount,
      activeBookingsCount: currentWin.activeBookingsCount,
      cancelledBookingsCount: currentWin.cancelledBookingsCount,
      cancelledLostValueRwf: currentWin.cancelledLostValueRwf,
      completionRatePct,
      cancellationRatePct,
      avgBookingValueRwf,
      distinctCustomersInPeriod: currentWin.distinctCustomers,
      newCustomersInPeriod: currentWin.newCustomers,
      returningCustomersInPeriod: currentWin.returningCustomers,
      repeatCustomersOverall,
      repeatBookingRatePct,
    },
    growth: {
      selectedVsPrior: buildGrowthSnapshot(
        period.comparisonLabel,
        period.label,
        period.priorStartDate && period.priorEndDate
          ? `${formatShortHuman(period.priorStartDate)} – ${formatShortHuman(period.priorEndDate)}`
          : 'Unavailable',
        currentWin,
        priorWin
      ),
      mom: buildGrowthSnapshot(
        'Month-over-Month (MoM)',
        momPeriod.label,
        momPeriod.comparisonLabel.replace('vs ', ''),
        momCur,
        momPrev
      ),
      qoq: buildGrowthSnapshot(
        'Quarter-over-Quarter (QoQ)',
        qoqPeriod.label,
        qoqPeriod.comparisonLabel.replace('vs ', ''),
        qoqCur,
        qoqPrev
      ),
      yoy: buildGrowthSnapshot(
        'Year-over-Year (YoY)',
        yoyPeriod.label,
        yoyPeriod.comparisonLabel.replace('vs ', ''),
        yoyCur,
        yoyPrev
      ),
    },
    charts: {
      revenueGrowth,
      bestMonth,
      worstMonth,
      profitabilitySeries,
      utilizationSeries,
      bookingGrowthSeries,
      sourceBreakdown,
      serviceRevenue: {
        byTripService: toServiceRows(Array.from(tripServiceAcc.entries())),
        byDeliveryMode: toServiceRows(Array.from(deliveryModeAcc.entries())),
        byVehicleClass: toServiceRows(Array.from(classAcc.entries())),
      },
      customerGrowthSeries,
      customerSegments,
    },
    reports: {
      vehiclePerformance,
      underperformingVehicles,
      driverPerformance,
      branchPerformance,
      paymentChannels,
      outstandingRecords,
      refundedRecords,
      expenseBreakdownByCategory,
      maintenanceByType,
      cancelledBookings,
    },
    insights,
  };
}

/**
 * Escapes a single CSV cell safely per RFC 4180 and neutralizes CSV formula injection.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildAnalyticsReportCsv(
  companyName: string,
  analytics: BusinessAnalyticsResult
): string {
  const s = analytics.summary;
  const rows: Array<Array<string | number | null>> = [
    ['ModokaLinka Business & Growth Analytics Report'],
    ['Company', companyName],
    ['Period', `${analytics.period.label} (${analytics.period.startDate} to ${analytics.period.endDate})`],
    ['Revenue Basis', analytics.revenueBasis === 'collected' ? 'Collected Cash (Payments excl. Refunds)' : 'Billed Booking Value'],
    [],
    ['Executive Summary', 'Value'],
    ['Collected Revenue (RWF)', s.collectedRevenueRwf],
    ['Billed Booking Revenue (RWF)', s.billedRevenueRwf],
    ['Operating Expenses excl. Rejected (RWF)', s.operatingExpensesRwf],
    ['Maintenance & Workshop Costs (RWF)', s.maintenanceCostRwf],
    ['Total Operating + Maintenance Costs (RWF)', s.totalCostsRwf],
    ['Operating Profit (RWF)', s.operatingProfitRwf],
    ['Operating Margin (%)', s.operatingMarginPct ?? 'N/A'],
    ['Estimated 18% VAT Included (RWF)', s.vatIncludedRwf],
    ['Outstanding Unpaid Balances (RWF)', s.outstandingBalanceRwf],
    ['Overdue Invoices Count', s.overdueInvoicesCount],
    ['Refunded Transactions Count', s.refundedCount],
    ['Refunded Amount (RWF)', s.refundedAmountRwf],
    ['Fleet Utilization (%)', s.utilizationPct],
    ['Active Trip Days', s.activeTripDays],
    ['Maintenance Downtime Days', s.maintenanceDowntimeDays],
    ['Idle Days', s.idleDays],
    ['Total Bookings', s.totalBookingsCount],
    ['Cancelled Bookings', s.cancelledBookingsCount],
    ['Cancelled Lost Value (RWF)', s.cancelledLostValueRwf],
    ['Repeat Booking Rate (%)', s.repeatBookingRatePct ?? 'N/A'],
    [],
    ['Vehicle Performance Breakdown'],
    [
      'Plate Number',
      'Vehicle Model',
      'Category',
      'Branch / Hub',
      'Daily Rate (RWF)',
      'Non-Cancelled Trips',
      'Active Days',
      'Maintenance Days',
      'Idle Days',
      'Utilization (%)',
      'Billed Revenue (RWF)',
      'Direct Expenses (RWF)',
      'Maintenance Cost (RWF)',
      'Operating Profit (RWF)',
      'Margin (%)',
    ],
    ...analytics.reports.vehiclePerformance.map((v) => [
      v.plateNumber,
      v.modelName,
      v.category,
      v.branch,
      v.dailyRateRwf,
      v.bookingsCount,
      v.activeTripDays,
      v.maintenanceDays,
      v.idleDays,
      v.utilizationPct,
      v.billedRevenueRwf,
      v.directExpensesRwf,
      v.maintenanceCostRwf,
      v.operatingProfitRwf,
      v.operatingMarginPct ?? 'N/A',
    ]),
    [],
    ['Operating Expense Breakdown (Excl. Rejected)'],
    ['Category', 'Count', 'Paid/Approved (RWF)', 'Pending (RWF)', 'Total (RWF)'],
    ...analytics.reports.expenseBreakdownByCategory.map((e) => [
      e.category,
      e.count,
      e.paidOrApprovedRwf,
      e.pendingRwf,
      e.totalRwf,
    ]),
    [],
    ['Monthly Trend'],
    ['Month', 'Recognized Revenue (RWF)', 'Collected Cash (RWF)', 'Billed Bookings (RWF)', 'Expenses (RWF)', 'Maintenance (RWF)', 'Operating Profit (RWF)', 'Utilization (%)'],
    ...analytics.charts.profitabilitySeries.map((pt, i) => {
      const rev = analytics.charts.revenueGrowth[i];
      const util = analytics.charts.utilizationSeries[i];
      return [
        pt.label,
        pt.revenueRwf,
        rev?.collectedRevenueRwf ?? 0,
        rev?.billedRevenueRwf ?? 0,
        pt.expensesRwf,
        pt.maintenanceRwf,
        pt.operatingProfitRwf,
        util?.utilizationPct ?? 0,
      ];
    }),
  ];

  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}
