import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ShieldCheck,
  Calendar,
  Radio,
  Globe,
  ArrowRight,
  Check,
  MapPin,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Plane,
  AlertTriangle,
  CheckCircle2,
  DollarSign,
  Menu,
  X,
  Sun,
  Moon,
  Play,
  Pause,
  Compass,
  Wrench,
  Tag,
  LogIn,
} from 'lucide-react';
import { ColorTheme } from '../theme';
import { Vehicle, Driver, Booking } from '../types';
import { checkBookingCollision } from '../utils/collision';
import { CATEGORY_DEFAULT_IMAGES, getVehicleImageUrl } from '../utils/vehicleImages';
import { useI18n, AppLanguage, AppCurrency } from '../utils/i18n';
import { LocaleCurrencySwitcher } from './LocaleCurrencySwitcher';
import { ModokaLinkaLogo } from './ModokaLinkaLogo';

interface LandingPageViewProps {
  onEnterApp: () => void;
  onOpenStorefront: () => void;
  onSelectTab: (tab: string) => void;
  currentTheme: ColorTheme;
  accentColorId: string;
  onSelectAccentColor: (themeId: string) => void;
  themeMode: 'dark' | 'light';
  onToggleThemeMode: () => void;
  vehicles: Vehicle[];
  drivers: Driver[];
  bookings: Booking[];
}

export const LandingPageView: React.FC<LandingPageViewProps> = ({
  onEnterApp,
  onOpenStorefront,
  onSelectTab,
  currentTheme,
  themeMode,
  onToggleThemeMode,
  vehicles,
  bookings,
}) => {
  const { formatMoney, tr, t, currency, setCurrency, language, setLanguage } = useI18n();

  const [activeToolTab, setActiveToolTab] = useState<'calendar' | 'sms' | 'booking_page'>('calendar');
  const [activeHeroSlide, setActiveHeroSlide] = useState<number>(0);
  const [isHeroAutoPlaying, setIsHeroAutoPlaying] = useState<boolean>(true);
  const [demoVehicleCategory, setDemoVehicleCategory] = useState<string>('LandCruiser');
  const [demoStartDate, setDemoStartDate] = useState<string>('2026-11-05');
  const [demoEndDate, setDemoEndDate] = useState<string>('2026-11-08');
  const [smsLanguage, setSmsLanguage] = useState<'RW' | 'EN'>('RW');
  const [calculatorCars, setCalculatorCars] = useState<number>(12);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!langMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLangMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [langMenuOpen]);

  const heroSlides = [
    {
      id: 'trip-calendar',
      src: '/assets/aistudio/image_4a60bb1c.png',
      shortLabel: { EN: 'Trip Calendar', RW: 'Kalendari', FR: 'Calendrier' },
      title: {
        EN: 'Visual Trip Calendar',
        RW: 'Kalendari y’Ingendo',
        FR: 'Calendrier Visuel',
      },
      caption: {
        EN: 'Track Booking, Reserved, Rental, and In Service dates with zero overlaps.',
        RW: 'Menya imodoka zafashwe n’iziri mu igaraje nta kwibeshya ku matariki.',
        FR: 'Suivez réservations, locations et entretien sans aucun doublon.',
      },
      tab: 'calendar',
      objectPos: 'object-top',
    },
    {
      id: 'fleet-overview',
      src: '/assets/aistudio/image_0a22daef.png',
      shortLabel: { EN: 'Dashboard', RW: 'Incamake', FR: 'Tableau' },
      title: {
        EN: 'Fleet Overview & Live Totals',
        RW: 'Incamake y’Imodoka n’Inyungu',
        FR: 'Vue Flotte & Revenus',
      },
      caption: {
        EN: 'Monitor cars on trips, money earned, ready drivers, and urgent alerts.',
        RW: 'Reba imodoka ziri mu rugendo, amafaranga yinjiye n’abashoferi biteguye.',
        FR: 'Suivez véhicules en course, revenus, chauffeurs prêts et alertes.',
      },
      tab: 'overview',
      objectPos: 'object-top',
    },
    {
      id: 'fleet-cars-pricing',
      src: '/assets/aistudio/image_b34ccb95.png',
      shortLabel: { EN: 'Fleet Cars', RW: 'Imodoka', FR: 'Véhicules' },
      title: {
        EN: 'Fleet Gallery & Daily Rates',
        RW: 'Imodoka n’Ibiciro ku Munsi',
        FR: 'Flotte & Tarifs Journaliers',
      },
      caption: {
        EN: 'Manage photos, seats, transmission, and RWF/USD daily pricing per plate.',
        RW: 'Cunga amafoto, imyanya n’ibiciro bya buri modoka mu buryo bworoshye.',
        FR: 'Gérez photos, places, transmission et tarifs RWF/USD par plaque.',
      },
      tab: 'vehicles',
      objectPos: 'object-top',
    },
    {
      id: 'cars-safety-checks',
      src: '/assets/aistudio/image_690faa54.png',
      shortLabel: { EN: 'Checks & Photos', RW: 'Igenzura', FR: 'Contrôles' },
      title: {
        EN: 'Drivers, Odometer & Compliance',
        RW: 'Abashoferi, Kirometero n’Impapuro',
        FR: 'Chauffeurs, Kilométrage & Conformité',
      },
      caption: {
        EN: 'Track assigned drivers, safety checks, insurance expiry, and service km.',
        RW: 'Genzura abashoferi, igenzura ry’imodoka, ubwishingizi n’igihe cya service.',
        FR: 'Suivez chauffeurs assignés, contrôle technique, assurance et révisions.',
      },
      tab: 'vehicles',
      objectPos: 'object-top',
    },
    {
      id: 'payments-momo',
      src: '/assets/aistudio/image_95701a51.png',
      shortLabel: { EN: 'Payments', RW: 'Ubwishyu', FR: 'Paiements' },
      title: {
        EN: 'Payments & Mobile Money',
        RW: 'Ubwishyu & Mobile Money',
        FR: 'Paiements & Mobile Money',
      },
      caption: {
        EN: 'Record MTN MoMo, Airtel Money, bank transfers, and customer receipts.',
        RW: 'Andika ubwishyu bwa MTN MoMo, Airtel Money, banki n’inyemezabwishyu.',
        FR: 'Enregistrez MTN MoMo, Airtel Money, virements et reçus clients.',
      },
      tab: 'payments',
      objectPos: 'object-top',
    },
    {
      id: 'reports-money',
      src: '/assets/aistudio/image_9aa2c29d.png',
      shortLabel: { EN: 'Reports', RW: 'Raporo', FR: 'Rapports' },
      title: {
        EN: 'Reports & Fleet Performance',
        RW: 'Raporo n’Imikorere y’Imodoka',
        FR: 'Rapports & Performance',
      },
      caption: {
        EN: 'Review monthly earnings, fleet usage, net profit, and driver ratings.',
        RW: 'Reba inyungu ya buri kwezi, ikoreshwa ry’imodoka n’amanota y’abashoferi.',
        FR: 'Analysez revenus mensuels, utilisation, bénéfice net et notes chauffeurs.',
      },
      tab: 'reports',
      objectPos: 'object-top',
    },
  ];

  const currentHeroSlide = heroSlides[activeHeroSlide] || heroSlides[0];

  useEffect(() => {
    if (!isHeroAutoPlaying) return;
    const timer = window.setInterval(() => {
      setActiveHeroSlide((prev) => (prev + 1) % heroSlides.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [isHeroAutoPlaying, heroSlides.length]);

  const sampleVehicle = vehicles.find((v) => v.category === demoVehicleCategory) || vehicles[0];
  const demoCollisionResult = sampleVehicle
    ? checkBookingCollision(sampleVehicle.id, demoStartDate, demoEndDate, bookings)
    : { hasCollision: false };

  const getRecommendedPlanName = (count: number) => {
    if (count <= 5) return `${t({ EN: 'Small Fleet', RW: 'Imodoka Nke', FR: 'Petite Flotte' })} (${formatMoney(35000)})`;
    if (count <= 20) return `${t({ EN: 'Growing Fleet', RW: 'Ikigo Gikura', FR: 'Flotte Croissante' })} (${formatMoney(75000)})`;
    return `${t({ EN: 'Large Fleet', RW: 'Ibigo Binini', FR: 'Grande Flotte' })} (${formatMoney(150000)})`;
  };

  const cycleLanguage = () => {
    const order: ('EN' | 'RW' | 'FR')[] = ['EN', 'RW', 'FR'];
    const idx = order.indexOf(language);
    setLanguage(order[(idx + 1) % order.length]);
  };

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  const scrollToSection = (sectionId: string) => {
    setMobileMenuOpen(false);
    setTimeout(() => {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const faqs = [
    {
      q: tr('How does it stop double bookings?'),
      a: tr('Each car in your garage is tracked by its plate number. If a car is already booked from Nov 5 to Nov 8, nobody can book that same car on those days.'),
    },
    {
      q: tr('Do drivers need a smartphone or internet?'),
      a: tr('No. Your driver gets a normal text message (SMS) in Kinyarwanda or English on any simple phone. They can reply YES or ARRIVED without internet.'),
    },
    {
      q: tr('How do customers book a car online?'),
      a: tr('You get your own simple website link. Tourists and companies see which cars are free, pick their dates, and book in a few taps.'),
    },
    {
      q: tr('Can customers pay with Mobile Money?'),
      a: tr('Yes. It works with MTN MoMo, Airtel Money, Bank Transfer, and Card, with all prices clearly shown in RWF or USD.'),
    },
    {
      q: tr('What happens if a flight at Kigali Airport is late?'),
      a: tr('When you add a flight number, the app watches the plane time. If the flight is late, it alerts your office and updates your driver.'),
    },
  ];

  const inputClass =
    'w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-slate-400 dark:focus:border-slate-500 transition-colors';

  const mobileDrawerPortal = mobileMenuOpen ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ModokaLinka features and navigation"
      className="fixed inset-0 h-[100dvh] max-h-[100dvh] z-[9999] bg-white dark:bg-[#151e30] flex flex-col overflow-hidden lg:hidden"
    >
      <div className="h-[76px] px-4 border-b border-[#E9EDEF] dark:border-slate-700/75 flex items-center justify-between shrink-0 bg-white dark:bg-[#151e30]">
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

      <div className="px-4 py-3 border-b border-[#E9EDEF] dark:border-slate-700/75 grid grid-cols-2 gap-3 bg-slate-50/70 dark:bg-[#111927]/60 shrink-0">
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onSelectTab('login');
          }}
          className="py-3 rounded-xl border-2 border-[#075E54] dark:border-emerald-400/70 bg-white dark:bg-transparent text-[#075E54] dark:text-emerald-300 font-bold text-base text-center cursor-pointer transition-colors"
        >
          {tr('Sign In')}
        </button>
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onEnterApp();
          }}
          className="py-3 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-white font-bold text-base text-center cursor-pointer shadow-xs transition-colors"
        >
          {tr('Get Started')}
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-5 py-2 divide-y divide-slate-100 dark:divide-slate-800">
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onOpenStorefront();
          }}
          className="w-full py-3.5 flex items-center justify-between text-left text-base font-bold text-[#111B21] dark:text-white cursor-pointer"
        >
          <span>{tr('Online Booking Website')}</span>
          <span className="text-xs font-bold text-[#059669] dark:text-emerald-400">{tr('Live Preview')}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onSelectTab('calendar');
          }}
          className="w-full py-3.5 flex items-center justify-between text-left text-base font-bold text-[#111B21] dark:text-white cursor-pointer"
        >
          <span>{tr('Visual Trip Calendar')}</span>
          <span className="text-xs font-semibold text-slate-400">{tr('No Overlaps')}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onSelectTab('vehicles');
          }}
          className="w-full py-3.5 flex items-center justify-between text-left text-base font-bold text-[#111B21] dark:text-white cursor-pointer"
        >
          <span>{tr('Fleet Cars & Daily Prices')}</span>
          <span className="text-xs font-semibold text-slate-400">{vehicles.length} {tr('Cars')}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onSelectTab('simulator');
          }}
          className="w-full py-3.5 flex items-center justify-between text-left text-base font-bold text-[#111B21] dark:text-white cursor-pointer"
        >
          <span>{tr('Driver SMS Dispatch')}</span>
          <span className="text-xs font-semibold text-slate-400">RW / EN</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onSelectTab('bookings');
          }}
          className="w-full py-3.5 flex items-center justify-between text-left text-base font-bold text-[#111B21] dark:text-white cursor-pointer"
        >
          <span>{tr('Bookings & MoMo Payments')}</span>
          <span className="text-xs font-semibold text-[#059669] dark:text-emerald-400">RWF / USD</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onSelectTab('dispatch');
          }}
          className="w-full py-3.5 flex items-center justify-between text-left text-base font-bold text-[#111B21] dark:text-white cursor-pointer"
        >
          <span>{tr('Airport Flight Alerts')}</span>
          <span className="text-xs font-semibold text-slate-400">{tr('Kigali Airport')}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onSelectTab('handovers');
          }}
          className="w-full py-3.5 flex items-center justify-between text-left text-base font-bold text-[#111B21] dark:text-white cursor-pointer"
        >
          <span>{tr('Car Checks & Fuel Logs')}</span>
          <span className="text-xs font-semibold text-slate-400">{tr('Handovers')}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onSelectTab('maintenance');
          }}
          className="w-full py-3.5 flex items-center justify-between text-left text-base font-bold text-[#111B21] dark:text-white cursor-pointer"
        >
          <span>{tr('Garage & Repairs Tracking')}</span>
          <span className="text-xs font-semibold text-slate-400">{tr('Safety')}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onSelectTab('reports');
          }}
          className="w-full py-3.5 flex items-center justify-between text-left text-base font-bold text-[#111B21] dark:text-white cursor-pointer"
        >
          <span>{tr('Revenue & Tax Reports')}</span>
          <span className="text-xs font-semibold text-slate-400">RRA Ready</span>
        </button>

        <button
          type="button"
          onClick={() => scrollToSection('how-it-works')}
          className="w-full py-3.5 flex items-center justify-between text-left text-base font-bold text-[#111B21] dark:text-white cursor-pointer"
        >
          <span>{tr('How It Works')}</span>
        </button>

        <button
          type="button"
          onClick={() => scrollToSection('try-it')}
          className="w-full py-3.5 flex items-center justify-between text-left text-base font-bold text-[#111B21] dark:text-white cursor-pointer"
        >
          <span>{tr('Try Double-Booking Check')}</span>
        </button>

        <button
          type="button"
          onClick={() => scrollToSection('prices')}
          className="w-full py-3.5 flex items-center justify-between text-left text-base font-bold text-[#111B21] dark:text-white cursor-pointer"
        >
          <span>{tr('Monthly Pricing')}</span>
        </button>

        <button
          type="button"
          onClick={() => scrollToSection('help')}
          className="w-full py-3.5 flex items-center justify-between text-left text-base font-bold text-[#111B21] dark:text-white cursor-pointer"
        >
          <span>{tr('Common Questions')}</span>
        </button>

        <div className="py-4 flex items-center justify-between gap-3">
          <LocaleCurrencySwitcher currentTheme={currentTheme} compact />
          <button
            type="button"
            onClick={onToggleThemeMode}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            {themeMode === 'dark' ? (
              <>
                <Sun className="w-4 h-4 text-amber-400" />
                <span>{tr('Light')}</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4" />
                <span>{tr('Dark')}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div className="min-h-screen bg-[#F0F2F5] dark:bg-[#111927] text-[#111B21] dark:text-slate-100 transition-colors overflow-x-clip">
      {/* Persistent Top Forest-Teal Announcement Strip */}
      <div className="bg-[#075E54] text-white py-2.5 px-4 text-center text-xs sm:text-sm font-bold border-b border-[#064E46]">
        {t({
          EN: 'Built for Car Rental Fleets in Rwanda · Live Booking Website, Calendar & MoMo Ready',
          RW: 'Yubakiwe Ibigo by’Imodoka mu Rwanda · Urubuga rw’Imodoka, Kalendari & MoMo',
          FR: 'Conçu pour les Agences au Rwanda · Site de Réservation, Calendrier & MoMo',
        })}
      </div>

      {/* 1. Single-Row Sticky Navigation Bar */}
      <header className="sticky top-0 z-50 bg-white/95 dark:bg-[#151e30]/95 backdrop-blur-md border-b border-[#E9EDEF] dark:border-slate-700/75">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-[76px] sm:h-20 flex items-center justify-between gap-4">
          {/* Brand Zone */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center shrink-0 text-left cursor-pointer"
            aria-label="ModokaLinka home"
          >
            <ModokaLinkaLogo variant="full" size="lg" />
          </button>

          {/* Desktop Links */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-semibold text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={onOpenStorefront}
              className="hover:text-[#075E54] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {tr('Booking Website')}
            </button>
            <a href="#how-it-works" className="hover:text-[#075E54] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {tr('How it works')}
            </a>
            <a href="#try-it" className="hover:text-[#075E54] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {tr('Live Demo')}
            </a>
            <a href="#prices" className="hover:text-[#075E54] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {tr('Pricing')}
            </a>
            <a href="#help" className="hover:text-[#075E54] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {tr('FAQ')}
            </a>
          </nav>

          {/* Right Controls: Clean Globe Icon + Get Started on Desktop, Globe + Menu on Mobile */}
          <div className="flex items-center gap-3 shrink-0">
            {/* Desktop: Single Globe icon opening all languages */}
            <div ref={langMenuRef} className="relative hidden lg:block">
              <button
                type="button"
                onClick={() => setLangMenuOpen((prev) => !prev)}
                className="w-10 h-10 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#075E54] dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Choose language"
                aria-expanded={langMenuOpen}
                aria-haspopup="menu"
                title="Language"
              >
                <Globe className="w-5 h-5" />
              </button>

              {langMenuOpen && (
                <div
                  role="menu"
                  aria-label="Language options"
                  className="absolute right-0 mt-2 w-48 rounded-xl bg-white dark:bg-[#1a2438] border border-slate-200 dark:border-slate-700 shadow-lg py-1.5 z-50"
                >
                  {(
                    [
                      { code: 'EN', label: 'English' },
                      { code: 'RW', label: 'Kinyarwanda' },
                      { code: 'FR', label: 'Français' },
                    ] as { code: AppLanguage; label: string }[]
                  ).map((item) => {
                    const isSelected = language === item.code;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isSelected}
                        onClick={() => {
                          setLanguage(item.code);
                          setLangMenuOpen(false);
                        }}
                        className={`w-full px-3.5 py-2 text-left text-sm flex items-center justify-between transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-[#075E54] dark:text-emerald-300 font-semibold'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span>{item.label}</span>
                        {isSelected && <Check className="w-4 h-4 text-[#059669] dark:text-emerald-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Mobile: Compact language cycler */}
            <button
              type="button"
              onClick={cycleLanguage}
              className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Switch language"
              title="Switch language"
            >
              <Globe className="w-4 h-4 text-[#075E54] dark:text-emerald-400" />
              <span>{language}</span>
            </button>

            {/* Desktop: Single primary CTA redirecting to Login / Register */}
            <button
              type="button"
              onClick={() => onSelectTab('login')}
              className="hidden lg:inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-bold bg-[#22C55E] hover:bg-[#16A34A] text-white shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{tr('Get Started')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {typeof document !== 'undefined' && mobileDrawerPortal && createPortal(mobileDrawerPortal, document.body)}

      {/* 2. Hero Section — Bright Animated Real-System Screenshots Backdrop with Non-Blocking Hooks */}
      <section className="relative overflow-hidden bg-[#F4F7F6] dark:bg-[#111927] text-[#111B21] dark:text-white border-b border-[#E9EDEF] dark:border-slate-700/75 min-h-[540px] lg:min-h-[600px] flex flex-col justify-between">
        {/* Animated Full-Bleed System Screenshots Background — Completely Clear & Unobstructed */}
        <div className="absolute inset-0 pointer-events-none select-none overflow-hidden" aria-hidden="true">
          {heroSlides.map((slide, idx) => {
            const isActive = idx === activeHeroSlide;
            return (
              <div
                key={slide.id}
                className={`absolute inset-0 transition-opacity duration-1000 ease-out ${
                  isActive ? 'opacity-100 z-[1]' : 'opacity-0 z-0'
                }`}
              >
                <img
                  key={isActive ? `${slide.id}-active` : slide.id}
                  src={slide.src}
                  alt={t(slide.title)}
                  referrerPolicy="no-referrer"
                  className={`w-full h-full object-cover ${slide.objectPos} ${
                    isActive && isHeroAutoPlaying ? 'ml-hero-kenburns' : ''
                  }`}
                />
              </div>
            );
          })}

          {/* Feather only the very bottom edge so screenshots stay bright, crisp, and fully animated */}
          <div className="absolute inset-x-0 bottom-0 h-28 z-[2] bg-gradient-to-t from-[#F0F2F5]/75 via-[#F0F2F5]/20 to-transparent dark:from-[#111927]/80 dark:via-[#111927]/25 dark:to-transparent" />
        </div>

        {/* Foreground Translucent Hooks Card & Bottom Control Strip — Compact so background animations shine */}
        <div className="relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-8 pb-8 sm:pt-12 sm:pb-10 lg:pt-14 lg:pb-12 flex-1 flex flex-col justify-between gap-8 lg:gap-12">
          <div className="max-w-xl rounded-2xl bg-white/68 dark:bg-[#151e30]/75 backdrop-blur-md border border-white/80 dark:border-slate-700/70 shadow-lg p-5 sm:p-7 space-y-4">
            <div className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#075E54] dark:text-emerald-400">
              {t({
                EN: 'MODOKALINKA RWANDA · CAR RENTAL PLATFORM',
                RW: 'MODOKALINKA RWANDA · UBURYO BW’IBIGO BY’IMODOKA',
                FR: 'MODOKALINKA RWANDA · PLATEFORME DE LOCATION',
              })}
            </div>

            <h1 className="kf-page-title text-[28px] sm:text-4xl lg:text-[42px] text-[#111B21] dark:text-white leading-[1.08] text-balance">
              {t({
                EN: 'Stop Managing Your Fleet Through ',
                RW: 'Hagarika Gucunga Imodoka Ukoresheje ',
                FR: 'Ne Gérez Plus Votre Flotte Par ',
              })}
              <span className="text-[#059669] dark:text-emerald-400">
                {t({
                  EN: 'Calls, Spreadsheets and Paperwork.',
                  RW: 'Telefone, Imbonerahamwe n’Impapuro.',
                  FR: 'Appels, Tableurs et Paperasse.',
                })}
              </span>
            </h1>

            <p className="text-sm sm:text-base text-slate-800 dark:text-slate-100 leading-relaxed font-medium">
              {t({
                EN: 'Manage vehicles, bookings, drivers, customers, maintenance, payments and daily operations from one platform. Give your team the tools to coordinate work while keeping control of your entire business.',
                RW: 'Cunga imodoka, ingendo, abashoferi, abakiriya, igaraje, ubwishyu n’imirimo ya buri munsi ku rubuga rumwe. Ha ikipe yawe ibikoresho byo gukorana neza ugumane ububasha bwose ku bucuruzi bwawe.',
                FR: 'Gérez véhicules, réservations, chauffeurs, clients, entretien, paiements et opérations quotidiennes sur une seule plateforme. Donnez à votre équipe les outils pour se coordonner tout en gardant le contrôle de toute votre entreprise.',
              })}
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onEnterApp}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm sm:text-base font-extrabold bg-[#22C55E] hover:bg-[#16A34A] text-white shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{tr('Open Fleet Dashboard')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onOpenStorefront}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm sm:text-base font-extrabold bg-white/90 hover:bg-white dark:bg-[#1a2438]/90 dark:hover:bg-slate-800 text-[#075E54] dark:text-emerald-300 border border-slate-200 dark:border-slate-700 shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Globe className="w-4 h-4 text-[#059669] dark:text-emerald-400" />
                <span>{tr('Preview Booking Page')}</span>
              </button>
            </div>
          </div>

          {/* Interactive Real-Feature Showcase Strip */}
          <div className="rounded-2xl bg-white/82 dark:bg-[#151e30]/86 backdrop-blur-md border border-white/90 dark:border-slate-700/80 shadow-md p-3.5 sm:p-4 space-y-2.5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2 text-xs font-mono text-[#075E54] dark:text-emerald-400">
                  <span>{String(activeHeroSlide + 1).padStart(2, '0')} / {String(heroSlides.length).padStart(2, '0')}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-sans font-bold uppercase tracking-wider">{t(currentHeroSlide.title)}</span>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-200 truncate">{t(currentHeroSlide.caption)}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (currentHeroSlide.tab === 'storefront') {
                      onOpenStorefront();
                    } else {
                      onSelectTab(currentHeroSlide.tab);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-[#075E54]/10 hover:bg-[#075E54]/15 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25 text-[#075E54] dark:text-emerald-300 border border-[#075E54]/20 dark:border-emerald-500/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{t({ EN: 'Open Screen', RW: 'Fungura Igice', FR: 'Ouvrir' })}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setActiveHeroSlide((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)}
                  className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="Previous screenshot"
                  title="Previous screenshot"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setIsHeroAutoPlaying((prev) => !prev)}
                  className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center justify-center transition-colors cursor-pointer"
                  aria-label={isHeroAutoPlaying ? 'Pause slideshow' : 'Play slideshow'}
                  title={isHeroAutoPlaying ? 'Pause slideshow' : 'Play slideshow'}
                >
                  {isHeroAutoPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveHeroSlide((prev) => (prev + 1) % heroSlides.length)}
                  className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="Next screenshot"
                  title="Next screenshot"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {heroSlides.map((slide, idx) => {
                const isSelected = idx === activeHeroSlide;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => setActiveHeroSlide(idx)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                      isSelected
                        ? 'bg-[#075E54] text-white border-[#075E54] dark:bg-[#22C55E] dark:border-[#22C55E]'
                        : 'bg-slate-100/90 text-slate-700 border-slate-200 hover:bg-slate-200/80 dark:bg-slate-800/70 dark:text-slate-300 dark:border-slate-700 dark:hover:bg-slate-700'
                    }`}
                  >
                    {idx + 1}. {t(slide.shortLabel)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 3. How It Works — 3 Simple Tools */}
      <section id="how-it-works" className="py-16 sm:py-24 bg-[#F0F2F5] dark:bg-[#111927] border-b border-[#E9EDEF] dark:border-slate-700/75">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="max-w-3xl mb-10">
            <h2 className="kf-page-title text-3xl sm:text-5xl lg:text-[50px] text-[#111B21] dark:text-white leading-[1.06]">
              {t({ EN: 'Three simple tools ', RW: 'Ibikoresho bitatu ', FR: 'Trois outils simples ' })}
              <span className="text-[#059669] dark:text-emerald-400">
                {t({ EN: 'in one place', RW: 'hamwe mu buryo bumwe', FR: 'au même endroit' })}
              </span>
            </h2>
            <p className="mt-3 text-lg text-slate-600 dark:text-slate-300">
              {tr('Everything your office, your drivers, and your customers need.')}
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center bg-slate-200/70 dark:bg-slate-800/80 p-1 rounded-lg mb-6 gap-1">
            <button
              type="button"
              onClick={() => setActiveToolTab('calendar')}
              className={`px-3.5 py-2 rounded-md text-sm flex items-center gap-2 transition-all cursor-pointer ${
                activeToolTab === 'calendar'
                  ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white font-semibold shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Calendar className="w-4 h-4 accent-text" />
              <span>1. {tr('Trip Calendar')}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveToolTab('sms')}
              className={`px-3.5 py-2 rounded-md text-sm flex items-center gap-2 transition-all cursor-pointer ${
                activeToolTab === 'sms'
                  ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white font-semibold shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Radio className="w-4 h-4 accent-text" />
              <span>2. {tr('Send SMS to drivers')}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveToolTab('booking_page')}
              className={`px-3.5 py-2 rounded-md text-sm flex items-center gap-2 transition-all cursor-pointer ${
                activeToolTab === 'booking_page'
                  ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white font-semibold shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Globe className="w-4 h-4 accent-text" />
              <span>3. {tr('Booking Website')}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl kf-card p-6 sm:p-8">
            <div className="lg:col-span-5 space-y-5">
              {activeToolTab === 'calendar' && (
                <>
                  <h3 className="kf-page-title text-[30px] sm:text-[36px] text-[#111B21] dark:text-white leading-[1.08]">
                    {tr('See every car on one calendar')}
                  </h3>
                  <p className="text-[16px] sm:text-[17px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    {tr('Look at your whole week in seconds. Know right away which car is out on a trip, which car is in repair, and which car is ready.')}
                  </p>
                  <ul className="space-y-3 text-[15px] font-medium text-slate-800 dark:text-slate-100">
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-[#059669] dark:text-emerald-400 shrink-0" />
                      <span>{tr('Blocks double bookings before they happen')}</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-[#059669] dark:text-emerald-400 shrink-0" />
                      <span>{tr('Hides cars that are in the garage for repair')}</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-[#059669] dark:text-emerald-400 shrink-0" />
                      <span>{tr('Calculates total price automatically')} ({currency})</span>
                    </li>
                  </ul>
                  <button
                    type="button"
                    onClick={() => onSelectTab('calendar')}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-bold bg-[#22C55E] hover:bg-[#16A34A] text-white transition-colors cursor-pointer"
                  >
                    <span>{tr('Open Calendar')}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </>
              )}

              {activeToolTab === 'sms' && (
                <>
                  <h3 className="kf-page-title text-[30px] sm:text-[36px] text-[#111B21] dark:text-white leading-[1.08]">
                    {tr('Send trips to drivers by text message')}
                  </h3>
                  <p className="text-[16px] sm:text-[17px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    {tr('Your drivers do not need internet bundles or an app. One click sends the pickup place, time, and customer name by normal SMS.')}
                  </p>
                  <ul className="space-y-3 text-[15px] font-medium text-slate-800 dark:text-slate-100">
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-[#059669] dark:text-emerald-400 shrink-0" />
                      <span>{tr('Messages in Kinyarwanda or English')}</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-[#059669] dark:text-emerald-400 shrink-0" />
                      <span>{tr('Drivers confirm by simple SMS reply')}</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-[#059669] dark:text-emerald-400 shrink-0" />
                      <span>{tr('Updates drivers when a flight is late')}</span>
                    </li>
                  </ul>
                  <button
                    type="button"
                    onClick={() => onSelectTab('simulator')}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-bold bg-[#22C55E] hover:bg-[#16A34A] text-white transition-colors cursor-pointer"
                  >
                    <span>{tr('Try SMS Sender')}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </>
              )}

              {activeToolTab === 'booking_page' && (
                <>
                  <h3 className="kf-page-title text-[30px] sm:text-[36px] text-[#111B21] dark:text-white leading-[1.08]">
                    {tr('Let customers book online anytime')}
                  </h3>
                  <p className="text-[16px] sm:text-[17px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    {tr('Share your booking page link on WhatsApp or your website. Tourists and NGOs see free cars and pay with Mobile Money or Card.')}
                  </p>
                  <ul className="space-y-3 text-[15px] font-medium text-slate-800 dark:text-slate-100">
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-[#059669] dark:text-emerald-400 shrink-0" />
                      <span>{tr('Shows only cars that are really free')}</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-[#059669] dark:text-emerald-400 shrink-0" />
                      <span>{tr('Clear daily prices in RWF or USD')}</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-[#059669] dark:text-emerald-400 shrink-0" />
                      <span>{tr('MTN MoMo, Airtel Money & Card')}</span>
                    </li>
                  </ul>
                  <button
                    type="button"
                    onClick={onOpenStorefront}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-bold bg-[#22C55E] hover:bg-[#16A34A] text-white transition-colors cursor-pointer"
                  >
                    <span>{tr('Open Booking Website')}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            <div className="lg:col-span-7">
              {activeToolTab === 'calendar' && (
                <div className="p-5 sm:p-6 rounded-xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/75 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-display font-extrabold text-lg tracking-[-0.02em] text-[#111B21] dark:text-white">
                      Weekly Car Schedule
                    </h4>
                    <span className="text-sm text-slate-500 dark:text-slate-400 font-medium">4 to 10 Nov</span>
                  </div>
                  <div className="space-y-4 text-sm">
                    <div>
                      <div className="flex justify-between mb-1.5 text-slate-600 dark:text-slate-300">
                        <span>Toyota Prado (<span className="font-mono">RAD 789 C</span>)</span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Free 9 Nov</span>
                      </div>
                      <div className="grid grid-cols-7 gap-1.5 h-8 text-[13px] font-semibold">
                        <div className="col-span-1 bg-slate-200/70 dark:bg-slate-800 rounded-md flex items-center justify-center text-slate-500 dark:text-slate-400 font-mono">
                          04
                        </div>
                        <div className="col-span-4 bg-amber-50 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/30 rounded-md flex items-center justify-center text-amber-700 dark:text-amber-400 truncate px-1">
                          Safari Trip
                        </div>
                        <div className="col-span-2 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 rounded-md flex items-center justify-center text-emerald-700 dark:text-emerald-400">
                          Free
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between mb-1.5 text-slate-600 dark:text-slate-300">
                        <span>Toyota RAV4 (<span className="font-mono">RAC 452 B</span>)</span>
                        <span className="accent-text font-semibold">Airport Transfer</span>
                      </div>
                      <div className="grid grid-cols-7 gap-1.5 h-8 text-[13px] font-semibold">
                        <div className="col-span-2 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 rounded-md flex items-center justify-center text-emerald-700 dark:text-emerald-400">
                          Free
                        </div>
                        <div className="col-span-3 bg-blue-50 dark:bg-blue-500/10 border border-blue-200/80 dark:border-blue-500/30 rounded-md flex items-center justify-center text-blue-700 dark:text-blue-400 truncate px-1">
                          Hotel Pickup
                        </div>
                        <div className="col-span-2 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 rounded-md flex items-center justify-center text-emerald-700 dark:text-emerald-400">
                          Free
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between mb-1.5 text-slate-600 dark:text-slate-300">
                        <span>Toyota Coaster (<span className="font-mono">RAD 310 F</span>)</span>
                        <span className="text-rose-600 dark:text-rose-400 font-semibold">In Repair</span>
                      </div>
                      <div className="grid grid-cols-7 gap-1.5 h-8 text-[13px] font-semibold">
                        <div className="col-span-3 bg-rose-50 dark:bg-rose-500/10 border border-rose-200/80 dark:border-rose-500/30 rounded-md flex items-center justify-center text-rose-700 dark:text-rose-400 truncate px-1">
                          Brake Repair
                        </div>
                        <div className="col-span-4 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 rounded-md flex items-center justify-center text-emerald-700 dark:text-emerald-400 truncate px-1">
                          Ready to Book
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeToolTab === 'sms' && (
                <div className="p-5 sm:p-6 rounded-xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/75 space-y-3">
                  <h4 className="font-display font-extrabold text-lg tracking-[-0.02em] text-[#111B21] dark:text-white">
                    Example text message sent to driver&apos;s phone:
                  </h4>
                  <div className="p-4 rounded-xl bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 text-sm leading-relaxed space-y-2">
                    <div className="text-[13px] text-slate-500 dark:text-slate-400 font-mono">
                      To: Jean-Paul M. (+250 788 456 789)
                    </div>
                    <p className="text-slate-800 dark:text-slate-200">
                      Muraho Jean-Paul, ufite urugendo rushya! Imodoka: Toyota Prado (RAD 789 C). Umukiriya: Dr. Sarah Jenkins. Aho guhagurukira: Kigali Airport (09:30 AM).
                    </p>
                    <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 font-mono">
                      Reply &quot;YEGO 101&quot; to confirm
                    </p>
                  </div>
                </div>
              )}

              {activeToolTab === 'booking_page' && (
                <div className="p-5 rounded-xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/75 space-y-3">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    What your customers see online:
                  </div>
                  {[
                    {
                      model: vehicles[0]?.model_name || 'Toyota Land Cruiser Prado',
                      specs: `${vehicles[0]?.seating_capacity || 7} Seats · ${vehicles[0]?.fuel_type || 'Diesel'} · ${vehicles[0]?.transmission || 'Automatic'}`,
                      price: formatMoney(vehicles[0]?.daily_rate_rwf || 180000),
                      img: vehicles[0] ? getVehicleImageUrl(vehicles[0]) : CATEGORY_DEFAULT_IMAGES.LandCruiser,
                      fallback: vehicles[0] ? CATEGORY_DEFAULT_IMAGES[vehicles[0].category] : CATEGORY_DEFAULT_IMAGES.LandCruiser,
                    },
                    {
                      model: vehicles[2]?.model_name || 'Toyota RAV4',
                      specs: `${vehicles[2]?.seating_capacity || 5} Seats · ${vehicles[2]?.fuel_type || 'Petrol'} · ${vehicles[2]?.transmission || 'Automatic'}`,
                      price: formatMoney(vehicles[2]?.daily_rate_rwf || 60000),
                      img: vehicles[2] ? getVehicleImageUrl(vehicles[2]) : CATEGORY_DEFAULT_IMAGES.RAV4,
                      fallback: vehicles[2] ? CATEGORY_DEFAULT_IMAGES[vehicles[2].category] : CATEGORY_DEFAULT_IMAGES.RAV4,
                    },
                  ].map((item) => (
                    <div
                      key={item.model}
                      className="p-3.5 rounded-xl bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={item.img}
                          alt={item.model}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.src = item.fallback;
                          }}
                          className="w-16 h-12 rounded-lg object-cover border border-slate-200/80 dark:border-slate-700 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {item.model}
                          </div>
                          <div className="text-[13px] text-slate-500 dark:text-slate-400 truncate">{item.specs}</div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                          {item.price}
                        </div>
                        <div className="text-[13px] text-slate-500 dark:text-slate-400">per day</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Try It Live — Instant Interactive Demo */}
      <section id="try-it" className="py-16 sm:py-24 bg-white dark:bg-[#151e30] border-b border-[#E9EDEF] dark:border-slate-700/75">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="max-w-3xl mb-10">
            <h2 className="kf-page-title text-3xl sm:text-5xl lg:text-[50px] text-[#111B21] dark:text-white leading-[1.06]">
              {t({ EN: 'Try it ', RW: 'Gerageza ', FR: 'Essayez ' })}
              <span className="text-[#059669] dark:text-emerald-400">
                {t({ EN: 'right here', RW: 'ako kanya', FR: 'ici même' })}
              </span>
            </h2>
            <p className="mt-3 text-lg text-slate-600 dark:text-slate-300">
              {tr('Pick dates to test double-booking protection, or switch the driver SMS language.')}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Test 1: Check Car Availability */}
            <div className="p-6 rounded-2xl bg-[#F0F2F5]/70 dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 kf-card flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {tr('1. Check if a car is free')}
                </h3>

                <div className="space-y-3.5">
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                      {tr('Pick a car')}
                    </label>
                    <select
                      value={demoVehicleCategory}
                      onChange={(e) => setDemoVehicleCategory(e.target.value)}
                      className={inputClass}
                    >
                      <option value="LandCruiser">Toyota Land Cruiser Prado</option>
                      <option value="RAV4">Toyota RAV4</option>
                      <option value="Coaster">Toyota Coaster Bus</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {tr('Start date')}
                      </label>
                      <input
                        type="date"
                        value={demoStartDate}
                        onChange={(e) => setDemoStartDate(e.target.value)}
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {tr('End date')}
                      </label>
                      <input
                        type="date"
                        value={demoEndDate}
                        onChange={(e) => setDemoEndDate(e.target.value)}
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                  </div>
                </div>

                {demoCollisionResult.hasCollision ? (
                  <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200/80 dark:border-rose-500/30 space-y-1">
                    <div className="flex items-center gap-2 text-sm font-semibold text-rose-700 dark:text-rose-400">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{tr('Already booked on these dates')}</span>
                    </div>
                    <p className="text-sm text-slate-800 dark:text-slate-200">
                      {tr('Booked by')} {demoCollisionResult.conflictingBooking?.client_name} (
                      <span className="font-mono">{demoCollisionResult.conflictingBooking?.start_date}</span> →{' '}
                      <span className="font-mono">{demoCollisionResult.conflictingBooking?.end_date}</span>). {tr('Choose other dates.')}
                    </p>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 space-y-1">
                    <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{tr('Car is free — Ready to book')}</span>
                    </div>
                    <p className="text-sm text-slate-800 dark:text-slate-200">
                      {tr('No other trip on these days. Safe to confirm.')}
                    </p>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200/80 dark:border-slate-700/75 flex items-center justify-between text-sm">
                <span className="text-slate-500 dark:text-slate-400">{tr('Try Nov 05–08 to see a blocked date')}</span>
                <button
                  type="button"
                  onClick={() => {
                    setDemoStartDate('2026-11-12');
                    setDemoEndDate('2026-11-15');
                  }}
                  className="font-semibold text-[#059669] dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  {tr('Pick free dates')}
                </button>
              </div>
            </div>

            {/* Test 2: Driver SMS Preview */}
            <div className="p-6 rounded-2xl bg-[#F0F2F5]/70 dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 kf-card flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    {tr('2. Driver text message (SMS)')}
                  </h3>
                  <div className="inline-flex items-center bg-slate-200/70 dark:bg-slate-800/80 p-1 rounded-lg text-sm">
                    <button
                      type="button"
                      onClick={() => setSmsLanguage('RW')}
                      className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
                        smsLanguage === 'RW'
                          ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white font-semibold shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Kinyarwanda
                    </button>
                    <button
                      type="button"
                      onClick={() => setSmsLanguage('EN')}
                      className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
                        smsLanguage === 'EN'
                          ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white font-semibold shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      English
                    </button>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-white dark:bg-[#151e30] border border-slate-200/80 dark:border-slate-700/75 text-sm leading-relaxed space-y-2.5">
                  <div className="text-[13px] text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-700/75 pb-2">
                    Message sent to driver&apos;s phone
                  </div>
                  {smsLanguage === 'RW' ? (
                    <div className="space-y-1.5 text-slate-900 dark:text-slate-100">
                      <p className="font-semibold">Muraho Jean-Paul, ufite urugendo rushya:</p>
                      <p className="text-slate-600 dark:text-slate-300">
                        • Imodoka: Toyota Prado (RAD 789 C)<br />
                        • Umukiriya: Dr. Sarah Jenkins<br />
                        • Aho guhagurukira: Kigali Airport (09:30 AM)<br />
                        • Aho kwerekeza: Musanze (Volcanoes NP)
                      </p>
                      <p className="text-sm font-semibold font-mono text-emerald-600 dark:text-emerald-400">
                        Subiza &quot;YEGO 101&quot; kwemeza
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1.5 text-slate-900 dark:text-slate-100">
                      <p className="font-semibold">Hello Jean-Paul, you have a new trip:</p>
                      <p className="text-slate-600 dark:text-slate-300">
                        • Car: Toyota Prado (RAD 789 C)<br />
                        • Client: Dr. Sarah Jenkins<br />
                        • Pickup: Kigali Airport (09:30 AM)<br />
                        • Going to: Musanze (Volcanoes NP)
                      </p>
                      <p className="text-sm font-semibold font-mono text-emerald-600 dark:text-emerald-400">
                        Reply &quot;YES 101&quot; to confirm
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200/80 dark:border-slate-700/75 flex items-center justify-between text-sm">
                <span className="text-slate-500 dark:text-slate-400">No internet needed on driver&apos;s phone</span>
                <button
                  type="button"
                  onClick={() => onSelectTab('simulator')}
                  className="font-semibold text-[#059669] dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Open full SMS tester
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Built for Rwanda — 3 Clear Benefits */}
      <section className="py-16 sm:py-24 bg-[#F0F2F5] dark:bg-[#111927] border-b border-[#E9EDEF] dark:border-slate-700/75">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="max-w-3xl mb-12">
            <h2 className="kf-page-title text-3xl sm:text-5xl lg:text-[50px] text-[#111B21] dark:text-white leading-[1.06]">
              {t({
                EN: 'Made for how transport works ',
                RW: 'Byubakiwe uko gutwara abantu bikora ',
                FR: 'Conçu pour le transport ',
              })}
              <span className="text-[#F97316] dark:text-orange-400">
                {t({ EN: 'in Rwanda', RW: 'mu Rwanda', FR: 'au Rwanda' })}
              </span>
            </h2>
          </div>

          <div className="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 -mx-4 px-4 md:mx-0 md:px-0 md:pb-0 md:grid md:grid-cols-3 md:gap-6">
            <div className="w-[82vw] max-w-[330px] shrink-0 snap-center md:w-auto md:max-w-none p-7 rounded-2xl bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 kf-card space-y-3.5">
              <div className="w-12 h-12 rounded-2xl flex items-center justify-center bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <DollarSign className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-extrabold text-[#111B21] dark:text-white">{tr('Mobile Money & Bank Pay')}</h3>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                {tr('Track MTN MoMo, Airtel Money, bank transfers, and cards cleanly in RWF or USD.')}
              </p>
            </div>

            <div className="w-[82vw] max-w-[330px] shrink-0 snap-center md:w-auto md:max-w-none p-7 rounded-2xl bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 kf-card space-y-3.5">
              <div className="w-12 h-12 rounded-2xl flex items-center justify-center bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400">
                <Plane className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-extrabold text-[#111B21] dark:text-white">{tr('Airport flight alerts')}</h3>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                {tr('Know when a plane is late at Kigali Airport so drivers wait at the right time.')}
              </p>
            </div>

            <div className="w-[82vw] max-w-[330px] shrink-0 snap-center md:w-auto md:max-w-none p-7 rounded-2xl bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 kf-card space-y-3.5">
              <div className="w-12 h-12 rounded-2xl flex items-center justify-center bg-orange-50 dark:bg-orange-500/15 text-orange-600 dark:text-orange-400">
                <MapPin className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-extrabold text-[#111B21] dark:text-white">{tr('City & Safari Trips')}</h3>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                {tr('Ready for Kigali city rides, Volcanoes, Akagera, Nyungwe, and Lake Kivu trips.')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Simple Monthly Prices */}
      <section id="prices" className="py-16 sm:py-24 bg-white dark:bg-[#151e30] border-b border-[#E9EDEF] dark:border-slate-700/75">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="text-center max-w-3xl mx-auto mb-12">
            <h2 className="kf-page-title text-3xl sm:text-5xl lg:text-[50px] text-[#111B21] dark:text-white leading-[1.06]">
              {t({ EN: 'Simple ', RW: 'Ibiciro ', FR: 'Forfaits ' })}
              <span className="text-[#059669] dark:text-emerald-400">
                {t({ EN: 'monthly plans', RW: 'bya buri kwezi bisobanutse', FR: 'mensuels simples' })}
              </span>
            </h2>
            <p className="mt-3 text-lg text-slate-600 dark:text-slate-300">
              {tr('One flat monthly price. No extra booking fees.')}
            </p>
            <div className="mt-5 inline-flex items-center bg-slate-100 dark:bg-slate-800/80 p-1 rounded-lg border border-slate-200/80 dark:border-slate-700/80">
              {(['RWF', 'USD'] as AppCurrency[]).map((curr) => {
                const isActive = currency === curr;
                return (
                  <button
                    key={curr}
                    type="button"
                    onClick={() => setCurrency(curr)}
                    className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {curr === 'USD' ? 'USD ($)' : 'RWF'}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="max-w-xl mx-auto mb-12 p-5 rounded-2xl bg-[#F0F2F5] dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75">
            <div className="flex items-center justify-between mb-2.5 text-sm">
              <span className="font-semibold text-slate-700 dark:text-slate-300">{tr('How many cars do you own?')}</span>
              <span className="font-bold font-mono tabular-nums text-[#111B21] dark:text-white">
                {calculatorCars} {tr('Cars')}
              </span>
            </div>
            <input
              type="range"
              min="1"
              max="40"
              value={calculatorCars}
              onChange={(e) => setCalculatorCars(Number(e.target.value))}
              className="w-full h-2 cursor-pointer accent-[#059669]"
            />
            <div className="mt-2.5 flex items-center justify-between text-sm text-slate-500 dark:text-slate-400">
              <span>1</span>
              <span className="font-bold text-[#059669] dark:text-emerald-400">
                {tr('Recommended plan')}: {getRecommendedPlanName(calculatorCars)}
              </span>
              <span>40+</span>
            </div>
          </div>

          <div className="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-3 -mx-4 px-4 md:mx-0 md:px-0 md:pb-0 md:grid md:grid-cols-3 md:gap-6 max-w-6xl mx-auto items-stretch">
            {/* Plan 1 */}
            <div className="w-[82vw] max-w-[340px] shrink-0 snap-center md:w-auto md:max-w-none p-7 sm:p-8 rounded-2xl bg-white dark:bg-[#1a2438] border border-slate-200 dark:border-slate-700/75 kf-card flex flex-col justify-between">
              <div className="space-y-4">
                <div className="text-sm font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">{tr('Small Fleet')}</div>
                <div className="flex items-baseline gap-1.5">
                  <span className="kf-kpi-number text-4xl sm:text-5xl text-[#111B21] dark:text-white tabular-nums">
                    {formatMoney(35000)}
                  </span>
                  <span className="text-sm text-slate-500 dark:text-slate-400 font-mono">/ {tr('mo')}</span>
                </div>
                <p className="text-base text-slate-600 dark:text-slate-300">{tr('For small owners with up to 5 cars.')}</p>
                <ul className="space-y-2.5 pt-2 text-sm text-slate-800 dark:text-slate-200">
                  <li className="flex items-center gap-2.5"><Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />{tr('Up to 5 cars')}</li>
                  <li className="flex items-center gap-2.5"><Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />{tr('No double bookings')}</li>
                  <li className="flex items-center gap-2.5"><Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />{tr('Driver list & SMS alerts')}</li>
                </ul>
              </div>
              <button
                type="button"
                onClick={onEnterApp}
                className="mt-7 w-full py-3 rounded-xl text-sm font-bold bg-[#F0F2F5] dark:bg-[#151e30] text-[#111B21] dark:text-slate-100 border border-slate-200 dark:border-slate-700 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {tr('Start now')}
              </button>
            </div>

            {/* Plan 2 — Rich Deep Forest-Teal Featured Card */}
            <div className="w-[82vw] max-w-[340px] shrink-0 snap-center md:w-auto md:max-w-none p-7 sm:p-8 rounded-2xl bg-gradient-to-b from-[#0C2029] to-[#073B32] text-white border border-emerald-500/40 shadow-lg flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold uppercase tracking-wider text-emerald-300">{tr('Growing Fleet')}</span>
                  <span className="text-xs font-bold text-emerald-200">
                    {tr('Most popular')}
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="kf-kpi-number text-4xl sm:text-5xl text-white tabular-nums">
                    {formatMoney(75000)}
                  </span>
                  <span className="text-sm text-emerald-200/80 font-mono">/ {tr('mo')}</span>
                </div>
                <p className="text-base text-slate-200">{tr('For rental companies with up to 20 cars.')}</p>
                <ul className="space-y-2.5 pt-2 text-sm text-slate-100">
                  <li className="flex items-center gap-2.5"><Check className="w-4 h-4 text-[#22C55E] shrink-0" />{tr('Up to 20 cars')}</li>
                  <li className="flex items-center gap-2.5"><Check className="w-4 h-4 text-[#22C55E] shrink-0" />{tr('Weekly trip calendar')}</li>
                  <li className="flex items-center gap-2.5"><Check className="w-4 h-4 text-[#22C55E] shrink-0" />{tr('Driver SMS (Kinyarwanda & English)')}</li>
                  <li className="flex items-center gap-2.5"><Check className="w-4 h-4 text-[#22C55E] shrink-0" />{tr('Online booking website')}</li>
                  <li className="flex items-center gap-2.5"><Check className="w-4 h-4 text-[#22C55E] shrink-0" />{tr('Airport flight alerts')}</li>
                </ul>
              </div>
              <button
                type="button"
                onClick={onEnterApp}
                className="mt-7 w-full py-3 rounded-xl text-sm font-bold bg-[#22C55E] hover:bg-[#16A34A] text-white transition-colors shadow-sm cursor-pointer"
              >
                {tr('Start now')}
              </button>
            </div>

            {/* Plan 3 */}
            <div className="w-[82vw] max-w-[340px] shrink-0 snap-center md:w-auto md:max-w-none p-7 sm:p-8 rounded-2xl bg-white dark:bg-[#1a2438] border border-slate-200 dark:border-slate-700/75 kf-card flex flex-col justify-between">
              <div className="space-y-4">
                <div className="text-sm font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">{tr('Large Fleet')}</div>
                <div className="flex items-baseline gap-1.5">
                  <span className="kf-kpi-number text-4xl sm:text-5xl text-[#111B21] dark:text-white tabular-nums">
                    {formatMoney(150000)}
                  </span>
                  <span className="text-sm text-slate-500 dark:text-slate-400 font-mono">/ {tr('mo')}</span>
                </div>
                <p className="text-base text-slate-600 dark:text-slate-300">{tr('For big safari & company fleets with unlimited cars.')}</p>
                <ul className="space-y-2.5 pt-2 text-sm text-slate-800 dark:text-slate-200">
                  <li className="flex items-center gap-2.5"><Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />{tr('Unlimited cars & drivers')}</li>
                  <li className="flex items-center gap-2.5"><Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />{tr('Multiple offices & towns')}</li>
                  <li className="flex items-center gap-2.5"><Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />{tr('Tax & payment reports')}</li>
                  <li className="flex items-center gap-2.5"><Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />{tr('Direct help in Kigali')}</li>
                </ul>
              </div>
              <button
                type="button"
                onClick={onEnterApp}
                className="mt-7 w-full py-3 rounded-xl text-sm font-bold bg-[#F0F2F5] dark:bg-[#151e30] text-[#111B21] dark:text-slate-100 border border-slate-200 dark:border-slate-700 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {tr('Start now')}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Common Questions */}
      <section id="help" className="py-16 sm:py-24 bg-[#F0F2F5] dark:bg-[#111927] border-b border-[#E9EDEF] dark:border-slate-700/75">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          <h2 className="kf-page-title text-3xl sm:text-5xl text-[#111B21] dark:text-white text-center mb-10 leading-[1.06]">
            {t({ EN: 'Common ', RW: 'Ibibazo ', FR: 'Questions ' })}
            <span className="text-[#059669] dark:text-emerald-400">
              {t({ EN: 'questions', RW: 'bibazwa kenshi', FR: 'fréquentes' })}
            </span>
          </h2>

          <div className="border border-slate-200/80 dark:border-slate-700/75 rounded-2xl bg-white dark:bg-[#1a2438] kf-card divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            {faqs.map((faq, index) => {
              const isOpen = openFaqIndex === index;
              return (
                <div key={index}>
                  <button
                    type="button"
                    onClick={() => setOpenFaqIndex(isOpen ? null : index)}
                    className="w-full p-5 sm:p-6 text-left flex items-center justify-between gap-4 text-base sm:text-lg font-bold text-[#111B21] dark:text-white hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                  >
                    <span>{faq.q}</span>
                    {isOpen ? (
                      <ChevronUp className="w-5 h-5 text-[#059669] dark:text-emerald-400 shrink-0" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-5 sm:px-6 pb-5 sm:pb-6 text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 8. Bottom Call to Action & Quiet Footer */}
      <section className="py-16 sm:py-24 bg-gradient-to-r from-[#0F2438] via-[#0D323A] to-[#075E54] text-white border-b border-emerald-900/40">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center space-y-6">
          <h2 className="kf-page-title text-3xl sm:text-5xl lg:text-[54px] text-white leading-[1.05]">
            {tr('Ready to try ModokaLinka?')}
          </h2>
          <p className="text-lg sm:text-xl text-slate-200 max-w-2xl mx-auto">
            {tr('Open your fleet dashboard now or preview your customer booking page.')}
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-2">
            <button
              type="button"
              onClick={onEnterApp}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-4 rounded-xl font-bold text-base bg-[#22C55E] hover:bg-[#16A34A] text-white shadow-sm transition-colors cursor-pointer"
            >
              <span>{tr('Open Fleet Dashboard')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenStorefront}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-4 rounded-xl font-bold text-base text-white bg-white/10 border border-white/25 hover:bg-white/15 transition-colors cursor-pointer"
            >
              <Globe className="w-4 h-4 text-emerald-300" />
              <span>{tr('Preview Booking Page')}</span>
            </button>
          </div>
          <div className="pt-3 flex flex-wrap items-center justify-center gap-6 text-xs sm:text-sm font-semibold text-emerald-200/90">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-orange-300" />
              {tr('14-Day Free Trial')}
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-300" />
              {tr('Phone & Desktop Ready')}
            </span>
          </div>
        </div>
      </section>

      <footer className="bg-[#F0F2F5] dark:bg-[#111927] pt-9 pb-24 lg:pb-9 text-sm text-slate-500 dark:text-slate-400">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <ModokaLinkaLogo variant="full" size="sm" />
            <span className="text-slate-400">·</span>
            <span>{tr('Kigali, Rwanda')}</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-5 font-medium">
            <a href="#how-it-works" className="hover:text-slate-900 dark:hover:text-white">{tr('How it works')}</a>
            <a href="#try-it" className="hover:text-slate-900 dark:hover:text-white">{tr('Live Demo')}</a>
            <a href="#prices" className="hover:text-slate-900 dark:hover:text-white">{tr('Pricing')}</a>
            <button type="button" onClick={onOpenStorefront} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">{tr('Booking Website')}</button>
            <button type="button" onClick={() => onSelectTab('login')} className="text-[#059669] dark:text-emerald-400 hover:underline font-semibold cursor-pointer">{tr('Sign in')}</button>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onToggleThemeMode}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Toggle light or dark mode"
            >
              {themeMode === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{themeMode === 'dark' ? tr('Light') : tr('Dark')}</span>
            </button>
            <span className="text-sm">© 2026 ModokaLinka</span>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-5 pt-4 border-t border-slate-200/70 dark:border-slate-700/60 flex flex-wrap items-center justify-center md:justify-between gap-3 text-xs">
          <span>
            {tr('Platform Support')}:{' '}
            <a href="tel:0794144738" className="font-mono font-semibold text-slate-700 dark:text-slate-200 hover:underline">
              +250 794 144 738
            </a>
          </span>
          <a
            href="mailto:generaskagiraneza@gmail.com"
            className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
          >
            generaskagiraneza@gmail.com
          </a>
        </div>
      </footer>

      {/* Fixed Mobile Bottom App Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#151e30]/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-700/80 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 h-16 max-w-lg mx-auto">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 text-[#059669] dark:text-emerald-400 font-semibold cursor-pointer"
          >
            <Compass className="w-5 h-5 shrink-0" />
            <span className="text-[11px] leading-tight">{tr('Top')}</span>
          </button>

          <button
            type="button"
            onClick={() => scrollToSection('how-it-works')}
            className="flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            <Wrench className="w-5 h-5 shrink-0" />
            <span className="text-[11px] leading-tight">{tr('Tools')}</span>
          </button>

          <button
            type="button"
            onClick={() => scrollToSection('prices')}
            className="flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            <Tag className="w-5 h-5 shrink-0" />
            <span className="text-[11px] leading-tight">{tr('Prices')}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('login')}
            className="flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 text-slate-700 dark:text-slate-200 hover:text-[#059669] dark:hover:text-emerald-400 font-semibold cursor-pointer"
          >
            <LogIn className="w-5 h-5 shrink-0 text-[#059669] dark:text-emerald-400" />
            <span className="text-[11px] leading-tight">{tr('Sign in')}</span>
          </button>
        </div>
      </nav>
    </div>
  );
};
