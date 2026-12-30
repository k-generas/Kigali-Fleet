import React, { useEffect } from 'react';
import {
  BookOpen,
  Share2,
  QrCode,
  Wrench,
  BarChart3,
  Radio,
  Building2,
  Phone,
  Mail,
  ArrowRight,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import { ColorTheme } from '../theme';
import { PublicMarketingHeader, PublicMarketingFooter } from './PublicMarketingChrome';
import {
  PLATFORM_SUPPORT_EMAIL,
  PLATFORM_SUPPORT_PHONE_DISPLAY,
  PLATFORM_SUPPORT_PHONE_LOCAL,
  buildWhatsAppUrl,
  PLATFORM_SUPPORT_WHATSAPP_DIGITS,
} from '../utils/support';

interface ResourcesPageViewProps {
  onSelectTab: (tab: string) => void;
  onOpenStorefront: () => void;
  themeMode: 'dark' | 'light';
  onToggleThemeMode: () => void;
  currentTheme?: ColorTheme;
}

const GUIDES = [
  {
    num: '01',
    title: 'Launch Your Online Booking Website',
    body: 'Add your cars with real photos, daily RWF/USD prices, and WhatsApp number. Share your link immediately—no developer needed.',
    actionLabel: 'Open Demo Website',
    tab: 'storefront',
  },
  {
    num: '02',
    title: 'Stop Double-Bookings Forever',
    body: 'Every booking locks that plate number on the shared calendar. Both office staff and online customers only see genuinely free cars.',
    actionLabel: 'Open Calendar',
    tab: 'calendar',
  },
  {
    num: '03',
    title: 'Share Car Posters on WhatsApp Status',
    body: 'Click the Share button on any car card to generate a branded 9:16 or square poster with all car photos, QR booking link, and your phone number.',
    actionLabel: 'Try on Demo Site',
    tab: 'storefront',
  },
  {
    num: '04',
    title: 'Track Oil Changes, Insurance & RRA Inspections',
    body: 'Use the Maintenance Schedule Calendar to catch upcoming oil changes, insurance renewals, and Controle Technique expiry before they ground a car.',
    actionLabel: 'Open Maintenance',
    tab: 'maintenance',
  },
  {
    num: '05',
    title: 'Dispatch Drivers by Normal SMS',
    body: 'Send pickup location, time, plate number, and guest name in Kinyarwanda or English directly to any driver phone—even with zero data.',
    actionLabel: 'Try SMS Sender',
    tab: 'simulator',
  },
  {
    num: '06',
    title: 'Read Your Business Profit Without an Accountant',
    body: 'Track monthly collections, garage expenses, top-earning cars, and net profit using plain-English summaries and live Google Charts.',
    actionLabel: 'View Reports',
    tab: 'reports',
  },
];

const FREE_TOOLS = [
  {
    icon: Share2,
    title: 'One-Tap Car Poster Maker',
    body: 'Turn any car in your fleet into a ready-to-post WhatsApp Status or Instagram image with QR code and contact phone.',
    tab: 'storefront',
  },
  {
    icon: QrCode,
    title: 'Storefront QR Code Kit',
    body: 'Download printable QR codes for your office desk, business cards, and windshields pointing straight to your live fleet.',
    tab: 'storefront',
  },
  {
    icon: Ticket,
    title: 'Digital Trip Pass Cards',
    body: 'Send travelers a clean, branded booking pass with trip dates, plate number, support phone, and tracking QR code.',
    tab: 'bookings',
  },
  {
    icon: Wrench,
    title: 'Maintenance Calendar',
    body: 'Plan garage visits and catch overdue inspections or insurance renewals visually across every month.',
    tab: 'maintenance',
  },
  {
    icon: BarChart3,
    title: 'Financial Profit Reports',
    body: 'See real revenue vs. repair costs across your entire fleet with clear visual Google Charts.',
    tab: 'reports',
  },
  {
    icon: Radio,
    title: 'Bilingual SMS Templates',
    body: 'Pre-built Kinyarwanda and English dispatch messages for airport pickups, safaris, and flight delays.',
    tab: 'simulator',
  },
];

export const ResourcesPageView: React.FC<ResourcesPageViewProps> = ({
  onSelectTab,
  onOpenStorefront,
  themeMode,
  onToggleThemeMode,
  currentTheme,
}) => {
  useEffect(() => {
    const hash = window.location.hash.replace('#', '');
    if (hash) {
      setTimeout(() => {
        document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    }
  }, []);

  const go = (tab: string) => {
    if (tab === 'storefront') {
      onOpenStorefront();
    } else {
      onSelectTab(tab);
    }
  };

  return (
    <div className="min-h-screen bg-[#F0F2F5] dark:bg-[#111927] text-[#111B21] dark:text-slate-100 flex flex-col">
      <PublicMarketingHeader
        activePage="resources"
        onSelectTab={onSelectTab}
        onOpenStorefront={onOpenStorefront}
        themeMode={themeMode}
        onToggleThemeMode={onToggleThemeMode}
        currentTheme={currentTheme}
      />

      <main className="flex-1">
        {/* Hero */}
        <section className="bg-white dark:bg-[#151e30] border-b border-slate-200/80 dark:border-slate-700/75 py-16 sm:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 text-center max-w-3xl space-y-5">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#059669] dark:text-emerald-400">
              <BookOpen className="w-4 h-4" />
              Resources, Guides &amp; Free Fleet Tools
            </span>
            <h1 className="kf-page-title text-4xl sm:text-5xl lg:text-[54px] text-[#111B21] dark:text-white leading-[1.05]">
              Everything you need to <span className="text-[#059669] dark:text-emerald-400">grow faster</span>
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl mx-auto">
              Practical setup guides, built-in social marketing tools, and direct Kigali support
              to help car rental owners get more bookings with zero marketing budget.
            </p>
          </div>
        </section>

        {/* Step-by-Step Guides */}
        <section id="guides" className="scroll-mt-24 max-w-7xl mx-auto px-4 sm:px-6 py-14 space-y-7">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#059669] dark:text-emerald-400">
                How-To Guides
              </span>
              <h2 className="kf-page-title text-3xl sm:text-4xl text-[#111B21] dark:text-white mt-1">
                Master ModokaLinka in minutes
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab('companies')}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#059669] dark:text-emerald-400 hover:underline cursor-pointer"
            >
              <Building2 className="w-4 h-4" />
              <span>Browse Active Companies →</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {GUIDES.map((g) => (
              <article
                key={g.num}
                className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-6 flex flex-col justify-between gap-5 kf-card"
              >
                <div className="space-y-3">
                  <span className="font-display font-black text-3xl text-[#059669] dark:text-emerald-400 leading-none block">
                    {g.num}
                  </span>
                  <h3 className="font-display font-extrabold text-xl tracking-[-0.02em] text-[#111B21] dark:text-white leading-tight">
                    {g.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {g.body}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => go(g.tab)}
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-[#059669] dark:text-emerald-400 hover:underline cursor-pointer w-fit"
                >
                  <span>{g.actionLabel}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </article>
            ))}
          </div>
        </section>

        {/* Built-In Free Business Tools */}
        <section id="free-tools" className="scroll-mt-24 max-w-7xl mx-auto px-4 sm:px-6 pb-14 space-y-7">
          <div>
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#059669] dark:text-emerald-400">
              Built-In Tools
            </span>
            <h2 className="kf-page-title text-3xl sm:text-4xl text-[#111B21] dark:text-white mt-1">
              Marketing &amp; operations tools included
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {FREE_TOOLS.map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.title}
                  type="button"
                  onClick={() => go(tool.tab)}
                  className="text-left bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 hover:border-emerald-400 dark:hover:border-emerald-500/60 rounded-2xl p-6 space-y-3 transition-colors kf-card cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 flex items-center justify-center">
                    <Icon className="w-5 h-5 text-[#059669] dark:text-emerald-400" />
                  </div>
                  <h3 className="font-display font-extrabold text-lg text-[#111B21] dark:text-white">
                    {tool.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {tool.body}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Direct Support Card */}
        <section id="support" className="scroll-mt-24 max-w-7xl mx-auto px-4 sm:px-6 pb-16">
          <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-3xl p-8 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center kf-card">
            <div className="lg:col-span-7 space-y-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#059669] dark:text-emerald-400">
                <ShieldCheck className="w-4 h-4" />
                Kigali Support Desk
              </span>
              <h2 className="kf-page-title text-3xl sm:text-4xl text-[#111B21] dark:text-white">
                Need help setting up your fleet?
              </h2>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Reach our team directly on WhatsApp, phone, or email. We can help import your cars,
                configure your booking site link, or answer billing questions.
              </p>
            </div>
            <div className="lg:col-span-5 flex flex-col sm:flex-row lg:flex-col gap-3">
              <a
                href={buildWhatsAppUrl(
                  PLATFORM_SUPPORT_WHATSAPP_DIGITS,
                  'Hello ModokaLinka team, I would like help setting up my car rental fleet.'
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white font-bold text-sm transition-colors"
              >
                <Phone className="w-4 h-4" />
                <span>WhatsApp {PLATFORM_SUPPORT_PHONE_DISPLAY}</span>
              </a>
              <div className="grid grid-cols-2 gap-3">
                <a
                  href={`tel:${PLATFORM_SUPPORT_PHONE_LOCAL}`}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold text-xs sm:text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Phone className="w-4 h-4 text-[#059669]" />
                  <span>Call Desk</span>
                </a>
                <a
                  href={`mailto:${PLATFORM_SUPPORT_EMAIL}`}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold text-xs sm:text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Mail className="w-4 h-4 text-[#059669]" />
                  <span>Send Email</span>
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <PublicMarketingFooter
        onSelectTab={onSelectTab}
        onOpenStorefront={onOpenStorefront}
        themeMode={themeMode}
        onToggleThemeMode={onToggleThemeMode}
      />
    </div>
  );
};
