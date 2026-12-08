import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  LayoutDashboard,
  CalendarDays,
  Car,
  ClipboardList,
  LayoutGrid,
  Wrench,
  ClipboardCheck,
  Users,
  Radio,
  CheckSquare,
  Building2,
  DollarSign,
  BarChart3,
  Globe,
  Layers,
  Settings,
  ShieldCheck,
  Compass,
  Plus,
  Share2,
  X,
  Mail,
  Smartphone,
} from 'lucide-react';
import { ColorTheme } from '../theme';
import { User, Company } from '../types';
import { useI18n } from '../utils/i18n';
import { LocaleCurrencySwitcher } from './LocaleCurrencySwitcher';
import { canAccessTab } from '../utils/rbac';

interface MobileAppBottomNavProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  onOpenNewBooking: () => void;
  onOpenStorefront: () => void;
  currentTheme: ColorTheme;
  themeMode: 'dark' | 'light';
  currentUser?: User;
  currentCompany?: Company;
}

interface NavDestination {
  id: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}

export const MobileAppBottomNav: React.FC<MobileAppBottomNavProps> = ({
  currentTab,
  onSelectTab,
  onOpenNewBooking,
  onOpenStorefront,
  currentTheme,
  themeMode,
  currentUser,
  currentCompany,
}) => {
  const { tr } = useI18n();
  const [moreOpen, setMoreOpen] = useState(false);

  const userRole = currentUser?.role || 'owner';
  const isSuperAdmin = userRole === 'superadmin';
  const activeHex = themeMode === 'dark' ? currentTheme.darkHex : currentTheme.hex;

  const allDestinations: NavDestination[] = [
    {
      id: 'overview',
      label: userRole === 'driver' ? 'My Trips' : userRole === 'mechanic' ? 'Repair Desk' : 'Dashboard',
      shortLabel: userRole === 'driver' ? 'Trips' : userRole === 'mechanic' ? 'Repairs' : 'Home',
      icon: LayoutDashboard,
    },
    { id: 'calendar', label: 'Calendar', shortLabel: 'Calendar', icon: CalendarDays },
    { id: 'vehicles', label: 'Cars', shortLabel: 'Cars', icon: Car },
    { id: 'bookings', label: 'Bookings', shortLabel: 'Trips', icon: ClipboardList },
    { id: 'maintenance', label: 'Repairs', shortLabel: 'Repairs', icon: Wrench },
    { id: 'handovers', label: 'Car Checks', shortLabel: 'Checks', icon: ClipboardCheck },
    { id: 'drivers', label: 'Drivers', shortLabel: 'Drivers', icon: Users },
    { id: 'dispatch', label: 'Send Drivers', shortLabel: 'Dispatch', icon: Radio },
    { id: 'driver-portal', label: 'Driver Portal', shortLabel: 'Driver', icon: Smartphone },
    { id: 'notifications', label: 'Email & Alerts', shortLabel: 'Email', icon: Mail },
    { id: 'tasks', label: 'To-Do List', shortLabel: 'Tasks', icon: CheckSquare },
    { id: 'customers', label: 'Customers', shortLabel: 'Clients', icon: Building2 },
    { id: 'payments', label: 'Payments', shortLabel: 'Pay', icon: DollarSign },
    { id: 'expenses', label: 'Costs', shortLabel: 'Costs', icon: DollarSign },
    { id: 'reports', label: 'Reports', shortLabel: 'Reports', icon: BarChart3 },
    { id: 'simulator', label: 'SMS Test', shortLabel: 'SMS', icon: Globe },
    { id: 'storefront', label: 'Booking Website', shortLabel: 'Website', icon: Globe },
    { id: 'pricing', label: 'Plans', shortLabel: 'Plans', icon: Layers },
    { id: 'settings', label: 'Settings & Staff', shortLabel: 'Settings', icon: Settings },
    { id: 'landing', label: 'Home Page', shortLabel: 'Landing', icon: Compass },
    ...(isSuperAdmin
      ? [{ id: 'super-admin', label: 'Admin Control', shortLabel: 'Admin', icon: ShieldCheck }]
      : []),
  ].filter((item) => canAccessTab(userRole, item.id));

  // Pick top 4 primary destinations for the persistent bottom thumb bar
  const preferredOrder = isSuperAdmin
    ? ['super-admin', 'overview', 'bookings', 'reports']
    : userRole === 'mechanic'
    ? ['overview', 'maintenance', 'vehicles', 'handovers']
    : userRole === 'accountant'
    ? ['overview', 'payments', 'expenses', 'reports']
    : userRole === 'driver'
    ? ['driver-portal', 'overview', 'calendar', 'dispatch']
    : ['overview', 'calendar', 'vehicles', 'bookings'];

  const primaryTabs: NavDestination[] = [];
  for (const id of preferredOrder) {
    const match = allDestinations.find((d) => d.id === id);
    if (match && primaryTabs.length < 4) primaryTabs.push(match);
  }
  for (const d of allDestinations) {
    if (primaryTabs.length >= 4) break;
    if (!primaryTabs.some((p) => p.id === d.id)) primaryTabs.push(d);
  }

  const primaryIds = new Set(primaryTabs.map((t) => t.id));
  const secondaryTabs = allDestinations.filter((d) => !primaryIds.has(d.id));
  const isMoreActive = !primaryIds.has(currentTab);

  useEffect(() => {
    if (!moreOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [moreOpen]);

  const handleNavigate = (tabId: string) => {
    setMoreOpen(false);
    onSelectTab(tabId);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const moreSheetPortal = moreOpen ? (
    <div
      className="fixed inset-0 z-[9998] md:hidden flex flex-col justify-end bg-slate-900/50 backdrop-blur-[2px]"
      onClick={() => setMoreOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label={tr('All workspace pages')}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-h-[82dvh] rounded-t-3xl bg-white dark:bg-[#151e30] border-t border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="pt-2.5 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600" />
        </div>

        <div className="px-5 py-2.5 border-b border-slate-100 dark:border-slate-700/75 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-extrabold font-display text-slate-900 dark:text-white truncate">
              {currentCompany?.name || 'ModokaLinka'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {tr('Jump straight to any tool')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMoreOpen(false)}
            className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {!isSuperAdmin && (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenNewBooking();
                }}
                className="min-h-[46px] px-3.5 py-2.5 rounded-2xl font-bold text-sm accent-bg flex items-center justify-center gap-2 shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>{tr('New Booking')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenStorefront();
                }}
                className="min-h-[46px] px-3.5 py-2.5 rounded-2xl font-bold text-sm bg-slate-100 dark:bg-[#1a2438] text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Share2 className="w-4 h-4 shrink-0" style={{ color: activeHex }} />
                <span>{tr('Booking Website')}</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            {secondaryTabs.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`min-h-[52px] px-3.5 py-2.5 rounded-2xl border text-left flex items-center gap-3 transition-colors cursor-pointer ${
                    isActive
                      ? 'accent-tint accent-border font-bold text-slate-900 dark:text-white'
                      : 'bg-slate-50/90 dark:bg-[#1a2438] border-slate-200/80 dark:border-slate-700/75 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon
                    className="w-5 h-5 shrink-0"
                    style={isActive ? { color: activeHex } : undefined}
                  />
                  <span className="text-sm font-semibold truncate">{tr(item.label)}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-700/75 bg-slate-50/80 dark:bg-[#111927] flex items-center justify-center shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <LocaleCurrencySwitcher currentTheme={currentTheme} compact />
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <nav
        aria-label="Mobile app bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#151e30]/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-700/75 pb-[env(safe-area-inset-bottom)] print:hidden"
      >
        <div className="grid grid-cols-5 items-center h-16 px-1">
          {primaryTabs.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 rounded-xl transition-colors cursor-pointer"
                aria-current={isActive ? 'page' : undefined}
              >
                <span
                  className={`px-3 py-1 rounded-full transition-colors ${
                    isActive ? 'accent-tint' : ''
                  }`}
                >
                  <Icon
                    className={`w-5 h-5 ${
                      isActive ? '' : 'text-slate-500 dark:text-slate-400'
                    }`}
                    style={isActive ? { color: activeHex } : undefined}
                  />
                </span>
                <span
                  className={`text-[11px] leading-none truncate max-w-full ${
                    isActive
                      ? 'font-bold text-slate-900 dark:text-white'
                      : 'font-medium text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {tr(item.shortLabel)}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 rounded-xl transition-colors cursor-pointer"
            aria-expanded={moreOpen}
          >
            <span
              className={`px-3 py-1 rounded-full transition-colors ${
                isMoreActive || moreOpen ? 'accent-tint' : ''
              }`}
            >
              <LayoutGrid
                className={`w-5 h-5 ${
                  isMoreActive || moreOpen ? '' : 'text-slate-500 dark:text-slate-400'
                }`}
                style={isMoreActive || moreOpen ? { color: activeHex } : undefined}
              />
            </span>
            <span
              className={`text-[11px] leading-none truncate max-w-full ${
                isMoreActive || moreOpen
                  ? 'font-bold text-slate-900 dark:text-white'
                  : 'font-medium text-slate-500 dark:text-slate-400'
              }`}
            >
              {tr('More')}
            </span>
          </button>
        </div>
      </nav>

      {typeof document !== 'undefined' && moreSheetPortal && createPortal(moreSheetPortal, document.body)}
    </>
  );
};
