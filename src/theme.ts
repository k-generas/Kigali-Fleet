export interface ColorTheme {
  id: string;
  name: string;
  hex: string;
  darkHex: string;
  badge: string;
  barBg: string;
  barInk: string;
  accentRule: string;
  // Precomputed Tailwind classes for consistent light & dark styling
  primaryBg: string;
  primaryHoverBg: string;
  primaryText: string;
  primaryBorder: string;
  primaryLightBg: string;
  primaryLightBorder: string;
  primaryFocusRing: string;
  btnText: string;
}

export const COLOR_THEMES: ColorTheme[] = [
  {
    id: 'emerald-kigali',
    name: 'Emerald Kigali',
    hex: '#059669',
    darkHex: '#22c55e',
    badge: 'Fresh emerald',
    barBg: '#ecfdf5',
    barInk: '#064e3b',
    accentRule: '#10b981',
    primaryBg: 'bg-[#059669] dark:bg-[#22c55e]',
    primaryHoverBg: 'hover:bg-[#047857] dark:hover:bg-[#4ade80]',
    primaryText: 'text-[#059669] dark:text-[#34d399]',
    primaryBorder: 'border-[#10b981] dark:border-[#34d399]',
    primaryLightBg: 'bg-emerald-50 dark:bg-emerald-500/15',
    primaryLightBorder: 'border-emerald-200 dark:border-emerald-500/35',
    primaryFocusRing: 'focus:ring-emerald-500 focus:border-emerald-500',
    btnText: 'text-white dark:text-slate-950',
  },
  {
    id: 'lake-kivu',
    name: 'Lake Kivu',
    hex: '#0284c7',
    darkHex: '#38bdf8',
    badge: 'Ocean sky',
    barBg: '#e0f2fe',
    barInk: '#0c4a6e',
    accentRule: '#0284c7',
    primaryBg: 'bg-[#0284c7] dark:bg-[#38bdf8]',
    primaryHoverBg: 'hover:bg-[#0369a1] dark:hover:bg-[#7dd3fc]',
    primaryText: 'text-[#0284c7] dark:text-[#38bdf8]',
    primaryBorder: 'border-[#0284c7] dark:border-[#38bdf8]',
    primaryLightBg: 'bg-sky-50 dark:bg-sky-500/15',
    primaryLightBorder: 'border-sky-200 dark:border-sky-400/35',
    primaryFocusRing: 'focus:ring-sky-600 focus:border-sky-600',
    btnText: 'text-white dark:text-slate-950',
  },
  {
    id: 'rwanda-sky',
    name: 'Kigali Cobalt',
    hex: '#2563eb',
    darkHex: '#60a5fa',
    badge: 'Crisp blue',
    barBg: '#eff6ff',
    barInk: '#1e3a8a',
    accentRule: '#2563eb',
    primaryBg: 'bg-[#2563eb] dark:bg-[#60a5fa]',
    primaryHoverBg: 'hover:bg-[#1d4ed8] dark:hover:bg-[#93c5fd]',
    primaryText: 'text-[#2563eb] dark:text-[#60a5fa]',
    primaryBorder: 'border-[#2563eb] dark:border-[#60a5fa]',
    primaryLightBg: 'bg-blue-50 dark:bg-blue-500/15',
    primaryLightBorder: 'border-blue-200 dark:border-blue-400/35',
    primaryFocusRing: 'focus:ring-blue-600 focus:border-blue-600',
    btnText: 'text-white dark:text-slate-950',
  },
  {
    id: 'jacaranda',
    name: 'Jacaranda',
    hex: '#6d28d9',
    darkHex: '#a78bfa',
    badge: 'Kigali blossom',
    barBg: '#f5f3ff',
    barInk: '#4c1d95',
    accentRule: '#6d28d9',
    primaryBg: 'bg-[#6d28d9] dark:bg-[#a78bfa]',
    primaryHoverBg: 'hover:bg-[#5b21b6] dark:hover:bg-[#c4b5fd]',
    primaryText: 'text-[#6d28d9] dark:text-[#a78bfa]',
    primaryBorder: 'border-[#6d28d9] dark:border-[#a78bfa]',
    primaryLightBg: 'bg-violet-50 dark:bg-violet-500/15',
    primaryLightBorder: 'border-violet-200 dark:border-violet-400/35',
    primaryFocusRing: 'focus:ring-violet-600 focus:border-violet-600',
    btnText: 'text-white dark:text-slate-950',
  },
  {
    id: 'terracotta',
    name: 'Akagera Terracotta',
    hex: '#c2410c',
    darkHex: '#fb923c',
    badge: 'Warm clay',
    barBg: '#fff7ed',
    barInk: '#7c2d12',
    accentRule: '#ea580c',
    primaryBg: 'bg-[#c2410c] dark:bg-[#fb923c]',
    primaryHoverBg: 'hover:bg-[#9a3412] dark:hover:bg-[#fdba74]',
    primaryText: 'text-[#c2410c] dark:text-[#fb923c]',
    primaryBorder: 'border-[#c2410c] dark:border-[#fb923c]',
    primaryLightBg: 'bg-orange-50 dark:bg-orange-500/15',
    primaryLightBorder: 'border-orange-200 dark:border-orange-400/35',
    primaryFocusRing: 'focus:ring-orange-600 focus:border-orange-600',
    btnText: 'text-white dark:text-slate-950',
  },
];

const LEGACY_THEME_MAP: Record<string, string> = {
  teal: 'lake-kivu',
  emerald: 'emerald-kigali',
  forest: 'emerald-kigali',
  sky: 'rwanda-sky',
  slate: 'lake-kivu',
  imigongo: 'terracotta',
  ruby: 'terracotta',
  rose: 'terracotta',
  purple: 'jacaranda',
  indigo: 'jacaranda',
  amber: 'terracotta',
  ochre: 'terracotta',
  orange: 'terracotta',
  'kigali-amber': 'terracotta',
};

export function getThemeById(themeId: string): ColorTheme {
  const mappedId = LEGACY_THEME_MAP[themeId] || themeId;
  return COLOR_THEMES.find((t) => t.id === mappedId) || COLOR_THEMES[0];
}

export function hexToRgb(hex: string): string {
  const cleanHex = hex.replace('#', '');
  const bigint = parseInt(cleanHex, 16);
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return `${r}, ${g}, ${b}`;
}

export function applyThemeCssVariables(theme: ColorTheme, mode?: 'dark' | 'light') {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const isDark = mode ? mode === 'dark' : root.classList.contains('dark');
  const activeHex = isDark ? theme.darkHex : theme.hex;
  const btnBg = isDark ? theme.darkHex : theme.hex;
  const btnInk = isDark ? '#0f172a' : '#ffffff';

  root.style.setProperty('--color-primary', activeHex);
  root.style.setProperty('--color-primary-text', activeHex);
  root.style.setProperty('--color-primary-btn-bg', btnBg);
  root.style.setProperty('--color-primary-btn-ink', btnInk);
  root.style.setProperty('--color-primary-rule', theme.accentRule);
  root.style.setProperty('--color-primary-rgb', hexToRgb(activeHex));
}
