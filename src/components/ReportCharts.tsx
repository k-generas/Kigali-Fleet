import React, { useState } from 'react';
import {
  MonthlyBookingPoint,
  MonthlyCustomerPoint,
  MonthlyProfitabilityPoint,
  MonthlyRevenuePoint,
  MonthlyUtilizationPoint,
  ServiceShareRow,
} from '../utils/reportsAnalytics';

interface ChartCommonProps {
  formatMoney: (rwf: number) => string;
  privacyMasked?: boolean;
}

function formatCompactAxis(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)}k`;
  return `${val}`;
}

function EmptyChartBox({ message }: { message: string }) {
  return (
    <div className="h-56 flex items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-[#151e30]/50 px-4 text-center">
      <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm">{message}</p>
    </div>
  );
}

// ============================================================================
// 1. Business Revenue Growth (Line + Area + Optional Prior Period Dashed Line)
// ============================================================================
export const RevenueGrowthChart: React.FC<
  ChartCommonProps & {
    data: MonthlyRevenuePoint[];
    emptyText: string;
  }
> = ({ data, formatMoney, privacyMasked = false, emptyText }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const hasValues = data.some(
    (d) => d.recognizedRevenueRwf > 0 || (d.priorRevenueRwf !== null && d.priorRevenueRwf > 0)
  );
  if (data.length === 0 || !hasValues) {
    return <EmptyChartBox message={emptyText} />;
  }

  const W = 620;
  const H = 220;
  const padL = 52;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(d.recognizedRevenueRwf, d.priorRevenueRwf || 0))
  );
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  const getX = (idx: number) =>
    data.length === 1 ? padL + innerW / 2 : padL + (idx / (data.length - 1)) * innerW;
  const getY = (val: number) => padT + innerH - (val / maxVal) * innerH;

  const currentPts = data.map((d, i) => ({ x: getX(i), y: getY(d.recognizedRevenueRwf) }));
  const linePath = currentPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaPath =
    data.length > 1
      ? `${linePath} L ${currentPts[currentPts.length - 1].x} ${padT + innerH} L ${currentPts[0].x} ${padT + innerH} Z`
      : '';

  const hasPrior = data.some((d) => d.priorRevenueRwf !== null);
  const priorPts = hasPrior
    ? data
        .map((d, i) => (d.priorRevenueRwf !== null ? { x: getX(i), y: getY(d.priorRevenueRwf) } : null))
        .filter((pt): pt is { x: number; y: number } => !!pt)
    : [];
  const priorPath = priorPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');

  const hovered = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div className="space-y-3">
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-56 overflow-visible select-none" role="img" aria-label="Business revenue growth chart">
          <defs>
            <linearGradient id="mlRevGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {ticks.map((t) => {
            const val = maxVal * t;
            const y = padT + innerH - t * innerH;
            return (
              <g key={t}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  className="stroke-slate-200/80 dark:stroke-slate-700/60"
                  strokeDasharray={t === 0 ? undefined : '3 3'}
                />
                <text
                  x={padL - 8}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
                >
                  {privacyMasked ? '•••' : formatCompactAxis(Math.round(val))}
                </text>
              </g>
            );
          })}

          {areaPath && <path d={areaPath} fill="url(#mlRevGrad)" />}

          {priorPts.length > 1 && (
            <path
              d={priorPath}
              fill="none"
              stroke="#94a3b8"
              strokeWidth="2"
              strokeDasharray="5 4"
            />
          )}

          {currentPts.length > 1 && (
            <path
              d={linePath}
              fill="none"
              stroke="#10b981"
              strokeWidth="2.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {data.map((d, idx) => {
            const cx = getX(idx);
            const cy = getY(d.recognizedRevenueRwf);
            const isHovered = hoverIdx === idx;
            const showLabel = data.length <= 8 || idx % Math.ceil(data.length / 6) === 0 || idx === data.length - 1;
            const bandW = data.length === 1 ? innerW : innerW / data.length;
            return (
              <g
                key={d.monthKey}
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  x={cx - bandW / 2}
                  y={padT}
                  width={bandW}
                  height={innerH}
                  fill="transparent"
                />
                {isHovered && (
                  <line
                    x1={cx}
                    y1={padT}
                    x2={cx}
                    y2={padT + innerH}
                    className="stroke-emerald-500/40"
                    strokeWidth="1.5"
                  />
                )}
                {data.length === 1 && (
                  <rect
                    x={cx - 18}
                    y={cy}
                    width={36}
                    height={Math.max(2, padT + innerH - cy)}
                    rx={6}
                    className="fill-emerald-500/20 stroke-emerald-500"
                    strokeWidth="1.5"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isHovered ? 5.5 : 4}
                  className="fill-emerald-500 stroke-white dark:stroke-[#1a2438]"
                  strokeWidth="2"
                />
                {d.priorRevenueRwf !== null && (
                  <circle
                    cx={cx}
                    cy={getY(d.priorRevenueRwf)}
                    r={isHovered ? 4 : 3}
                    className="fill-slate-400 stroke-white dark:stroke-[#1a2438]"
                    strokeWidth="1.5"
                  />
                )}
                {showLabel && (
                  <text
                    x={cx}
                    y={H - 10}
                    textAnchor="middle"
                    className="fill-slate-500 dark:fill-slate-400 text-[10px] font-medium"
                  >
                    {d.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 border-t border-slate-100 dark:border-slate-700/60 pt-2.5">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            Selected Period
          </span>
          {hasPrior && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 border-t-2 border-dashed border-slate-400" />
              Prior Period
            </span>
          )}
        </div>
        {hovered ? (
          <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
            {hovered.label}: {privacyMasked ? '••••' : formatMoney(hovered.recognizedRevenueRwf)}
            {hovered.priorRevenueRwf !== null && !privacyMasked && (
              <span className="text-slate-400 font-normal ml-2">
                (Prior: {formatMoney(hovered.priorRevenueRwf)})
              </span>
            )}
          </div>
        ) : (
          <span className="text-slate-400 dark:text-slate-500">Hover chart points for exact figures</span>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 2. Revenue vs Expenses vs Operating Profit (Grouped Bars)
// ============================================================================
export const ProfitabilityComparisonChart: React.FC<
  ChartCommonProps & {
    data: MonthlyProfitabilityPoint[];
    emptyText: string;
  }
> = ({ data, formatMoney, privacyMasked = false, emptyText }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const hasValues = data.some(
    (d) => d.revenueRwf > 0 || d.totalCostsRwf > 0 || d.operatingProfitRwf !== 0
  );
  if (data.length === 0 || !hasValues) {
    return <EmptyChartBox message={emptyText} />;
  }

  const W = 620;
  const H = 220;
  const padL = 52;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const maxAbs = Math.max(
    1,
    ...data.map((d) => Math.max(d.revenueRwf, d.totalCostsRwf, Math.abs(d.operatingProfitRwf)))
  );
  const minVal = Math.min(0, ...data.map((d) => d.operatingProfitRwf));
  const range = Math.max(1, maxAbs - minVal);
  const zeroY = padT + ((maxAbs) / range) * innerH;
  const toY = (v: number) => padT + ((maxAbs - v) / range) * innerH;

  const groupW = innerW / data.length;
  const barW = Math.min(18, Math.max(7, (groupW - 16) / 3));
  const hovered = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div className="space-y-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-56 overflow-visible select-none" role="img" aria-label="Revenue versus expenses and operating profit chart">
        {[0, 0.5, 1].map((t) => {
          const val = Math.round(maxAbs * t);
          const y = toY(val);
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={y}
                x2={W - padR}
                y2={y}
                className={val === 0 ? 'stroke-slate-300 dark:stroke-slate-600' : 'stroke-slate-200/80 dark:stroke-slate-700/60'}
                strokeDasharray={val === 0 ? undefined : '3 3'}
              />
              <text
                x={padL - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
              >
                {privacyMasked ? '•••' : formatCompactAxis(val)}
              </text>
            </g>
          );
        })}

        {data.map((d, idx) => {
          const cx = padL + groupW * idx + groupW / 2;
          const totalBarsW = barW * 3 + 6;
          const startX = cx - totalBarsW / 2;

          const revY = toY(d.revenueRwf);
          const revH = Math.max(2, zeroY - revY);
          const costY = toY(d.totalCostsRwf);
          const costH = Math.max(2, zeroY - costY);

          const profitPositive = d.operatingProfitRwf >= 0;
          const profitTopY = profitPositive ? toY(d.operatingProfitRwf) : zeroY;
          const profitH = Math.max(2, Math.abs(toY(d.operatingProfitRwf) - zeroY));

          return (
            <g
              key={d.monthKey}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="cursor-pointer"
            >
              <rect
                x={padL + groupW * idx}
                y={padT}
                width={groupW}
                height={innerH}
                rx={6}
                className={hoverIdx === idx ? 'fill-slate-100/70 dark:fill-slate-800/40' : 'fill-transparent'}
              />
              <rect
                x={startX}
                y={revY}
                width={barW}
                height={revH}
                rx={3}
                className="fill-emerald-500"
              />
              <rect
                x={startX + barW + 3}
                y={costY}
                width={barW}
                height={costH}
                rx={3}
                className="fill-amber-500"
              />
              <rect
                x={startX + (barW + 3) * 2}
                y={profitTopY}
                width={barW}
                height={profitH}
                rx={3}
                className={profitPositive ? 'fill-sky-500' : 'fill-rose-500'}
              />
              <text
                x={cx}
                y={H - 10}
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-medium"
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 border-t border-slate-100 dark:border-slate-700/60 pt-2.5">
        <div className="flex flex-wrap items-center gap-3.5">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
            Revenue
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
            Expenses + Maint.
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-sky-500" />
            Operating Profit
          </span>
        </div>
        {hovered ? (
          <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
            {hovered.label}:{' '}
            {privacyMasked
              ? '•••• / ••••'
              : `Rev ${formatMoney(hovered.revenueRwf)} · Costs ${formatMoney(hovered.totalCostsRwf)} · Op. Profit ${formatMoney(hovered.operatingProfitRwf)}${
                  hovered.operatingMarginPct !== null ? ` (${hovered.operatingMarginPct}%)` : ''
                }`}
          </div>
        ) : (
          <span className="text-slate-400 dark:text-slate-500">Hover month bars for margin details</span>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 3. Fleet Utilization Trend (%)
// ============================================================================
export const UtilizationTrendChart: React.FC<{
  data: MonthlyUtilizationPoint[];
  emptyText: string;
}> = ({ data, emptyText }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  if (data.length === 0) {
    return <EmptyChartBox message={emptyText} />;
  }

  const W = 620;
  const H = 200;
  const padL = 42;
  const padR = 18;
  const padT = 16;
  const padB = 34;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const getX = (idx: number) =>
    data.length === 1 ? padL + innerW / 2 : padL + (idx / (data.length - 1)) * innerW;
  const getY = (pct: number) => padT + innerH - (Math.min(100, Math.max(0, pct)) / 100) * innerH;

  const pts = data.map((d, i) => ({ x: getX(i), y: getY(d.utilizationPct) }));
  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaPath =
    pts.length > 1
      ? `${linePath} L ${pts[pts.length - 1].x} ${padT + innerH} L ${pts[0].x} ${padT + innerH} Z`
      : '';
  const hovered = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div className="space-y-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-52 overflow-visible select-none" role="img" aria-label="Fleet utilization percentage trend">
        <defs>
          <linearGradient id="mlUtilGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {[0, 25, 50, 75, 100].map((pct) => {
          const y = getY(pct);
          return (
            <g key={pct}>
              <line
                x1={padL}
                y1={y}
                x2={W - padR}
                y2={y}
                className="stroke-slate-200/80 dark:stroke-slate-700/60"
                strokeDasharray={pct === 0 ? undefined : '3 3'}
              />
              <text
                x={padL - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
              >
                {pct}%
              </text>
            </g>
          );
        })}

        {areaPath && <path d={areaPath} fill="url(#mlUtilGrad)" />}
        {pts.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke="#0ea5e9"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {data.map((d, idx) => {
          const cx = getX(idx);
          const cy = getY(d.utilizationPct);
          const bandW = data.length === 1 ? innerW : innerW / data.length;
          return (
            <g
              key={d.monthKey}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="cursor-pointer"
            >
              <rect x={cx - bandW / 2} y={padT} width={bandW} height={innerH} fill="transparent" />
              {data.length === 1 && (
                <rect
                  x={cx - 18}
                  y={cy}
                  width={36}
                  height={Math.max(2, padT + innerH - cy)}
                  rx={6}
                  className="fill-sky-500/20 stroke-sky-500"
                  strokeWidth="1.5"
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={hoverIdx === idx ? 5.5 : 4}
                className="fill-sky-500 stroke-white dark:stroke-[#1a2438]"
                strokeWidth="2"
              />
              <text
                x={cx}
                y={H - 10}
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-medium"
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 border-t border-slate-100 dark:border-slate-700/60 pt-2.5">
        <span>Active trip days / total fleet-days</span>
        {hovered ? (
          <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
            {hovered.label}: {hovered.utilizationPct}% ({hovered.activeTripDays}d active · {hovered.maintenanceDays}d repair · {hovered.idleDays}d idle)
          </div>
        ) : (
          <span className="text-slate-400 dark:text-slate-500">Hover points for active/idle/repair days</span>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 4. Booking Growth (Completed vs Active vs Cancelled)
// ============================================================================
export const BookingGrowthChart: React.FC<
  ChartCommonProps & {
    data: MonthlyBookingPoint[];
    emptyText: string;
  }
> = ({ data, formatMoney, privacyMasked = false, emptyText }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const hasValues = data.some((d) => d.total > 0);
  if (data.length === 0 || !hasValues) {
    return <EmptyChartBox message={emptyText} />;
  }

  const W = 620;
  const H = 200;
  const padL = 36;
  const padR = 16;
  const padT = 16;
  const padB = 34;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;
  const maxTotal = Math.max(1, ...data.map((d) => d.total));
  const groupW = innerW / data.length;
  const barW = Math.min(34, Math.max(14, groupW * 0.45));
  const hovered = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div className="space-y-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-52 overflow-visible select-none" role="img" aria-label="Monthly booking volume and outcomes chart">
        {[0, 0.5, 1].map((t) => {
          const val = Math.round(maxTotal * t);
          const y = padT + innerH - t * innerH;
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={y}
                x2={W - padR}
                y2={y}
                className="stroke-slate-200/80 dark:stroke-slate-700/60"
                strokeDasharray={t === 0 ? undefined : '3 3'}
              />
              <text
                x={padL - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
              >
                {val}
              </text>
            </g>
          );
        })}

        {data.map((d, idx) => {
          const cx = padL + groupW * idx + groupW / 2;
          const x = cx - barW / 2;
          const baseBottom = padT + innerH;

          const compH = (d.completed / maxTotal) * innerH;
          const actH = (d.active / maxTotal) * innerH;
          const cancH = (d.cancelled / maxTotal) * innerH;

          const compY = baseBottom - compH;
          const actY = compY - actH;
          const cancY = actY - cancH;

          return (
            <g
              key={d.monthKey}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="cursor-pointer"
            >
              <rect
                x={padL + groupW * idx}
                y={padT}
                width={groupW}
                height={innerH}
                rx={6}
                className={hoverIdx === idx ? 'fill-slate-100/70 dark:fill-slate-800/40' : 'fill-transparent'}
              />
              {compH > 0 && <rect x={x} y={compY} width={barW} height={compH} className="fill-emerald-500" />}
              {actH > 0 && <rect x={x} y={actY} width={barW} height={actH} className="fill-sky-500" />}
              {cancH > 0 && <rect x={x} y={cancY} width={barW} height={cancH} className="fill-rose-500" />}
              <text
                x={cx}
                y={H - 10}
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-medium"
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 border-t border-slate-100 dark:border-slate-700/60 pt-2.5">
        <div className="flex flex-wrap items-center gap-3.5">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
            Completed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-sky-500" />
            Confirmed / Active
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
            Cancelled
          </span>
        </div>
        {hovered ? (
          <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
            {hovered.label}: {hovered.total} bookings · Avg {privacyMasked ? '••••' : formatMoney(hovered.avgBookingValueRwf)}
          </div>
        ) : (
          <span className="text-slate-400 dark:text-slate-500">Hover month column for Avg Booking Value</span>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 5. Revenue by Service Type (SVG Donut + Breakdown List)
// ============================================================================
const SERVICE_COLORS = ['#10b981', '#0ea5e9', '#8b5cf6', '#f59e0b', '#64748b'];

export const ServiceRevenueChart: React.FC<
  ChartCommonProps & {
    rows: ServiceShareRow[];
    emptyText: string;
  }
> = ({ rows, formatMoney, privacyMasked = false, emptyText }) => {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const nonZero = rows.filter((r) => r.billedRevenueRwf > 0 || r.bookingsCount > 0);
  const totalRev = nonZero.reduce((s, r) => s + r.billedRevenueRwf, 0);

  if (nonZero.length === 0 || totalRev === 0) {
    return <EmptyChartBox message={emptyText} />;
  }

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-[160px_1fr] gap-5 items-center">
      <div className="relative flex items-center justify-center">
        <svg viewBox="0 0 150 150" className="w-36 h-36 -rotate-90" role="img" aria-label="Revenue by service type donut chart">
          <circle
            cx="75"
            cy="75"
            r={radius}
            fill="none"
            strokeWidth="18"
            className="stroke-slate-100 dark:stroke-slate-800"
          />
          {nonZero.map((row, idx) => {
            const pct = row.billedRevenueRwf / totalRev;
            const dash = pct * circumference;
            const offset = -cumulative * circumference;
            cumulative += pct;
            const isActive = activeIdx === idx;
            return (
              <circle
                key={row.service}
                cx="75"
                cy="75"
                r={radius}
                fill="none"
                stroke={SERVICE_COLORS[idx % SERVICE_COLORS.length]}
                strokeWidth={isActive ? 22 : 18}
                strokeDasharray={`${dash} ${circumference}`}
                strokeDashoffset={offset}
                className="transition-all cursor-pointer"
                onMouseEnter={() => setActiveIdx(idx)}
                onMouseLeave={() => setActiveIdx(null)}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
          <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
            {activeIdx !== null && nonZero[activeIdx] ? `${nonZero[activeIdx].sharePct}%` : 'Billed'}
          </span>
          <span className="text-xs font-mono font-bold text-slate-900 dark:text-white tabular-nums truncate max-w-[96px]">
            {privacyMasked
              ? '••••'
              : activeIdx !== null && nonZero[activeIdx]
              ? formatCompactAxis(nonZero[activeIdx].billedRevenueRwf)
              : formatCompactAxis(totalRev)}
          </span>
        </div>
      </div>

      <div className="space-y-2.5 min-w-0">
        {rows.map((row, idx) => (
          <div
            key={row.service}
            onMouseEnter={() => setActiveIdx(idx < nonZero.length ? idx : null)}
            onMouseLeave={() => setActiveIdx(null)}
            className="space-y-1 cursor-default"
          >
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
  );
};

// ============================================================================
// 6. Customer Growth & Retention (New vs Returning Grouped Bars)
// ============================================================================
export const CustomerGrowthChart: React.FC<{
  data: MonthlyCustomerPoint[];
  emptyText: string;
}> = ({ data, emptyText }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const hasValues = data.some((d) => d.totalActive > 0);
  if (data.length === 0 || !hasValues) {
    return <EmptyChartBox message={emptyText} />;
  }

  const W = 620;
  const H = 200;
  const padL = 36;
  const padR = 16;
  const padT = 16;
  const padB = 34;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;
  const maxVal = Math.max(1, ...data.map((d) => Math.max(d.newCustomers, d.returningCustomers)));
  const groupW = innerW / data.length;
  const barW = Math.min(24, Math.max(10, (groupW - 14) / 2));
  const hovered = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div className="space-y-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-52 overflow-visible select-none" role="img" aria-label="New versus returning customers chart">
        {[0, 0.5, 1].map((t) => {
          const val = Math.round(maxVal * t);
          const y = padT + innerH - t * innerH;
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={y}
                x2={W - padR}
                y2={y}
                className="stroke-slate-200/80 dark:stroke-slate-700/60"
                strokeDasharray={t === 0 ? undefined : '3 3'}
              />
              <text
                x={padL - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
              >
                {val}
              </text>
            </g>
          );
        })}

        {data.map((d, idx) => {
          const cx = padL + groupW * idx + groupW / 2;
          const totalW = barW * 2 + 4;
          const x1 = cx - totalW / 2;
          const x2 = x1 + barW + 4;
          const hNew = d.newCustomers > 0 ? Math.max(4, (d.newCustomers / maxVal) * innerH) : 0;
          const hRet = d.returningCustomers > 0 ? Math.max(4, (d.returningCustomers / maxVal) * innerH) : 0;

          return (
            <g
              key={d.monthKey}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="cursor-pointer"
            >
              <rect
                x={padL + groupW * idx}
                y={padT}
                width={groupW}
                height={innerH}
                rx={6}
                className={hoverIdx === idx ? 'fill-slate-100/70 dark:fill-slate-800/40' : 'fill-transparent'}
              />
              {hNew > 0 && (
                <rect x={x1} y={padT + innerH - hNew} width={barW} height={hNew} rx={3} className="fill-sky-500" />
              )}
              {hRet > 0 && (
                <rect x={x2} y={padT + innerH - hRet} width={barW} height={hRet} rx={3} className="fill-emerald-500" />
              )}
              <text
                x={cx}
                y={H - 10}
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-medium"
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 border-t border-slate-100 dark:border-slate-700/60 pt-2.5">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-sky-500" />
            New Customers
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
            Returning Customers
          </span>
        </div>
        {hovered ? (
          <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
            {hovered.label}: {hovered.newCustomers} new · {hovered.returningCustomers} returning ({hovered.totalActive} active)
          </div>
        ) : (
          <span className="text-slate-400 dark:text-slate-500">Matched by client email & phone</span>
        )}
      </div>
    </div>
  );
};
