import React, { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore/lite';
import {
  Building2,
  MapPin,
  Car,
  Search,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Loader2,
} from 'lucide-react';
import { liteDb } from '../firebase';
import { Company } from '../types';
import { INITIAL_COMPANY } from '../data/seedData';
import { ColorTheme } from '../theme';
import { PublicMarketingHeader, PublicMarketingFooter } from './PublicMarketingChrome';
import { WhatsAppIcon } from './WhatsAppInquiryModal';
import { buildWhatsAppUrl, normalizeWhatsAppDigits } from '../utils/support';

interface CompaniesDirectoryViewProps {
  onSelectTab: (tab: string) => void;
  onOpenStorefront: () => void;
  themeMode: 'dark' | 'light';
  onToggleThemeMode: () => void;
  currentTheme?: ColorTheme;
}

interface PublicDirectoryCompany {
  id: string;
  name: string;
  slug: string;
  business_type: string;
  city: string;
  country: string;
  phone: string;
  tier_id: string;
  status: string;
  vehicle_count: number;
}

const AVATAR_PALETTE = [
  'bg-emerald-900 text-white',
  'bg-slate-900 text-white',
  'bg-teal-800 text-white',
  'bg-indigo-900 text-white',
  'bg-sky-900 text-white',
  'bg-amber-800 text-white',
];

function getInitials(name: string): string {
  const words = (name || 'ML').trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return (words[0] || 'ML').slice(0, 2).toUpperCase();
}

function mapToPublicCompany(raw: Partial<Company> & { id: string }): PublicDirectoryCompany | null {
  const name = (raw.name || '').trim();
  const slug = (raw.slug || raw.id || '').trim();
  if (!name || !slug) return null;
  const status = (raw.status || 'Active').trim();
  if (status === 'Suspended' || status === 'Closed' || status === 'Inactive') return null;
  return {
    id: raw.id,
    name,
    slug,
    business_type: (raw.business_type || 'Car Rental & Safaris').trim(),
    city: (raw.city || 'Kigali').trim(),
    country: (raw.country || 'Rwanda').trim(),
    phone: (raw.phone || '').trim(),
    tier_id: (raw.tier_id || 'starter').trim(),
    status,
    vehicle_count: typeof raw.vehicle_count === 'number' && raw.vehicle_count > 0 ? raw.vehicle_count : 0,
  };
}

function buildCompanyStorefrontUrl(slug: string): string {
  return `/?tab=storefront&company=${encodeURIComponent(slug)}`;
}

export const CompaniesDirectoryView: React.FC<CompaniesDirectoryViewProps> = ({
  onSelectTab,
  onOpenStorefront,
  themeMode,
  onToggleThemeMode,
  currentTheme,
}) => {
  const [companies, setCompanies] = useState<PublicDirectoryCompany[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState<string>('All');

  useEffect(() => {
    let active = true;
    const loadCompanies = async () => {
      setIsLoading(true);
      const fallbackShowcase = mapToPublicCompany(INITIAL_COMPANY);
      try {
        const q = query(
          collection(liteDb, 'companies'),
          where('tier_id', 'in', ['starter', 'growth', 'enterprise']),
          limit(40)
        );
        const snap = await getDocs(q);
        const list: PublicDirectoryCompany[] = [];
        const seenSlugs = new Set<string>();

        snap.forEach((docSnap) => {
          const data = docSnap.data() as Partial<Company>;
          const mapped = mapToPublicCompany({ ...data, id: docSnap.id });
          if (mapped && !seenSlugs.has(mapped.slug.toLowerCase())) {
            seenSlugs.add(mapped.slug.toLowerCase());
            list.push(mapped);
          }
        });

        // Always keep the live showcase fleet accessible if not already listed
        if (fallbackShowcase && !seenSlugs.has(fallbackShowcase.slug.toLowerCase())) {
          list.unshift(fallbackShowcase);
        }

        // Prioritize verified/active fleets and larger catalogs
        list.sort((a, b) => {
          const aVerified = a.status === 'Active' ? 1 : 0;
          const bVerified = b.status === 'Active' ? 1 : 0;
          if (bVerified !== aVerified) return bVerified - aVerified;
          return b.vehicle_count - a.vehicle_count;
        });

        if (active) setCompanies(list);
      } catch (err) {
        console.warn('Could not load public company directory from Firestore:', err);
        if (active && fallbackShowcase) {
          setCompanies([fallbackShowcase]);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void loadCompanies();
    return () => {
      active = false;
    };
  }, []);

  const cities = useMemo(() => {
    const set = new Set<string>(['All']);
    companies.forEach((c) => {
      if (c.city) set.add(c.city);
    });
    return Array.from(set);
  }, [companies]);

  const filteredCompanies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return companies.filter((c) => {
      if (selectedCity !== 'All' && c.city.toLowerCase() !== selectedCity.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.business_type.toLowerCase().includes(q)
      );
    });
  }, [companies, searchQuery, selectedCity]);

  return (
    <div className="min-h-screen bg-[#F0F2F5] dark:bg-[#111927] text-[#111B21] dark:text-slate-100 flex flex-col">
      <PublicMarketingHeader
        activePage="companies"
        onSelectTab={onSelectTab}
        onOpenStorefront={onOpenStorefront}
        themeMode={themeMode}
        onToggleThemeMode={onToggleThemeMode}
        currentTheme={currentTheme}
      />

      <main className="flex-1">
        {/* Top Directory Banner */}
        <section className="bg-white dark:bg-[#151e30] border-b border-slate-200/80 dark:border-slate-700/75 py-12 sm:py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
            <div className="max-w-3xl space-y-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#059669] dark:text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Verified Rental Fleet Directory
              </span>
              <h1 className="kf-page-title text-4xl sm:text-5xl text-[#111B21] dark:text-white leading-[1.06]">
                Companies using <span className="text-[#059669] dark:text-emerald-400">ModokaLinka</span>
              </h1>
              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed">
                Browse real car rental and safari businesses across Rwanda. View their live fleets,
                compare cars, or message them directly on WhatsApp.
              </p>
            </div>

            {/* Search & City Filter */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search company name, city, or service..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1a2438] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                />
              </div>

              {cities.length > 2 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
                  {cities.map((city) => (
                    <button
                      key={city}
                      type="button"
                      onClick={() => setSelectedCity(city)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors cursor-pointer ${
                        selectedCity === city
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-white dark:bg-[#1a2438] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {city}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Active Companies Grid (inspired by DukaLinka Active Shops) */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display font-extrabold text-2xl tracking-[-0.02em] text-[#111B21] dark:text-white flex items-center gap-2.5">
              <Building2 className="w-6 h-6 text-[#059669] dark:text-emerald-400" />
              <span>Active Rental Companies ({filteredCompanies.length})</span>
            </h2>
            <span className="text-sm text-slate-500 dark:text-slate-400 font-medium">
              Across all regions of Rwanda
            </span>
          </div>

          {isLoading ? (
            <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-12 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-[#059669]" />
              <span className="text-sm font-medium">Loading live rental companies…</span>
            </div>
          ) : filteredCompanies.length === 0 ? (
            <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-12 text-center space-y-3">
              <Building2 className="w-8 h-8 mx-auto text-slate-400" />
              <h3 className="font-display font-bold text-lg text-[#111B21] dark:text-white">
                No companies match &ldquo;{searchQuery}&rdquo;
              </h3>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCity('All');
                }}
                className="text-sm font-bold text-[#059669] dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredCompanies.map((company, idx) => {
                const avatarCls = AVATAR_PALETTE[idx % AVATAR_PALETTE.length];
                const isVerified = company.status === 'Active';
                const storefrontUrl = buildCompanyStorefrontUrl(company.slug);
                const whatsappHref = company.phone
                  ? buildWhatsAppUrl(
                      normalizeWhatsAppDigits(company.phone),
                      `Hello ${company.name}, I found your fleet on ModokaLinka and would like to inquire about renting a car.`
                    )
                  : '';

                return (
                  <article
                    key={company.id}
                    className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 flex flex-col justify-between gap-4 kf-card hover:border-emerald-300 dark:hover:border-emerald-500/50 transition-colors"
                  >
                    <div className="space-y-4">
                      <div className="flex items-start gap-3.5">
                        <div
                          className={`w-14 h-14 rounded-xl flex items-center justify-center font-display font-black text-lg shrink-0 ${avatarCls}`}
                        >
                          {getInitials(company.name)}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md ${
                              isVerified
                                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {isVerified ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : (
                              <Building2 className="w-3 h-3" />
                            )}
                            <span>{isVerified ? 'Verified Fleet' : 'Active Fleet'}</span>
                          </span>
                          <h3 className="font-display font-extrabold text-lg text-[#111B21] dark:text-white leading-snug truncate">
                            {company.name}
                          </h3>
                          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                            {company.business_type}
                          </p>
                        </div>
                      </div>

                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        Browse live cars, daily RWF &amp; USD rates, and instant booking availability from{' '}
                        {company.name} on ModokaLinka.
                      </p>

                      <div className="pt-3 border-t border-slate-100 dark:border-slate-700/70 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>
                            {company.city}, {company.country}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5">
                            <Car className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="font-medium">
                              {company.vehicle_count > 0
                                ? `${company.vehicle_count} Cars in fleet`
                                : 'Live fleet catalog'}
                            </span>
                          </span>
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                            Instant Booking
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <a
                        href={storefrontUrl}
                        className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151e30] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold transition-colors"
                      >
                        <span>Visit Fleet</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </a>
                      {whatsappHref ? (
                        <a
                          href={whatsappHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white text-xs font-bold transition-colors"
                        >
                          <WhatsAppIcon className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </a>
                      ) : (
                        <a
                          href={storefrontUrl}
                          className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                        >
                          <span>Book Online</span>
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* List Your Company CTA */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-16">
          <div className="rounded-3xl bg-[#075E54] text-white p-8 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-200">
                <ShieldCheck className="w-4 h-4" />
                Free Directory Listing Included
              </span>
              <h2 className="kf-page-title text-2xl sm:text-3xl text-white">
                Own a car rental company in Rwanda?
              </h2>
              <p className="text-emerald-100 text-sm sm:text-base leading-relaxed">
                Register your fleet to get your own booking website, WhatsApp poster maker, and a
                verified spot inside this public directory.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab('register')}
              className="px-6 py-3.5 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-white font-bold text-sm whitespace-nowrap shrink-0 cursor-pointer"
            >
              List My Company Free →
            </button>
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
