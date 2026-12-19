import React, { useMemo } from 'react';
import {
  MonthlyBookingPoint,
  MonthlyCustomerPoint,
  MonthlyProfitabilityPoint,
  MonthlyRevenuePoint,
  MonthlyUtilizationPoint,
  ServiceShareRow,
} from '../utils/reportsAnalytics';
import { GoogleChart, getGoogleChartPalette, useIsDarkMode } from './GoogleChart';

interface ChartCommonProps {
  formatMoney: (rwf: number) => string;
  privacyMasked?: boolean;
}

function EmptyChartBox({ message }: { message: string }) {
  return (
    <div className="h-56 flex items-center justify-center rounded-xl bg-slate-50/60 dark:bg-[#151e30]/50 px-4 text-center">
      <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm">{message}</p>
    </div>
  );
}

// ============================================================================
// 1. Business Revenue Growth — Google AreaChart
// ============================================================================
export const RevenueGrowthChart: React.FC<
  ChartCommonProps & {
    data: MonthlyRevenuePoint[];
    emptyText: string;
  }
> = ({ data, formatMoney, privacyMasked = false, emptyText }) => {
  const isDark = useIsDarkMode();
  const palette = getGoogleChartPalette(isDark);

  const hasValues = data.some(
    (d) => d.recognizedRevenueRwf > 0 || (d.priorRevenueRwf !== null && d.priorRevenueRwf > 0)
  );
  const hasPrior = data.some((d) => d.priorRevenueRwf !== null);

  const chartData = useMemo(() => {
    const header = hasPrior
      ? ['Month', 'This Period (RWF)', { role: 'tooltip', type: 'string' }, 'Previous Period (RWF)']
      : ['Month', 'This Period (RWF)', { role: 'tooltip', type: 'string' }];
    const rows = data.map((d) => {
      const val = privacyMasked ? 0 : Math.round(d.recognizedRevenueRwf);
      const tip = privacyMasked
        ? `${d.label}: Protected`
        : `${d.label} — ${formatMoney(d.recognizedRevenueRwf)}${
            d.priorRevenueRwf !== null ? ` (Prev: ${formatMoney(d.priorRevenueRwf)})` : ''
          }`;
      return hasPrior
        ? [d.label, val, tip, privacyMasked ? 0 : Math.round(d.priorRevenueRwf || 0)]
        : [d.label, val, tip];
    });
    return [header, ...rows];
  }, [data, hasPrior, privacyMasked, formatMoney]);

  const takeaway = useMemo(() => {
    if (privacyMasked) return 'Financial figures are hidden by Privacy Mode.';
    const total = data.reduce((s, d) => s + d.recognizedRevenueRwf, 0);
    const best = [...data].sort((a, b) => b.recognizedRevenueRwf - a.recognizedRevenueRwf)[0];
    if (!best) return '';
    return `Total earned across this view: ${formatMoney(total)}. Your strongest month was ${best.label} (${formatMoney(best.recognizedRevenueRwf)}).`;
  }, [data, formatMoney, privacyMasked]);

  if (data.length === 0 || !hasValues) {
    return <EmptyChartBox message={emptyText} />;
  }

  return (
    <div className="space-y-2.5">
      <GoogleChart
        chartType="AreaChart"
        data={chartData}
        height={240}
        ariaLabel="Business revenue growth Google Chart"
        options={{
          colors: hasPrior ? [palette.emerald, palette.slate] : [palette.emerald],
          areaOpacity: 0.18,
          lineWidth: 3,
          curveType: 'function',
          pointSize: 5,
          series: hasPrior
            ? {
                1: { lineDashStyle: [5, 4], areaOpacity: 0, lineWidth: 2, pointSize: 4 },
              }
            : undefined,
          vAxis: {
            format: 'short',
            minValue: 0,
            textStyle: { color: palette.mutedText, fontSize: 11 },
            gridlines: { color: palette.gridline },
            minorGridlines: { color: 'transparent' },
            baselineColor: palette.baseline,
          },
          chartArea: { left: 54, right: 16, top: 14, bottom: 48, width: '100%', height: '74%' },
        }}
      />
      <p className="text-xs text-slate-600 dark:text-slate-300 bg-emerald-50/70 dark:bg-emerald-500/10 rounded-xl px-3.5 py-2 leading-relaxed">
        {takeaway}
      </p>
    </div>
  );
};

// ============================================================================
// 2. Revenue vs Expenses vs Operating Profit — Google ComboChart
// ============================================================================
export const ProfitabilityComparisonChart: React.FC<
  ChartCommonProps & {
    data: MonthlyProfitabilityPoint[];
    emptyText: string;
  }
> = ({ data, formatMoney, privacyMasked = false, emptyText }) => {
  const isDark = useIsDarkMode();
  const palette = getGoogleChartPalette(isDark);

  const hasValues = data.some(
    (d) => d.revenueRwf > 0 || d.totalCostsRwf > 0 || d.operatingProfitRwf !== 0
  );

  const chartData = useMemo(() => {
    const header = ['Month', 'Money In', 'Expenses & Repairs', 'Profit You Keep'];
    const rows = data.map((d) => [
      d.label,
      privacyMasked ? 0 : Math.round(d.revenueRwf),
      privacyMasked ? 0 : Math.round(d.totalCostsRwf),
      privacyMasked ? 0 : Math.round(d.operatingProfitRwf),
    ]);
    return [header, ...rows];
  }, [data, privacyMasked]);

  const takeaway = useMemo(() => {
    if (privacyMasked) return 'Profit numbers are hidden by Privacy Mode.';
    const rev = data.reduce((s, d) => s + d.revenueRwf, 0);
    const costs = data.reduce((s, d) => s + d.totalCostsRwf, 0);
    const profit = rev - costs;
    if (profit >= 0) {
      const margin = rev > 0 ? Math.round((profit / rev) * 100) : 0;
      return `Good news: you brought in ${formatMoney(rev)}, spent ${formatMoney(costs)}, and kept ${formatMoney(profit)} (${margin}% profit).`;
    }
    return `Heads up: expenses & repairs (${formatMoney(costs)}) were ${formatMoney(Math.abs(profit))} higher than money collected (${formatMoney(rev)}) in this period.`;
  }, [data, formatMoney, privacyMasked]);

  if (data.length === 0 || !hasValues) {
    return <EmptyChartBox message={emptyText} />;
  }

  return (
    <div className="space-y-2.5">
      <GoogleChart
        chartType="ComboChart"
        data={chartData}
        height={240}
        ariaLabel="Revenue versus expenses and profit Google Chart"
        options={{
          seriesType: 'bars',
          bar: { groupWidth: '62%' },
          series: {
            0: { color: palette.emerald },
            1: { color: palette.amber },
            2: { type: 'line', color: palette.blue, lineWidth: 3, pointSize: 6, curveType: 'function' },
          },
          vAxis: {
            format: 'short',
            textStyle: { color: palette.mutedText, fontSize: 11 },
            gridlines: { color: palette.gridline },
            minorGridlines: { color: 'transparent' },
            baselineColor: palette.baseline,
          },
          chartArea: { left: 54, right: 16, top: 14, bottom: 48, width: '100%', height: '74%' },
        }}
      />
      <p className="text-xs text-slate-600 dark:text-slate-300 bg-sky-50/70 dark:bg-sky-500/10 rounded-xl px-3.5 py-2 leading-relaxed">
        {takeaway}
      </p>
    </div>
  );
};

// ============================================================================
// 3. Fleet Utilization Trend (%) — Google AreaChart
// ============================================================================
export const UtilizationTrendChart: React.FC<{
  data: MonthlyUtilizationPoint[];
  emptyText: string;
}> = ({ data, emptyText }) => {
  const isDark = useIsDarkMode();
  const palette = getGoogleChartPalette(isDark);

  const chartData = useMemo(() => {
    const header = ['Month', 'Cars Busy (%)', { role: 'tooltip', type: 'string' }];
    const rows = data.map((d) => [
      d.label,
      d.utilizationPct,
      `${d.label}: ${d.utilizationPct}% busy (${d.activeTripDays}d on trips, ${d.maintenanceDays}d in garage, ${d.idleDays}d open)`,
    ]);
    return [header, ...rows];
  }, [data]);

  const takeaway = useMemo(() => {
    if (data.length === 0) return '';
    const avg = Math.round(data.reduce((s, d) => s + d.utilizationPct, 0) / data.length);
    const totalIdle = data.reduce((s, d) => s + d.idleDays, 0);
    if (avg >= 60) {
      return `Strong demand: on average ${avg}% of your fleet stayed on the road earning money.`;
    }
    return `Room to grow: cars stayed busy ${avg}% of the time, with ${totalIdle} open car-days available for new bookings.`;
  }, [data]);

  if (data.length === 0) {
    return <EmptyChartBox message={emptyText} />;
  }

  return (
    <div className="space-y-2.5">
      <GoogleChart
        chartType="AreaChart"
        data={chartData}
        height={224}
        ariaLabel="Fleet utilization percentage Google Chart"
        options={{
          colors: [palette.sky],
          areaOpacity: 0.2,
          lineWidth: 3,
          curveType: 'function',
          pointSize: 5,
          legend: { position: 'none' },
          vAxis: {
            minValue: 0,
            maxValue: 100,
            format: "#'%'",
            textStyle: { color: palette.mutedText, fontSize: 11 },
            gridlines: { color: palette.gridline },
            minorGridlines: { color: 'transparent' },
            baselineColor: palette.baseline,
          },
          chartArea: { left: 48, right: 16, top: 14, bottom: 36, width: '100%', height: '78%' },
        }}
      />
      <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#151e30] rounded-xl px-3.5 py-2 leading-relaxed">
        {takeaway}
      </p>
    </div>
  );
};

// ============================================================================
// 4. Booking Growth (Stacked Google ColumnChart)
// ============================================================================
export const BookingGrowthChart: React.FC<
  ChartCommonProps & {
    data: MonthlyBookingPoint[];
    emptyText: string;
  }
> = ({ data, formatMoney, privacyMasked = false, emptyText }) => {
  const isDark = useIsDarkMode();
  const palette = getGoogleChartPalette(isDark);
  const hasValues = data.some((d) => d.total > 0);

  const chartData = useMemo(() => {
    const header = ['Month', 'Completed', 'Confirmed / Active', 'Cancelled'];
    const rows = data.map((d) => [d.label, d.completed, d.active, d.cancelled]);
    return [header, ...rows];
  }, [data]);

  const takeaway = useMemo(() => {
    const total = data.reduce((s, d) => s + d.total, 0);
    const done = data.reduce((s, d) => s + d.completed, 0);
    const canc = data.reduce((s, d) => s + d.cancelled, 0);
    const best = [...data].sort((a, b) => b.total - a.total)[0];
    if (!best) return '';
    const avgTxt = privacyMasked ? '' : ` Average trip value: ${formatMoney(best.avgBookingValueRwf)}.`;
    return `${done} completed, ${canc} cancelled out of ${total} bookings.${avgTxt}`;
  }, [data, formatMoney, privacyMasked]);

  if (data.length === 0 || !hasValues) {
    return <EmptyChartBox message={emptyText} />;
  }

  return (
    <div className="space-y-2.5">
      <GoogleChart
        chartType="ColumnChart"
        data={chartData}
        height={232}
        ariaLabel="Booking growth and outcomes Google Chart"
        options={{
          isStacked: true,
          bar: { groupWidth: '58%' },
          colors: [palette.emerald, palette.sky, palette.rose],
          vAxis: {
            minValue: 0,
            textStyle: { color: palette.mutedText, fontSize: 11 },
            gridlines: { color: palette.gridline },
            minorGridlines: { color: 'transparent' },
            baselineColor: palette.baseline,
          },
          chartArea: { left: 42, right: 16, top: 14, bottom: 48, width: '100%', height: '74%' },
        }}
      />
      <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#151e30] rounded-xl px-3.5 py-2 leading-relaxed">
        {takeaway}
      </p>
    </div>
  );
};

// ============================================================================
// 5. Revenue by Service Type — Google Donut PieChart
// ============================================================================
const SERVICE_COLORS = ['#10b981', '#0ea5e9', '#8b5cf6', '#f59e0b', '#64748b'];

export const ServiceRevenueChart: React.FC<
  ChartCommonProps & {
    rows: ServiceShareRow[];
    emptyText: string;
  }
> = ({ rows, formatMoney, privacyMasked = false, emptyText }) => {
  const isDark = useIsDarkMode();
  const palette = getGoogleChartPalette(isDark);
  const nonZero = rows.filter((r) => r.billedRevenueRwf > 0 || r.bookingsCount > 0);
  const totalRev = nonZero.reduce((s, r) => s + r.billedRevenueRwf, 0);

  const chartData = useMemo(() => {
    const header = ['Service', 'Revenue'];
    const body = nonZero.map((r) => [r.service, privacyMasked ? Math.max(1, r.bookingsCount) : Math.round(r.billedRevenueRwf)]);
    return [header, ...body];
  }, [nonZero, privacyMasked]);

  const topRow = [...nonZero].sort((a, b) => b.billedRevenueRwf - a.billedRevenueRwf)[0];

  if (nonZero.length === 0 || totalRev === 0) {
    return <EmptyChartBox message={emptyText} />;
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-4 items-center">
        <GoogleChart
          chartType="PieChart"
          data={chartData}
          height={200}
          ariaLabel="Revenue by service type Google Donut Chart"
          options={{
            pieHole: 0.56,
            colors: SERVICE_COLORS,
            legend: { position: 'none' },
            pieSliceText: 'percentage',
            pieSliceTextStyle: { color: '#ffffff', fontSize: 10, bold: true },
            pieSliceBorderColor: isDark ? '#1a2438' : '#ffffff',
            chartArea: { left: 8, right: 8, top: 8, bottom: 8, width: '100%', height: '92%' },
            tooltip: {
              text: privacyMasked ? 'percentage' : 'both',
              textStyle: { color: palette.tooltipText === '#f8fafc' ? '#0f172a' : palette.tooltipText, fontSize: 12 },
            },
          }}
        />

        <div className="space-y-2.5 min-w-0">
          {rows.map((row, idx) => (
            <div key={row.service} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200 truncate">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: SERVICE_COLORS[idx % SERVICE_COLORS.length] }}
                  />
                  <span className="truncate">{row.service}</span>
                  <span className="text-slate-400 font-normal">({row.bookingsCount})</span>
                </span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums shrink-0">
                  {privacyMasked ? '••••' : formatMoney(row.billedRevenueRwf)}{' '}
                  <span className="text-slate-400 font-normal">({row.sharePct}%)</span>
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.min(100, row.sharePct)}%`,
                    backgroundColor: SERVICE_COLORS[idx % SERVICE_COLORS.length],
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {topRow && (
        <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#151e30] rounded-xl px-3.5 py-2 leading-relaxed">
          Top earner: <strong className="text-slate-900 dark:text-white">{topRow.service}</strong> brought in{' '}
          {privacyMasked ? `${topRow.sharePct}% of bookings.` : `${topRow.sharePct}% (${formatMoney(topRow.billedRevenueRwf)}) of billed money.`}
        </p>
      )}
    </div>
  );
};

// ============================================================================
// 6. Customer Growth & Retention — Grouped Google ColumnChart
// ============================================================================
export const CustomerGrowthChart: React.FC<{
  data: MonthlyCustomerPoint[];
  emptyText: string;
}> = ({ data, emptyText }) => {
  const isDark = useIsDarkMode();
  const palette = getGoogleChartPalette(isDark);
  const hasValues = data.some((d) => d.totalActive > 0);

  const chartData = useMemo(() => {
    const header = ['Month', 'New Guests', 'Returning Guests'];
    const rows = data.map((d) => [d.label, d.newCustomers, d.returningCustomers]);
    return [header, ...rows];
  }, [data]);

  const takeaway = useMemo(() => {
    const totalNew = data.reduce((s, d) => s + d.newCustomers, 0);
    const totalRet = data.reduce((s, d) => s + d.returningCustomers, 0);
    const total = totalNew + totalRet;
    if (total === 0) return '';
    const pct = Math.round((totalRet / total) * 100);
    if (totalRet > 0) {
      return `Good news: ${totalRet} returning guests booked again (${pct}% repeat activity), alongside ${totalNew} brand-new clients.`;
    }
    return `You welcomed ${totalNew} new guests in this period. Send follow-up WhatsApp offers to turn them into repeat clients.`;
  }, [data]);

  if (data.length === 0 || !hasValues) {
    return <EmptyChartBox message={emptyText} />;
  }

  return (
    <div className="space-y-2.5">
      <GoogleChart
        chartType="ColumnChart"
        data={chartData}
        height={232}
        ariaLabel="Customer growth and retention Google Chart"
        options={{
          bar: { groupWidth: '62%' },
          colors: [palette.sky, palette.emerald],
          vAxis: {
            minValue: 0,
            textStyle: { color: palette.mutedText, fontSize: 11 },
            gridlines: { color: palette.gridline },
            minorGridlines: { color: 'transparent' },
            baselineColor: palette.baseline,
          },
          chartArea: { left: 42, right: 16, top: 14, bottom: 48, width: '100%', height: '74%' },
        }}
      />
      <p className="text-xs text-slate-600 dark:text-slate-300 bg-emerald-50/70 dark:bg-emerald-500/10 rounded-xl px-3.5 py-2 leading-relaxed">
        {takeaway}
      </p>
    </div>
  );
};
