import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Menu,
  Plus,
  Share2,
  Check,
  LogOut,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  ShieldCheck,
  Briefcase,
  Bell,
  BellRing,
  Plane,
  Wrench,
  CreditCard,
  CheckCheck,
  AlertTriangle,
  Palette,
  Sun,
  Moon,
  Settings,
  Building2,
  Users,
  X,
  LayoutDashboard,
  Calendar,
  Car,
  FileText,
  Radio,
  BarChart3,
  LayoutGrid,
  Search,
  ArrowRight,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { ColorTheme, COLOR_THEMES } from '../theme';
import {
  User,
  Company,
  CompanyMembership,
  UserRole,
  SuperAdminModuleId,
  Vehicle,
  Driver,
  Booking,
  Customer,
} from '../types';
import { isSuperAdminUser } from '../utils/auth';
import { useI18n } from '../utils/i18n';
import { LocaleCurrencySwitcher } from './LocaleCurrencySwitcher';
import { canAccessTab, COMPANY_STAFF_ROLES, ROLE_LABELS } from '../utils/rbac';
import { ModokaLinkaLogo } from './ModokaLinkaLogo';
import { searchGlobalEntities } from '../utils/fuzzySearch';

export interface InAppNotification {
  id: string;
  category: 'flight' | 'maintenance' | 'payment' | 'booking' | 'dispatch';
  title: string;
  description: string;
  time: string;
  read: boolean;
  targetTab: string;
}

interface TopHeaderProps {
  currentTab: string;
  onOpenMobileMenu: () => void;
  onOpenNewBooking: () => void;
  onOpenStorefront: () => void;
  currentTheme: ColorTheme;
  accentColorId: string;
  onSelectAccentColor: (themeId: string) => void;
  themeMode: 'dark' | 'light';
  onToggleThemeMode: () => void;
  activeTierName: string;
  currentUser?: User;
  currentCompany?: Company;
  companyMemberships?: CompanyMembership[];
  onSwitchCompany?: (companyId: string) => void;
  vehicles?: Vehicle[];
  drivers?: Driver[];
  bookings?: Booking[];
  customers?: Customer[];
  onSwitchRole?: (role: UserRole) => void;
  onLogout?: () => void;
  isDemoMode?: boolean;
  isFirebaseConnected?: boolean;
  onLoginWithGoogle?: () => void;
  onNavigateTab?: (tab: string) => void;
  onGlobalSearchSelect?: (target: {
    tab: string;
    query?: string;
    entityType: 'booking' | 'customer' | 'vehicle' | 'driver' | 'page';
    entityId: string;
  }) => void;
  onOpenSuperAdminModule?: (module: SuperAdminModuleId) => void;
  isDesktopSidebarHidden?: boolean;
  onToggleDesktopSidebar?: () => void;
}

const TAB_TITLES: Record<string, { title: string; subtitle: string }> = {
  landing: {
    title: 'ModokaLinka',
    subtitle: 'Simple car rental, driver, and booking management',
  },
  overview: {
    title: 'Dashboard',
    subtitle: 'Today’s cars, drivers, bookings, and airport flights',
  },
  calendar: {
    title: 'Trip calendar',
    subtitle: 'See which cars are booked or free on any day',
  },
  vehicles: {
    title: 'Cars',
    subtitle: 'All your cars, daily prices, and car check dates',
  },
  maintenance: {
    title: 'Repairs',
    subtitle: 'Track cars in the garage so nobody books a broken car',
  },
  drivers: {
    title: 'Drivers',
    subtitle: 'Your driver list, phone numbers, and current trips',
  },
  bookings: {
    title: 'Bookings',
    subtitle: 'All customer trips, dates, prices, and payment status',
  },
  dispatch: {
    title: 'Dispatch Control Center',
    subtitle: 'Coordinate live vehicles, eligible drivers, and active assignments',
  },
  'driver-portal': {
    title: 'Driver Mobile Portal',
    subtitle: 'Shifts, location sharing, incoming assignments, and trip updates',
  },
  notifications: {
    title: 'Email & Notification Engine',
    subtitle: 'Branded email templates, event notification rules, and delivery logs',
  },
  customers: {
    title: 'Customers',
    subtitle: 'Repeat guests, tour companies, and unpaid balances',
  },
  payments: {
    title: 'Payments',
    subtitle: 'Mobile Money, bank payments, and customer receipts',
  },
  reports: {
    title: 'Reports',
    subtitle: 'How much money your cars earned and monthly totals',
  },
  settings: {
    title: 'Settings',
    subtitle: 'Company details, staff access, and business rules',
  },
  'super-admin': {
    title: 'Platform Control',
    subtitle: 'Manage all companies, plans, money, and safety logs',
  },
  simulator: {
    title: 'SMS test',
    subtitle: 'Test sending trip text messages to drivers',
  },
  storefront: {
    title: 'Booking website',
    subtitle: 'The page where customers pick a car and book online',
  },
  handovers: {
    title: 'Car checks',
    subtitle: 'Check fuel, mileage, and scratches before and after each trip',
  },
  expenses: {
    title: 'Costs',
    subtitle: 'Fuel, repairs, driver allowances, and daily costs',
  },
  tasks: {
    title: 'Team to-do list',
    subtitle: 'Daily jobs for your team like car washes and airport pickups',
  },
  pricing: {
    title: 'Plans',
    subtitle: 'Pick a monthly plan that fits the number of cars you own',
  },
};

const ROLE_NAMES: Record<string, string> = ROLE_LABELS;

type ProfileMenuPanel = 'menu' | 'alerts' | 'theme';

export const TopHeader: React.FC<TopHeaderProps> = ({
  currentTab,
  onOpenMobileMenu,
  onOpenNewBooking,
  onOpenStorefront,
  currentTheme,
  onSelectAccentColor,
  themeMode,
  onToggleThemeMode,
  currentUser,
  currentCompany,
  companyMemberships = [],
  onSwitchCompany,
  vehicles = [],
  drivers = [],
  bookings = [],
  customers = [],
  onSwitchRole,
  onLogout,
  isDemoMode = false,
  onLoginWithGoogle,
  onNavigateTab,
  onGlobalSearchSelect,
  onOpenSuperAdminModule,
  isDesktopSidebarHidden = false,
  onToggleDesktopSidebar,
}) => {
  const { tr, formatMoney } = useI18n();
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isQuickSearchOpen, setIsQuickSearchOpen] = useState(false);
  const [isInlineSearchFocused, setIsInlineSearchFocused] = useState(false);
  const [quickSearchQuery, setQuickSearchQuery] = useState('');
  const [activeSearchIndex, setActiveSearchIndex] = useState(0);
  const quickSearchInputRef = useRef<HTMLInputElement>(null);
  const inlineSearchInputRef = useRef<HTMLInputElement>(null);
  const inlineSearchContainerRef = useRef<HTMLDivElement>(null);
  const [menuPanel, setMenuPanel] = useState<ProfileMenuPanel>('menu');
  const [avatarError, setAvatarError] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [popoverPosition, setPopoverPosition] = useState<{ top: number; right: number }>({
    top: 64,
    right: 16,
  });
  const profileButtonRef = useRef<HTMLButtonElement>(null);

  const [notificationFilter, setNotificationFilter] = useState<
    'all' | 'flight' | 'maintenance' | 'payment' | 'dispatch'
  >('all');

  const [notifications, setNotifications] = useState<InAppNotification[]>([
    {
      id: 'notif-1',
      category: 'flight',
      title: 'Flight Late: RwandAir WB204',
      description: 'Entebbe to Kigali is 45 minutes late (arrives 15:45). Pickup time updated.',
      time: '8m ago',
      read: false,
      targetTab: 'dispatch',
    },
    {
      id: 'notif-2',
      category: 'maintenance',
      title: 'Car Check Due Soon',
      description: 'Land Cruiser V8 (RAD 782P) safety check ends in 12 days.',
      time: '25m ago',
      read: false,
      targetTab: 'maintenance',
    },
    {
      id: 'notif-3',
      category: 'payment',
      title: 'MoMo Payment Received',
      description: `${formatMoney(240000)} paid for booking BK-7821. Receipt is ready.`,
      time: '1h ago',
      read: false,
      targetTab: 'payments',
    },
    {
      id: 'notif-4',
      category: 'dispatch',
      title: 'Trip Sheet Approved',
      description: 'Driver Innocent Mugisha is ready for the Akagera safari trip.',
      time: '2h ago',
      read: true,
      targetTab: 'dispatch',
    },
    {
      id: 'notif-5',
      category: 'booking',
      title: 'New Company Booking',
      description: 'BK-9912 saved for Bank of Kigali (Prado TXL). Car is free.',
      time: '3h ago',
      read: true,
      targetTab: 'bookings',
    },
  ]);

  useEffect(() => {
    setAvatarError(false);
  }, [currentUser?.avatar_url]);

  const updatePopoverPosition = () => {
    const mobile = typeof window !== 'undefined' && window.innerWidth < 640;
    setIsMobile(mobile);
    if (profileButtonRef.current && !mobile) {
      const rect = profileButtonRef.current.getBoundingClientRect();
      setPopoverPosition({
        top: rect.bottom + 8,
        right: Math.max(12, window.innerWidth - rect.right),
      });
    }
  };

  useEffect(() => {
    if (!isUserMenuOpen) {
      setMenuPanel('menu');
      return;
    }
    updatePopoverPosition();
    const onResize = () => updatePopoverPosition();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsUserMenuOpen(false);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isUserMenuOpen]);

  useEffect(() => {
    const handleShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsInlineSearchFocused(false);
        setIsQuickSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (isQuickSearchOpen) setIsQuickSearchOpen(false);
        if (isInlineSearchFocused) {
          setIsInlineSearchFocused(false);
          inlineSearchInputRef.current?.blur();
        }
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [isQuickSearchOpen, isInlineSearchFocused]);

  useEffect(() => {
    if (!isInlineSearchFocused) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        inlineSearchContainerRef.current &&
        !inlineSearchContainerRef.current.contains(e.target as Node)
      ) {
        setIsInlineSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isInlineSearchFocused]);

  useEffect(() => {
    if (isQuickSearchOpen) {
      setActiveSearchIndex(0);
      const timer = setTimeout(() => quickSearchInputRef.current?.focus(), 40);
      return () => clearTimeout(timer);
    }
  }, [isQuickSearchOpen]);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const isSuper = isSuperAdminUser(currentUser);
  const showGooglePhoto = Boolean(currentUser?.avatar_url && !avatarError);
  const activeHex = themeMode === 'dark' ? currentTheme.darkHex : currentTheme.hex;

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const handleToggleRead = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: !n.read } : n))
    );
  };

  const handleNotificationClick = (targetTab: string, id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
    setIsUserMenuOpen(false);
    onNavigateTab?.(targetTab);
  };

  const filteredNotifications = notifications.filter(
    (n) => notificationFilter === 'all' || n.category === notificationFilter
  );

  const currentTabInfo = TAB_TITLES[currentTab] || {
    title: 'ModokaLinka',
    subtitle: 'Manage your cars, drivers, and bookings',
  };

  const userRole = currentUser?.role || 'owner';
  const quickNavItems = [
    { id: 'overview', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
    { id: 'calendar', label: 'Trip calendar', shortLabel: 'Calendar', icon: Calendar },
    { id: 'vehicles', label: 'Cars', shortLabel: 'Cars', icon: Car },
    { id: 'bookings', label: 'Bookings', shortLabel: 'Trips', icon: FileText },
    { id: 'maintenance', label: 'Repairs', shortLabel: 'Repairs', icon: Wrench },
    { id: 'drivers', label: 'Drivers', shortLabel: 'Drivers', icon: Users },
    { id: 'dispatch', label: 'Send drivers', shortLabel: 'Send', icon: Radio },
    { id: 'payments', label: 'Payments', shortLabel: 'Money', icon: CreditCard },
    { id: 'reports', label: 'Reports', shortLabel: 'Reports', icon: BarChart3 },
    ...(isSuper ? [{ id: 'super-admin', label: 'Platform', shortLabel: 'Platform', icon: ShieldCheck }] : []),
  ].filter((item) => canAccessTab(userRole, item.id));

  const isSecondaryTab = !quickNavItems.some((item) => item.id === currentTab);
  const userInitial = currentUser?.name?.trim()?.charAt(0)?.toUpperCase() || 'U';

  const searchablePages = [
    { id: 'overview', label: tr('Dashboard'), hint: tr('Today’s cars, drivers, bookings, and airport flights') },
    { id: 'calendar', label: tr('Trip calendar'), hint: tr('See which cars are booked or free on any day') },
    { id: 'vehicles', label: tr('Cars'), hint: tr('All your cars, daily prices, and car check dates') },
    { id: 'bookings', label: tr('Bookings'), hint: tr('All customer trips, dates, prices, and payment status') },
    { id: 'dispatch', label: tr('Dispatch Control Center'), hint: tr('Live fleet map, driver eligibility, and trip dispatch') },
    { id: 'driver-portal', label: tr('Driver Mobile Portal'), hint: tr('Accept/reject trips, update status, and share shift GPS') },
    { id: 'notifications', label: tr('Email & Notification Engine'), hint: tr('Branded customer, employee, and platform emails & logs') },
    { id: 'drivers', label: tr('Drivers'), hint: tr('Your driver list, phone numbers, and current trips') },
    { id: 'maintenance', label: tr('Repairs'), hint: tr('Track cars in the garage') },
    { id: 'handovers', label: tr('Car checks'), hint: tr('Check fuel, mileage, and scratches') },
    { id: 'customers', label: tr('Customers'), hint: tr('Repeat guests, tour companies, and balances') },
    { id: 'payments', label: tr('Payments'), hint: tr('Mobile Money, bank payments, and EBM receipts') },
    { id: 'expenses', label: tr('Costs'), hint: tr('Fuel, repairs, and driver allowances') },
    { id: 'tasks', label: tr('Team to-do list'), hint: tr('Daily jobs for your team') },
    { id: 'reports', label: tr('Reports'), hint: tr('Earnings and fleet utilization') },
    { id: 'storefront', label: tr('Booking website'), hint: tr('Customer online reservation page') },
    { id: 'pricing', label: tr('Plans'), hint: tr('Monthly fleet subscription plans') },
    { id: 'settings', label: tr('Settings'), hint: tr('Company details, staff access, and rules') },
    ...(isSuper ? [{ id: 'super-admin', label: tr('Platform Control'), hint: tr('Platform governance & API keys') }] : []),
  ].filter((page) => canAccessTab(userRole, page.id));

  const normalizedSearch = quickSearchQuery.trim();
  const fuzzyResults = searchGlobalEntities({
    query: normalizedSearch,
    userRole,
    vehicles,
    bookings,
    customers,
    drivers,
    pages: searchablePages,
    limits: {
      bookings: 5,
      vehicles: 5,
      customers: 4,
      drivers: 3,
      pages: 5,
    },
  });

  const flatSelectableItems: Array<{
    key: string;
    tab: string;
    query?: string;
    entityType: 'booking' | 'customer' | 'vehicle' | 'driver' | 'page';
    entityId: string;
  }> = [
    ...fuzzyResults.bookings.map((hit) => ({
      key: `booking-${hit.item.id}`,
      tab: 'bookings',
      query: hit.item.booking_ref || hit.item.id,
      entityType: 'booking' as const,
      entityId: hit.item.id,
    })),
    ...fuzzyResults.vehicles.map((hit) => ({
      key: `vehicle-${hit.item.id}`,
      tab: 'vehicles',
      query: hit.item.plate_number,
      entityType: 'vehicle' as const,
      entityId: hit.item.id,
    })),
    ...fuzzyResults.customers.map((hit) => ({
      key: `customer-${hit.item.id}`,
      tab: 'customers',
      query: hit.item.name,
      entityType: 'customer' as const,
      entityId: hit.item.id,
    })),
    ...fuzzyResults.drivers.map((hit) => ({
      key: `driver-${hit.item.id}`,
      tab: 'drivers',
      query: hit.item.name,
      entityType: 'driver' as const,
      entityId: hit.item.id,
    })),
    ...fuzzyResults.pages.map((hit) => ({
      key: `page-${hit.item.id}`,
      tab: hit.item.id,
      entityType: 'page' as const,
      entityId: hit.item.id,
    })),
  ];

  const handleSelectSearchTarget = (target: {
    tab: string;
    query?: string;
    entityType: 'booking' | 'customer' | 'vehicle' | 'driver' | 'page';
    entityId: string;
  }) => {
    if (onGlobalSearchSelect) {
      onGlobalSearchSelect(target);
    } else {
      onNavigateTab?.(target.tab);
    }
    setIsQuickSearchOpen(false);
    setIsInlineSearchFocused(false);
  };

  const handleSearchInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (flatSelectableItems.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveSearchIndex((prev) => (prev + 1) % flatSelectableItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveSearchIndex((prev) => (prev - 1 + flatSelectableItems.length) % flatSelectableItems.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = flatSelectableItems[activeSearchIndex] || flatSelectableItems[0];
      if (target) handleSelectSearchTarget(target);
    }
  };

  const renderSearchResults = () => {
    let runningIndex = 0;
    return (
      <div className="space-y-3.5">
        {fuzzyResults.bookings.length > 0 && (
          <div>
            <div className="px-2.5 pb-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
              {tr('Bookings')}
            </div>
            <div className="space-y-0.5">
              {fuzzyResults.bookings.map(({ item: b, matchedHint }) => {
                const idx = runningIndex++;
                const isSelected = idx === activeSearchIndex;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onMouseEnter={() => setActiveSearchIndex(idx)}
                    onClick={() =>
                      handleSelectSearchTarget({
                        tab: 'bookings',
                        query: b.booking_ref || b.id,
                        entityType: 'booking',
                        entityId: b.id,
                      })
                    }
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-slate-100 dark:bg-slate-800/90'
                        : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {b.client_name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono tabular-nums">
                        {b.booking_ref || b.id} · {matchedHint} · {b.status}
                      </div>
                    </div>
                    <FileText className="w-4 h-4 accent-text shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {fuzzyResults.vehicles.length > 0 && (
          <div>
            <div className="px-2.5 pb-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
              {tr('Vehicles & Plate Numbers')}
            </div>
            <div className="space-y-0.5">
              {fuzzyResults.vehicles.map(({ item: v }) => {
                const idx = runningIndex++;
                const isSelected = idx === activeSearchIndex;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onMouseEnter={() => setActiveSearchIndex(idx)}
                    onClick={() =>
                      handleSelectSearchTarget({
                        tab: 'vehicles',
                        query: v.plate_number,
                        entityType: 'vehicle',
                        entityId: v.id,
                      })
                    }
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-slate-100 dark:bg-slate-800/90'
                        : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        <span className="font-mono">{v.plate_number}</span> · {v.model_name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {v.category} · {v.status} · {v.location}
                      </div>
                    </div>
                    <Car className="w-4 h-4 accent-text shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {fuzzyResults.customers.length > 0 && (
          <div>
            <div className="px-2.5 pb-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
              {tr('Customers')}
            </div>
            <div className="space-y-0.5">
              {fuzzyResults.customers.map(({ item: c }) => {
                const idx = runningIndex++;
                const isSelected = idx === activeSearchIndex;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onMouseEnter={() => setActiveSearchIndex(idx)}
                    onClick={() =>
                      handleSelectSearchTarget({
                        tab: 'customers',
                        query: c.name,
                        entityType: 'customer',
                        entityId: c.id,
                      })
                    }
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-slate-100 dark:bg-slate-800/90'
                        : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {c.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {[c.organization, c.phone, c.tin_number ? `TIN ${c.tin_number}` : '']
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </div>
                    <Building2 className="w-4 h-4 accent-text shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {fuzzyResults.drivers.length > 0 && (
          <div>
            <div className="px-2.5 pb-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
              {tr('Drivers')}
            </div>
            <div className="space-y-0.5">
              {fuzzyResults.drivers.map(({ item: d }) => {
                const idx = runningIndex++;
                const isSelected = idx === activeSearchIndex;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onMouseEnter={() => setActiveSearchIndex(idx)}
                    onClick={() =>
                      handleSelectSearchTarget({
                        tab: 'drivers',
                        query: d.name,
                        entityType: 'driver',
                        entityId: d.id,
                      })
                    }
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-slate-100 dark:bg-slate-800/90'
                        : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {d.name}
                      </div>
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                        {d.phone} · {d.status}
                      </div>
                    </div>
                    <Users className="w-4 h-4 accent-text shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {fuzzyResults.pages.length > 0 && (
          <div>
            <div className="px-2.5 pb-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
              {tr('Pages')}
            </div>
            <div className="space-y-0.5">
              {fuzzyResults.pages.map(({ item: page }) => {
                const idx = runningIndex++;
                const isSelected = idx === activeSearchIndex;
                return (
                  <button
                    key={page.id}
                    type="button"
                    onMouseEnter={() => setActiveSearchIndex(idx)}
                    onClick={() =>
                      handleSelectSearchTarget({
                        tab: page.id,
                        entityType: 'page',
                        entityId: page.id,
                      })
                    }
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-slate-100 dark:bg-slate-800/90'
                        : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {page.label}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {page.hint}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {normalizedSearch && fuzzyResults.totalCount === 0 && (
          <div className="py-7 text-center text-sm text-slate-500 dark:text-slate-400">
            {tr('No matching booking, customer, vehicle plate, driver, or page found.')}
          </div>
        )}
      </div>
    );
  };

  const quickSearchPortal = isQuickSearchOpen ? (
    <div
      className="fixed inset-0 z-[9999] bg-slate-900/45 backdrop-blur-[2px] flex items-start justify-center p-4 pt-[10vh]"
      onClick={() => setIsQuickSearchOpen(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl bg-white dark:bg-[#1a2438] border border-slate-200 dark:border-slate-700 kf-modal overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label={tr('Global Search')}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-100 dark:border-slate-700/75">
          <Search className="w-5 h-5 text-slate-400 shrink-0" />
          <input
            ref={quickSearchInputRef}
            type="text"
            value={quickSearchQuery}
            onChange={(e) => {
              setQuickSearchQuery(e.target.value);
              setActiveSearchIndex(0);
            }}
            onKeyDown={handleSearchInputKeyDown}
            placeholder={tr('Fuzzy search bookings, customers, plate numbers, drivers...')}
            className="flex-1 bg-transparent text-[15px] text-slate-900 dark:text-white placeholder:text-slate-400 outline-none"
          />
          {quickSearchQuery && (
            <button
              type="button"
              onClick={() => setQuickSearchQuery('')}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              aria-label={tr('Clear search')}
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsQuickSearchOpen(false)}
            className="px-2 py-1 rounded-md text-xs font-mono font-semibold text-slate-500 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
          >
            Esc
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3">
          {renderSearchResults()}
        </div>
      </div>
    </div>
  ) : null;

  const profileMenuPortal =
    isUserMenuOpen && currentUser ? (
      <div className="contents">
        <div
          className="fixed inset-0 z-[9998] bg-slate-900/40 backdrop-blur-[1px]"
          onClick={() => setIsUserMenuOpen(false)}
          aria-hidden="true"
        />
        <div
          className={
            isMobile
              ? 'fixed inset-x-0 bottom-0 z-[9999] max-h-[88vh] overflow-y-auto rounded-t-2xl bg-white dark:bg-[#1a2438] border-t border-slate-200 dark:border-slate-700 kf-modal p-5 space-y-4'
              : 'fixed z-[9999] w-[360px] max-h-[86vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#1a2438] border border-slate-200 dark:border-slate-700 kf-modal p-4 space-y-3'
          }
          style={
            !isMobile
              ? {
                  top: `${popoverPosition.top}px`,
                  right: `${popoverPosition.right}px`,
                }
              : undefined
          }
        >
          {/* MAIN ACCOUNT MENU VIEW */}
          {menuPanel === 'menu' && (
            <>
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-700/75">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-full overflow-hidden flex items-center justify-center font-semibold text-base shrink-0 border border-[#E9EDEF] dark:border-slate-700"
                    style={
                      !showGooglePhoto
                        ? { backgroundColor: `${activeHex}20`, color: activeHex }
                        : undefined
                    }
                  >
                    {showGooglePhoto ? (
                      <img
                        src={currentUser.avatar_url}
                        alt={currentUser.name}
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarError(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span>{userInitial}</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white truncate max-w-[175px]">
                        {currentUser.name}
                      </span>
                      {isSuper && (
                        <span className="text-xs font-medium accent-text">
                          · {tr('Platform Owner')}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono mt-0.5">
                      {currentUser.email}
                    </div>
                    {currentCompany && (
                      <div className="text-xs font-medium mt-1 flex items-center gap-1.5 truncate accent-text">
                        <Briefcase className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{currentCompany.name}</span>
                      </div>
                    )}
                  </div>
                </div>
                <button
                  onClick={() => setIsUserMenuOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  aria-label="Close account menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Quick Currency, Language & Screen Mode Toggle inside Profile Popover */}
              <div className="flex items-center justify-between gap-2 pb-1">
                <LocaleCurrencySwitcher currentTheme={currentTheme} compact />
                <button
                  type="button"
                  onClick={onToggleThemeMode}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#151e30] hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer shrink-0"
                  title={themeMode === 'dark' ? tr('Switch to Light mode') : tr('Switch to Dark mode')}
                  aria-label="Toggle light or dark mode"
                >
                  {themeMode === 'dark' ? (
                    <>
                      <Sun className="w-3.5 h-3.5 text-amber-400" />
                      <span>{tr('Light')}</span>
                    </>
                  ) : (
                    <>
                      <Moon className="w-3.5 h-3.5 text-slate-600" />
                      <span>{tr('Dark')}</span>
                    </>
                  )}
                </button>
              </div>

              {/* Alerts + Theme Shortcuts */}
              <div className="border border-slate-200/80 dark:border-slate-700/75 rounded-xl divide-y divide-slate-100 dark:divide-slate-700/50 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setMenuPanel('alerts')}
                  className="w-full px-3 py-2.5 bg-white dark:bg-[#1a2438] hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between gap-2 transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {unreadCount > 0 ? (
                      <BellRing className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    ) : (
                      <Bell className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-white">
                        {tr('Alerts & Updates')}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {unreadCount > 0 ? tr(`${unreadCount} unread updates`) : tr('All caught up')}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {unreadCount > 0 && (
                      <span className="text-xs font-mono font-semibold text-amber-600 dark:text-amber-400">
                        {unreadCount}
                      </span>
                    )}
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setMenuPanel('theme')}
                  className="w-full px-3 py-2.5 bg-white dark:bg-[#1a2438] hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between gap-2 transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Palette className="w-4 h-4 shrink-0" style={{ color: activeHex }} />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-white">
                        {tr('Screen & Colors')}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {currentTheme.name} · {tr(themeMode === 'dark' ? 'Dark' : 'Light')}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className="w-4 h-4 rounded-full border border-black/15 dark:border-white/20"
                      style={{ backgroundColor: activeHex }}
                    />
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </button>
              </div>

              {/* Super Admin Settings Section */}
              {isSuper && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-700/75 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {tr('Super Admin Settings')}
                    </span>
                    <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                      {tr('Owner Access')}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onOpenSuperAdminModule?.('settings');
                        setIsUserMenuOpen(false);
                      }}
                      className="px-3 py-2 rounded-lg text-xs font-medium bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-800 dark:text-slate-200 flex items-center gap-2 transition-colors"
                    >
                      <Settings className="w-3.5 h-3.5 shrink-0" style={{ color: activeHex }} />
                      <span className="truncate">{tr('Main Settings')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenSuperAdminModule?.('overview');
                        setIsUserMenuOpen(false);
                      }}
                      className="px-3 py-2 rounded-lg text-xs font-medium bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-800 dark:text-slate-200 flex items-center gap-2 transition-colors"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" style={{ color: activeHex }} />
                      <span className="truncate">{tr('Admin Desk')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenSuperAdminModule?.('companies');
                        setIsUserMenuOpen(false);
                      }}
                      className="px-3 py-2 rounded-lg text-xs font-medium bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-800 dark:text-slate-200 flex items-center gap-2 transition-colors"
                    >
                      <Building2 className="w-3.5 h-3.5 shrink-0" style={{ color: activeHex }} />
                      <span className="truncate">{tr('Companies')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenSuperAdminModule?.('admins');
                        setIsUserMenuOpen(false);
                      }}
                      className="px-3 py-2 rounded-lg text-xs font-medium bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-800 dark:text-slate-200 flex items-center gap-2 transition-colors"
                    >
                      <Users className="w-3.5 h-3.5 shrink-0" style={{ color: activeHex }} />
                      <span className="truncate">{tr('Admin Team')}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Multi-Company Switcher (visible when user belongs to 2+ companies) */}
              {companyMemberships.filter((m) => m.status === 'Active').length > 1 && onSwitchCompany && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-700/75 space-y-1.5">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center justify-between">
                    <span>{tr('Switch Company Workspace')}</span>
                    <span className="font-mono">{companyMemberships.filter((m) => m.status === 'Active').length}</span>
                  </div>
                  <div className="space-y-1 max-h-36 overflow-y-auto">
                    {companyMemberships
                      .filter((m) => m.status === 'Active')
                      .map((m) => {
                        const isActiveComp = m.company_id === currentCompany?.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              onSwitchCompany(m.company_id);
                              setIsUserMenuOpen(false);
                            }}
                            className={`w-full px-2.5 py-2 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors ${
                              isActiveComp
                                ? 'font-semibold accent-tint accent-text'
                                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <span className="truncate">{m.company_name || m.company_id}</span>
                            <span className="text-[11px] opacity-75 shrink-0">{ROLE_LABELS[m.role] || m.role}</span>
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Switch Role View */}
              <details className="pt-2 border-t border-slate-100 dark:border-slate-700/75 group">
                <summary className="py-1 text-xs font-medium text-slate-500 dark:text-slate-400 cursor-pointer list-none flex items-center justify-between hover:text-slate-900 dark:hover:text-white">
                  <span>{tr(`Switch View (${ROLE_NAMES[currentUser.role] || currentUser.role})`)}</span>
                  <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
                </summary>
                <div className="mt-2 grid grid-cols-2 gap-1 max-h-48 overflow-y-auto">
                  {(
                    [
                      ...COMPANY_STAFF_ROLES.map((r) => ({ role: r as UserRole, label: ROLE_LABELS[r] })),
                      ...(isSuper ? [{ role: 'superadmin' as UserRole, label: ROLE_LABELS.superadmin }] : []),
                    ]
                  ).map(({ role: r, label }) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => {
                        onSwitchRole?.(r);
                        setIsUserMenuOpen(false);
                      }}
                      className={`px-2.5 py-2 rounded-lg text-xs flex items-center justify-between transition-colors ${
                        currentUser.role === r
                          ? 'font-semibold accent-tint accent-text'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="truncate">{tr(label)}</span>
                      {currentUser.role === r && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  ))}
                </div>
              </details>

              {/* Google Account & Sign Out */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-700/75 space-y-2">
                {onLoginWithGoogle && (
                  <button
                    type="button"
                    onClick={() => {
                      onLoginWithGoogle();
                      setIsUserMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 border border-slate-200 dark:border-slate-700 transition-colors"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                    </svg>
                    <span>{tr(showGooglePhoto ? 'Switch Google Account' : 'Continue with Google')}</span>
                  </button>
                )}

                {onLogout && (
                  <button
                    type="button"
                    onClick={() => {
                      onLogout();
                      setIsUserMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 rounded-lg text-sm font-medium text-red-600 dark:text-red-400 border border-slate-200 dark:border-slate-700 hover:bg-red-50/70 dark:hover:bg-red-500/10 flex items-center justify-center gap-2 transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>{tr('Sign Out')}</span>
                  </button>
                )}
              </div>
            </>
          )}

          {/* ALERTS SUB-PANEL */}
          {menuPanel === 'alerts' && (
            <>
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700/75 pb-3">
                <button
                  type="button"
                  onClick={() => setMenuPanel('menu')}
                  className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>{tr('Back')}</span>
                </button>
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tr(`Alerts (${unreadCount})`)}
                </div>
                {unreadCount > 0 ? (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="text-xs font-medium accent-text hover:underline flex items-center gap-1"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>{tr('Read all')}</span>
                  </button>
                ) : (
                  <span className="w-12" />
                )}
              </div>

              <div className="grid grid-cols-5 gap-1 text-xs">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'flight', label: 'Flights' },
                    { id: 'maintenance', label: 'Repairs' },
                    { id: 'payment', label: 'Money' },
                    { id: 'dispatch', label: 'Drivers' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setNotificationFilter(f.id)}
                    className={`py-1.5 px-1 rounded-md text-center truncate border transition-colors cursor-pointer ${
                      notificationFilter === f.id
                        ? 'accent-bg border-transparent font-semibold'
                        : 'bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {tr(f.label)}
                  </button>
                ))}
              </div>

              <div className="border border-slate-200/80 dark:border-slate-700/75 rounded-xl divide-y divide-slate-100 dark:divide-slate-700/50 max-h-80 overflow-y-auto">
                {filteredNotifications.length === 0 ? (
                  <div className="text-center py-6 text-sm text-slate-500 dark:text-slate-400">
                    {tr('No alerts here.')}
                  </div>
                ) : (
                  filteredNotifications.map((notif) => {
                    const getCategoryIcon = () => {
                      switch (notif.category) {
                        case 'flight':
                          return <Plane className="w-4 h-4 text-blue-600 dark:text-blue-400" />;
                        case 'maintenance':
                          return <Wrench className="w-4 h-4 text-red-600 dark:text-red-400" />;
                        case 'payment':
                          return <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
                        case 'dispatch':
                          return <ShieldCheck className="w-4 h-4 accent-text" />;
                        default:
                          return <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
                      }
                    };

                    return (
                      <div
                        key={notif.id}
                        onClick={() => handleNotificationClick(notif.targetTab, notif.id)}
                        className={`p-3 cursor-pointer flex items-start gap-2.5 transition-colors ${
                          notif.read
                            ? 'bg-white dark:bg-[#1a2438] opacity-75 hover:opacity-100'
                            : 'bg-slate-50/80 dark:bg-[#151e30]'
                        }`}
                      >
                        <div className="mt-0.5 shrink-0">{getCategoryIcon()}</div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <h5 className="text-sm font-medium text-slate-900 dark:text-white truncate">
                              {notif.title}
                            </h5>
                            <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0 font-mono">
                              {notif.time}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            {notif.description}
                          </p>
                          <div className="flex items-center justify-between mt-2">
                            <span className="text-xs font-medium accent-text hover:underline">
                              {tr('Open')}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => handleToggleRead(notif.id, e)}
                              className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                            >
                              {tr(notif.read ? 'Mark unread' : 'Mark read')}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}

          {/* THEME & COLORS SUB-PANEL */}
          {menuPanel === 'theme' && (
            <>
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700/75 pb-3">
                <button
                  type="button"
                  onClick={() => setMenuPanel('menu')}
                  className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>{tr('Back')}</span>
                </button>
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tr('Screen & Colors')}
                </div>
                <button
                  type="button"
                  onClick={() => setIsUserMenuOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {tr('Screen Mode')}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (themeMode !== 'light') onToggleThemeMode();
                    }}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                      themeMode === 'light'
                        ? 'accent-bg border-transparent shadow-xs'
                        : 'bg-white dark:bg-[#151e30] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <Sun className="w-4 h-4" />
                    <span>{tr('Light')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (themeMode !== 'dark') onToggleThemeMode();
                    }}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                      themeMode === 'dark'
                        ? 'accent-bg border-transparent shadow-xs'
                        : 'bg-white dark:bg-[#151e30] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <Moon className="w-4 h-4" />
                    <span>{tr('Dark')}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                  {tr('Accent color')}
                </span>

                <div className="border border-slate-200/80 dark:border-slate-700/75 rounded-xl divide-y divide-slate-100 dark:divide-slate-700/50 overflow-hidden">
                  {COLOR_THEMES.map((t) => {
                    const isSelected = t.id === currentTheme.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onSelectAccentColor(t.id)}
                        className={`w-full flex items-center gap-3 px-3 py-2 text-left text-sm transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-slate-50 dark:bg-[#151e30] font-medium text-slate-900 dark:text-white'
                            : 'bg-white dark:bg-[#1a2438] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <span
                          className="w-[18px] h-[18px] rounded-full shrink-0 border border-black/15 dark:border-white/20"
                          style={{ backgroundColor: themeMode === 'dark' ? t.darkHex : t.hex }}
                        />
                        <span className="flex-1">{t.name}</span>
                        {isSelected && (
                          <span className="text-xs font-medium accent-text">
                            {tr('Selected')}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    ) : null;

  return (
    <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#151e30]/95 backdrop-blur-sm border-b border-[#E9EDEF] dark:border-slate-700/75 px-4 sm:px-6 lg:px-8 pt-3 pb-0 transition-colors">
      <div className="flex items-center justify-between gap-3 sm:gap-4 pb-3">
        {/* Left: Drawer menu (mobile/tablet) + Desktop Sidebar Toggle + Page Title */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 -ml-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer"
            aria-label="Open all pages menu"
            title="All pages"
          >
            <Menu className="w-5 h-5" />
          </button>

          {onToggleDesktopSidebar && (
            <button
              type="button"
              onClick={onToggleDesktopSidebar}
              className="hidden lg:inline-flex items-center justify-center p-2 -ml-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer shrink-0"
              aria-label={isDesktopSidebarHidden ? tr('Show side menu') : tr('Hide side menu')}
              title={isDesktopSidebarHidden ? tr('Show side menu') : tr('Hide side menu')}
            >
              {isDesktopSidebarHidden ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          )}

          {isDesktopSidebarHidden && (
            <div className="hidden lg:flex items-center pr-2 border-r border-slate-200 dark:border-slate-700/75 shrink-0">
              <ModokaLinkaLogo variant="full" size="sm" />
            </div>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
              <h1 className="text-lg sm:text-[26px] font-black font-display tracking-tight text-[#111B21] dark:text-white truncate">
                {currentTab === 'super-admin' ? (
                  <>
                    <span className="sm:hidden">ModokaLinka</span>
                    <span className="hidden sm:inline">{tr(currentTabInfo.title)}</span>
                  </>
                ) : (
                  tr(currentTabInfo.title)
                )}
              </h1>
              <span
                className={`hidden sm:inline-flex items-center text-xs font-semibold px-2 py-0.5 rounded-md whitespace-nowrap shrink-0 ${
                  isDemoMode
                    ? 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15'
                    : 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15'
                }`}
              >
                {tr(isDemoMode ? 'Demo Sandbox' : 'Live')}
              </span>
            </div>
            <p className="hidden xl:block text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {tr(currentTabInfo.subtitle)}
            </p>
          </div>
        </div>

        {/* Right Actions: Quick Search (Cmd+K), Booking Website, New Booking, Profile */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsQuickSearchOpen(true)}
            className="md:hidden w-10 h-10 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label={tr('Search bookings, customers, vehicle plates')}
            title={tr('Search')}
          >
            <Search className="w-4 h-4" />
          </button>

          <div ref={inlineSearchContainerRef} className="hidden md:block relative">
            <div className="flex items-center gap-2 px-3 py-1.5 text-sm bg-slate-50 dark:bg-[#1a2438] border border-slate-200 dark:border-slate-700 focus-within:border-slate-400 dark:focus-within:border-slate-500 rounded-xl transition-all w-52 lg:w-64 xl:w-72 focus-within:w-72 xl:focus-within:w-80">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                ref={inlineSearchInputRef}
                type="text"
                value={quickSearchQuery}
                onFocus={() => {
                  setIsInlineSearchFocused(true);
                  setActiveSearchIndex(0);
                }}
                onChange={(e) => {
                  setQuickSearchQuery(e.target.value);
                  setIsInlineSearchFocused(true);
                  setActiveSearchIndex(0);
                }}
                onKeyDown={handleSearchInputKeyDown}
                placeholder={tr('Search bookings, customers, plates...')}
                aria-label={tr('Global search')}
                className="flex-1 min-w-0 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none"
              />
              {quickSearchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuickSearchQuery('');
                    inlineSearchInputRef.current?.focus();
                  }}
                  className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                  aria-label={tr('Clear search')}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsQuickSearchOpen(true)}
                  className="text-[11px] font-mono font-semibold text-slate-400 dark:text-slate-400 bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 rounded cursor-pointer shrink-0"
                  title={tr('Open search modal (Ctrl+K)')}
                >
                  ⌘K
                </button>
              )}
            </div>

            {isInlineSearchFocused && (
              <div className="absolute right-0 top-full mt-2 w-[380px] lg:w-[440px] max-h-[65vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#1a2438] border border-slate-200 dark:border-slate-700 shadow-xl z-50 p-3">
                {renderSearchResults()}
              </div>
            )}
          </div>

          <button
            onClick={onOpenStorefront}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#1a2438] hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            title={tr('Share your booking website')}
          >
            <Share2 className="w-4 h-4" style={{ color: activeHex }} />
            <span className="hidden xl:inline">{tr('Booking Website')}</span>
          </button>

          <button
            onClick={onOpenNewBooking}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-sm font-bold rounded-xl accent-bg hover:opacity-95 transition-opacity whitespace-nowrap cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">{tr('New Booking')}</span>
            <span className="sm:hidden">{tr('Book')}</span>
          </button>

          {currentUser && (
            <button
              ref={profileButtonRef}
              onClick={() => {
                if (!isUserMenuOpen) updatePopoverPosition();
                setIsUserMenuOpen(!isUserMenuOpen);
              }}
              className="relative w-10 h-10 rounded-full p-0.5 bg-white dark:bg-[#1a2438] border border-[#E9EDEF] dark:border-slate-700 hover:ring-2 hover:ring-[#22C55E]/40 transition-all cursor-pointer flex items-center justify-center shrink-0"
              title={`${currentUser.name} · Account, Alerts, Theme & Settings`}
              aria-label="Open account menu"
              aria-expanded={isUserMenuOpen}
            >
              <div
                className="w-full h-full rounded-full overflow-hidden flex items-center justify-center font-bold text-sm"
                style={
                  !showGooglePhoto
                    ? { backgroundColor: `${activeHex}20`, color: activeHex }
                    : undefined
                }
              >
                {showGooglePhoto ? (
                  <img
                    src={currentUser.avatar_url}
                    alt={currentUser.name}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>{userInitial}</span>
                )}
              </div>
              {unreadCount > 0 && (
                <span
                  className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-500 border-2 border-white dark:border-[#151e30]"
                  title={`${unreadCount} unread alerts`}
                />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Persistent Sticky Top Navigation + Global Currency/Language Switcher (Desktop & Tablet) */}
      {onNavigateTab && (
        <nav
          aria-label="Quick page navigation"
          className="hidden md:flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-700/75 pt-1"
        >
          <div className="flex flex-wrap items-center gap-1">
            {quickNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigateTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-sm border-b-2 transition-colors whitespace-nowrap ${
                    isActive
                      ? 'font-medium text-slate-900 dark:text-white'
                      : 'font-normal text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border-transparent'
                  }`}
                  style={isActive ? { borderBottomColor: activeHex } : undefined}
                >
                  <Icon
                    className="w-4 h-4 shrink-0"
                    style={isActive ? { color: activeHex } : undefined}
                  />
                  <span>{tr(item.label)}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={onOpenMobileMenu}
              className={`lg:hidden inline-flex items-center gap-1.5 px-2.5 py-2 text-sm border-b-2 transition-colors whitespace-nowrap ${
                isSecondaryTab
                  ? 'font-medium text-slate-900 dark:text-white'
                  : 'font-normal text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border-transparent'
              }`}
              style={isSecondaryTab ? { borderBottomColor: activeHex } : undefined}
            >
              <LayoutGrid
                className="w-4 h-4 shrink-0"
                style={isSecondaryTab ? { color: activeHex } : undefined}
              />
              <span>{tr('All Pages')}</span>
            </button>
          </div>

          <LocaleCurrencySwitcher currentTheme={currentTheme} compact className="py-1" />
        </nav>
      )}

      {typeof document !== 'undefined' && profileMenuPortal && createPortal(profileMenuPortal, document.body)}
      {typeof document !== 'undefined' && quickSearchPortal && createPortal(quickSearchPortal, document.body)}
    </header>
  );
};
