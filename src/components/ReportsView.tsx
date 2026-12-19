import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Building2,
  Calendar,
  Car,
  CheckCircle2,
  DollarSign,
  Download,
  Eye,
  EyeOff,
  Filter,
  Info,
  Lock,
  Printer,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  Users,
  Wrench,
} from 'lucide-react';
import {
  Booking,
  Company,
  CompanySettings,
  Customer,
  Driver,
  ExpenseRecord,
  MaintenanceRecord,
  PaymentRecord,
  User,
  Vehicle,
  VehicleCategory,
} from '../types';
import { ColorTheme } from '../theme';
import { useI18n } from '../utils/i18n';
import {
  buildAnalyticsReportCsv,
  computeBusinessAnalytics,
  GrowthMetricDelta,
  ReportPeriodPreset,
  RevenueBasis,
  ServiceClassification,
  suggestDefaultPeriod,
} from '../utils/reportsAnalytics';
import {
  canManagePrivacyMode,
  getPrivacyVisibility,
  resolveOwnerPrivacyLevel,
} from '../utils/rbac';
import {
  BookingGrowthChart,
  CustomerGrowthChart,
  ProfitabilityComparisonChart,
  RevenueGrowthChart,
  ServiceRevenueChart,
  UtilizationTrendChart,
} from './ReportCharts';
import { formatHumanDate } from '../utils/dates';

interface ReportsViewProps {
  vehicles: Vehicle[];
  drivers: Driver[];
  bookings: Booking[];
  payments: PaymentRecord[];
  expenses?: ExpenseRecord[];
  maintenance?: MaintenanceRecord[];
  customers?: Customer[];
  currentUser?: User;
  currentCompany?: Company;
  settings?: CompanySettings;
  currentTheme: ColorTheme;
  onUpdateCompanySettings?: (settings: Partial<CompanySettings>) => void;
  onNavigateToTab?: (tab: string) => void;
}

type DetailedReportTab = 'vehicles' | 'drivers' | 'financials' | 'customers' | 'operations';
type ServiceBreakdownView = 'trip_service' | 'delivery_mode' | 'vehicle_class';
type GrowthTab = 'selected' | 'mom' | 'qoq' | 'yoy';

export const ReportsView: React.FC<ReportsViewProps> = ({
  vehicles,
  drivers,
  bookings,
  payments,
  expenses = [],
  maintenance = [],
  customers = [],
  currentUser,
  currentCompany,
  settings,
  onUpdateCompanySettings,
  onNavigateToTab,
}) => {
  const { formatMoney, tr } = useI18n();

  const initialPeriod = useMemo(
    () =>
      suggestDefaultPeriod({
        vehicles,
        drivers,
        bookings,
        payments,
        expenses,
        maintenance,
        customers,
      }),
    // Compute initial smart default once from initial dataset dimensions
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [period, setPeriod] = useState<ReportPeriodPreset>(initialPeriod);
  const [customStart, setCustomStart] = useState<string>('');
  const [customEnd, setCustomEnd] = useState<string>('');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [vehicleFilter, setVehicleFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | VehicleCategory>('all');
  const [serviceFilter, setServiceFilter] = useState<'all' | ServiceClassification>('all');
  const [revenueBasis, setRevenueBasis] = useState<RevenueBasis>('collected');

  const [workspaceSection, setWorkspaceSection] = useState<'analytics' | 'tables'>('analytics');
  const [detailTab, setDetailTab] = useState<DetailedReportTab>('vehicles');
  const [serviceChartMode, setServiceChartMode] = useState<ServiceBreakdownView>('trip_service');
  const [activeGrowthTab, setActiveGrowthTab] = useState<GrowthTab>('selected');
  const [localScreenMask, setLocalScreenMask] = useState<boolean>(false);
  const [exportToast, setExportToast] = useState<string | null>(null);

  const userRole = currentUser?.role || 'owner';
  const isOwnerOrAdmin = canManagePrivacyMode(userRole);
  const privacyLevel = resolveOwnerPrivacyLevel(settings?.privacy_mode, settings?.owner_privacy_mode);
  const privacyVis = getPrivacyVisibility(userRole, settings?.privacy_mode, settings?.owner_privacy_mode);
  const companyPrivacyLocked = privacyLevel !== 'transparent';
  const restrictedByOwnerPolicy = privacyVis.hideRevenueAndProfit || privacyVis.hideSensitiveReports;
  const hideFinancialFigures = restrictedByOwnerPolicy || localScreenMask;

  const moneyText = (rwf: number) => (hideFinancialFigures ? '••••••' : formatMoney(rwf));

  const analytics = useMemo(
    () =>
      computeBusinessAnalytics(
        {
          vehicles,
          drivers,
          bookings,
          payments,
          expenses,
          maintenance,
          customers,
        },
        {
          period,
          customStart,
          customEnd,
          branch: branchFilter,
          vehicleId: vehicleFilter,
          category: categoryFilter,
          serviceType: serviceFilter,
          revenueBasis,
        }
      ),
    [
      vehicles,
      drivers,
      bookings,
      payments,
      expenses,
      maintenance,
      customers,
      period,
      customStart,
      customEnd,
      branchFilter,
      vehicleFilter,
      categoryFilter,
      serviceFilter,
      revenueBasis,
    ]
  );

  const hasActiveSubFilters =
    branchFilter !== 'all' ||
    vehicleFilter !== 'all' ||
    categoryFilter !== 'all' ||
    serviceFilter !== 'all';

  const resetFilters = () => {
    setBranchFilter('all');
    setVehicleFilter('all');
    setCategoryFilter('all');
    setServiceFilter('all');
  };

  const handleToggleCompanyPrivacy = () => {
    if (!isOwnerOrAdmin || !onUpdateCompanySettings) return;
    const nextLocked = !companyPrivacyLocked;
    onUpdateCompanySettings({
      owner_privacy_mode: nextLocked,
      privacy_mode: nextLocked ? 'strict' : 'transparent',
    });
  };

  const handleExportCSV = () => {
    if (restrictedByOwnerPolicy) return;
    const csv = buildAnalyticsReportCsv(currentCompany?.name || 'ModokaLinka Fleet', analytics);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const filename = `modokalinka_analytics_${analytics.period.startDate}_to_${analytics.period.endDate}.csv`;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setExportToast(filename);
    setTimeout(() => setExportToast(null), 3500);
  };

  const formatMetricValue = (metric: GrowthMetricDelta): string => {
    if (metric.unit === 'currency') return moneyText(metric.current);
    if (metric.unit === 'percent') return `${metric.current}%`;
    return `${metric.current}`;
  };

  const renderDeltaBadge = (metric: GrowthMetricDelta) => {
    if (metric.status === 'no_prior_data') {
      return (
        <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
          {tr('No prior-period data')}
        </span>
      );
    }
    if (metric.unit === 'currency' && hideFinancialFigures) {
      return (
        <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
          {tr('Masked')}
        </span>
      );
    }
    if (metric.status === 'zero_base') {
      const sign = (metric.deltaAbs || 0) > 0 ? '+' : '';
      return (
        <span className="text-[11px] font-mono font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
          {metric.unit === 'currency'
            ? `${sign}${formatMoney(metric.deltaAbs || 0)} vs 0 prior`
            : `${sign}${metric.deltaAbs} vs 0 prior`}
        </span>
      );
    }
    const pct = metric.deltaPct || 0;
    const isCost = metric.key === 'operatingCosts';
    const isPositiveTrend = isCost ? pct <= 0 : pct >= 0;
    return (
      <span
        className={`inline-flex items-center gap-0.5 text-[11px] font-mono font-semibold tabular-nums ${
          pct === 0
            ? 'text-slate-500 dark:text-slate-400'
            : isPositiveTrend
            ? 'text-emerald-600 dark:text-emerald-400'
            : 'text-rose-600 dark:text-rose-400'
        }`}
      >
        {pct > 0 ? (
          <ArrowUpRight className="w-3.5 h-3.5" />
        ) : pct < 0 ? (
          <ArrowDownRight className="w-3.5 h-3.5" />
        ) : null}
        <span>
          {pct > 0 ? '+' : ''}
          {pct}%
        </span>
      </span>
    );
  };

  const selectedGrowthSnapshot =
    activeGrowthTab === 'mom'
      ? analytics.growth.mom
      : activeGrowthTab === 'qoq'
      ? analytics.growth.qoq
      : activeGrowthTab === 'yoy'
      ? analytics.growth.yoy
      : analytics.growth.selectedVsPrior;

  const s = analytics.summary;

  const activeServiceRows =
    serviceChartMode === 'delivery_mode'
      ? analytics.charts.serviceRevenue.byDeliveryMode
      : serviceChartMode === 'vehicle_class'
      ? analytics.charts.serviceRevenue.byVehicleClass
      : analytics.charts.serviceRevenue.byTripService;

  const detailTabs: { id: DetailedReportTab; label: string }[] = [
    { id: 'vehicles', label: 'Vehicles & Hubs' },
    { id: 'drivers', label: 'Drivers' },
    { id: 'financials', label: 'Revenue, Costs & Tax' },
    { id: 'customers', label: 'Customers & Segments' },
    { id: 'operations', label: 'Cancellations & Sources' },
  ];

  return (
    <div className="space-y-6">
      {exportToast && (
        <div className="fixed top-4 right-4 z-50 flex items-center gap-2 bg-emerald-600 text-white px-4 py-2.5 rounded-xl text-sm font-semibold shadow-lg">
          <CheckCircle2 className="w-4 h-4 text-white shrink-0" />
          <span>{tr('Exported')}: {exportToast}</span>
        </div>
      )}

      {/* 1. Page Header & Privacy / Export Controls */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="kf-page-title text-[32px] sm:text-[40px] text-[#111B21] dark:text-white">
            {tr('Business Reports & Growth')}
          </h1>
          <p className="text-[15px] text-slate-600 dark:text-slate-400 mt-1">
            {tr('Real revenue, operating profit, fleet productivity, customer retention, and risk indicators')} ·{' '}
            <span className="font-mono text-[#111B21] dark:text-slate-200">
              {analytics.period.label} ({formatHumanDate(analytics.period.startDate)} – {formatHumanDate(analytics.period.endDate)})
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
          {isOwnerOrAdmin && (
            <>
              <button
                type="button"
                onClick={() => setLocalScreenMask((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 border rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  localScreenMask
                    ? 'border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1a2438] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
                title="Temporarily hide financial numbers on screen"
              >
                {localScreenMask ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                <span>{localScreenMask ? tr('Show Figures') : tr('Hide Figures')}</span>
              </button>

              {onUpdateCompanySettings && (
                <button
                  type="button"
                  onClick={handleToggleCompanyPrivacy}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 border rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    companyPrivacyLocked
                      ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1a2438] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                  title="Restrict sensitive financial figures and exports for non-owner staff roles"
                >
                  <Lock className="w-4 h-4" />
                  <span>{companyPrivacyLocked ? tr('Staff Privacy Lock: ON') : tr('Staff Privacy Lock: OFF')}</span>
                </button>
              )}
            </>
          )}

          {!restrictedByOwnerPolicy && (
            <>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1a2438] text-slate-700 dark:text-slate-200 rounded-xl text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                <span>{tr('Print / PDF')}</span>
              </button>

              <button
                type="button"
                onClick={handleExportCSV}
                className="accent-bg inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold shadow-sm hover:opacity-95 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>{tr('Export CSV')}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Owner Privacy Mode Notice Banner */}
      {restrictedByOwnerPolicy && (
        <div className="rounded-2xl bg-amber-50/90 dark:bg-[#1a2438] border border-amber-200 dark:border-amber-500/40 kf-card px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" />
            </span>
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                {tr('Owner Privacy Mode is Active')}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {tr('Company financial figures, operating profit, expense totals, and financial exports are masked for non-owner accounts. Fleet utilization and trip counts remain visible.')}
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-semibold text-amber-700 dark:text-amber-300 shrink-0">
            Role: {userRole}
          </span>
        </div>
      )}

      {/* 2. Filter Bar */}
      <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-4 kf-card space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Filter className="w-3.5 h-3.5" />
            <span>{tr('Report Filters & Basis')}</span>
            {analytics.isVehicleScoped && (
              <span className="font-normal normal-case text-sky-600 dark:text-sky-400">
                · {tr('Scoped to selected vehicle / hub / service')}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center bg-slate-100 dark:bg-[#151e30] p-1 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setRevenueBasis('collected')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                  revenueBasis === 'collected'
                    ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tr('Collected Cash Basis')}
              </button>
              <button
                type="button"
                onClick={() => setRevenueBasis('billed')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                  revenueBasis === 'billed'
                    ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tr('Billed Bookings Basis')}
              </button>
            </div>

            {hasActiveSubFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{tr('Reset')}</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              {tr('Date Range')}
            </label>
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as ReportPeriodPreset)}
              className="w-full bg-slate-50/70 dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-sm rounded-xl px-3 py-2 outline-none cursor-pointer"
            >
              <option value="this_month">{tr('This Month')}</option>
              <option value="last_month">{tr('Previous Month')}</option>
              <option value="last_30_days">{tr('Last 30 Days')}</option>
              <option value="this_quarter">{tr('This Quarter')}</option>
              <option value="this_year">{tr('This Year')}</option>
              <option value="custom">{tr('Custom Range')}</option>
              <option value="all_time">{tr('All Time')}</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              {tr('Branch / Hub')}
            </label>
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="w-full bg-slate-50/70 dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-sm rounded-xl px-3 py-2 outline-none cursor-pointer"
            >
              <option value="all">{tr('All Branches & Hubs')}</option>
              {analytics.availableBranches.map((br) => (
                <option key={br} value={br}>
                  {br}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              {tr('Vehicle Class')}
            </label>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | VehicleCategory)}
              className="w-full bg-slate-50/70 dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-sm rounded-xl px-3 py-2 outline-none cursor-pointer"
            >
              <option value="all">{tr('All Vehicle Classes')}</option>
              <option value="LandCruiser">Land Cruiser 4x4</option>
              <option value="RAV4">Toyota RAV4</option>
              <option value="Coaster">Coaster Bus</option>
              <option value="Safari Van">Safari Van</option>
              <option value="Luxury Sedan">Luxury Sedan</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              {tr('Specific Vehicle')}
            </label>
            <select
              value={vehicleFilter}
              onChange={(e) => setVehicleFilter(e.target.value)}
              className="w-full bg-slate-50/70 dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-sm rounded-xl px-3 py-2 outline-none cursor-pointer"
            >
              <option value="all">{tr('All Fleet Vehicles')}</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.plate_number} · {v.model_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              {tr('Service Type')}
            </label>
            <select
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value as 'all' | ServiceClassification)}
              className="w-full bg-slate-50/70 dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-sm rounded-xl px-3 py-2 outline-none cursor-pointer"
            >
              <option value="all">{tr('All Services')}</option>
              <option value="Safari & Park Tours">Safari & Park Tours</option>
              <option value="Airport Transfer">Airport Transfer</option>
              <option value="Group & Summit Charter">Group & Summit Charter</option>
              <option value="Corporate & City Rental">Corporate & City Rental</option>
            </select>
          </div>
        </div>

        {period === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-700/60">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-300">{tr('From')}</span>
              <input
                type="date"
                value={customStart || analytics.period.startDate}
                onChange={(e) => setCustomStart(e.target.value)}
                className="bg-slate-50 dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-300">{tr('To')}</span>
              <input
                type="date"
                value={customEnd || analytics.period.endDate}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="bg-slate-50 dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>
        )}
      </div>

      {/* 3. Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {/* Card 1: Revenue (Collected vs Billed separated) */}
        <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 kf-card">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {revenueBasis === 'collected' ? tr('Collected Revenue (Cash In)') : tr('Billed Booking Revenue')}
            </span>
            <span className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <DollarSign className="w-4 h-4" />
            </span>
          </div>
          <div className="kf-kpi-number text-[26px] sm:text-[32px] text-[#059669] dark:text-emerald-400 mt-2.5 tabular-nums">
            {moneyText(s.recognizedRevenueRwf)}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              {revenueBasis === 'collected'
                ? `${tr('Billed')}: ${moneyText(s.billedRevenueRwf)}`
                : `${tr('Collected')}: ${moneyText(s.collectedRevenueRwf)}`}
              {s.collectionRatePct !== null && !hideFinancialFigures ? ` (${s.collectionRatePct}%)` : ''}
            </span>
            {renderDeltaBadge(analytics.growth.selectedVsPrior.metrics.revenue)}
          </div>
        </div>

        {/* Card 2: Operating Profit (Explicitly NOT Net Profit) */}
        <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 kf-card">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {tr('Operating Profit')}
            </span>
            <span className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <div
            className={`kf-kpi-number text-[26px] sm:text-[32px] mt-2.5 tabular-nums ${
              hideFinancialFigures
                ? 'text-slate-900 dark:text-white'
                : s.operatingProfitRwf >= 0
                ? 'text-slate-900 dark:text-white'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {moneyText(s.operatingProfitRwf)}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              {hideFinancialFigures
                ? tr('Protected margin')
                : s.operatingMarginPct !== null
                ? `${s.operatingMarginPct}% ${tr('operating margin')}`
                : tr('Revenue minus real expenses & repairs')}
            </span>
            {renderDeltaBadge(analytics.growth.selectedVsPrior.metrics.operatingProfit)}
          </div>
        </div>

        {/* Card 3: Real Operating Expenses & Maintenance */}
        <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 kf-card">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {tr('Operating & Repair Costs')}
            </span>
            <span className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Wrench className="w-4 h-4" />
            </span>
          </div>
          <div className="kf-kpi-number text-[26px] sm:text-[32px] text-slate-900 dark:text-white mt-2.5 tabular-nums">
            {moneyText(s.totalCostsRwf)}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              {tr('Expenses')}: {moneyText(s.operatingExpensesRwf)} · {tr('Repairs')}: {moneyText(s.maintenanceCostRwf)}
            </span>
            {renderDeltaBadge(analytics.growth.selectedVsPrior.metrics.operatingCosts)}
          </div>
        </div>

        {/* Card 4: Fleet Utilization */}
        <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 kf-card">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {tr('Fleet Utilization')}
            </span>
            <span className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Car className="w-4 h-4" />
            </span>
          </div>
          <div className="kf-kpi-number text-[28px] sm:text-[34px] text-slate-900 dark:text-white mt-2.5 tabular-nums">
            {s.utilizationPct}%
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              {s.activeTripDays}d active · {s.maintenanceDowntimeDays}d repair · {s.idleDays}d idle
            </span>
            {renderDeltaBadge(analytics.growth.selectedVsPrior.metrics.utilizationPct)}
          </div>
        </div>

        {/* Card 5: Bookings & Customers */}
        <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 kf-card">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {tr('Bookings & Repeat Clients')}
            </span>
            <span className="w-9 h-9 rounded-xl bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <div className="kf-kpi-number text-[28px] sm:text-[34px] text-slate-900 dark:text-white mt-2.5 tabular-nums">
            {s.totalBookingsCount}{' '}
            <span className="text-sm font-medium text-slate-400">
              ({s.completedBookingsCount + s.activeBookingsCount} valid · {s.cancelledBookingsCount} cancelled)
            </span>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              {s.distinctCustomersInPeriod} clients ·{' '}
              {s.repeatBookingRatePct !== null ? `${s.repeatBookingRatePct}% repeat rate` : 'No repeat rate yet'}
            </span>
            {renderDeltaBadge(analytics.growth.selectedVsPrior.metrics.bookings)}
          </div>
        </div>

        {/* Card 6: Outstanding Balances & Refunds Leakage */}
        <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 kf-card">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {tr('Unpaid Balances & Refunds')}
            </span>
            <span
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                s.outstandingBalanceRwf > 0 || s.refundedCount > 0
                  ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400'
                  : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
            </span>
          </div>
          <div className="kf-kpi-number text-[26px] sm:text-[32px] text-rose-600 dark:text-rose-400 mt-2.5 tabular-nums">
            {moneyText(s.outstandingBalanceRwf)}
          </div>
          <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {s.overdueInvoicesCount} overdue ({moneyText(s.overdueBalanceRwf)}) · {s.refundedCount} refunded ({moneyText(s.refundedAmountRwf)})
          </div>
        </div>
      </div>

      {/* 4. Growth Comparison Matrix (Selected, MoM, QoQ, YoY) */}
      <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 kf-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 accent-text" />
              <span>{tr('Period Growth Comparisons')}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {selectedGrowthSnapshot.currentRangeLabel} vs {selectedGrowthSnapshot.priorRangeLabel}
            </p>
          </div>

          <div className="inline-flex items-center bg-slate-100 dark:bg-[#151e30] p-1 rounded-xl text-xs overflow-x-auto">
            {[
              { id: 'selected', label: 'Selected vs Prior' },
              { id: 'mom', label: 'Month (MoM)' },
              { id: 'qoq', label: 'Quarter (QoQ)' },
              { id: 'yoy', label: 'Year (YoY)' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveGrowthTab(t.id as GrowthTab)}
                className={`px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  activeGrowthTab === t.id
                    ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tr(t.label)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            selectedGrowthSnapshot.metrics.revenue,
            selectedGrowthSnapshot.metrics.operatingProfit,
            selectedGrowthSnapshot.metrics.operatingCosts,
            selectedGrowthSnapshot.metrics.bookings,
            selectedGrowthSnapshot.metrics.utilizationPct,
            selectedGrowthSnapshot.metrics.customers,
          ].map((metric) => (
            <div
              key={metric.key}
              className="rounded-xl border border-slate-200/80 dark:border-slate-700/75 bg-slate-50/70 dark:bg-[#151e30] p-3.5"
            >
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                {tr(metric.label)}
              </div>
              <div className="text-base font-mono font-bold text-slate-900 dark:text-white mt-1 tabular-nums truncate">
                {formatMetricValue(metric)}
              </div>
              <div className="mt-1">{renderDeltaBadge(metric)}</div>
            </div>
          ))}
        </div>
      </div>

      {/* 5. Workspace Switcher: Core Visual Analytics vs Detailed Ledger Tables */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 p-1 rounded-xl shadow-xs">
          <button
            type="button"
            onClick={() => setWorkspaceSection('analytics')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
              workspaceSection === 'analytics'
                ? 'accent-bg'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>{tr('6 Core Analytics & Insights')}</span>
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceSection('tables')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
              workspaceSection === 'tables'
                ? 'accent-bg'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>{tr('Detailed Business Reports')}</span>
          </button>
        </div>

        {workspaceSection === 'tables' && (
          <div className="inline-flex items-center bg-slate-100 dark:bg-[#151e30] p-1 rounded-xl overflow-x-auto">
            {detailTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setDetailTab(t.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                  detailTab === t.id
                    ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tr(t.label)}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* SECTION A: SIX CORE ANALYTICS + ACTIONABLE INSIGHTS */}
      {workspaceSection === 'analytics' && (
        <div className="space-y-6">
          {/* Plain-English Business Owner Summary — No Accountant Needed */}
          {!hideFinancialFigures && (
            <div className="rounded-2xl bg-gradient-to-br from-emerald-50 via-white to-sky-50/70 dark:from-emerald-950/35 dark:via-[#1a2438] dark:to-sky-950/25 p-5 sm:p-6 shadow-[0_1px_4px_rgba(15,23,42,0.06)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.3)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-[#111B21] dark:text-white flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>{tr('Your Business in Plain English')}</span>
                </h2>
                <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  {tr('Powered by live Google Charts — no accountant needed')}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    {s.operatingProfitRwf >= 0 ? tr('Good News · Profit') : tr('Watch Out · Costs')}
                  </div>
                  <p>
                    {s.operatingProfitRwf >= 0 ? (
                      <>
                        {tr('You brought in')}{' '}
                        <strong className="font-mono text-slate-900 dark:text-white">
                          {formatMoney(s.recognizedRevenueRwf)}
                        </strong>{' '}
                        {tr('and after paying')}{' '}
                        <strong className="font-mono text-slate-900 dark:text-white">
                          {formatMoney(s.totalCostsRwf)}
                        </strong>{' '}
                        {tr('in expenses & repairs, you kept')}{' '}
                        <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                          {formatMoney(s.operatingProfitRwf)}
                        </strong>
                        {s.operatingMarginPct !== null ? ` (${s.operatingMarginPct}%).` : '.'}
                      </>
                    ) : (
                      <>
                        {tr('Your costs')}{' '}
                        <strong className="font-mono text-rose-600 dark:text-rose-400">
                          {formatMoney(s.totalCostsRwf)}
                        </strong>{' '}
                        {tr('were higher than money collected')}{' '}
                        <strong className="font-mono text-slate-900 dark:text-white">
                          {formatMoney(s.recognizedRevenueRwf)}
                        </strong>
                        . {tr('Check unpaid invoices and garage bills below.')}
                      </>
                    )}
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                    {tr('Money Waiting vs Collected')}
                  </div>
                  <p>
                    {s.billedRevenueRwf > 0 ? (
                      <>
                        {tr('Out of')}{' '}
                        <strong className="font-mono text-slate-900 dark:text-white">
                          {formatMoney(s.billedRevenueRwf)}
                        </strong>{' '}
                        {tr('billed, you have already collected')}{' '}
                        <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                          {formatMoney(s.collectedRevenueRwf)}
                        </strong>
                        {s.collectionRatePct !== null ? ` (${s.collectionRatePct}%).` : '.'}{' '}
                        {s.billedRevenueRwf > s.collectedRevenueRwf
                          ? `${tr('Follow up on')} ${formatMoney(s.billedRevenueRwf - s.collectedRevenueRwf)} ${tr('still waiting.')}`
                          : tr('Everything billed is paid!')}
                      </>
                    ) : (
                      tr('No billed bookings yet in this date range.')
                    )}
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
                    {tr('Cars & Loyal Guests')}
                  </div>
                  <p>
                    {tr('Your cars worked')}{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {s.activeTripDays} {tr('days')}
                    </strong>{' '}
                    ({s.operationalUtilizationPct}% {tr('busy')}) {tr('with')}{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {s.idleDays} {tr('days')}
                    </strong>{' '}
                    {tr('open for more trips.')}
                    {s.repeatBookingRatePct !== null
                      ? ` ${s.repeatBookingRatePct}% ${tr('of guests came back to book again.')}`
                      : ''}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Analytic 1: Business Revenue Growth */}
            <div className="bg-white dark:bg-[#1a2438] rounded-2xl p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.28)] space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    1. {tr('Business Revenue Growth')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {revenueBasis === 'collected'
                      ? tr('Monthly collected payments vs prior period')
                      : tr('Monthly billed booking value vs prior period')}
                  </p>
                </div>
                {analytics.charts.bestMonth && (
                  <div className="text-right text-xs">
                    <div className="text-slate-400">{tr('Peak Month')}</div>
                    <div className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {analytics.charts.bestMonth.label} · {moneyText(analytics.charts.bestMonth.recognizedRevenueRwf)}
                    </div>
                  </div>
                )}
              </div>
              <RevenueGrowthChart
                data={analytics.charts.revenueGrowth}
                formatMoney={formatMoney}
                privacyMasked={hideFinancialFigures}
                emptyText={tr('No recorded revenue in this date window and filter scope.')}
              />
            </div>

            {/* Analytic 2: Revenue vs Expenses vs Operating Profit */}
            <div className="bg-white dark:bg-[#1a2438] rounded-2xl p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.28)] space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    2. {tr('Revenue vs Expenses vs Operating Profit')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {tr('Operating Profit = Recognized Revenue minus real expenses & repairs')}
                  </p>
                </div>
                <div className="text-right text-xs">
                  <div className="text-slate-400">{tr('Operating Margin')}</div>
                  <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {hideFinancialFigures
                      ? '••••'
                      : s.operatingMarginPct !== null
                      ? `${s.operatingMarginPct}%`
                      : 'N/A'}
                  </div>
                </div>
              </div>
              <ProfitabilityComparisonChart
                data={analytics.charts.profitabilitySeries}
                formatMoney={formatMoney}
                privacyMasked={hideFinancialFigures}
                emptyText={tr('No revenue, expense, or workshop cost records in this window.')}
              />
            </div>

            {/* Analytic 3: Fleet Utilization */}
            <div className="bg-white dark:bg-[#1a2438] rounded-2xl p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.28)] space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    3. {tr('Fleet Utilization & Availability')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {tr('Active trip days vs garage downtime and idle capacity')}
                  </p>
                </div>
                <div className="text-right text-xs">
                  <div className="text-slate-400">{tr('Available Fleet Use')}</div>
                  <div className="font-mono font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
                    {s.operationalUtilizationPct}% ({s.activeTripDays}/{s.availableFleetDays}d)
                  </div>
                </div>
              </div>
              <UtilizationTrendChart
                data={analytics.charts.utilizationSeries}
                emptyText={tr('Add vehicles to measure fleet utilization.')}
              />
              {s.fleetCapacityDays > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                    <div
                      className="bg-sky-500 h-full"
                      style={{ width: `${(s.activeTripDays / s.fleetCapacityDays) * 100}%` }}
                      title={`Active: ${s.activeTripDays} days`}
                    />
                    <div
                      className="bg-amber-500 h-full"
                      style={{ width: `${(s.maintenanceDowntimeDays / s.fleetCapacityDays) * 100}%` }}
                      title={`Maintenance: ${s.maintenanceDowntimeDays} days`}
                    />
                  </div>
                  <div className="flex flex-wrap justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>Active: {s.activeTripDays}d</span>
                    <span>In Garage: {s.maintenanceDowntimeDays}d</span>
                    <span>Idle Available: {s.idleDays}d</span>
                  </div>
                </div>
              )}
            </div>

            {/* Analytic 4: Booking Growth */}
            <div className="bg-white dark:bg-[#1a2438] rounded-2xl p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.28)] space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    4. {tr('Booking Growth & Outcomes')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {tr('Completed, active, and cancelled bookings with average ticket value')}
                  </p>
                </div>
                <div className="text-right text-xs">
                  <div className="text-slate-400">{tr('Avg Booking Value')}</div>
                  <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {moneyText(s.avgBookingValueRwf)}
                  </div>
                </div>
              </div>
              <BookingGrowthChart
                data={analytics.charts.bookingGrowthSeries}
                formatMoney={formatMoney}
                privacyMasked={hideFinancialFigures}
                emptyText={tr('No bookings recorded in this period and filter scope.')}
              />
            </div>

            {/* Analytic 5: Revenue by Service Type */}
            <div className="bg-white dark:bg-[#1a2438] rounded-2xl p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.28)] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    5. {tr('Revenue by Service Type')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {tr('Classified strictly from booking destination, flight info, driver assignment, and car class')}
                  </p>
                </div>
                <div className="inline-flex items-center bg-slate-100 dark:bg-[#151e30] p-0.5 rounded-lg text-[11px]">
                  {[
                    { id: 'trip_service', label: 'Service' },
                    { id: 'delivery_mode', label: 'Driver Mode' },
                    { id: 'vehicle_class', label: 'Car Class' },
                  ].map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setServiceChartMode(mode.id as ServiceBreakdownView)}
                      className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                        serviceChartMode === mode.id
                          ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {tr(mode.label)}
                    </button>
                  ))}
                </div>
              </div>
              <ServiceRevenueChart
                rows={activeServiceRows}
                formatMoney={formatMoney}
                privacyMasked={hideFinancialFigures}
                emptyText={tr('No non-cancelled bookings available to classify service revenue.')}
              />
            </div>

            {/* Analytic 6: Customer Growth & Retention */}
            <div className="bg-white dark:bg-[#1a2438] rounded-2xl p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.28)] space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    6. {tr('Customer Growth & Retention')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {tr('New vs returning guests matched across bookings & client records')}
                  </p>
                </div>
                <div className="text-right text-xs">
                  <div className="text-slate-400">{tr('Repeat Booking Rate')}</div>
                  <div className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {s.repeatBookingRatePct !== null ? `${s.repeatBookingRatePct}%` : 'N/A'}
                  </div>
                </div>
              </div>
              <CustomerGrowthChart
                data={analytics.charts.customerGrowthSeries}
                emptyText={tr('No matched customer bookings in this period.')}
              />
            </div>
          </div>

          {/* Actionable Business Insights & Recommendations */}
          <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 kf-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 accent-text" />
                  <span>{tr('Business Insights & Recommended Next Actions')}</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {tr('Computed directly from your filtered bookings, vehicles, payments, maintenance, and expenses')}
                </p>
              </div>
              <span className="text-xs font-mono text-slate-400 dark:text-slate-500">
                {analytics.insights.length} {tr('findings')}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {analytics.insights.map((item) => {
                const borderColor =
                  item.severity === 'risk'
                    ? 'border-rose-200 dark:border-rose-500/35 bg-rose-50/40 dark:bg-rose-500/5'
                    : item.severity === 'warning'
                    ? 'border-amber-200 dark:border-amber-500/35 bg-amber-50/40 dark:bg-amber-500/5'
                    : item.severity === 'positive'
                    ? 'border-emerald-200 dark:border-emerald-500/35 bg-emerald-50/40 dark:bg-emerald-500/5'
                    : 'border-slate-200 dark:border-slate-700/75 bg-slate-50/60 dark:bg-[#151e30]';

                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${borderColor}`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          {item.severity === 'info' ? (
                            <Info className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
                          ) : item.severity === 'positive' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                          ) : (
                            <AlertTriangle
                              className={`w-4 h-4 mt-0.5 shrink-0 ${
                                item.severity === 'risk' ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'
                              }`}
                            />
                          )}
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                            {hideFinancialFigures && item.id !== 'idle-fleet' && item.id !== 'customer-retention' && item.id !== 'insufficient-data' && item.id !== 'small-sample-notice'
                              ? tr('Financial finding protected by Owner Privacy Mode')
                              : item.title}
                          </h4>
                        </div>
                        {item.metricValue && !(hideFinancialFigures && item.metricValue.includes('RWF')) && (
                          <span className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 shrink-0 tabular-nums">
                            {item.metricValue}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pl-6">
                        {hideFinancialFigures && (item.id === 'unpaid-receivables' || item.id === 'negative-operating-profit' || item.id === 'cost-concentration' || item.id === 'refund-leakage' || item.id === 'top-vehicle')
                          ? tr('Detailed monetary figures are hidden while Owner Privacy Mode is active.')
                          : item.detail}
                      </p>
                    </div>

                    {item.actionLabel && item.targetTab && onNavigateToTab && (
                      <div className="pl-6">
                        <button
                          type="button"
                          onClick={() => onNavigateToTab(item.targetTab!)}
                          className="text-xs font-semibold accent-text hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>{tr(item.actionLabel)}</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SECTION B: DETAILED BUSINESS REPORTS */}
      {workspaceSection === 'tables' && (
        <div className="space-y-6">
          {/* Tab 1: Vehicles & Branches */}
          {detailTab === 'vehicles' && (
            <div className="space-y-6">
              <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl overflow-hidden kf-card">
                <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-700/75 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {tr('Vehicle Productivity, Direct Costs & Operating Margin')}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {tr('Uses real recorded bookings, workshop maintenance invoices, and vehicle-linked expenses (excl. rejected)')}
                    </p>
                  </div>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {analytics.reports.vehiclePerformance.length} {tr('vehicles')}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-sm min-w-[960px]">
                    <thead>
                      <tr className="bg-slate-50/80 dark:bg-[#151e30] border-b border-slate-200 dark:border-slate-700/75 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-4">{tr('Vehicle')}</th>
                        <th className="py-3 px-4">{tr('Hub / Branch')}</th>
                        <th className="py-3 px-4 text-right">{tr('Trips')}</th>
                        <th className="py-3 px-4 text-right">{tr('Active / Maint / Idle')}</th>
                        <th className="py-3 px-4 text-right">{tr('Util %')}</th>
                        <th className="py-3 px-4 text-right">{tr('Billed Revenue')}</th>
                        <th className="py-3 px-4 text-right">{tr('Direct Costs')}</th>
                        <th className="py-3 px-4 text-right">{tr('Operating Profit')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {analytics.reports.vehiclePerformance.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-10 px-4 text-center text-slate-500 dark:text-slate-400">
                            {tr('No vehicles match the active filter.')}
                          </td>
                        </tr>
                      ) : (
                        analytics.reports.vehiclePerformance.map((v) => (
                          <tr key={v.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30">
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-slate-900 dark:text-white">{v.modelName}</div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                                {v.plateNumber} · {v.category} · {moneyText(v.dailyRateRwf)}/d
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">{v.branch}</td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                              {v.bookingsCount}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                              {v.activeTripDays}d / {v.maintenanceDays}d / {v.idleDays}d
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                              {v.utilizationPct}%
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                              {moneyText(v.billedRevenueRwf)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400">
                              {moneyText(v.totalDirectCostRwf)}
                            </td>
                            <td
                              className={`py-3.5 px-4 text-right font-mono font-bold tabular-nums ${
                                hideFinancialFigures
                                  ? 'text-slate-900 dark:text-white'
                                  : v.operatingProfitRwf >= 0
                                  ? 'text-slate-900 dark:text-white'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {moneyText(v.operatingProfitRwf)}
                              {!hideFinancialFigures && v.operatingMarginPct !== null && (
                                <span className="block text-[11px] font-normal text-slate-400">
                                  {v.operatingMarginPct}%
                                </span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Branch / Hub Performance */}
              {analytics.reports.branchPerformance.length > 0 && (
                <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl overflow-hidden kf-card">
                  <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-700/75">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {tr('Branch / Location Hub Performance')}
                    </h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-sm min-w-[680px]">
                      <thead>
                        <tr className="bg-slate-50/80 dark:bg-[#151e30] border-b border-slate-200 dark:border-slate-700/75 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">
                          <th className="py-3 px-4">{tr('Hub / Location')}</th>
                          <th className="py-3 px-4 text-right">{tr('Cars')}</th>
                          <th className="py-3 px-4 text-right">{tr('Trips')}</th>
                          <th className="py-3 px-4 text-right">{tr('Utilization')}</th>
                          <th className="py-3 px-4 text-right">{tr('Billed Revenue')}</th>
                          <th className="py-3 px-4 text-right">{tr('Direct Operating Profit')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        {analytics.reports.branchPerformance.map((br) => (
                          <tr key={br.branch} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30">
                            <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">{br.branch}</td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">{br.vehicleCount}</td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">{br.bookingsCount}</td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">{br.utilizationPct}%</td>
                            <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                              {moneyText(br.billedRevenueRwf)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                              {moneyText(br.operatingProfitRwf)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Drivers */}
          {detailTab === 'drivers' && (
            <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl overflow-hidden kf-card">
              <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-700/75 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {tr('Chauffeur Activity & Assigned Trip Revenue')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {tr('Based strictly on recorded bookings in this period and verified driver profiles')}
                  </p>
                </div>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {analytics.reports.driverPerformance.length} {tr('drivers')}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm min-w-[780px]">
                  <thead>
                    <tr className="bg-slate-50/80 dark:bg-[#151e30] border-b border-slate-200 dark:border-slate-700/75 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4">{tr('Driver')}</th>
                      <th className="py-3 px-4">{tr('Status')}</th>
                      <th className="py-3 px-4 text-right">{tr('Rating')}</th>
                      <th className="py-3 px-4 text-right">{tr('Period Trips')}</th>
                      <th className="py-3 px-4 text-right">{tr('Active Days')}</th>
                      <th className="py-3 px-4 text-right">{tr('Lifetime Trips')}</th>
                      <th className="py-3 px-4 text-right">{tr('Billed Revenue')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {analytics.reports.driverPerformance.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 px-4 text-center text-slate-500 dark:text-slate-400">
                          {tr('No drivers recorded yet.')}
                        </td>
                      </tr>
                    ) : (
                      analytics.reports.driverPerformance.map((d) => (
                        <tr key={d.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30">
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-900 dark:text-white">{d.name}</div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                              {d.phone} · {d.language}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-xs font-medium text-slate-700 dark:text-slate-300">
                            {d.status}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                            {d.rating > 0 ? `${d.rating.toFixed(2)} / 5` : '—'}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                            {d.periodBookingsCount}
                            {d.periodCancelledCount > 0 && (
                              <span className="text-xs text-rose-500 ml-1">(-{d.periodCancelledCount})</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {d.activeDays}d
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {d.lifetimeTrips}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                            {moneyText(d.revenueGeneratedRwf)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab 3: Financials (VAT, Payment Channels, Unpaid, Refunds, Expenses, Maintenance) */}
          {detailTab === 'financials' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Rwanda 18% VAT & Payment Channels */}
                <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 kf-card space-y-4">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {tr('Payment Channels & Rwanda VAT Summary')}
                  </h3>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#151e30] border border-slate-200/70 dark:border-slate-700/70">
                      <div className="text-slate-500 dark:text-slate-400">{tr('Revenue Ex-VAT')}</div>
                      <div className="font-mono font-bold text-sm text-slate-900 dark:text-white mt-1 tabular-nums">
                        {moneyText(s.revenueExVatRwf)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#151e30] border border-slate-200/70 dark:border-slate-700/70">
                      <div className="text-slate-500 dark:text-slate-400">{tr('Estimated 18% VAT Included')}</div>
                      <div className="font-mono font-bold text-sm text-slate-900 dark:text-white mt-1 tabular-nums">
                        {moneyText(s.vatIncludedRwf)}
                      </div>
                    </div>
                  </div>

                  {analytics.reports.paymentChannels.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
                      {tr('No settled or partial payments recorded in this period.')}
                    </p>
                  ) : (
                    <div className="space-y-3 pt-1">
                      {analytics.reports.paymentChannels.map((ch) => (
                        <div key={ch.channel} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {ch.channel} ({ch.count})
                            </span>
                            <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                              {moneyText(ch.collectedRwf)} ({ch.sharePct}%)
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full"
                              style={{ width: `${Math.min(100, ch.sharePct)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Expenses by Category & Maintenance Summary */}
                <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 kf-card space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {tr('Operating Expenses & Workshop Breakdown')}
                    </h3>
                    {s.rejectedExpensesCount > 0 && (
                      <span className="text-[11px] text-slate-400">
                        {s.rejectedExpensesCount} {tr('rejected excluded')}
                      </span>
                    )}
                  </div>

                  {analytics.reports.expenseBreakdownByCategory.length === 0 &&
                  analytics.reports.maintenanceByType.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
                      {tr('No expenses or workshop records in this period.')}
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {analytics.reports.expenseBreakdownByCategory.map((e) => (
                        <div key={e.category} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {e.category} ({e.count})
                            </span>
                            <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                              {moneyText(e.totalRwf)} ({e.sharePct}%)
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-amber-500 rounded-full"
                              style={{ width: `${Math.min(100, e.sharePct)}%` }}
                            />
                          </div>
                        </div>
                      ))}

                      {analytics.reports.maintenanceByType.length > 0 && (
                        <div className="pt-3 border-t border-slate-100 dark:border-slate-700/60 space-y-2">
                          <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                            {tr('Garage Maintenance')} ({moneyText(s.maintenanceCostRwf)})
                          </div>
                          {analytics.reports.maintenanceByType.map((m) => (
                            <div key={m.serviceType} className="flex items-center justify-between text-xs">
                              <span className="text-slate-700 dark:text-slate-300">
                                {m.serviceType} ({m.count})
                              </span>
                              <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                                {moneyText(m.costRwf)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Outstanding Balances & Overdue Receivables Table */}
              <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl overflow-hidden kf-card">
                <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-700/75 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {tr('Outstanding Balances & Overdue Receivables')}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {tr('Open balances excluding refunded payments')} · {tr('Unbilled unpaid bookings')}: {moneyText(s.unbilledBookingsRwf)}
                    </p>
                  </div>
                  {onNavigateToTab && !restrictedByOwnerPolicy && (
                    <button
                      type="button"
                      onClick={() => onNavigateToTab('payments')}
                      className="text-xs font-semibold accent-text hover:underline cursor-pointer"
                    >
                      {tr('Open Payments Ledger')} →
                    </button>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-sm min-w-[700px]">
                    <thead>
                      <tr className="bg-slate-50/80 dark:bg-[#151e30] border-b border-slate-200 dark:border-slate-700/75 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-4">{tr('Payment / Booking')}</th>
                        <th className="py-3 px-4">{tr('Customer')}</th>
                        <th className="py-3 px-4">{tr('Date & Status')}</th>
                        <th className="py-3 px-4 text-right">{tr('Expected')}</th>
                        <th className="py-3 px-4 text-right">{tr('Paid')}</th>
                        <th className="py-3 px-4 text-right">{tr('Balance Due')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {analytics.reports.outstandingRecords.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 px-4 text-center text-slate-500 dark:text-slate-400">
                            {tr('No unpaid ledger balances in this period.')}
                          </td>
                        </tr>
                      ) : (
                        analytics.reports.outstandingRecords.map((row) => (
                          <tr key={row.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30">
                            <td className="py-3 px-4 font-mono text-xs text-slate-900 dark:text-white">
                              {row.id} · #{row.bookingId}
                            </td>
                            <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">{row.customerName}</td>
                            <td className="py-3 px-4 text-xs">
                              <span className={row.isOverdue ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-amber-600 dark:text-amber-400 font-semibold'}>
                                {row.isOverdue ? tr('Overdue') : row.status}
                              </span>{' '}
                              · {formatHumanDate(row.date)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">{moneyText(row.expectedRwf)}</td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                              {moneyText(row.paidRwf)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-rose-600 dark:text-rose-400">
                              {moneyText(row.balanceRwf)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Refunds & Reversals */}
              {analytics.reports.refundedRecords.length > 0 && (
                <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl overflow-hidden kf-card">
                  <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-700/75">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {tr('Refunds & Reversals')} ({analytics.reports.refundedRecords.length})
                    </h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-sm min-w-[600px]">
                      <thead>
                        <tr className="bg-slate-50/80 dark:bg-[#151e30] border-b border-slate-200 dark:border-slate-700/75 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">
                          <th className="py-3 px-4">{tr('Receipt')}</th>
                          <th className="py-3 px-4">{tr('Guest')}</th>
                          <th className="py-3 px-4">{tr('Method & Date')}</th>
                          <th className="py-3 px-4 text-right">{tr('Refunded Amount')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        {analytics.reports.refundedRecords.map((r) => (
                          <tr key={r.id}>
                            <td className="py-3 px-4 font-mono text-xs">{r.id} · #{r.booking_id}</td>
                            <td className="py-3 px-4">{r.customer_name}</td>
                            <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400">
                              {r.payment_method} · {formatHumanDate(r.date)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                              -{moneyText(r.amount_rwf)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Tab 4: Customers & Retention */}
          {detailTab === 'customers' && (
            <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 kf-card space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {tr('Customer Segments & Retention Summary')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {tr('New in period')}: {s.newCustomersInPeriod} · {tr('Returning in period')}: {s.returningCustomersInPeriod} ·{' '}
                    {tr('Repeat rate')}: {s.repeatBookingRatePct !== null ? `${s.repeatBookingRatePct}%` : 'N/A'}
                  </p>
                </div>
                {onNavigateToTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateToTab('customers')}
                    className="text-xs font-semibold accent-text hover:underline cursor-pointer"
                  >
                    {tr('View Customer Directory')} →
                  </button>
                )}
              </div>

              {analytics.charts.customerSegments.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">{tr('No customer segment profiles recorded yet.')}</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {analytics.charts.customerSegments.map((seg) => (
                    <div
                      key={seg.segment}
                      className="rounded-xl border border-slate-200/80 dark:border-slate-700/75 bg-slate-50/70 dark:bg-[#151e30] p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between text-sm font-bold text-slate-900 dark:text-white">
                        <span>{seg.segment}</span>
                        <span className="font-mono text-xs text-slate-500">{seg.count} accounts</span>
                      </div>
                      <div className="text-lg font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {moneyText(seg.totalSpentRwf)}
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${Math.min(100, seg.sharePct)}%` }} />
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{seg.sharePct}% of CRM recorded spend</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab 5: Cancellations & Booking Sources */}
          {detailTab === 'operations' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 kf-card space-y-4">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {tr('Booking Acquisition Sources')}
                </h3>
                {analytics.charts.sourceBreakdown.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">{tr('No non-cancelled bookings in this period.')}</p>
                ) : (
                  <div className="space-y-3">
                    {analytics.charts.sourceBreakdown.map((src) => (
                      <div key={src.source} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {src.source} ({src.count})
                          </span>
                          <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                            {moneyText(src.billedRevenueRwf)} ({src.sharePct}%)
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div className="h-full bg-sky-500 rounded-full" style={{ width: `${Math.min(100, src.sharePct)}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 kf-card space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {tr('Cancelled Bookings & Lost Revenue')}
                  </h3>
                  <span className="text-xs font-mono font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                    {moneyText(s.cancelledLostValueRwf)}
                  </span>
                </div>
                {analytics.reports.cancelledBookings.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {tr('Zero cancelled bookings in this period.')}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {analytics.reports.cancelledBookings.map((b) => (
                      <div key={b.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-white truncate">{b.client_name}</div>
                          <div className="text-slate-500 dark:text-slate-400 truncate">
                            #{b.id} · {formatHumanDate(b.start_date)} · {b.destination}
                          </div>
                        </div>
                        <span className="font-mono font-semibold text-rose-600 dark:text-rose-400 shrink-0 tabular-nums">
                          {moneyText(b.total_rwf)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
