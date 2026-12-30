import React, { useEffect } from 'react';
import {
  Car,
  Users,
  Compass,
  Plane,
  Globe,
  Radio,
  ArrowRight,
  CheckCircle2,
  BarChart3,
  ShieldCheck,
} from 'lucide-react';
import { ColorTheme } from '../theme';
import { PublicMarketingHeader, PublicMarketingFooter } from './PublicMarketingChrome';

interface SolutionsPageViewProps {
  onSelectTab: (tab: string) => void;
  onOpenStorefront: () => void;
  themeMode: 'dark' | 'light';
  onToggleThemeMode: () => void;
  currentTheme?: ColorTheme;
}

const SOLUTIONS = [
  {
    id: 'small-fleets',
    tag: '1–5 Cars',
    title: 'Small Rental Fleets',
    icon: Car,
    summary:
      'Stop losing bookings inside WhatsApp chats and paper notebooks. Look like a top agency with your own booking website and zero double-bookings.',
    bullets: [
      'Airbnb-style online booking page in minutes',
      'Automatic date locking stops overlapping rentals',
      'Share branded car posters with QR codes on WhatsApp Status',
      'Simple MTN MoMo & Airtel Money payment recording',
    ],
    ctaLabel: 'Start Small Fleet Plan',
    ctaTab: 'register',
  },
  {
    id: 'growing-fleets',
    tag: '6–20 Cars',
    title: 'Growing Agencies',
    icon: BarChart3,
    summary:
      'Coordinate receptionists, dispatchers, mechanics, and accountants in one shared workspace with clear profit & revenue charts.',
    bullets: [
      '12 staff roles with strict privacy & branch controls',
      'Maintenance calendar for oil changes, insurance & RRA inspections',
      'Live Google Charts profit, expense, and utilization reports',
      'RRA EBM receipt and corporate invoice tracking',
    ],
    ctaLabel: 'Explore Dashboard Demo',
    ctaTab: 'overview',
  },
  {
    id: 'safari-operators',
    tag: '20+ Cars & Tours',
    title: 'Safari & Tour Operators',
    icon: Compass,
    summary:
      'Built for Land Cruiser 4x4 safaris across Akagera, Volcanoes, and Nyungwe with multi-day packages, USD/RWF pricing, and partner cars.',
    bullets: [
      'Dual RWF & USD rates for international travelers',
      'Self-drive license & ID verification before pickup',
      'Partner / leased car commission & owner tracking',
      'Shareable digital Trip Pass cards for guests',
    ],
    ctaLabel: 'Browse Active Fleets',
    ctaTab: 'companies',
  },
  {
    id: 'airport-transfers',
    tag: 'KIA Transfers',
    title: 'Airport Transfers & VIP',
    icon: Plane,
    summary:
      'Track incoming flights at Kigali International Airport, adjust driver pickup times automatically, and send guests instant confirmation passes.',
    bullets: [
      'Flight number & delay status built into bookings',
      'Fast meet-and-greet assignment by driver availability',
      'Official printable booking vouchers & trip passes',
      '24/7 WhatsApp quick-question inquiry modal',
    ],
    ctaLabel: 'Preview Booking Site',
    ctaTab: 'storefront',
  },
  {
    id: 'driver-sms',
    tag: 'No Internet Needed',
    title: 'Driver SMS Dispatch',
    icon: Radio,
    summary:
      'Send pickup spot, time, plate number, and guest name straight to any driver’s normal phone via SMS in Kinyarwanda or English.',
    bullets: [
      'Zero smartphone or data bundle required for drivers',
      'One-tap Kinyarwanda & English message templates',
      'Drivers confirm trip receipt by simple SMS reply',
      'Automatic logs in dispatch & trip timeline',
    ],
    ctaLabel: 'Try SMS Dispatch',
    ctaTab: 'simulator',
  },
  {
    id: 'booking-website',
    tag: 'Zero Commission',
    title: 'Branded Booking Website',
    icon: Globe,
    summary:
      'Every company gets its own shareable storefront URL showing real available cars, crisp photo galleries, and direct WhatsApp booking.',
    bullets: [
      'Share individual car links with rich preview cards',
      'Direct customer inquiries straight to your WhatsApp',
      'Custom tagline, reviews, and deposit percentage',
      'Built-in ModokaLinka trust badge & QR codes',
    ],
    ctaLabel: 'Open Demo Website',
    ctaTab: 'storefront',
  },
];

export const SolutionsPageView: React.FC<SolutionsPageViewProps> = ({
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

  return (
    <div className="min-h-screen bg-[#F0F2F5] dark:bg-[#111927] text-[#111B21] dark:text-slate-100 flex flex-col">
      <PublicMarketingHeader
        activePage="solutions"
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
              <ShieldCheck className="w-4 h-4" />
              Solutions for Every Fleet Size
            </span>
            <h1 className="kf-page-title text-4xl sm:text-5xl lg:text-[54px] text-[#111B21] dark:text-white leading-[1.05]">
              One platform built for <span className="text-[#059669] dark:text-emerald-400">every rental business</span>
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl mx-auto">
              Whether you own 3 RAV4s or run 40 safari Land Cruisers across multiple Kigali hubs,
              ModokaLinka adapts to your team, your customers, and your growth stage.
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onSelectTab('register')}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-white font-bold text-sm shadow-xs transition-colors cursor-pointer"
              >
                <span>Create Your Free Account</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onSelectTab('companies')}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1a2438] text-slate-800 dark:text-white font-bold text-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Users className="w-4 h-4 text-[#059669]" />
                <span>See Active Companies</span>
              </button>
            </div>
          </div>
        </section>

        {/* Solutions Grid */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-18">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SOLUTIONS.map((sol) => {
              const Icon = sol.icon;
              return (
                <article
                  key={sol.id}
                  id={sol.id}
                  className="scroll-mt-24 bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6 kf-card"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 flex items-center justify-center">
                        <Icon className="w-5 h-5 text-[#059669] dark:text-emerald-400" />
                      </div>
                      <span className="text-xs font-extrabold uppercase tracking-wider text-[#059669] dark:text-emerald-400">
                        {sol.tag}
                      </span>
                    </div>

                    <div className="space-y-2">
                      <h2 className="font-display font-extrabold text-2xl tracking-[-0.025em] text-[#111B21] dark:text-white">
                        {sol.title}
                      </h2>
                      <p className="text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed">
                        {sol.summary}
                      </p>
                    </div>

                    <ul className="space-y-2.5 pt-1 text-sm text-slate-700 dark:text-slate-200">
                      {sol.bullets.map((b) => (
                        <li key={b} className="flex items-start gap-2.5">
                          <CheckCircle2 className="w-4 h-4 text-[#059669] dark:text-emerald-400 shrink-0 mt-0.5" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => (sol.ctaTab === 'storefront' ? onOpenStorefront() : onSelectTab(sol.ctaTab))}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:opacity-95 text-white font-bold text-sm transition-opacity cursor-pointer"
                  >
                    <span>{sol.ctaLabel}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </article>
              );
            })}
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-16">
          <div className="rounded-3xl bg-[#075E54] text-white p-8 sm:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <h2 className="kf-page-title text-3xl sm:text-4xl text-white">
                Not sure which plan matches your fleet?
              </h2>
              <p className="text-emerald-100 text-base leading-relaxed">
                Start with a 14-day free trial or talk directly to our Kigali team on WhatsApp to move your cars online today.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onSelectTab('register')}
                className="px-6 py-3.5 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-white font-bold text-sm cursor-pointer"
              >
                Start 14-Day Free Trial →
              </button>
              <button
                type="button"
                onClick={() => onSelectTab('resources')}
                className="px-6 py-3.5 rounded-xl border border-white/30 bg-white/10 hover:bg-white/15 text-white font-bold text-sm cursor-pointer"
              >
                Read Fleet Guides
              </button>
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
