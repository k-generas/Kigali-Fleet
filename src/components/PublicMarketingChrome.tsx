import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  ChevronDown,
  Globe,
  Check,
  Menu,
  X,
  Sun,
  Moon,
  Car,
  Compass,
  Plane,
  Radio,
  BarChart3,
  Wrench,
  BookOpen,
  Share2,
  Building2,
  Headphones,
  LogIn,
  ShieldCheck,
} from 'lucide-react';
import { ModokaLinkaLogo } from './ModokaLinkaLogo';
import { useI18n, AppLanguage } from '../utils/i18n';
import { ColorTheme } from '../theme';
import { LocaleCurrencySwitcher } from './LocaleCurrencySwitcher';
import {
  PLATFORM_SUPPORT_EMAIL,
  PLATFORM_SUPPORT_PHONE_DISPLAY,
  PLATFORM_SUPPORT_PHONE_LOCAL,
  PLATFORM_SUPPORT_WHATSAPP_DIGITS,
  buildWhatsAppUrl,
} from '../utils/support';

export interface PublicMarketingChromeProps {
  activePage: 'landing' | 'companies' | 'solutions' | 'resources';
  onSelectTab: (tab: string) => void;
  onOpenStorefront: () => void;
  themeMode: 'dark' | 'light';
  onToggleThemeMode: () => void;
  currentTheme?: ColorTheme;
}

const SOLUTIONS_MENU = [
  {
    id: 'small-fleets',
    title: 'Small Fleets (1–5 Cars)',
    subtitle: 'Replace notebooks with live booking links & calendar',
    icon: Car,
  },
  {
    id: 'growing-fleets',
    title: 'Growing Fleets (6–20 Cars)',
    subtitle: 'Staff roles, garage calendar & clear financial charts',
    icon: BarChart3,
  },
  {
    id: 'safari-operators',
    title: 'Safari & Tour Operators',
    subtitle: '4x4 Land Cruisers, multi-day park trips, USD & RWF',
    icon: Compass,
  },
  {
    id: 'airport-transfers',
    title: 'Airport Transfers & VIP',
    subtitle: 'Flight delay tracking & instant pickup passes',
    icon: Plane,
  },
  {
    id: 'booking-website',
    title: 'Online Booking Website',
    subtitle: 'Airbnb-style fleet grid with MTN MoMo & Card',
    icon: Globe,
  },
  {
    id: 'driver-sms',
    title: 'Driver SMS Dispatch',
    subtitle: 'Works on simple phones in Kinyarwanda & English',
    icon: Radio,
  },
];

const RESOURCES_MENU = [
  {
    id: 'guides',
    title: 'Getting Started Guides',
    subtitle: 'Launch your booking website in under 10 minutes',
    icon: BookOpen,
    tab: 'resources',
    section: 'guides',
  },
  {
    id: 'sharing-tools',
    title: 'Free Car Poster & QR Tools',
    subtitle: 'Share branded car posters on WhatsApp Status',
    icon: Share2,
    tab: 'resources',
    section: 'free-tools',
  },
  {
    id: 'maintenance-guide',
    title: 'Solutions & Industry Guides',
    subtitle: 'Pick the right setup for your fleet size',
    icon: ShieldCheck,
    tab: 'solutions',
    section: 'small-fleets',
  },
  {
    id: 'directory',
    title: 'Active Companies Directory',
    subtitle: 'Browse real rental fleets running on ModokaLinka',
    icon: Building2,
    tab: 'companies',
  },
  {
    id: 'support',
    title: 'Support & WhatsApp Desk',
    subtitle: `${PLATFORM_SUPPORT_PHONE_DISPLAY} · Fast local help`,
    icon: Headphones,
    tab: 'resources',
    section: 'support',
  },
];

export const PublicMarketingHeader: React.FC<PublicMarketingChromeProps> = ({
  activePage,
  onSelectTab,
  onOpenStorefront,
  themeMode,
  onToggleThemeMode,
  currentTheme,
}) => {
  const { tr, t, language, setLanguage } = useI18n();
  const [openDropdown, setOpenDropdown] = useState<'solutions' | 'resources' | 'lang' | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openDropdown) return;
    const handleOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenDropdown(null);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [openDropdown]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevBody = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => {
      document.body.style.overflow = prevBody;
      window.removeEventListener('keydown', onEsc);
    };
  }, [mobileMenuOpen]);

  const cycleLanguage = () => {
    const order: AppLanguage[] = ['EN', 'RW', 'FR'];
    setLanguage(order[(order.indexOf(language) + 1) % order.length]);
  };

  const navigateAndClose = (tab: string, sectionId?: string) => {
    setOpenDropdown(null);
    setMobileMenuOpen(false);
    onSelectTab(tab);
    if (typeof window !== 'undefined') {
      if (sectionId) {
        try {
          const url = new URL(window.location.href);
          url.searchParams.set('tab', tab);
          url.hash = sectionId;
          window.history.replaceState({ tab, sectionId }, '', url.toString());
        } catch {
          // Ignore URL update issues
        }
        setTimeout(() => {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 120);
      } else {
        try {
          const url = new URL(window.location.href);
          url.hash = '';
          window.history.replaceState({ tab }, '', url.toString());
        } catch {
          // Ignore URL update issues
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  const handlePricingClick = () => {
    setOpenDropdown(null);
    setMobileMenuOpen(false);
    if (activePage === 'landing') {
      document.getElementById('prices')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      navigateAndClose('landing', 'prices');
    }
  };

  const mobileDrawerPortal = mobileMenuOpen ? (
    <div
      className="fixed inset-0 z-[100] lg:hidden flex flex-col bg-white dark:bg-[#111927]"
      role="dialog"
      aria-modal="true"
      aria-label="Site navigation"
    >
      <div className="flex items-center justify-between px-4 h-[72px] border-b border-slate-200 dark:border-slate-700/75 shrink-0">
        <ModokaLinkaLogo variant="full" size="md" />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={cycleLanguage}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Globe className="w-4 h-4 text-[#075E54] dark:text-emerald-400" />
            <span>{language}</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700/75 grid grid-cols-2 gap-3 bg-slate-50/70 dark:bg-[#151e30] shrink-0">
        <button
          type="button"
          onClick={() => navigateAndClose('login')}
          className="py-3 rounded-xl border-2 border-[#075E54] dark:border-emerald-400/70 bg-white dark:bg-transparent text-[#075E54] dark:text-emerald-300 font-bold text-sm text-center cursor-pointer"
        >
          {tr('Sign In')}
        </button>
        <button
          type="button"
          onClick={() => navigateAndClose('register')}
          className="py-3 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-white font-bold text-sm text-center cursor-pointer"
        >
          {tr('Get Started')}
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-3 space-y-5">
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          <button
            type="button"
            onClick={() => navigateAndClose('companies')}
            className="w-full py-3.5 flex items-center justify-between text-left text-base font-bold text-[#111B21] dark:text-white cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              {tr('Active Companies')}
            </span>
            <ArrowRight className="w-4 h-4 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenStorefront();
            }}
            className="w-full py-3.5 flex items-center justify-between text-left text-base font-bold text-[#111B21] dark:text-white cursor-pointer"
          >
            <span>{tr('Demo Booking Website')}</span>
            <span className="text-xs font-bold text-[#059669] dark:text-emerald-400">{tr('Live')}</span>
          </button>

          <button
            type="button"
            onClick={() => navigateAndClose('solutions')}
            className="w-full py-3.5 flex items-center justify-between text-left text-base font-bold text-[#111B21] dark:text-white cursor-pointer"
          >
            <span>{tr('Solutions')}</span>
            <ArrowRight className="w-4 h-4 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => navigateAndClose('resources')}
            className="w-full py-3.5 flex items-center justify-between text-left text-base font-bold text-[#111B21] dark:text-white cursor-pointer"
          >
            <span>{tr('Resources & Guides')}</span>
            <ArrowRight className="w-4 h-4 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={handlePricingClick}
            className="w-full py-3.5 flex items-center justify-between text-left text-base font-bold text-[#111B21] dark:text-white cursor-pointer"
          >
            <span>{tr('Pricing')}</span>
            <ArrowRight className="w-4 h-4 text-slate-400" />
          </button>
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          {currentTheme ? <LocaleCurrencySwitcher currentTheme={currentTheme} compact /> : <div />}
          <button
            type="button"
            onClick={onToggleThemeMode}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            {themeMode === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            <span>{themeMode === 'dark' ? tr('Light') : tr('Dark')}</span>
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <div className="bg-[#075E54] text-white py-2.5 px-4 text-center text-xs sm:text-sm font-bold border-b border-[#064E46]">
        {t({
          EN: 'Built for Car Rental Fleets in Rwanda · Live Booking Website, Calendar & MoMo Ready',
          RW: 'Yubakiwe Ibigo by’Imodoka mu Rwanda · Urubuga rw’Imodoka, Kalendari & MoMo',
          FR: 'Conçu pour les Agences au Rwanda · Site de Réservation, Calendrier & MoMo',
        })}
      </div>

      <header
        ref={navRef}
        className="sticky top-0 z-50 bg-white/95 dark:bg-[#151e30]/95 backdrop-blur-md border-b border-[#E9EDEF] dark:border-slate-700/75"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-[76px] sm:h-20 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigateAndClose('landing')}
            className="flex items-center shrink-0 text-left cursor-pointer"
            aria-label="ModokaLinka home"
          >
            <ModokaLinkaLogo variant="full" size="lg" />
          </button>

          {/* Desktop Navigation matching DukaLinka structure */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-semibold text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => navigateAndClose('companies')}
              className={`inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activePage === 'companies'
                  ? 'text-[#059669] dark:text-emerald-400 font-bold'
                  : 'hover:text-[#075E54] dark:hover:text-white'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>{tr('Companies')}</span>
            </button>

            <button
              type="button"
              onClick={onOpenStorefront}
              className="px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-[#059669] dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 font-bold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {tr('Demo Booking Site')}
            </button>

            {/* Solutions Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenDropdown((prev) => (prev === 'solutions' ? null : 'solutions'))}
                aria-expanded={openDropdown === 'solutions'}
                className={`inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activePage === 'solutions' || openDropdown === 'solutions'
                    ? 'text-[#059669] dark:text-emerald-400 font-bold'
                    : 'hover:text-[#075E54] dark:hover:text-white'
                }`}
              >
                <span>{tr('Solutions')}</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${openDropdown === 'solutions' ? 'rotate-180' : ''}`}
                />
              </button>

              {openDropdown === 'solutions' && (
                <div className="absolute left-0 mt-3 w-80 rounded-2xl bg-white dark:bg-[#1a2438] border border-slate-200 dark:border-slate-700 shadow-xl p-2 z-50">
                  {SOLUTIONS_MENU.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigateAndClose('solutions', item.id)}
                        className="w-full px-3 py-2.5 rounded-xl text-left flex items-start gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                      >
                        <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 flex items-center justify-center shrink-0 mt-0.5">
                          <Icon className="w-4 h-4 text-[#059669] dark:text-emerald-400" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                            {item.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                            {item.subtitle}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handlePricingClick}
              className="hover:text-[#075E54] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {tr('Pricing')}
            </button>

            {/* Resources Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenDropdown((prev) => (prev === 'resources' ? null : 'resources'))}
                aria-expanded={openDropdown === 'resources'}
                className={`inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activePage === 'resources' || openDropdown === 'resources'
                    ? 'text-[#059669] dark:text-emerald-400 font-bold'
                    : 'hover:text-[#075E54] dark:hover:text-white'
                }`}
              >
                <span>{tr('Resources')}</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${openDropdown === 'resources' ? 'rotate-180' : ''}`}
                />
              </button>

              {openDropdown === 'resources' && (
                <div className="absolute right-0 mt-3 w-80 rounded-2xl bg-white dark:bg-[#1a2438] border border-slate-200 dark:border-slate-700 shadow-xl p-2 z-50">
                  {RESOURCES_MENU.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigateAndClose(item.tab, item.section)}
                        className="w-full px-3 py-2.5 rounded-xl text-left flex items-start gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                      >
                        <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 mt-0.5">
                          <Icon className="w-4 h-4 text-[#059669] dark:text-emerald-400" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                            {item.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                            {item.subtitle}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                  <div className="mt-1 pt-1 border-t border-slate-100 dark:border-slate-700/80">
                    <button
                      type="button"
                      onClick={() => navigateAndClose('login')}
                      className="w-full px-3 py-2 rounded-xl text-left flex items-center gap-2 text-sm font-bold text-[#059669] dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 cursor-pointer"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>{tr('Sign In to Dashboard')}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="relative hidden lg:block">
              <button
                type="button"
                onClick={() => setOpenDropdown((prev) => (prev === 'lang' ? null : 'lang'))}
                className="w-10 h-10 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Choose language"
              >
                <Globe className="w-5 h-5" />
              </button>

              {openDropdown === 'lang' && (
                <div className="absolute right-0 mt-2 w-44 rounded-xl bg-white dark:bg-[#1a2438] border border-slate-200 dark:border-slate-700 shadow-lg py-1.5 z-50">
                  {(
                    [
                      { code: 'EN', label: 'English' },
                      { code: 'RW', label: 'Kinyarwanda' },
                      { code: 'FR', label: 'Français' },
                    ] as { code: AppLanguage; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => {
                        setLanguage(item.code);
                        setOpenDropdown(null);
                      }}
                      className={`w-full px-3.5 py-2 text-left text-sm flex items-center justify-between cursor-pointer ${
                        language === item.code
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-[#075E54] dark:text-emerald-300 font-semibold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{item.label}</span>
                      {language === item.code && <Check className="w-4 h-4 text-[#059669]" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={cycleLanguage}
              className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Switch language"
            >
              <Globe className="w-4 h-4 text-[#075E54] dark:text-emerald-400" />
              <span>{language}</span>
            </button>

            <button
              type="button"
              onClick={() => navigateAndClose('register')}
              className="hidden lg:inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-bold bg-[#22C55E] hover:bg-[#16A34A] text-white shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{tr('Get Started')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {typeof document !== 'undefined' && mobileDrawerPortal && createPortal(mobileDrawerPortal, document.body)}
    </>
  );
};

export const PublicMarketingFooter: React.FC<{
  onSelectTab: (tab: string) => void;
  onOpenStorefront: () => void;
  themeMode: 'dark' | 'light';
  onToggleThemeMode: () => void;
}> = ({ onSelectTab, onOpenStorefront, themeMode, onToggleThemeMode }) => {
  const { tr, language, setLanguage } = useI18n();

  const go = (tab: string, sectionId?: string) => {
    onSelectTab(tab);
    if (typeof window !== 'undefined') {
      if (sectionId) {
        try {
          const url = new URL(window.location.href);
          url.searchParams.set('tab', tab);
          url.hash = sectionId;
          window.history.replaceState({ tab, sectionId }, '', url.toString());
        } catch {
          // Safe fallback
        }
        setTimeout(() => {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 120);
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  const whatsappSupportHref = buildWhatsAppUrl(
    PLATFORM_SUPPORT_WHATSAPP_DIGITS,
    'Hello ModokaLinka team, I would like help setting up my car rental fleet.'
  );

  return (
    <footer className="bg-[#0B1220] text-slate-300 border-t border-slate-800/80 pt-14 pb-24 lg:pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 pb-12 border-b border-slate-800">
          {/* Column 1: Brand */}
          <div className="lg:col-span-4 space-y-4">
            <ModokaLinkaLogo variant="full" size="md" forceLight={true} />
            <p className="text-sm text-slate-400 leading-relaxed max-w-xs">
              Put your car rental fleet online in minutes. Built for safari tour operators, airport
              transfers, VIP sedans, and city rentals across Rwanda.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => go('register')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <span>{tr('Launch Your Fleet')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => go('companies')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-700 hover:border-slate-500 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                <span>{tr('Browse Companies')}</span>
              </button>
            </div>
          </div>

          {/* Column 2: For Businesses */}
          <div className="lg:col-span-2 space-y-3.5">
            <h4 className="font-display font-extrabold text-xs uppercase tracking-[0.12em] text-white">
              For Businesses
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button type="button" onClick={() => go('register')} className="hover:text-emerald-400 transition-colors cursor-pointer">
                  Create My Fleet
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('login')} className="hover:text-emerald-400 transition-colors cursor-pointer">
                  Company Sign In
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('solutions', 'growing-fleets')} className="hover:text-emerald-400 transition-colors cursor-pointer">
                  Fleet Dashboard
                </button>
              </li>
              <li>
                <button type="button" onClick={onOpenStorefront} className="hover:text-emerald-400 transition-colors cursor-pointer">
                  Demo Booking Site
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('landing', 'prices')} className="hover:text-emerald-400 transition-colors cursor-pointer">
                  Pricing Plans
                </button>
              </li>
            </ul>
          </div>

          {/* Column 3: Ecosystem */}
          <div className="lg:col-span-3 space-y-3.5">
            <h4 className="font-display font-extrabold text-xs uppercase tracking-[0.12em] text-white">
              Ecosystem
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button type="button" onClick={() => go('companies')} className="hover:text-emerald-400 transition-colors cursor-pointer">
                  Active Rental Companies
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('solutions')} className="hover:text-emerald-400 transition-colors cursor-pointer">
                  Solutions &amp; Fleet Sizes
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('resources', 'free-tools')} className="hover:text-emerald-400 transition-colors cursor-pointer">
                  Guides &amp; Free Sharing Tools
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('solutions', 'driver-sms')} className="hover:text-emerald-400 transition-colors cursor-pointer">
                  Driver SMS Dispatch
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('resources', 'guides')} className="hover:text-emerald-400 transition-colors cursor-pointer">
                  Maintenance Schedule Guide
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('solutions', 'growing-fleets')} className="hover:text-emerald-400 transition-colors cursor-pointer">
                  Financial Profit Reports
                </button>
              </li>
            </ul>
          </div>

          {/* Column 4: Location & Support */}
          <div className="lg:col-span-3 space-y-3.5">
            <h4 className="font-display font-extrabold text-xs uppercase tracking-[0.12em] text-white">
              Location &amp; Support
            </h4>
            <div className="space-y-2.5 text-sm text-slate-400">
              <p className="text-slate-200 font-medium">Kigali, Rwanda</p>
              <p>
                WhatsApp Support:{' '}
                <a
                  href={whatsappSupportHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono font-semibold text-emerald-400 hover:underline transition-colors"
                >
                  {PLATFORM_SUPPORT_PHONE_DISPLAY}
                </a>
              </p>
              <p>
                Call Desk:{' '}
                <a
                  href={`tel:${PLATFORM_SUPPORT_PHONE_LOCAL}`}
                  className="font-mono font-semibold text-white hover:text-emerald-400 transition-colors"
                >
                  {PLATFORM_SUPPORT_PHONE_LOCAL}
                </a>
              </p>
              <p>
                Email:{' '}
                <a
                  href={`mailto:${PLATFORM_SUPPORT_EMAIL}`}
                  className="font-medium text-emerald-400 hover:underline break-all"
                >
                  {PLATFORM_SUPPORT_EMAIL}
                </a>
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Copyright & Utilities Bar */}
        <div className="pt-7 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs sm:text-sm text-slate-400">
          <span>© 2026 ModokaLinka Ltd. All rights reserved.</span>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <div className="inline-flex items-center rounded-lg border border-slate-700 overflow-hidden text-xs font-semibold">
              {(['EN', 'RW', 'FR'] as AppLanguage[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLanguage(code)}
                  className={`px-2.5 py-1.5 cursor-pointer transition-colors ${
                    language === code
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onToggleThemeMode}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
              aria-label="Toggle light or dark mode"
            >
              {themeMode === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{themeMode === 'dark' ? tr('Light') : tr('Dark')}</span>
            </button>

            <button
              type="button"
              onClick={() => go('resources')}
              className="inline-flex items-center gap-1 text-slate-300 hover:text-emerald-400 font-medium cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Support Center</span>
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
