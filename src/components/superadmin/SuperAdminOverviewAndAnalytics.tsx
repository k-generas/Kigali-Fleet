import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Car,
  ClipboardList,
  DollarSign,
  LifeBuoy,
  MapPin,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Booking,
  Company,
  CompanySubscription,
  PlatformAuditLog,
  PlatformPlan,
  SaasPaymentRecord,
  SecurityIncident,
  SuperAdminModuleId,
  SupportTicket,
  User,
  Vehicle,
} from '../../types';
import { ColorTheme } from '../../theme';
import { getStatusStyles } from './SuperAdminShared';
import { useI18n } from '../../utils/i18n';
import { formatHumanDateTime } from '../../utils/dates';
import { GoogleChart, getGoogleChartPalette, useIsDarkMode } from '../GoogleChart';

interface SuperAdminOverviewAndAnalyticsProps {
  mode: 'overview' | 'analytics';
  companies: Company[];
  users: User[];
  vehicles: Vehicle[];
  bookings: Booking[];
  subscriptions: CompanySubscription[];
  saasPayments: SaasPaymentRecord[];
  plans: PlatformPlan[];
  supportTickets: SupportTicket[];
  securityIncidents: SecurityIncident[];
  auditLogs: PlatformAuditLog[];
  currentTheme: ColorTheme;
  onNavigateModule: (mod: SuperAdminModuleId) => void;
}

export const SuperAdminOverviewAndAnalytics: React.FC<SuperAdminOverviewAndAnalyticsProps> = ({
  mode,
  companies,
  users,
  vehicles,
  bookings,
  subscriptions,
  saasPayments,
  plans,
  supportTickets,
  securityIncidents,
  auditLogs,
  currentTheme,
  onNavigateModule,
}) => {
  const { currency, formatMoney, tr } = useI18n();
  const isDark = useIsDarkMode();
  const palette = getGoogleChartPalette(isDark);
  const metrics = useMemo(() => {
    const activeCompanies = companies.filter((c) => c.status === 'Active').length;
    const pendingCompanies = companies.filter(
      (c) => c.status === 'Pending' || c.status === 'Pending Verification'
    );
    const trialCompanies = companies.filter((c) => c.status === 'Trial').length;
    const graceCompanies = companies.filter((c) => c.status === 'Grace Period').length;
    const suspendedCompanies = companies.filter(
      (c) => c.status === 'Suspended' || c.status === 'Restricted'
    ).length;

    const totalFleetCount = Math.max(
      vehicles.length,
      companies.reduce((sum, c) => sum + (c.vehicle_count || 0), 0)
    );

    const openTickets = supportTickets.filter(
      (t) => t.status !== 'Resolved' && t.status !== 'Closed'
    );
    const escalatedTickets = openTickets.filter((t) => t.status === 'Escalated' || t.escalated);

    const verifiedCollectedRwf = saasPayments
      .filter((p) => p.status === 'Successful' || p.status === 'Partially Refunded')
      .reduce((sum, p) => sum + (p.amount_rwf - (p.refunded_amount_rwf || 0)), 0);

    const failedPayments = saasPayments.filter((p) => p.status === 'Failed');
    const pendingPayments = saasPayments.filter((p) => p.status === 'Pending');
    const pastDueSubs = subscriptions.filter((s) => s.status === 'Past Due' || s.status === 'Suspended');
    const openIncidents = securityIncidents.filter((i) => i.status !== 'Resolved');

    const theoreticalMrrRwf = subscriptions
      .filter((s) => s.status === 'Active')
      .reduce((sum, s) => sum + s.monthly_fee_rwf, 0);

    const planDist = plans
      .filter((p) => p.is_active)
      .map((plan) => {
        const count = subscriptions.filter(
          (s) => s.plan_id === plan.id || s.plan_name.toLowerCase() === plan.name.toLowerCase()
        ).length;
        return { name: plan.name, count, tierKey: plan.tier_key };
      });

    const monthlyMap: Record<string, { collected: number; failed: number }> = {};
    saasPayments.forEach((p) => {
      const month = (p.created_at || p.paid_at || '2026-11').slice(0, 7);
      if (!monthlyMap[month]) monthlyMap[month] = { collected: 0, failed: 0 };
      if (p.status === 'Successful' || p.status === 'Partially Refunded') {
        monthlyMap[month].collected += p.amount_rwf - (p.refunded_amount_rwf || 0);
      } else if (p.status === 'Failed') {
        monthlyMap[month].failed += p.amount_rwf;
      }
    });
    const monthlySeries = Object.entries(monthlyMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, vals]) => ({ month, ...vals }));

    const cityCounts: Record<string, number> = {};
    companies.forEach((c) => {
      const city = c.city || 'Kigali';
      cityCounts[city] = (cityCounts[city] || 0) + 1;
    });
    const citySeries = Object.entries(cityCounts).sort(([, a], [, b]) => b - a);

    const paidCompanies = subscriptions.filter((s) => s.status === 'Active').length;
    const conversionDenominator = Math.max(1, paidCompanies + trialCompanies);
    const trialToPaidPct = Math.round((paidCompanies / conversionDenominator) * 100);
    const churnedCount = subscriptions.filter(
      (s) => s.status === 'Cancelled' || s.status === 'Expired' || s.status === 'Suspended'
    ).length;
    const churnPct = companies.length ? Math.round((churnedCount / companies.length) * 100) : 0;

    return {
      activeCompanies,
      pendingCompanies,
      trialCompanies,
      graceCompanies,
      suspendedCompanies,
      totalFleetCount,
      openTickets,
      escalatedTickets,
      verifiedCollectedRwf,
      failedPayments,
      pendingPayments,
      pastDueSubs,
      openIncidents,
      theoreticalMrrRwf,
      planDist,
      monthlySeries,
      citySeries,
      trialToPaidPct,
      churnPct,
    };
  }, [companies, vehicles, supportTickets, saasPayments, subscriptions, securityIncidents, plans]);

  const maxMonthlyVal = Math.max(
    1,
    ...metrics.monthlySeries.map((m) => Math.max(m.collected, m.failed))
  );

  if (mode === 'analytics') {
    const activeUsersCount = users.filter((u) => (u.status || 'Active') === 'Active').length;
    const completedBookings = bookings.filter((b) => b.status === 'Completed').length;

    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white dark:bg-[#1a2438] border border-[#E9EDEF] dark:border-slate-700/75 rounded-2xl kf-card p-5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{tr('Trials turned paid')}</div>
            <div className="kf-kpi-number text-[30px] sm:text-[36px] text-[#059669] dark:text-emerald-400 mt-2">
              {metrics.trialToPaidPct}%
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {metrics.activeCompanies} {tr('paid')} · {metrics.trialCompanies} {tr('free trial')}
            </div>
          </div>

          <div className="bg-white dark:bg-[#1a2438] border border-[#E9EDEF] dark:border-slate-700/75 rounded-2xl kf-card p-5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{tr('Companies that left')}</div>
            <div className="kf-kpi-number text-[30px] sm:text-[36px] text-[#111B21] dark:text-white mt-2">
              {metrics.churnPct}%
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {metrics.suspendedCompanies} {tr('paused or stopped')}
            </div>
          </div>

          <div className="bg-white dark:bg-[#1a2438] border border-[#E9EDEF] dark:border-slate-700/75 rounded-2xl kf-card p-5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{tr('Active users')}</div>
            <div className="kf-kpi-number text-[30px] sm:text-[36px] text-[#111B21] dark:text-white mt-2">
              {activeUsersCount}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {tr('Across')} {companies.length} {tr('companies')}
            </div>
          </div>

          <div className="bg-white dark:bg-[#1a2438] border border-[#E9EDEF] dark:border-slate-700/75 rounded-2xl kf-card p-5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{tr('Finished trips')}</div>
            <div className="kf-kpi-number text-[30px] sm:text-[36px] text-[#111B21] dark:text-white mt-2">
              {bookings.length ? Math.round((completedBookings / bookings.length) * 100) : 0}%
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {bookings.length} {tr('total trips recorded')}
            </div>
          </div>
        </div>

        {/* How Companies Start & Cities — Real Google Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white dark:bg-[#1a2438] rounded-2xl p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.28)] space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {tr('How companies start & pay')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {tr('From signup to paying every month')}
                </p>
              </div>
              <TrendingUp className="w-4 h-4 text-emerald-500" />
            </div>

            <GoogleChart
              chartType="BarChart"
              height={230}
              ariaLabel="Company growth funnel Google Chart"
              data={[
                ['Stage', 'Companies', { role: 'style' }],
                ['All joined', companies.length, palette.blue],
                ['Active & trial', metrics.activeCompanies + metrics.trialCompanies, palette.emerald],
                ['Paying monthly', metrics.activeCompanies, '#059669'],
                [
                  'Waiting / paused',
                  metrics.pendingCompanies.length + metrics.graceCompanies + metrics.suspendedCompanies,
                  palette.rose,
                ],
              ]}
              options={{
                legend: { position: 'none' },
                bar: { groupWidth: '56%' },
                hAxis: {
                  minValue: 0,
                  textStyle: { color: palette.mutedText, fontSize: 11 },
                  gridlines: { color: palette.gridline },
                  minorGridlines: { color: 'transparent' },
                  baselineColor: palette.baseline,
                },
                vAxis: {
                  textStyle: { color: palette.text, fontSize: 12 },
                  gridlines: { color: 'transparent' },
                },
                chartArea: { left: 108, right: 20, top: 12, bottom: 28, width: '100%', height: '80%' },
              }}
            />

            <p className="text-xs text-slate-600 dark:text-slate-300 bg-emerald-50/70 dark:bg-emerald-500/10 rounded-xl px-3.5 py-2 leading-relaxed">
              {metrics.trialToPaidPct}% of active + trial companies are already paying monthly ({metrics.activeCompanies} paying, {metrics.trialCompanies} on free trial).
            </p>
          </div>

          <div className="bg-white dark:bg-[#1a2438] rounded-2xl p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.28)] space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {tr('Companies by city in Rwanda')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {tr('Where your rental operators are located')}
                </p>
              </div>
              <MapPin className="w-4 h-4 text-sky-500" />
            </div>

            <GoogleChart
              chartType="PieChart"
              height={210}
              ariaLabel="Companies by city Google Donut Chart"
              data={[
                ['City', 'Companies'],
                ...(metrics.citySeries.length > 0 ? metrics.citySeries : [['No companies yet', 1]]),
              ]}
              options={{
                pieHole: 0.56,
                colors: [palette.emerald, palette.sky, palette.violet, palette.amber, palette.rose],
                pieSliceBorderColor: isDark ? '#1a2438' : '#ffffff',
                legend: {
                  position: 'right',
                  textStyle: { color: palette.text, fontSize: 12 },
                },
                chartArea: { left: 8, right: 8, top: 8, bottom: 8, width: '100%', height: '90%' },
              }}
            />

            <div className="grid grid-cols-3 gap-2.5 text-center text-sm">
              <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-[#151e30]">
                <div className="text-xs text-slate-500 dark:text-slate-400">Driver Dispatch</div>
                <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                  {bookings.length
                    ? Math.round(
                        (bookings.filter((b) => b.driver_id && b.driver_id !== 'unassigned').length /
                          bookings.length) *
                          100
                      )
                    : 0}
                  % assigned
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-[#151e30]">
                <div className="text-xs text-slate-500 dark:text-slate-400">MoMo Share</div>
                <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                  {bookings.length
                    ? Math.round(
                        (bookings.filter(
                          (b) =>
                            b.payment_method === 'MTN Mobile Money' ||
                            b.payment_method === 'Airtel Money'
                        ).length /
                          bookings.length) *
                          100
                      )
                    : 0}
                  % MoMo
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-[#151e30]">
                <div className="text-xs text-slate-500 dark:text-slate-400">Tax receipts</div>
                <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                  {saasPayments.length
                    ? Math.round(
                        (saasPayments.filter((p) => Boolean(p.ebm_invoice_ref)).length /
                          saasPayments.length) *
                          100
                      )
                    : 0}
                  % issued
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // OVERVIEW DASHBOARD (Module 1)
  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <button
          onClick={() => onNavigateModule('companies')}
          className="text-left bg-white dark:bg-[#1a2438] border border-[#E9EDEF] dark:border-slate-700/75 rounded-2xl kf-card p-4 hover:border-emerald-300 dark:hover:border-emerald-500/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{tr('Companies')}</span>
            <Building2 className="w-4 h-4 text-sky-500" />
          </div>
          <div className="kf-kpi-number text-[28px] sm:text-[32px] text-[#111B21] dark:text-white mt-2">
            {companies.length}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {metrics.activeCompanies} {tr('active')} · {metrics.pendingCompanies.length} {tr('waiting')}
          </div>
        </button>

        <button
          onClick={() => onNavigateModule('users')}
          className="text-left bg-white dark:bg-[#1a2438] border border-[#E9EDEF] dark:border-slate-700/75 rounded-2xl kf-card p-4 hover:border-emerald-300 dark:hover:border-emerald-500/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{tr('All people')}</span>
            <Users className="w-4 h-4 text-sky-500" />
          </div>
          <div className="kf-kpi-number text-[28px] sm:text-[32px] text-[#111B21] dark:text-white mt-2">
            {users.length}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {tr('Owners, staff & drivers')}
          </div>
        </button>

        <button
          onClick={() => onNavigateModule('fleet')}
          className="text-left bg-white dark:bg-[#1a2438] border border-[#E9EDEF] dark:border-slate-700/75 rounded-2xl kf-card p-4 hover:border-emerald-300 dark:hover:border-emerald-500/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{tr('All cars')}</span>
            <Car className="w-4 h-4 text-amber-500" />
          </div>
          <div className="kf-kpi-number text-[28px] sm:text-[32px] text-[#111B21] dark:text-white mt-2">
            {metrics.totalFleetCount}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {tr('In')} {companies.length} {tr('companies')}
          </div>
        </button>

        <button
          onClick={() => onNavigateModule('bookings')}
          className="text-left bg-white dark:bg-[#1a2438] border border-[#E9EDEF] dark:border-slate-700/75 rounded-2xl kf-card p-4 hover:border-emerald-300 dark:hover:border-emerald-500/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{tr('Bookings')}</span>
            <ClipboardList className="w-4 h-4 text-violet-500" />
          </div>
          <div className="kf-kpi-number text-[28px] sm:text-[32px] text-[#111B21] dark:text-white mt-2">
            {bookings.length}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {tr('All trips across site')}
          </div>
        </button>

        <button
          onClick={() => onNavigateModule('revenue')}
          className="text-left bg-white dark:bg-[#1a2438] border border-[#E9EDEF] dark:border-slate-700/75 rounded-2xl kf-card p-4 hover:border-emerald-300 dark:hover:border-emerald-500/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{tr('Money paid')}</span>
            <DollarSign className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="kf-kpi-number text-[24px] sm:text-[28px] text-[#059669] dark:text-emerald-400 mt-2 truncate">
            {formatMoney(metrics.verifiedCollectedRwf)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums truncate">
            {tr('Monthly')}: {formatMoney(metrics.theoreticalMrrRwf)}
          </div>
        </button>

        <button
          onClick={() => onNavigateModule('support')}
          className="text-left bg-white dark:bg-[#1a2438] border border-[#E9EDEF] dark:border-slate-700/75 rounded-2xl kf-card p-4 hover:border-rose-300 dark:hover:border-rose-500/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{tr('Help requests')}</span>
            <LifeBuoy className="w-4 h-4 text-rose-500" />
          </div>
          <div className="kf-kpi-number text-[28px] sm:text-[32px] text-[#111B21] dark:text-white mt-2">
            {metrics.openTickets.length}
          </div>
          <div className="text-xs text-rose-600 dark:text-rose-400 mt-1 font-medium">
            {metrics.escalatedTickets.length} {tr('urgent')} · {metrics.openIncidents.length} {tr('alerts')}
          </div>
        </button>
      </div>

      {/* Main Split: Money Chart vs Needs Attention Now */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left 2 Columns: Money Collected vs Failed — Real Google Chart */}
        <div className="lg:col-span-2 bg-white dark:bg-[#1a2438] rounded-2xl p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.28)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {tr('Money collected vs. failed payments')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {tr('Real confirmed payments from rental companies')} ({currency})
              </p>
            </div>
            <button
              onClick={() => onNavigateModule('saas_payments')}
              className="text-sm font-semibold accent-text flex items-center gap-1 hover:underline whitespace-nowrap cursor-pointer"
            >
              <span>{tr('See all payments')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {metrics.monthlySeries.length > 0 ? (
            <GoogleChart
              chartType="ColumnChart"
              height={236}
              ariaLabel="Platform collected versus failed payments Google Chart"
              data={[
                ['Month', 'Paid (Net)', 'Failed'],
                ...metrics.monthlySeries.map((r) => [r.month, Math.round(r.collected), Math.round(r.failed)]),
              ]}
              options={{
                colors: [palette.emerald, palette.rose],
                bar: { groupWidth: '58%' },
                vAxis: {
                  format: 'short',
                  minValue: 0,
                  textStyle: { color: palette.mutedText, fontSize: 11 },
                  gridlines: { color: palette.gridline },
                  minorGridlines: { color: 'transparent' },
                  baselineColor: palette.baseline,
                },
                chartArea: { left: 54, right: 16, top: 12, bottom: 44, width: '100%', height: '74%' },
              }}
            />
          ) : (
            <div className="h-44 flex items-center justify-center rounded-xl bg-slate-50/60 dark:bg-[#151e30] text-sm text-slate-500">
              {tr('No confirmed payments recorded yet.')}
            </div>
          )}

          <p className="text-xs text-slate-600 dark:text-slate-300 bg-emerald-50/70 dark:bg-emerald-500/10 rounded-xl px-3.5 py-2 leading-relaxed">
            In plain words: your platform has actually collected{' '}
            <strong className="font-mono text-emerald-700 dark:text-emerald-400">
              {formatMoney(metrics.verifiedCollectedRwf)}
            </strong>{' '}
            with an expected monthly income of{' '}
            <strong className="font-mono text-slate-900 dark:text-white">
              {formatMoney(metrics.theoreticalMrrRwf)}
            </strong>{' '}
            from {metrics.activeCompanies} paying companies.
            {metrics.failedPayments.length > 0
              ? ` Follow up on ${metrics.failedPayments.length} failed payment(s) to recover cash.`
              : ' Zero failed payments to chase right now.'}
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 items-center">
            <GoogleChart
              chartType="PieChart"
              height={170}
              ariaLabel="Companies by subscription plan Google Donut Chart"
              data={[
                ['Plan', 'Companies'],
                ...metrics.planDist.filter((p) => p.count > 0).map((p) => [p.name, p.count]),
              ]}
              options={{
                pieHole: 0.58,
                colors: [palette.emerald, palette.sky, palette.violet, palette.amber],
                pieSliceBorderColor: isDark ? '#1a2438' : '#ffffff',
                legend: { position: 'right', textStyle: { color: palette.text, fontSize: 12 } },
                chartArea: { left: 4, right: 4, top: 8, bottom: 8, width: '100%', height: '90%' },
              }}
            />

            <div className="grid grid-cols-2 gap-2.5">
              {metrics.planDist.map((item) => (
                <div
                  key={item.name}
                  className="p-3 rounded-xl bg-slate-50/90 dark:bg-[#151e30]"
                >
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">{item.name}</div>
                  <div className="kf-kpi-number text-lg text-slate-900 dark:text-slate-100 mt-0.5">
                    {item.count} <span className="text-xs font-normal font-sans text-slate-500 dark:text-slate-400">companies</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Needs Attention Now */}
        <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl kf-card p-5 space-y-3.5">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700/75 pb-3">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Needs attention now</h3>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>

          <div className="space-y-2 text-sm">
            <button
              onClick={() => onNavigateModule('companies')}
              className="w-full p-3 rounded-xl bg-slate-50/90 dark:bg-[#151e30] hover:bg-slate-100/80 dark:hover:bg-slate-800/70 flex items-center justify-between gap-3 transition-colors cursor-pointer"
            >
              <div className="text-left">
                <div className="font-semibold text-slate-900 dark:text-slate-100">Companies waiting</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  New companies waiting for approval
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-md font-mono font-semibold text-xs bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 tabular-nums">
                {metrics.pendingCompanies.length}
              </span>
            </button>

            <button
              onClick={() => onNavigateModule('saas_payments')}
              className="w-full p-3 rounded-xl bg-slate-50/90 dark:bg-[#151e30] hover:bg-slate-100/80 dark:hover:bg-slate-800/70 flex items-center justify-between gap-3 transition-colors cursor-pointer"
            >
              <div className="text-left">
                <div className="font-semibold text-slate-900 dark:text-slate-100">Failed & waiting payments</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  MoMo or bank payments to check
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-md font-mono font-semibold text-xs bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 tabular-nums">
                {metrics.failedPayments.length + metrics.pendingPayments.length}
              </span>
            </button>

            <button
              onClick={() => onNavigateModule('subscriptions')}
              className="w-full p-3 rounded-xl bg-slate-50/90 dark:bg-[#151e30] hover:bg-slate-100/80 dark:hover:bg-slate-800/70 flex items-center justify-between gap-3 transition-colors cursor-pointer"
            >
              <div className="text-left">
                <div className="font-semibold text-slate-900 dark:text-slate-100">Late & paused companies</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Plans that need more time or renewal
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-md font-mono font-semibold text-xs bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 tabular-nums">
                {metrics.pastDueSubs.length}
              </span>
            </button>

            <button
              onClick={() => onNavigateModule('security')}
              className="w-full p-3 rounded-xl bg-slate-50/90 dark:bg-[#151e30] hover:bg-slate-100/80 dark:hover:bg-slate-800/70 flex items-center justify-between gap-3 transition-colors cursor-pointer"
            >
              <div className="text-left">
                <div className="font-semibold text-slate-900 dark:text-slate-100">Safety alerts</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Wrong logins & blocked tries
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-md font-mono font-semibold text-xs bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 tabular-nums">
                {metrics.openIncidents.length}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Recent Changes */}
      <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl kf-card p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700/75 pb-3">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Recent changes</h3>
          <button
            onClick={() => onNavigateModule('audit')}
            className="text-sm font-semibold accent-text flex items-center gap-1 hover:underline cursor-pointer"
          >
            <span>See all changes ({auditLogs.length})</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-700/50">
          {auditLogs.slice(0, 5).map((log) => (
            <div key={log.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{log.action}</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-600 dark:text-slate-300 truncate">
                    {log.affected_entity_label}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  By {log.actor_name} ({log.actor_email}) — {log.reason}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className={`px-2 py-0.5 rounded-md border text-xs font-mono ${getStatusStyles('Published')}`}>
                  {log.correlation_id}
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {formatHumanDateTime(log.timestamp)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
