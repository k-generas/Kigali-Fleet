/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useFleetStore } from './store/useFleetStore';
import { Sidebar } from './components/Sidebar';
import { TopHeader } from './components/TopHeader';
import { MobileAppBottomNav } from './components/MobileAppBottomNav';
import { OverviewView } from './components/OverviewView';
import { CalendarTimelineView } from './components/CalendarTimelineView';
import { VehiclesView } from './components/VehiclesView';
import { DriversView } from './components/DriversView';
import { BookingsView } from './components/BookingsView';
import { TiersView } from './components/TiersView';
import { PublicStorefrontView } from './components/PublicStorefrontView';
import { AfricasTalkingSimulator } from './components/AfricasTalkingSimulator';
import { NewBookingModal } from './components/NewBookingModal';
import { SMSDispatchModal } from './components/SMSDispatchModal';
import { LandingPageView } from './components/LandingPageView';
import { CompaniesDirectoryView } from './components/CompaniesDirectoryView';
import { SolutionsPageView } from './components/SolutionsPageView';
import { ResourcesPageView } from './components/ResourcesPageView';
import { LoginView } from './components/LoginView';
import { RegisterView } from './components/RegisterView';
import { ForgotPasswordModal } from './components/ForgotPasswordModal';
import { StorefrontModal } from './components/StorefrontModal';
import { DispatchView } from './components/DispatchView';
import { CustomersView } from './components/CustomersView';
import { PaymentsView } from './components/PaymentsView';
import { ReportsView } from './components/ReportsView';
import { MaintenanceView } from './components/MaintenanceView';
import { SuperAdminView } from './components/SuperAdminView';
import { SettingsView } from './components/SettingsView';
import { HandoversView } from './components/HandoversView';
import { ExpensesView } from './components/ExpensesView';
import { TasksView } from './components/TasksView';
import { DriverPortalView } from './components/DriverPortalView';
import { EmailNotificationsView } from './components/EmailNotificationsView';
import { RentalAgreementModal } from './components/RentalAgreementModal';
import { Booking, SuperAdminModuleId, Vehicle } from './types';
import { RotateCcw, ShieldAlert, Car, MailCheck, RefreshCw, Sparkles, Lock, AlertTriangle, Wrench, X } from 'lucide-react';
import { isSuperAdminUser } from './utils/auth';
import { I18nProvider, translateText } from './utils/i18n';
import { canAccessTab, isRecordVisibleToUserBranch, PUBLIC_TABS } from './utils/rbac';
import { ModokaLinkaLogo } from './components/ModokaLinkaLogo';
import { INITIAL_COMPANY, INITIAL_VEHICLES } from './data/seedData';
import { WhatsAppIcon, WhatsAppInquiryModal } from './components/WhatsAppInquiryModal';
import {
  PLATFORM_SUPPORT_EMAIL,
  PLATFORM_SUPPORT_PHONE_DISPLAY,
  PLATFORM_SUPPORT_WHATSAPP_DIGITS,
} from './utils/support';

const VALID_TABS = [
  'landing',
  'companies',
  'solutions',
  'resources',
  'login',
  'register',
  'overview',
  'calendar',
  'vehicles',
  'maintenance',
  'drivers',
  'bookings',
  'dispatch',
  'driver-portal',
  'notifications',
  'handovers',
  'expenses',
  'tasks',
  'customers',
  'payments',
  'reports',
  'simulator',
  'storefront',
  'pricing',
  'settings',
  'super-admin',
];

function getTabFromLocation(): string {
  if (typeof window === 'undefined') return 'landing';
  try {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    if (tabParam && VALID_TABS.includes(tabParam)) {
      return tabParam;
    }
    const hash = window.location.hash.replace('#', '');
    if (hash && VALID_TABS.includes(hash)) {
      return hash;
    }
    const path = window.location.pathname.toLowerCase();
    if (path.includes('/login') || path.includes('/signin')) {
      return 'login';
    }
    if (path.includes('/register') || path.includes('/signup')) {
      return 'register';
    }
    if (path.includes('/companies') || path.includes('/directory')) {
      return 'companies';
    }
    if (path.includes('/solutions')) {
      return 'solutions';
    }
    if (path.includes('/resources') || path.includes('/guides')) {
      return 'resources';
    }
    if (path.includes('/rent') || path.includes('/storefront') || path.includes('/book')) {
      return 'storefront';
    }
    if (path.includes('/reports')) {
      return 'reports';
    }
    if (path.includes('/maintenance') || path.includes('/workshop') || path.includes('/repairs')) {
      return 'maintenance';
    }
    if (path.includes('/settings') || path.includes('/employees') || path.includes('/team')) {
      return 'settings';
    }
    if (path.includes('/super-admin') || path.includes('/superadmin') || path.includes('/admin')) {
      return 'super-admin';
    }
    if (path.includes('/app') || path.includes('/dashboard') || path.includes('/overview')) {
      return 'overview';
    }
  } catch (err) {
    console.error('Error reading location tab:', err);
  }
  return 'landing';
}

export default function App() {
  const store = useFleetStore();

  const [currentTab, setCurrentTab] = useState<string>(() => getTabFromLocation());
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isDesktopSidebarHidden, setIsDesktopSidebarHidden] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('modokalinka_sidebar_hidden') === 'true';
    } catch {
      return false;
    }
  });
  const [isNewBookingOpen, setIsNewBookingOpen] = useState(false);
  const [selectedVehicleForBooking, setSelectedVehicleForBooking] = useState<string | undefined>();
  const [selectedDateForBooking, setSelectedDateForBooking] = useState<string | undefined>();
  const [isStorefrontOpen, setIsStorefrontOpen] = useState(false);
  const [isForgotPasswordOpen, setIsForgotPasswordOpen] = useState(false);
  const [smsDispatchBookingId, setSmsDispatchBookingId] = useState<string | null>(null);
  const [isRentalAgreementOpen, setIsRentalAgreementOpen] = useState(false);
  const [agreementBooking, setAgreementBooking] = useState<Booking | null>(null);
  const [agreementVehicle, setAgreementVehicle] = useState<Vehicle | null>(null);
  const [requestedAdminModule, setRequestedAdminModule] = useState<SuperAdminModuleId | null>(null);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<string | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [quickCreateTrigger, setQuickCreateTrigger] = useState<{
    tab: 'payments' | 'expenses' | 'maintenance';
    nonce: number;
  } | null>(null);
  const [searchDeepLink, setSearchDeepLink] = useState<{
    tab: string;
    query: string;
    nonce: number;
  } | null>(null);
  const [isBrowserOnline, setIsBrowserOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );
  const [dismissedMaintBannerSig, setDismissedMaintBannerSig] = useState<string | null>(null);
  const [catalogBannerBusy, setCatalogBannerBusy] = useState(false);
  const [catalogBannerNotice, setCatalogBannerNotice] = useState<string | null>(null);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    const onOnline = () => setIsBrowserOnline(true);
    const onOffline = () => setIsBrowserOnline(false);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const toggleDesktopSidebar = useCallback(() => {
    setIsDesktopSidebarHidden((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('modokalinka_sidebar_hidden', String(next));
      } catch {
        // Safe storage fallback
      }
      return next;
    });
  }, []);

  const handleOpenRentalAgreement = (booking: Booking, vehicle: Vehicle) => {
    setAgreementBooking(booking);
    setAgreementVehicle(vehicle);
    setIsRentalAgreementOpen(true);
  };

  // Sync tab changes to URL search params so browser address bar can be copied/shared
  const handleSelectTab = useCallback((tab: string) => {
    setCurrentTab(tab);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('tab', tab);
        window.history.pushState({ tab }, '', url.toString());
      } catch (e) {
        // Safe fallback
      }
    }
  }, []);

  // Listen to browser Back / Forward buttons and deep-link navigation
  useEffect(() => {
    const onLocationChange = () => {
      const activeTab = getTabFromLocation();
      setCurrentTab(activeTab);
    };

    window.addEventListener('popstate', onLocationChange);
    window.addEventListener('hashchange', onLocationChange);

    return () => {
      window.removeEventListener('popstate', onLocationChange);
      window.removeEventListener('hashchange', onLocationChange);
    };
  }, []);

  const handleOpenBooking = (vehicleId?: string, date?: string) => {
    setSelectedVehicleForBooking(vehicleId);
    setSelectedDateForBooking(date);
    setIsNewBookingOpen(true);
  };

  const handleSelectDispatch = (bookingId: string) => {
    setSmsDispatchBookingId(bookingId);
  };

  const handleQuickAction = useCallback(
    (action: 'payment' | 'expense' | 'maintenance' | 'booking') => {
      if (action === 'booking') {
        setSelectedVehicleForBooking(undefined);
        setSelectedDateForBooking(undefined);
        setIsNewBookingOpen(true);
        return;
      }
      const targetTab =
        action === 'payment' ? 'payments' : action === 'expense' ? 'expenses' : 'maintenance';
      setQuickCreateTrigger({ tab: targetTab, nonce: Date.now() });
      handleSelectTab(targetTab);
    },
    [handleSelectTab]
  );

  const handleGlobalSearchSelect = useCallback(
    (target: {
      tab: string;
      query?: string;
      entityType: 'booking' | 'customer' | 'vehicle' | 'driver' | 'page';
      entityId: string;
    }) => {
      if (target.query) {
        setSearchDeepLink({ tab: target.tab, query: target.query, nonce: Date.now() });
      }
      handleSelectTab(target.tab);
    },
    [handleSelectTab]
  );

  const activeDispatchBooking = store.bookings.find((b) => b.id === smsDispatchBookingId) || null;
  const activeDispatchDriver = activeDispatchBooking
    ? store.drivers.find((d) => d.id === activeDispatchBooking.driver_id) || null
    : null;
  const activeDispatchVehicle = activeDispatchBooking
    ? store.vehicles.find((v) => v.id === activeDispatchBooking.vehicle_id) || null
    : null;

  const branchScopedVehicles = store.vehicles.filter((v) =>
    isRecordVisibleToUserBranch(store.currentUser, v.branch_id)
  );
  const branchScopedDrivers = store.drivers.filter((d) =>
    isRecordVisibleToUserBranch(store.currentUser, d.branch_id)
  );
  const branchScopedBookings = store.bookings.filter((b) =>
    isRecordVisibleToUserBranch(store.currentUser, b.branch_id)
  );
  const branchScopedDispatch = store.dispatchAssignments.filter((a) =>
    isRecordVisibleToUserBranch(store.currentUser, a.branch_id)
  );
  const branchScopedMaintenanceAlerts = useMemo(() => {
    const scopedVehicleIds = new Set(branchScopedVehicles.map((v) => v.id));
    return store.maintenanceDueAlerts.filter((alert) => scopedVehicleIds.has(alert.vehicleId));
  }, [store.maintenanceDueAlerts, branchScopedVehicles]);
  const maintAlertBannerSig = useMemo(
    () => branchScopedMaintenanceAlerts.map((a) => a.id).join(','),
    [branchScopedMaintenanceAlerts]
  );

  const isTenantAccountSuspended =
    !store.isDemoMode &&
    store.isAuthenticated &&
    !isSuperAdminUser(store.currentUser) &&
    ((store.currentCompany.status &&
      ['Suspended', 'Closed', 'Inactive'].includes(store.currentCompany.status)) ||
      (store.currentUser.status && ['Deactivated', 'Suspended'].includes(store.currentUser.status)));

  const renderView = () => {
    if (currentTab === 'login') {
      return (
        <div className="min-h-screen bg-[#F0F2F5] dark:bg-[#111927] text-[#111B21] dark:text-slate-100 font-sans antialiased">
        <LoginView
          onLoginSuccess={(isSuper) => handleSelectTab(isSuper ? 'super-admin' : 'overview')}
          onNavigateToRegister={() => handleSelectTab('register')}
          onNavigateToLanding={() => handleSelectTab('landing')}
          onOpenForgotPassword={() => setIsForgotPasswordOpen(true)}
          currentTheme={store.currentTheme}
          accentColorId={store.accentColorId}
          onSelectAccentColor={store.setAccentColor}
          themeMode={store.theme}
          onToggleThemeMode={store.toggleTheme}
          users={store.users}
          onSelectUser={store.enterDemoMode}
          onLoginWithGoogle={store.loginWithGoogle}
          onLoginWithCredentials={store.loginWithCredentials}
          onCreateUserAccount={store.createUserAccount}
          onLogFailedLogin={store.logFailedLoginAttempt}
        />

        <ForgotPasswordModal
          isOpen={isForgotPasswordOpen}
          onClose={() => setIsForgotPasswordOpen(false)}
          currentTheme={store.currentTheme}
          onSendResetEmail={store.sendPasswordReset}
        />
      </div>
    );
  }

  if (currentTab === 'register') {
    return (
      <div className="min-h-screen bg-[#F0F2F5] dark:bg-[#111927] text-[#111B21] dark:text-slate-100 font-sans antialiased">
        <RegisterView
          onRegisterSuccess={() => handleSelectTab('overview')}
          onNavigateToLogin={() => handleSelectTab('login')}
          onNavigateToLanding={() => handleSelectTab('landing')}
          currentTheme={store.currentTheme}
          accentColorId={store.accentColorId}
          onSelectAccentColor={store.setAccentColor}
          themeMode={store.theme}
          onToggleThemeMode={store.toggleTheme}
          onRegisterCompany={store.registerCompany}
          onLoginWithGoogle={store.loginWithGoogle}
        />
      </div>
    );
  }

  if (currentTab === 'landing') {
    return (
      <div className="min-h-screen bg-[#F0F2F5] dark:bg-[#111927] text-[#111B21] dark:text-slate-100 font-sans antialiased">
        <LandingPageView
          onEnterApp={() => handleSelectTab('overview')}
          onOpenStorefront={() => handleSelectTab('storefront')}
          onSelectTab={handleSelectTab}
          currentTheme={store.currentTheme}
          accentColorId={store.accentColorId}
          onSelectAccentColor={store.setAccentColor}
          themeMode={store.theme}
          onToggleThemeMode={store.toggleTheme}
          vehicles={store.vehicles}
          drivers={store.drivers}
          bookings={store.bookings}
        />

        {/* Booking Modal */}
        <NewBookingModal
          isOpen={isNewBookingOpen}
          onClose={() => {
            setIsNewBookingOpen(false);
            setSelectedVehicleForBooking(undefined);
            setSelectedDateForBooking(undefined);
          }}
          vehicles={store.vehicles}
          drivers={store.drivers}
          existingBookings={store.bookings}
          maintenance={store.maintenance}
          onSubmitBooking={store.addBooking}
          initialVehicleId={selectedVehicleForBooking}
          initialDate={selectedDateForBooking}
          currentTheme={store.currentTheme}
        />

        {/* Driver SMS Modal */}
        <SMSDispatchModal
          isOpen={!!smsDispatchBookingId}
          onClose={() => setSmsDispatchBookingId(null)}
          booking={activeDispatchBooking}
          driver={activeDispatchDriver}
          vehicle={activeDispatchVehicle}
          onConfirmDispatch={(bkId, lang) => {
            store.dispatchDriverSMS(bkId, lang);
          }}
          onSendRealSms={store.sendRealSmsMessage}
          currentTheme={store.currentTheme}
        />

        {/* Share Booking Link Modal */}
        <StorefrontModal
          isOpen={isStorefrontOpen}
          onClose={() => setIsStorefrontOpen(false)}
          onNavigateToStorefront={() => handleSelectTab('storefront')}
          currentTheme={store.currentTheme}
          currentCompany={store.currentCompany}
        />
      </div>
    );
  }

  if (currentTab === 'companies') {
    return (
      <div className="min-h-screen bg-[#F0F2F5] dark:bg-[#111927] text-[#111B21] dark:text-slate-100 font-sans antialiased">
        <CompaniesDirectoryView
          onSelectTab={handleSelectTab}
          onOpenStorefront={() => handleSelectTab('storefront')}
          themeMode={store.theme}
          onToggleThemeMode={store.toggleTheme}
          currentTheme={store.currentTheme}
        />
      </div>
    );
  }

  if (currentTab === 'solutions') {
    return (
      <div className="min-h-screen bg-[#F0F2F5] dark:bg-[#111927] text-[#111B21] dark:text-slate-100 font-sans antialiased">
        <SolutionsPageView
          onSelectTab={handleSelectTab}
          onOpenStorefront={() => handleSelectTab('storefront')}
          themeMode={store.theme}
          onToggleThemeMode={store.toggleTheme}
          currentTheme={store.currentTheme}
        />
      </div>
    );
  }

  if (currentTab === 'resources') {
    return (
      <div className="min-h-screen bg-[#F0F2F5] dark:bg-[#111927] text-[#111B21] dark:text-slate-100 font-sans antialiased">
        <ResourcesPageView
          onSelectTab={handleSelectTab}
          onOpenStorefront={() => handleSelectTab('storefront')}
          themeMode={store.theme}
          onToggleThemeMode={store.toggleTheme}
          currentTheme={store.currentTheme}
        />
      </div>
    );
  }

  if (currentTab === 'storefront') {
    const urlCompanyParam =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('company')?.trim() || ''
        : '';
    const isExplicitShowcaseUrl =
      urlCompanyParam === INITIAL_COMPANY.id ||
      urlCompanyParam === INITIAL_COMPANY.slug ||
      urlCompanyParam === 'kigali-safari-express';
    const storefrontCompany =
      isExplicitShowcaseUrl && store.currentCompany.id !== INITIAL_COMPANY.id
        ? INITIAL_COMPANY
        : store.currentCompany;
    const isShowcaseCompany =
      storefrontCompany.id === INITIAL_COMPANY.id ||
      storefrontCompany.slug === INITIAL_COMPANY.slug;
    const liveCompanyVehicles = store.vehicles.filter(
      (v) => (v.company_id || storefrontCompany.id) === storefrontCompany.id
    );
    const storefrontVehicles = store.isSharedStorefrontLoading
      ? []
      : isShowcaseCompany && liveCompanyVehicles.length === 0
      ? INITIAL_VEHICLES
      : liveCompanyVehicles;

    return (
      <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#F0F2F5] dark:bg-[#111927] text-[#111B21] dark:text-slate-100 font-sans antialiased">
        {store.isDemoMode && storefrontCompany.id === INITIAL_COMPANY.id && (
          <div className="bg-[#075E54] text-white border-b border-[#064E46] px-4 py-2 text-xs sm:text-sm flex flex-wrap items-center justify-center gap-x-4 gap-y-1 print:hidden">
            <span className="text-emerald-100">
              {translateText('Sample booking page — test reserving a car below.', store.language)}
            </span>
            <div className="flex items-center gap-3 shrink-0 font-semibold">
              <button
                type="button"
                onClick={() => handleSelectTab('login')}
                className="text-white hover:underline cursor-pointer"
              >
                {translateText('Sign in', store.language)}
              </button>
              <span aria-hidden="true" className="text-emerald-300/60">·</span>
              <button
                type="button"
                onClick={() => handleSelectTab('register')}
                className="text-emerald-200 hover:text-white hover:underline cursor-pointer"
              >
                {translateText('Register Company', store.language)}
              </button>
            </div>
          </div>
        )}
        <PublicStorefrontView
          vehicles={storefrontVehicles}
          isLoading={store.isSharedStorefrontLoading}
          drivers={store.drivers}
          bookings={store.bookings}
          currentTheme={store.currentTheme}
          accentColorId={store.accentColorId}
          onSelectAccentColor={store.setAccentColor}
          themeMode={store.theme}
          onToggleThemeMode={store.toggleTheme}
          currentCompany={storefrontCompany}
          companySettings={store.settings}
          onCompleteClientBooking={store.addBooking}
          onSubmitSupportTicket={store.addSupportTicket}
          onSubmitQuoteRequest={store.submitQuoteRequest}
          onReturnToManager={(newId) => handleSelectTab(newId ? 'bookings' : 'overview')}
          onOpenPlatformRegister={() => handleSelectTab('register')}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F0F2F5] dark:bg-[#111927] text-[#111B21] dark:text-slate-100 flex font-sans antialiased">
      {/* 1. Left Sidebar Navigation Menu */}
      <Sidebar
        currentTab={currentTab}
        onSelectTab={handleSelectTab}
        onOpenNewBooking={() => handleOpenBooking()}
        onOpenStorefront={() => setIsStorefrontOpen(true)}
        currentTheme={store.currentTheme}
        accentColorId={store.accentColorId}
        onSelectAccentColor={store.setAccentColor}
        themeMode={store.theme}
        onToggleThemeMode={store.toggleTheme}
        onResetDemoData={store.resetToDefaults}
        isOpenMobile={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
        isHiddenDesktop={isDesktopSidebarHidden}
        onToggleDesktopHidden={toggleDesktopSidebar}
        vehicles={store.vehicles}
        drivers={store.drivers}
        bookings={store.bookings}
        customers={store.customers}
        currentUser={store.currentUser}
        currentCompany={store.currentCompany}
      />

      {/* 2. Main Workspace Layout (Full width across phone, tablet, and PC; side menu collapsible on desktop) */}
      <div className="flex-1 flex flex-col min-w-0">
        {gmpQuotaExceeded && (
          <div className="sticky top-0 z-50 bg-amber-50 dark:bg-amber-950/90 border-b border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-100 px-4 py-2.5 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                The shared Google Maps demo key reached its daily quota. Showing live coordinate grid fallback.
              </span>
            </div>
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold underline hover:opacity-80 shrink-0"
            >
              Configure your own API key
            </a>
          </div>
        )}

        {/* Top Header with Breadcrumb, Quick Search, Theme Dropdown & Light/Dark */}
        <TopHeader
          currentTab={currentTab}
          onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
          isDesktopSidebarHidden={isDesktopSidebarHidden}
          onToggleDesktopSidebar={toggleDesktopSidebar}
          onOpenNewBooking={() => handleOpenBooking()}
          onOpenStorefront={() => setIsStorefrontOpen(true)}
          currentTheme={store.currentTheme}
          accentColorId={store.accentColorId}
          onSelectAccentColor={store.setAccentColor}
          themeMode={store.theme}
          onToggleThemeMode={store.toggleTheme}
          activeTierName={store.activeTier.name}
          currentUser={store.currentUser}
          currentCompany={store.currentCompany}
          companyMemberships={store.companyMemberships}
          onSwitchCompany={store.switchUserCompany}
          vehicles={branchScopedVehicles}
          drivers={branchScopedDrivers}
          bookings={branchScopedBookings}
          customers={store.customers}
          onSwitchRole={store.switchRole}
          isDemoMode={store.isDemoMode}
          isFirebaseConnected={store.isFirebaseConnected}
          onLoginWithGoogle={store.loginWithGoogle}
          onNavigateTab={handleSelectTab}
          onGlobalSearchSelect={handleGlobalSearchSelect}
          onOpenSuperAdminModule={(mod) => {
            if (!isSuperAdminUser(store.currentUser)) {
              handleSelectTab('login');
              return;
            }
            setRequestedAdminModule(mod);
            handleSelectTab('super-admin');
          }}
          onLogout={() => {
            store.logout();
            handleSelectTab('landing');
          }}
        />

        {/* Dynamic Page Content */}
        <main
          className={`flex-1 w-full mx-auto p-4 sm:p-6 lg:p-8 min-w-0 space-y-6 transition-all ${
            isDesktopSidebarHidden ? 'max-w-full' : 'max-w-[1440px]'
          }`}
        >
          {(!isBrowserOnline ||
            (!store.isDemoMode && store.isAuthenticated && !store.isFirebaseConnected) ||
            store.offlineBookingQueue.length > 0) && (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-600/50 px-4 py-3 text-xs sm:text-sm text-amber-900 dark:text-amber-100 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  {!isBrowserOnline
                    ? translateText('You are currently offline. New bookings are queued locally in IndexedDB and will sync automatically when connectivity returns.', store.language)
                    : store.offlineBookingQueue.length > 0
                    ? `${store.offlineBookingQueue.length} ${store.offlineBookingQueue.length === 1 ? 'offline booking' : 'offline bookings'} waiting in local queue${
                        store.offlineBookingQueue.some((q) => q.status === 'conflict')
                          ? ` (${store.offlineBookingQueue.filter((q) => q.status === 'conflict').length} conflict needs review)`
                          : '.'
                      }`
                    : translateText('Cloud database sync is temporarily unavailable. Working from cached local state until connection is restored.', store.language)}
                </span>
              </div>
              {store.offlineBookingQueue.length > 0 && isBrowserOnline && (
                <button
                  type="button"
                  disabled={store.isSyncingOfflineQueue}
                  onClick={() => void store.syncOfflineBookingQueue()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold shrink-0 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${store.isSyncingOfflineQueue ? 'animate-spin' : ''}`} />
                  <span>{store.isSyncingOfflineQueue ? 'Syncing...' : 'Sync Now'}</span>
                </button>
              )}
            </div>
          )}
          {branchScopedMaintenanceAlerts.length > 0 &&
            maintAlertBannerSig !== dismissedMaintBannerSig &&
            (canAccessTab(store.currentUser.role, 'maintenance') ||
              canAccessTab(store.currentUser.role, 'vehicles')) && (() => {
              const hasUrgent = branchScopedMaintenanceAlerts.some(
                (a) => a.severity === 'overdue' || a.severity === 'urgent'
              );
              const previewAlerts = branchScopedMaintenanceAlerts.slice(0, 3);
              const extraCount = branchScopedMaintenanceAlerts.length - previewAlerts.length;
              return (
                <div
                  role="alert"
                  className={`rounded-2xl border px-4 sm:px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                    hasUrgent
                      ? 'bg-rose-50/95 dark:bg-rose-950/50 border-rose-300 dark:border-rose-500/45 text-rose-950 dark:text-rose-100'
                      : 'bg-amber-50/95 dark:bg-amber-950/45 border-amber-300 dark:border-amber-500/45 text-amber-950 dark:text-amber-100'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        hasUrgent
                          ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                          : 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      <Wrench className="w-4 h-4" />
                    </div>
                    <div className="text-xs sm:text-sm min-w-0 space-y-1">
                      <div className="font-bold flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>
                          {branchScopedMaintenanceAlerts.length}{' '}
                          {branchScopedMaintenanceAlerts.length === 1
                            ? translateText('vehicle needs maintenance soon', store.language)
                            : translateText('vehicles need maintenance soon', store.language)}
                        </span>
                        <span className="text-[11px] font-semibold opacity-75">
                          (≤ 500 km / ≤ 7 days threshold · {translateText('Email alert automated', store.language)})
                        </span>
                      </div>
                      <div className="text-xs opacity-90 space-y-0.5">
                        {previewAlerts.map((alert) => (
                          <div key={alert.id} className="truncate">
                            <span className="font-mono font-semibold">{alert.plateNumber}</span>{' '}
                            <span>({alert.modelName})</span> — {alert.reasonSummary}
                          </div>
                        ))}
                        {extraCount > 0 && (
                          <div className="font-medium">
                            +{extraCount} more vehicle{extraCount === 1 ? '' : 's'} within threshold
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {canAccessTab(store.currentUser.role, 'maintenance') && (
                      <button
                        type="button"
                        onClick={() => handleSelectTab('maintenance')}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold text-white whitespace-nowrap transition-colors cursor-pointer ${
                          hasUrgent
                            ? 'bg-rose-600 hover:bg-rose-700'
                            : 'bg-amber-600 hover:bg-amber-700'
                        }`}
                      >
                        {translateText('Open Repairs', store.language)}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDismissedMaintBannerSig(maintAlertBannerSig)}
                      aria-label={translateText('Dismiss maintenance warning', store.language)}
                      className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })()}
          {store.isDemoMode && (
            <div className="rounded-2xl bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 kf-card px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200">
                <Sparkles className="w-4 h-4 text-amber-500 shrink-0 mt-0.5 sm:mt-0" />
                <span>
                  <strong className="font-semibold text-slate-900 dark:text-white">{translateText('Free Demo Sandbox', store.language)}:</strong>{' '}
                  {translateText('You are testing sample Kigali cars & bookings locally. Create a real company when ready to go live.', store.language)}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleSelectTab('register')}
                  className="px-3.5 py-1.5 rounded-xl text-sm font-semibold whitespace-nowrap accent-bg hover:opacity-95 transition-opacity"
                >
                  {translateText('Create Real Company', store.language)}
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTab('login')}
                  className="px-3.5 py-1.5 rounded-xl text-sm font-semibold bg-white dark:bg-[#151e30] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/50 whitespace-nowrap transition-colors"
                >
                  {translateText('Sign in', store.language)}
                </button>
              </div>
            </div>
          )}

          {!store.isDemoMode && store.isAuthenticated && !store.isEmailVerified && (
            <div className="rounded-2xl bg-amber-50/90 dark:bg-[#1a2438] border border-amber-200 dark:border-amber-500/35 kf-card px-4 sm:px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <MailCheck className="w-4 h-4" />
                </div>
                <div className="text-sm">
                  <div className="font-bold text-slate-900 dark:text-white">
                    {translateText('Confirm your email address', store.language)}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                    {translateText('Verify your inbox for', store.language)}{' '}
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">{store.currentUser.email}</span>{' '}
                    {translateText('to secure account recovery and billing notices.', store.language)}
                  </p>
                  {verifyFeedback && (
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300 mt-1">
                      {verifyFeedback}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={verifyBusy}
                  onClick={async () => {
                    setVerifyBusy(true);
                    const res = await store.resendVerificationEmail();
                    setVerifyBusy(false);
                    setVerifyFeedback(
                      res.success
                        ? translateText('Verification email sent. Check your inbox and spam folder.', store.language)
                        : res.error || translateText('Could not send email right now.', store.language)
                    );
                  }}
                  className="px-3.5 py-2 rounded-xl text-sm font-semibold whitespace-nowrap accent-bg hover:opacity-95 disabled:opacity-60 transition-opacity"
                >
                  {translateText('Resend verification email', store.language)}
                </button>
                <button
                  type="button"
                  disabled={verifyBusy}
                  onClick={async () => {
                    setVerifyBusy(true);
                    const verified = await store.refreshEmailVerification();
                    setVerifyBusy(false);
                    if (verified) {
                      setVerifyFeedback(translateText('Email verified.', store.language));
                    } else {
                      setVerifyFeedback(
                        translateText('Still pending verification — click the link in your email first.', store.language)
                      );
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold bg-white dark:bg-[#151e30] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/50 whitespace-nowrap disabled:opacity-60 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${verifyBusy ? 'animate-spin' : ''}`} />
                  <span>{translateText('I verified — refresh', store.language)}</span>
                </button>
              </div>
            </div>
          )}

          {!store.isDemoMode &&
            store.vehicles.length === 0 &&
            (currentTab === 'overview' || currentTab === 'vehicles') && (
              <div className="rounded-2xl bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 kf-card p-5 flex flex-col gap-3">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 accent-bg">
                      <Car className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-900 dark:text-white">
                        {translateText('Your Live Garage is Ready', store.language)}
                      </h2>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                        {translateText('Add your real rental cars with photos, load 33 curated Rwanda rental cars, or start with 12 sample Kigali cars.', store.language)}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      disabled={catalogBannerBusy}
                      onClick={async () => {
                        setCatalogBannerBusy(true);
                        setCatalogBannerNotice(null);
                        try {
                          const res = await store.importCatalogVehiclesToCompany();
                          if (res.importedCount > 0) {
                            setCatalogBannerNotice(
                              `Saved ${res.importedCount} Rwanda rental cars to your live garage and booking storefront.`
                            );
                          } else if (res.error) {
                            setCatalogBannerNotice(res.error);
                          }
                        } finally {
                          setCatalogBannerBusy(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-50 dark:bg-emerald-500/10 hover:bg-emerald-100/80 dark:hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700/60 whitespace-nowrap disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>
                        {catalogBannerBusy
                          ? translateText('Saving Cars...', store.language)
                          : translateText('Load Rwanda Fleet (33 Cars)', store.language)}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={store.seedSampleFleetForCompany}
                      className="px-4 py-2 rounded-xl text-sm font-semibold bg-white dark:bg-[#151e30] hover:bg-slate-50 dark:hover:bg-slate-700/50 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 whitespace-nowrap transition-colors cursor-pointer"
                    >
                      {translateText('Load Starter Sample Cars', store.language)}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectTab('vehicles')}
                      className="px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap accent-bg hover:opacity-95 transition-opacity cursor-pointer"
                    >
                      {translateText('Add Real Cars', store.language)}
                    </button>
                  </div>
                </div>
                {catalogBannerNotice && (
                  <p className="text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/30 rounded-xl px-3.5 py-2">
                    {catalogBannerNotice}
                  </p>
                )}
              </div>
            )}
          {isTenantAccountSuspended ? (
            <div className="max-w-xl mx-auto my-12 p-7 rounded-2xl bg-white dark:bg-[#1a2438] border border-red-200 dark:border-red-500/40 kf-card text-center space-y-4">
              <div className="w-12 h-12 rounded-xl bg-red-50 dark:bg-red-500/15 border border-red-200/70 dark:border-red-500/30 flex items-center justify-center mx-auto text-red-600 dark:text-red-400">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                  {store.currentUser.status && ['Deactivated', 'Suspended'].includes(store.currentUser.status)
                    ? translateText('Staff Account Paused', store.language)
                    : translateText('Company Workspace Suspended', store.language)}
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5">
                  {store.currentUser.suspension_reason ||
                    store.currentCompany.suspension_reason ||
                    translateText('Operational access to this workspace is currently restricted. Contact your administrator or ModokaLinka billing support.', store.language)}
                </p>
              </div>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                {store.companyMemberships.filter((m) => m.status === 'Active' && m.company_id !== store.currentCompany.id).length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const other = store.companyMemberships.find(
                        (m) => m.status === 'Active' && m.company_id !== store.currentCompany.id
                      );
                      if (other) store.switchUserCompany(other.company_id);
                    }}
                    className="px-4 py-2.5 rounded-xl font-semibold text-sm accent-bg"
                  >
                    {translateText('Switch to Another Company', store.language)}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    store.logout();
                    handleSelectTab('landing');
                  }}
                  className="px-5 py-2.5 rounded-xl font-semibold text-sm border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {translateText('Sign Out', store.language)}
                </button>
              </div>
            </div>
          ) : !PUBLIC_TABS.includes(currentTab) &&
          currentTab !== 'super-admin' &&
          !canAccessTab(store.currentUser.role, currentTab) ? (
            <div className="max-w-xl mx-auto my-12 p-7 rounded-2xl bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 kf-card text-center space-y-4">
              <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200/70 dark:border-amber-500/30 flex items-center justify-center mx-auto text-amber-600 dark:text-amber-400">
                <Lock className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                  {translateText('Access Restricted', store.language)}
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  {translateText('Your current role', store.language)} (
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {store.currentUser.role}
                  </span>
                  ) {translateText('does not have permission to view this section.', store.language)}
                </p>
              </div>
              <div className="pt-2 flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => handleSelectTab('overview')}
                  className="px-5 py-2.5 rounded-xl font-semibold text-sm accent-bg hover:opacity-95 transition-opacity"
                >
                  {translateText('Return to Dashboard', store.language)}
                </button>
              </div>
            </div>
          ) : (
            <>
              {currentTab === 'overview' && (
                <OverviewView
                  vehicles={branchScopedVehicles}
                  drivers={branchScopedDrivers}
                  bookings={branchScopedBookings}
                  payments={store.payments}
                  logs={store.logs}
                  currentTheme={store.currentTheme}
                  currentUser={store.currentUser}
                  currentCompany={store.currentCompany}
                  ownerPrivacyMode={store.settings.owner_privacy_mode}
                  privacyMode={store.settings.privacy_mode}
                  onOpenNewBooking={() => handleOpenBooking()}
                  onOpenStorefront={() => setIsStorefrontOpen(true)}
                  onSelectBookingForDispatch={handleSelectDispatch}
                  onAcknowledgeCheckin={store.acknowledgeDriverCheckin}
                  onNavigateTab={handleSelectTab}
                  onQuickAction={handleQuickAction}
                  maintenanceDueAlerts={branchScopedMaintenanceAlerts}
                />
              )}

          {currentTab === 'calendar' && (
            <CalendarTimelineView
              vehicles={branchScopedVehicles}
              drivers={branchScopedDrivers}
              bookings={branchScopedBookings}
              maintenance={store.maintenance}
              currentTheme={store.currentTheme}
              onOpenBookingForVehicle={(vehId, dt) => handleOpenBooking(vehId, dt)}
              onAssignDriver={store.assignDriverToBooking}
              onToggleMaintenance={store.toggleVehicleMaintenance}
              onUpdateBookingStatus={store.updateBookingStatus}
              onSelectBookingForDispatch={(booking) => handleSelectDispatch(booking.id)}
            />
          )}

          {currentTab === 'vehicles' && (
            <VehiclesView
              vehicles={branchScopedVehicles}
              bookings={branchScopedBookings}
              drivers={branchScopedDrivers}
              expenses={store.expenses}
              maintenance={store.maintenance}
              currentTheme={store.currentTheme}
              companyId={store.currentCompany.id}
              currentCompany={store.currentCompany}
              isDemoMode={store.isDemoMode}
              maxVehicles={store.activeTier.max_vehicles}
              tierName={store.activeTier.name}
              onAddVehicle={store.addVehicle}
              onImportCatalogVehicles={store.importCatalogVehiclesToCompany}
              onUpdateStatus={store.updateVehicleStatus}
              onUpdateRate={store.updateVehicleRate}
              onToggleMaintenance={store.toggleVehicleMaintenance}
              onOpenBookingForVehicle={(vehId) => handleOpenBooking(vehId)}
              onUpdateVehicle={store.updateVehicle}
              onDeleteVehicle={store.deleteVehicle}
              onArchiveVehicle={store.archiveVehicle}
              onRestoreVehicle={store.restoreVehicle}
              initialSearchHint={
                searchDeepLink?.tab === 'vehicles' ? searchDeepLink : null
              }
              maintenanceDueAlerts={branchScopedMaintenanceAlerts}
            />
          )}

          {currentTab === 'maintenance' && (
            <MaintenanceView
              maintenance={store.maintenance}
              vehicles={branchScopedVehicles}
              currentTheme={store.currentTheme}
              onAddMaintenance={store.addMaintenanceRecord}
              onUpdateMaintenance={store.updateMaintenanceRecord}
              onCompleteMaintenance={store.completeMaintenanceRecord}
              onDeleteMaintenance={store.deleteMaintenanceRecord}
              onNavigateToTab={handleSelectTab}
              openCreateNonce={
                quickCreateTrigger?.tab === 'maintenance' ? quickCreateTrigger.nonce : undefined
              }
              maintenanceDueAlerts={branchScopedMaintenanceAlerts}
              onSendMaintenanceAlertEmail={store.triggerMaintenanceAlertEmail}
            />
          )}

          {currentTab === 'drivers' && (
            <DriversView
              drivers={branchScopedDrivers}
              vehicles={branchScopedVehicles}
              bookings={branchScopedBookings}
              currentUser={store.currentUser}
              currentTheme={store.currentTheme}
              onAddDriver={store.addDriver}
              onUpdateStatus={store.updateDriverStatus}
              onAssignDriver={store.assignDriverToBooking}
              onUpdateDriver={store.updateDriver}
              onDeleteDriver={store.deleteDriver}
              onAcknowledgeCheckin={store.acknowledgeDriverCheckin}
              onCompleteTrip={store.completeDriverTrip}
              onDispatchSMS={store.dispatchDriverSMS}
              initialSearchHint={
                searchDeepLink?.tab === 'drivers' ? searchDeepLink : null
              }
            />
          )}

          {currentTab === 'bookings' && (
            <BookingsView
              bookings={branchScopedBookings}
              vehicles={branchScopedVehicles}
              drivers={branchScopedDrivers}
              currentCompany={store.currentCompany}
              currentTheme={store.currentTheme}
              onOpenNewBooking={() => handleOpenBooking()}
              onSelectBookingForDispatch={handleSelectDispatch}
              onAcknowledgeCheckin={store.acknowledgeDriverCheckin}
              onUpdateBookingStatus={store.updateBookingStatus}
              onUpdateFlightStatus={store.updateFlightStatus}
              onUpdateBooking={store.updateBooking}
              onDeleteBooking={store.deleteBooking}
              onRescheduleBooking={store.rescheduleBooking}
              onAssignDriver={store.assignDriverToBooking}
              onLookupFlightStatus={store.lookupFlightStatus}
              onOpenDispatchCenter={() => handleSelectTab('dispatch')}
              queuedBookings={store.offlineBookingQueue}
              isSyncingQueue={store.isSyncingOfflineQueue}
              onSyncQueue={store.syncOfflineBookingQueue}
              onDiscardQueuedBooking={store.discardQueuedOfflineBooking}
              initialSearchHint={
                searchDeepLink?.tab === 'bookings' ? searchDeepLink : null
              }
            />
          )}

          {currentTab === 'dispatch' && (
            <DispatchView
              bookings={branchScopedBookings}
              drivers={branchScopedDrivers}
              vehicles={branchScopedVehicles}
              branches={store.branches}
              maintenance={store.maintenance}
              dispatchAssignments={branchScopedDispatch}
              dispatchEvents={store.dispatchEvents}
              settings={store.settings}
              currentTheme={store.currentTheme}
              currentUser={store.currentUser}
              currentCompany={store.currentCompany}
              quotaExceeded={gmpQuotaExceeded}
              onDispatchSMS={(bkId, lang) => store.dispatchDriverSMS(bkId, lang)}
              onAdvanceCheckin={store.acknowledgeDriverCheckin}
              onUpdateFlightStatus={store.updateFlightStatus}
              onAssignDriver={store.assignDriverToBooking}
              onCompleteTrip={store.completeDriverTrip}
              onUpdateBookingStatus={store.updateBookingStatus}
              onSendRealSms={store.sendRealSmsMessage}
              onLookupFlightStatus={store.lookupFlightStatus}
              onCreateDispatchAssignment={store.createOrUpdateDispatchAssignment}
              onAdvanceDispatchStatus={store.advanceDispatchStatus}
              onOpenDriverPortal={() => handleSelectTab('driver-portal')}
            />
          )}

          {currentTab === 'driver-portal' && (
            <DriverPortalView
              drivers={store.drivers}
              vehicles={store.vehicles}
              bookings={store.bookings}
              dispatchAssignments={store.dispatchAssignments}
              driverNotifications={store.driverNotifications}
              currentUser={store.currentUser}
              currentCompany={store.currentCompany}
              settings={store.settings}
              onToggleDriverShift={store.toggleDriverShift}
              onToggleLocationSharing={store.toggleDriverLocationSharing}
              onRespondToAssignment={store.respondToDispatchAssignment}
              onAdvanceDispatchStatus={store.advanceDispatchStatus}
              onReportDelayOrIncident={store.reportTripDelayOrIncident}
              onMarkNotificationRead={store.markDriverNotificationRead}
            />
          )}

          {currentTab === 'notifications' && (
            <EmailNotificationsView
              currentCompany={store.currentCompany}
              settings={store.settings}
              emailLogs={store.emailLogs}
              rules={store.companyNotificationRules}
              templates={store.companyEmailTemplates}
              onSaveTemplate={store.saveCompanyEmailTemplate}
              onUpdateRule={store.updateCompanyNotificationRule}
              onSendEmailOrTest={store.sendCompanyEmailOrTest}
              onRetryEmail={store.retryFailedEmailDelivery}
              onUpdateOptOut={store.updateEmailOptOutPreference}
              onUpdateCompanySettings={store.updateCompanySettings}
            />
          )}

          {currentTab === 'handovers' && (
            <HandoversView
              handovers={store.handovers}
              bookings={store.bookings}
              vehicles={store.vehicles}
              maintenance={store.maintenance}
              currentUser={store.currentUser}
              currentTheme={store.currentTheme}
              onAddHandover={store.addHandoverInspection}
              onUpdateBooking={store.updateBooking}
              onReplaceBookingVehicle={store.rescheduleBooking}
              onOpenAgreement={handleOpenRentalAgreement}
            />
          )}

          {currentTab === 'tasks' && (
            <TasksView
              tasks={store.tasks}
              users={store.users}
              vehicles={store.vehicles}
              bookings={store.bookings}
              currentUser={store.currentUser}
              currentTheme={store.currentTheme}
              onAddTask={store.addOperationalTask}
              onUpdateStatus={store.updateTaskStatus}
              onDeleteTask={store.deleteOperationalTask}
            />
          )}

          {currentTab === 'customers' && (
            <CustomersView
              customers={store.customers}
              bookings={store.bookings}
              vehicles={store.vehicles}
              currentTheme={store.currentTheme}
              onAddCustomer={store.addCustomer}
              onUpdateCustomer={store.updateCustomer}
              onDeleteCustomer={store.deleteCustomer}
              onRecordPayment={store.recordCustomerPayment}
              onUpdateBooking={store.updateBooking}
              onOpenNewBookingForCustomer={(name, phone, email) => {
                handleOpenBooking();
              }}
              initialSearchHint={
                searchDeepLink?.tab === 'customers' ? searchDeepLink : null
              }
            />
          )}

          {currentTab === 'payments' && (
            <PaymentsView
              payments={store.payments}
              bookings={store.bookings}
              customers={store.customers}
              currentTheme={store.currentTheme}
              currentCompany={store.currentCompany}
              currentUser={store.currentUser}
              onAddPayment={store.addPaymentRecord}
              onUpdatePaymentStatus={store.updatePaymentStatus}
              onRecordBalanceInstallment={store.recordBalanceInstallment}
              onUpdatePaymentDetails={store.updatePaymentDetails}
              onReconcileBookingPayment={store.reconcileBookingPayment}
              onGenerateEBM={store.generateEBMReceipt}
              onInitiateMoMo={store.initiateMtnMoMoRequest}
              onCheckMoMoStatus={store.checkMtnMoMoStatus}
              onInitiateFlutterwaveMoMo={store.initiateFlutterwaveMoMo}
              onCheckFlutterwaveMoMoStatus={store.checkFlutterwaveMoMoStatus}
              onSubmitRealEbm={store.submitRealEbmReceipt}
              openCreateNonce={
                quickCreateTrigger?.tab === 'payments' ? quickCreateTrigger.nonce : undefined
              }
            />
          )}

          {currentTab === 'expenses' && (
            <ExpensesView
              expenses={store.expenses}
              vehicles={store.vehicles}
              bookings={store.bookings}
              payments={store.payments}
              currentUser={store.currentUser}
              currentTheme={store.currentTheme}
              onAddExpense={store.addExpenseRecord}
              onUpdateExpenseStatus={store.updateExpenseStatus}
              onAdjustExpense={store.adjustExpenseRecord}
              onDeleteExpense={store.deleteExpenseRecord}
              openCreateNonce={
                quickCreateTrigger?.tab === 'expenses' ? quickCreateTrigger.nonce : undefined
              }
            />
          )}

          {currentTab === 'reports' && (
            <ReportsView
              vehicles={store.vehicles}
              drivers={store.drivers}
              bookings={store.bookings}
              payments={store.payments}
              expenses={store.expenses}
              maintenance={store.maintenance}
              customers={store.customers}
              currentUser={store.currentUser}
              currentCompany={store.currentCompany}
              settings={store.settings}
              currentTheme={store.currentTheme}
              onUpdateCompanySettings={store.updateCompanySettings}
              onNavigateToTab={handleSelectTab}
            />
          )}

          {currentTab === 'simulator' && (
            <AfricasTalkingSimulator
              bookings={store.bookings}
              drivers={store.drivers}
              vehicles={store.vehicles}
              currentTheme={store.currentTheme}
              onDispatchSMS={(bkId, lang) => store.dispatchDriverSMS(bkId, lang)}
              onAdvanceCheckin={store.acknowledgeDriverCheckin}
              onUpdateFlightStatus={store.updateFlightStatus}
              onSendRealSms={store.sendRealSmsMessage}
              onLookupFlightStatus={store.lookupFlightStatus}
            />
          )}

          {currentTab === 'pricing' && (
            <TiersView
              tiers={store.tiers}
              activeTierId={store.state.activeTierId}
              vehiclesCount={store.vehicles.length}
              currentTheme={store.currentTheme}
              onSelectTier={store.setTier}
            />
          )}

          {currentTab === 'settings' && (
            <SettingsView
              currentCompany={store.currentCompany}
              settings={store.settings}
              users={store.users}
              staffInvites={store.staffInvites}
              branches={store.branches}
              currentUser={store.currentUser}
              tiers={store.tiers}
              currentTheme={store.currentTheme}
              vehicles={store.vehicles}
              bookings={store.bookings}
              drivers={store.drivers}
              customers={store.customers}
              payments={store.payments}
              expenses={store.expenses}
              maintenance={store.maintenance}
              onOpenStorefront={() => handleSelectTab('storefront')}
              onOpenEmailEngine={() => handleSelectTab('notifications')}
              onUpdateCompanyProfile={store.updateCompanyProfile}
              onUpdateCompanySettings={store.updateCompanySettings}
              onAddOrUpdateBranch={store.addOrUpdateBranch}
              onInviteStaffMember={store.inviteStaffMember}
              onRevokeStaffInvite={store.revokeStaffInvite}
              onUpdateStaffRole={store.updateStaffRole}
              onUpdateStaffBranch={store.updateStaffBranch}
              onUpdateStaffStatus={store.updateStaffStatus}
              onDeleteStaffMember={store.deleteStaffMember}
              onSelectTier={store.setTier}
            />
          )}

          {currentTab === 'super-admin' && (
            isSuperAdminUser(store.currentUser) ? (
              <SuperAdminView
                companies={store.companies}
                currentCompany={store.currentCompany}
                tiers={store.tiers}
                currentUser={store.currentUser}
                users={store.users}
                vehicles={store.vehicles}
                bookings={store.bookings}
                maintenance={store.maintenance}
                platformAdmins={store.platformAdmins}
                platformPlans={store.platformPlans}
                companySubscriptions={store.companySubscriptions}
                saasPayments={store.saasPayments}
                supportTickets={store.supportTickets}
                platformAuditLogs={store.platformAuditLogs}
                notificationTemplates={store.notificationTemplates}
                notificationDeliveryLogs={store.notificationDeliveryLogs}
                platformIntegrations={store.platformIntegrations}
                backgroundJobs={store.backgroundJobs}
                systemErrorLogs={store.systemErrorLogs}
                securityIncidents={store.securityIncidents}
                platformContent={store.platformContent}
                platformSettings={store.platformSettings}
                isFirebaseConnected={store.isFirebaseConnected}
                currentTheme={store.currentTheme}
                onUpdateCompanyStatus={store.updateCompanyStatus}
                onUpdateCompanyPlan={store.updateCompanyPlan}
                onSwitchCompanyContext={store.switchCompanyContext}
                onAddTenantCompany={store.addTenantCompany}
                onUpdateUserStatusByAdmin={store.updateUserStatusByAdmin}
                onRevokeUserSessions={store.revokeUserSessions}
                onTriggerUserRecovery={store.triggerUserRecovery}
                onSavePlatformPlan={store.savePlatformPlan}
                onExtendCompanySubscription={store.extendCompanySubscription}
                onGrantCompanyTrial={store.grantCompanyTrial}
                onReconcileSaasPayment={store.reconcileSaasPayment}
                onRefundSaasPayment={store.refundSaasPayment}
                onInspectBooking={store.logAuditedBookingInspection}
                onUpdateSupportTicket={store.updateSupportTicket}
                onSaveNotificationTemplate={store.saveNotificationTemplate}
                onSendPlatformNotification={store.sendPlatformNotification}
                onToggleIntegration={store.toggleIntegration}
                onUpdateIntegrationConfig={store.updatePlatformIntegrationConfig}
                onFetchServerEnvStatus={store.fetchServerIntegrationsStatus}
                onTestIntegrationConnection={store.testIntegrationConnection}
                onRetryBackgroundJob={store.retryBackgroundJob}
                onResolveSystemError={store.resolveSystemError}
                onResolveSecurityIncident={store.resolveSecurityIncident}
                onSavePlatformContent={store.savePlatformContent}
                onUpdatePlatformSettings={store.updatePlatformSettings}
                onCreatePlatformAdmin={store.createPlatformAdmin}
                onUpdatePlatformAdmin={store.updatePlatformAdmin}
                onNavigateToTab={handleSelectTab}
                requestedModule={requestedAdminModule}
                onClearRequestedModule={() => setRequestedAdminModule(null)}
              />
            ) : (
              <div className="max-w-xl mx-auto my-12 p-7 rounded-2xl bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 kf-card text-center space-y-4">
                <div className="w-12 h-12 rounded-xl bg-red-50 dark:bg-red-500/15 border border-red-200/70 dark:border-red-500/30 flex items-center justify-center mx-auto text-red-600 dark:text-red-400">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                    {translateText('Private Admin Area', store.language)}
                  </h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    {translateText('This page is only for platform admins.', store.language)} (
                    <code className="font-mono font-semibold text-slate-900 dark:text-white">
                      {store.currentUser.email}
                    </code>
                    )
                  </p>
                </div>
                <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                  <button
                    onClick={() => handleSelectTab('overview')}
                    className="w-full sm:w-auto px-5 py-2 rounded-xl bg-white dark:bg-[#151e30] hover:bg-slate-50 dark:hover:bg-slate-700/50 text-slate-700 dark:text-slate-200 font-semibold text-sm border border-slate-200 dark:border-slate-700 transition-colors"
                  >
                    {translateText('Return Home', store.language)}
                  </button>
                  <button
                    onClick={() => handleSelectTab('login')}
                    className="w-full sm:w-auto px-5 py-2 rounded-xl font-semibold text-sm accent-bg"
                  >
                    {translateText('Sign in as Admin', store.language)}
                  </button>
                </div>
              </div>
            )
          )}
            </>
          )}
        </main>

        {/* Footer */}
        <footer className="border-t border-slate-200/80 dark:border-slate-700/75 bg-white dark:bg-[#151e30] text-slate-500 dark:text-slate-400 text-sm pt-4 pb-24 md:pb-4 px-6">
          <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ModokaLinkaLogo variant="icon" size="sm" />
              <span className="font-semibold text-slate-900 dark:text-white">ModokaLinka</span>
              <span>·</span>
              <span>{translateText('Kigali, Rwanda', store.language)}</span>
            </div>

            <div className="flex items-center gap-4">
              <button
                onClick={store.resetToDefaults}
                className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white transition-colors font-medium"
                title="Restore sample cars, drivers, and bookings"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{translateText('Start Over', store.language)}</span>
              </button>
            </div>
          </div>
        </footer>
      </div>

      <MobileAppBottomNav
        currentTab={currentTab}
        onSelectTab={handleSelectTab}
        onOpenNewBooking={() => setIsNewBookingOpen(true)}
        onOpenStorefront={() => setIsStorefrontOpen(true)}
        currentTheme={store.currentTheme}
        themeMode={store.theme}
        currentUser={store.currentUser}
        currentCompany={store.currentCompany}
      />

      {/* Collision-Guarded New Booking Modal */}
      <NewBookingModal
        isOpen={isNewBookingOpen}
        onClose={() => {
          setIsNewBookingOpen(false);
          setSelectedVehicleForBooking(undefined);
          setSelectedDateForBooking(undefined);
        }}
        vehicles={store.vehicles}
        drivers={store.drivers}
        existingBookings={store.bookings}
        maintenance={store.maintenance}
        onSubmitBooking={store.addBooking}
        initialVehicleId={selectedVehicleForBooking}
        initialDate={selectedDateForBooking}
        currentTheme={store.currentTheme}
        companyId={store.currentCompany.id}
        queuedBookings={store.offlineBookingQueue}
        isSyncingQueue={store.isSyncingOfflineQueue}
        onSyncQueue={store.syncOfflineBookingQueue}
        onDiscardQueuedBooking={store.discardQueuedOfflineBooking}
      />

      {/* Africa's Talking SMS Dispatch Modal */}
      <SMSDispatchModal
        isOpen={!!smsDispatchBookingId}
        onClose={() => setSmsDispatchBookingId(null)}
        booking={activeDispatchBooking}
        driver={activeDispatchDriver}
        vehicle={activeDispatchVehicle}
        onConfirmDispatch={(bkId, lang) => {
          store.dispatchDriverSMS(bkId, lang);
        }}
        onSendRealSms={store.sendRealSmsMessage}
        currentTheme={store.currentTheme}
      />

      {/* Instant B2B / Tourist Storefront Modal */}
      <StorefrontModal
        isOpen={isStorefrontOpen}
        onClose={() => setIsStorefrontOpen(false)}
        onNavigateToStorefront={() => handleSelectTab('storefront')}
        currentTheme={store.currentTheme}
        currentCompany={store.currentCompany}
      />

      {/* Forgot Password Recovery Modal */}
      <ForgotPasswordModal
        isOpen={isForgotPasswordOpen}
        onClose={() => setIsForgotPasswordOpen(false)}
        currentTheme={store.currentTheme}
        onSendResetEmail={store.sendPasswordReset}
      />

      {/* Official Legal Rental Agreement Contract Modal */}
      <RentalAgreementModal
        isOpen={isRentalAgreementOpen}
        onClose={() => {
          setIsRentalAgreementOpen(false);
          setAgreementBooking(null);
          setAgreementVehicle(null);
        }}
        booking={agreementBooking}
        vehicle={agreementVehicle}
        currentCompany={store.currentCompany}
        settings={store.settings}
        currentUser={store.currentUser}
        currentTheme={store.currentTheme}
      />
      </div>
    );
  };

  return (
    <I18nProvider
      currency={store.currency}
      setCurrency={store.setCurrency}
      language={store.language}
      setLanguage={store.setLanguage}
    >
      <AppTranslatedFooterWrapper>{renderView()}</AppTranslatedFooterWrapper>
      {currentTab !== 'storefront' && <PlatformSupportWhatsApp />}
    </I18nProvider>
  );
}

const PlatformSupportWhatsApp: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label="Contact ModokaLinka Platform Support on WhatsApp"
        title="ModokaLinka Support on WhatsApp"
        className="fixed bottom-20 right-3 lg:bottom-6 lg:right-6 z-40 print:hidden inline-flex items-center justify-center gap-2 w-11 h-11 lg:w-auto lg:h-auto lg:px-4 lg:py-2.5 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white font-semibold text-sm shadow-lg hover:shadow-xl transition-all cursor-pointer"
      >
        <WhatsAppIcon className="w-5 h-5" />
        <span className="hidden lg:inline">Support</span>
      </button>

      <WhatsAppInquiryModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        mode="platform"
        recipientName="ModokaLinka Support"
        phoneDigits={PLATFORM_SUPPORT_WHATSAPP_DIGITS}
        phoneDisplay={PLATFORM_SUPPORT_PHONE_DISPLAY}
        supportEmail={PLATFORM_SUPPORT_EMAIL}
      />
    </>
  );
};

const AppTranslatedFooterWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return <>{children}</>;
};

