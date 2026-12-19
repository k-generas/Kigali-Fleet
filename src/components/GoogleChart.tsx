import React, { useEffect, useRef, useState } from 'react';

export type GoogleChartType =
  | 'AreaChart'
  | 'BarChart'
  | 'ColumnChart'
  | 'ComboChart'
  | 'LineChart'
  | 'PieChart';

type GoogleChartsGlobal = {
  charts: {
    load: (version: string, options: { packages: string[] }) => void;
    setOnLoadCallback: (cb: () => void) => void;
  };
  visualization: {
    arrayToDataTable: (data: (string | number | boolean | null | undefined | object)[][]) => unknown;
    [chartName: string]: unknown;
  };
};

let loadPromise: Promise<GoogleChartsGlobal> | null = null;

function loadGoogleCharts(): Promise<GoogleChartsGlobal> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Charts requires a browser'));
  }
  const win = window as unknown as { google?: GoogleChartsGlobal };
  if (win.google?.visualization?.arrayToDataTable && win.google.visualization.AreaChart) {
    return Promise.resolve(win.google);
  }
  if (loadPromise) return loadPromise;

  loadPromise = new Promise<GoogleChartsGlobal>((resolve, reject) => {
    const startLoadPackages = () => {
      try {
        const g = (window as unknown as { google?: GoogleChartsGlobal }).google;
        if (!g?.charts) {
          reject(new Error('Google Charts loader missing'));
          return;
        }
        g.charts.load('current', { packages: ['corechart'] });
        g.charts.setOnLoadCallback(() => {
          const readyG = (window as unknown as { google?: GoogleChartsGlobal }).google;
          if (readyG?.visualization?.arrayToDataTable) {
            resolve(readyG);
          } else {
            reject(new Error('Google Charts failed to initialize'));
          }
        });
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    };

    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-modokalinka-google-charts="true"]'
    );
    if (existing) {
      if (win.google?.charts) {
        startLoadPackages();
      } else {
        existing.addEventListener('load', startLoadPackages, { once: true });
        existing.addEventListener('error', () => reject(new Error('Script load error')), {
          once: true,
        });
      }
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://www.gstatic.com/charts/loader.js';
    script.async = true;
    script.dataset.modokalinkaGoogleCharts = 'true';
    script.onload = startLoadPackages;
    script.onerror = () => {
      loadPromise = null;
      reject(new Error('Could not reach Google Charts CDN'));
    };
    document.head.appendChild(script);
  });

  return loadPromise;
}

export function useIsDarkMode(): boolean {
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  );

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const check = () => setIsDark(document.documentElement.classList.contains('dark'));
    check();
    const obs = new MutationObserver(check);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  return isDark;
}

export function getGoogleChartPalette(isDark: boolean) {
  return {
    text: isDark ? '#cbd5e1' : '#334155',
    mutedText: isDark ? '#94a3b8' : '#64748b',
    gridline: isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.07)',
    baseline: isDark ? 'rgba(148, 163, 184, 0.28)' : 'rgba(15, 23, 42, 0.16)',
    tooltipBg: isDark ? '#0f172a' : '#ffffff',
    tooltipText: isDark ? '#f8fafc' : '#0f172a',
    emerald: '#10b981',
    blue: '#2563eb',
    sky: '#0ea5e9',
    amber: '#f59e0b',
    violet: '#8b5cf6',
    rose: '#f43f5e',
    slate: '#94a3b8',
  };
}

interface GoogleChartProps {
  chartType: GoogleChartType;
  data: (string | number | boolean | null | undefined | object)[][];
  options?: Record<string, unknown>;
  height?: number;
  ariaLabel?: string;
  className?: string;
  fallback?: React.ReactNode;
}

export const GoogleChart: React.FC<GoogleChartProps> = ({
  chartType,
  data,
  options = {},
  height = 248,
  ariaLabel,
  className = '',
  fallback,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<{ draw: (dt: unknown, opts: Record<string, unknown>) => void } | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [resizeTick, setResizeTick] = useState(0);
  const isDark = useIsDarkMode();

  // Redraw when container width changes
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let raf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setResizeTick((t) => t + 1));
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const drawChart = async () => {
      try {
        const g = await loadGoogleCharts();
        if (cancelled || !containerRef.current) return;

        const ChartCtor = g.visualization[chartType] as
          | (new (el: HTMLElement) => {
              draw: (dt: unknown, opts: Record<string, unknown>) => void;
            })
          | undefined;
        if (!ChartCtor) {
          throw new Error(`Unsupported Google Chart type: ${chartType}`);
        }

        const palette = getGoogleChartPalette(isDark);
        const mergedOptions: Record<string, unknown> = {
          backgroundColor: 'transparent',
          fontName: 'DM Sans, system-ui, -apple-system, sans-serif',
          fontSize: 12,
          chartArea: {
            left: chartType === 'PieChart' ? 16 : 56,
            right: 16,
            top: 20,
            bottom: chartType === 'PieChart' ? 20 : 42,
            width: '100%',
            height: '78%',
            backgroundColor: { fill: 'transparent', stroke: 'none', strokeWidth: 0 },
          },
          legend: {
            position: 'bottom',
            alignment: 'start',
            textStyle: { color: palette.mutedText, fontSize: 12 },
          },
          hAxis: {
            textStyle: { color: palette.mutedText, fontSize: 11 },
            gridlines: { color: 'transparent' },
            baselineColor: palette.baseline,
          },
          vAxis: {
            textStyle: { color: palette.mutedText, fontSize: 11 },
            gridlines: { color: palette.gridline },
            minorGridlines: { color: 'transparent' },
            baselineColor: palette.baseline,
          },
          tooltip: {
            textStyle: { color: '#0f172a', fontSize: 12 },
            showColorCode: true,
          },
          animation: { duration: 350, startup: true, easing: 'out' },
          ...options,
        };

        // Deep merge nested objects we commonly override safely
        if (options.chartArea && typeof options.chartArea === 'object') {
          mergedOptions.chartArea = {
            ...(mergedOptions.chartArea as Record<string, unknown>),
            backgroundColor: { fill: 'transparent', stroke: 'none', strokeWidth: 0 },
            ...(options.chartArea as Record<string, unknown>),
          };
        }

        const dataTable = g.visualization.arrayToDataTable(data);
        if (!chartRef.current || status === 'error') {
          chartRef.current = new ChartCtor(containerRef.current);
        } else {
          // Ensure clean redraw if chartType changed
          chartRef.current = new ChartCtor(containerRef.current);
        }
        chartRef.current.draw(dataTable, mergedOptions);
        setStatus('ready');
      } catch {
        if (!cancelled) setStatus('error');
      }
    };

    if (data.length > 1) {
      void drawChart();
    }

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chartType, JSON.stringify(data), JSON.stringify(options), isDark, resizeTick]);

  if (status === 'error' && fallback) {
    return <div className={className}>{fallback}</div>;
  }

  return (
    <div
      className={`relative w-full overflow-hidden ${className}`}
      style={{ minHeight: height }}
      role="img"
      aria-label={ariaLabel || `${chartType} visualization`}
    >
      {status === 'loading' && (
        <div
          className="absolute inset-0 flex items-center justify-center rounded-xl bg-slate-50/70 dark:bg-slate-800/30 animate-pulse"
          aria-hidden="true"
        >
          <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
            Loading Google Chart…
          </span>
        </div>
      )}
      {status === 'error' && !fallback && (
        <div className="h-full min-h-[160px] flex items-center justify-center px-4 text-center text-xs text-slate-500 dark:text-slate-400">
          Live Google Chart needs an internet connection. Figures are summarized right beside this chart.
        </div>
      )}
      <div ref={containerRef} className="w-full" style={{ height }} />
    </div>
  );
};
