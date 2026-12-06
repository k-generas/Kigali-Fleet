import React, { useEffect, useRef, useState } from 'react';
import {
  Car,
  Building2,
  User,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  Mail,
  Phone,
  MapPin,
  Lock,
  Layers,
  CheckCircle2,
  Plane,
  Compass,
  Briefcase,
  AlertCircle,
  Eye,
  EyeOff,
} from 'lucide-react';
import { ColorTheme } from '../theme';
import { AppCurrency, useI18n } from '../utils/i18n';
import { LanguageIconMenu } from './LanguageIconMenu';
import { ModokaLinkaLogo } from './ModokaLinkaLogo';

interface RegisterViewProps {
  onRegisterSuccess: () => void;
  onNavigateToLogin: () => void;
  onNavigateToLanding: () => void;
  currentTheme: ColorTheme;
  accentColorId?: string;
  onSelectAccentColor?: (themeId: string) => void;
  themeMode?: 'dark' | 'light';
  onToggleThemeMode?: () => void;
  onRegisterCompany: (params: {
    companyName: string;
    businessType: 'Car Rental' | 'Tour Operator' | 'Airport Shuttle' | 'Corporate Transport';
    tinNumber: string;
    city: string;
    ownerName: string;
    phone: string;
    email: string;
    password?: string;
    tierId: 'starter' | 'growth' | 'enterprise';
  }) => Promise<{ success: boolean; error?: string }> | void;
  onLoginWithGoogle?: () => Promise<any>;
}

export const RegisterView: React.FC<RegisterViewProps> = ({
  onRegisterSuccess,
  onNavigateToLogin,
  onNavigateToLanding,
  onRegisterCompany,
  onLoginWithGoogle,
}) => {
  const { formatMoney, tr, currency, setCurrency } = useI18n();
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [companyName, setCompanyName] = useState('');
  const [businessType, setBusinessType] = useState<
    'Car Rental' | 'Tour Operator' | 'Airport Shuttle' | 'Corporate Transport'
  >('Car Rental');
  const [tinNumber, setTinNumber] = useState('');
  const [city, setCity] = useState('Kigali');

  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('+250 788 ');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [selectedTier, setSelectedTier] = useState<'starter' | 'growth' | 'enterprise'>('growth');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const inlineErrorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (errorMessage && inlineErrorRef.current) {
      inlineErrorRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [errorMessage]);

  const isExistingAccountError = Boolean(
    errorMessage &&
      (errorMessage.toLowerCase().includes('already exists') ||
        errorMessage.toLowerCase().includes('sign in'))
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (step === 1) {
      if (companyName.trim().length < 2) {
        setErrorMessage(tr('Please enter your company name.'));
        return;
      }
      if (!tinNumber.trim()) {
        setErrorMessage(tr('Please enter your tax number (TIN).'));
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      if (ownerName.trim().length < 2) {
        setErrorMessage(tr('Please enter your full name.'));
        return;
      }
      if (phone.replace(/\D/g, '').length < 7) {
        setErrorMessage(tr('Please enter a complete phone number.'));
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setErrorMessage(tr('Please enter a valid email address.'));
        return;
      }
      if (password.length < 6) {
        setErrorMessage(tr('Password must be at least 6 characters.'));
        return;
      }
      setStep(3);
      return;
    }

    setIsLoading(true);
    try {
      const result = await onRegisterCompany({
        companyName: companyName.trim(),
        businessType,
        tinNumber: tinNumber.trim(),
        city: city.trim() || 'Kigali',
        ownerName: ownerName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        password,
        tierId: selectedTier,
      });

      if (result && !result.success) {
        setErrorMessage(result.error || tr('Could not register company. Please try again.'));
        setIsLoading(false);
        return;
      }

      onRegisterSuccess();
    } catch (err: any) {
      setErrorMessage(err?.message || tr('Could not register company. Please try again.'));
    } finally {
      setIsLoading(false);
    }
  };

  const businessTypes: Array<{
    value: 'Car Rental' | 'Tour Operator' | 'Airport Shuttle' | 'Corporate Transport';
    title: string;
    desc: string;
    icon: React.ReactNode;
    iconBg: string;
  }> = [
    {
      value: 'Car Rental',
      title: tr('Car Rental'),
      desc: tr('Daily self-drive & chauffeur rentals'),
      icon: <Car className="w-5 h-5" />,
      iconBg: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
    },
    {
      value: 'Tour Operator',
      title: tr('Safari & Tours'),
      desc: tr('Volcanoes, Akagera & cross-country 4x4s'),
      icon: <Compass className="w-5 h-5" />,
      iconBg: 'bg-orange-50 dark:bg-orange-500/15 text-orange-600 dark:text-orange-400',
    },
    {
      value: 'Airport Shuttle',
      title: tr('Airport Transfers'),
      desc: tr('Kigali Airport pickups & flight tracking'),
      icon: <Plane className="w-5 h-5" />,
      iconBg: 'bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400',
    },
    {
      value: 'Corporate Transport',
      title: tr('Company Transport'),
      desc: tr('NGOs, embassies & long-term contracts'),
      icon: <Briefcase className="w-5 h-5" />,
      iconBg: 'bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-400',
    },
  ];

  const stepLabel =
    step === 1
      ? tr('1. About Your Fleet')
      : step === 2
      ? tr('2. Owner Account')
      : tr('3. Monthly Plan');

  const inputClass =
    'w-full bg-slate-50/70 dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-xl py-3 text-sm text-[#111B21] dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-[#059669] dark:focus:border-emerald-400 transition-colors';

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#FFFFFF] via-[#F0F2F5] to-[#EFEAE2]/35 dark:from-[#151e30] dark:via-[#111927] dark:to-[#132229] text-[#111B21] dark:text-slate-100 flex flex-col justify-between transition-colors">
      <header className="sticky top-0 z-40 px-4 sm:px-6 h-[72px] sm:h-20 flex items-center justify-between gap-3 bg-white/95 dark:bg-[#151e30]/95 backdrop-blur-md border-b border-[#E9EDEF] dark:border-slate-700/75">
        <button type="button" onClick={onNavigateToLanding} className="flex items-center text-left shrink-0 cursor-pointer" aria-label="ModokaLinka home">
          <ModokaLinkaLogo variant="full" size="md" />
        </button>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <LanguageIconMenu />

          <button
            type="button"
            onClick={onNavigateToLogin}
            className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#059669] dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{tr('Sign in')}</span>
            <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
        </div>
      </header>

      {/* Guided Onboarding Step Progress Strip */}
      <div className="bg-white/90 dark:bg-[#151e30]/90 border-b border-[#E9EDEF] dark:border-slate-700/75">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4 space-y-2.5">
          <div className="flex items-center justify-between gap-4 text-xs sm:text-sm font-extrabold uppercase tracking-wider">
            <span className="text-slate-500 dark:text-slate-400">
              {tr('STEP')} {step} {tr('OF')} 3
            </span>
            <span className="text-[#075E54] dark:text-emerald-400">{stepLabel}</span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#22C55E] transition-all duration-300"
              style={{ width: `${(step / 3) * 100}%` }}
            />
          </div>
        </div>
      </div>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8 lg:py-12">
        <div className="w-full max-w-2xl space-y-6">
          <div className="text-center space-y-3">
            <div className="flex justify-center">
              <ModokaLinkaLogo variant="full" size="xl" />
            </div>
            <p className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#075E54] dark:text-emerald-400">
              {tr('Guided Fleet Setup')}
            </p>
            <h1 className="kf-page-title text-3xl sm:text-[44px] text-[#111B21] dark:text-white leading-[1.06]">
              {step === 1 && (
                <>
                  {tr('Tell us about ')}
                  <span className="text-[#059669] dark:text-emerald-400">{tr('your fleet')}</span>
                </>
              )}
              {step === 2 && (
                <>
                  {tr('Set up your ')}
                  <span className="text-[#059669] dark:text-emerald-400">{tr('owner login')}</span>
                </>
              )}
              {step === 3 && (
                <>
                  {tr('Pick a plan that ')}
                  <span className="text-[#F97316] dark:text-orange-400">{tr('fits your garage')}</span>
                </>
              )}
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-xl mx-auto">
              {tr('Simple car rental, driver SMS, and MoMo booking management built for Rwanda.')}
            </p>
          </div>

          {errorMessage && step < 3 && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200/80 dark:border-rose-500/30 text-rose-700 dark:text-rose-400 text-sm flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p>{errorMessage}</p>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="p-6 sm:p-8 rounded-2xl bg-white dark:bg-[#1a2438] border border-slate-200/90 dark:border-slate-700/75 kf-card space-y-6"
          >
            {step === 1 && (
              <div className="space-y-5">
                <div className="text-lg font-extrabold text-[#111B21] dark:text-white flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-700/75">
                  <Building2 className="w-5 h-5 text-[#059669] dark:text-emerald-400" />
                  <span>About your company</span>
                </div>

                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
                    What kind of fleet do you run?
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {businessTypes.map((bt) => {
                      const active = businessType === bt.value;
                      return (
                        <button
                          key={bt.value}
                          type="button"
                          onClick={() => setBusinessType(bt.value)}
                          className={`text-left p-4 rounded-2xl border transition-all flex items-start justify-between gap-3 ${
                            active
                              ? 'bg-emerald-50/60 dark:bg-emerald-500/10 border-[#059669] dark:border-emerald-400 ring-1 ring-[#059669]/30'
                              : 'bg-white dark:bg-[#151e30] border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                          }`}
                        >
                          <div className="space-y-2">
                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${bt.iconBg}`}>
                              {bt.icon}
                            </div>
                            <div>
                              <div className="text-base font-extrabold text-[#111B21] dark:text-white">{bt.title}</div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">{bt.desc}</div>
                            </div>
                          </div>
                          {active && (
                            <CheckCircle2 className="w-5 h-5 text-[#059669] dark:text-emerald-400 shrink-0 mt-0.5" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-[13px] font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Company name
                  </label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="e.g. Volcanoes Expeditions Ltd"
                    className={`${inputClass} px-3.5`}
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[13px] font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Tax Number (TIN)
                    </label>
                    <input
                      type="text"
                      value={tinNumber}
                      onChange={(e) => setTinNumber(e.target.value)}
                      placeholder="109845920"
                      className={`${inputClass} px-3.5 font-mono`}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[13px] font-semibold text-slate-700 dark:text-slate-300 mb-1.5">City</label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className={`${inputClass} pl-10 pr-3.5`}
                        required
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <div className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-700/75">
                  <User className="w-4 h-4 accent-text" />
                  <span>Owner details</span>
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Your full name
                  </label>
                  <input
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    className={`${inputClass} px-3`}
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Phone number
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className={`${inputClass} pl-9 pr-3 font-mono`}
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Email
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (errorMessage) setErrorMessage(null);
                        }}
                        placeholder="owner@yourcompany.rw"
                        className={`${inputClass} pl-9 pr-3`}
                        required
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      minLength={6}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder="At least 6 characters"
                      className={`${inputClass} pl-9 pr-10`}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? tr('Hide password') : tr('Show password')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {tr('Minimum 6 characters')}
                  </p>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-700/75">
                  <div className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <Layers className="w-4 h-4 accent-text" />
                    <span>{tr('Choose a monthly plan')}</span>
                  </div>
                  <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800/80 p-0.5 rounded-lg border border-slate-200/80 dark:border-slate-700/80 shrink-0">
                    {(['RWF', 'USD'] as AppCurrency[]).map((curr) => {
                      const isActive = currency === curr;
                      return (
                        <button
                          key={curr}
                          type="button"
                          onClick={() => setCurrency(curr)}
                          className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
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

                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedTier('starter')}
                    className={`w-full text-left p-5 rounded-2xl flex items-center justify-between gap-4 border transition-colors ${
                      selectedTier === 'starter'
                        ? 'bg-emerald-50/70 dark:bg-emerald-500/10 border-[#059669] dark:border-emerald-400'
                        : 'bg-[#F0F2F5]/60 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-700/60 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <div>
                      <div className="text-base font-extrabold text-[#111B21] dark:text-white">
                        Small Fleet (Up to 5 cars)
                      </div>
                      <div className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Booking calendar and driver SMS
                      </div>
                    </div>
                    <div className="text-right font-display font-black text-xl sm:text-2xl text-[#111B21] dark:text-white tabular-nums shrink-0">
                      {formatMoney(35000)}<span className="text-xs font-mono font-normal text-slate-500">/mo</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedTier('growth')}
                    className={`w-full text-left p-5 rounded-2xl flex items-center justify-between gap-4 border transition-colors ${
                      selectedTier === 'growth'
                        ? 'bg-gradient-to-r from-[#0C2029] to-[#073B32] text-white border-emerald-500/60 shadow-sm'
                        : 'bg-[#F0F2F5]/60 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-700/60 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <div>
                      <div className={`text-base font-extrabold ${selectedTier === 'growth' ? 'text-white' : 'text-[#111B21] dark:text-white'}`}>
                        Growing Fleet (Up to 20 cars) · Most Popular
                      </div>
                      <div className={`text-[13px] mt-0.5 ${selectedTier === 'growth' ? 'text-emerald-200' : 'text-slate-500 dark:text-slate-400'}`}>
                        Calendar, SMS, Online Booking Website &amp; Flight Alerts
                      </div>
                    </div>
                    <div className={`text-right font-display font-black text-xl sm:text-2xl tabular-nums shrink-0 ${selectedTier === 'growth' ? 'text-[#22C55E]' : 'text-[#111B21] dark:text-white'}`}>
                      {formatMoney(75000)}<span className={`text-xs font-mono font-normal ${selectedTier === 'growth' ? 'text-emerald-200/80' : 'text-slate-500'}`}>/mo</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedTier('enterprise')}
                    className={`w-full text-left p-5 rounded-2xl flex items-center justify-between gap-4 border transition-colors ${
                      selectedTier === 'enterprise'
                        ? 'bg-emerald-50/70 dark:bg-emerald-500/10 border-[#059669] dark:border-emerald-400'
                        : 'bg-[#F0F2F5]/60 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-700/60 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <div>
                      <div className="text-base font-extrabold text-[#111B21] dark:text-white">
                        Large Fleet (Unlimited cars)
                      </div>
                      <div className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Multiple offices and full tax reports
                      </div>
                    </div>
                    <div className="text-right font-display font-black text-xl sm:text-2xl text-[#111B21] dark:text-white tabular-nums shrink-0">
                      {formatMoney(150000)}<span className="text-xs font-mono font-normal text-slate-500">/mo</span>
                    </div>
                  </button>
                </div>

                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 text-sm text-slate-800 dark:text-slate-200 flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Try free for 14 days. No bank card needed today.</span>
                </div>
              </div>
            )}

            {errorMessage && (
              <div
                ref={inlineErrorRef}
                role="alert"
                className="p-4 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/35 text-rose-800 dark:text-rose-300 text-sm space-y-3"
              >
                <div className="flex items-start gap-2.5 font-medium">
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <p>{errorMessage}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isExistingAccountError && (
                    <>
                      <button
                        type="button"
                        onClick={onNavigateToLogin}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs sm:text-sm font-semibold transition-colors"
                      >
                        <span>{tr('Sign in with this email')}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setErrorMessage(null);
                          setStep(2);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors"
                      >
                        <span>{tr('Change email on Step 2')}</span>
                      </button>
                    </>
                  )}
                  {onLoginWithGoogle && (
                    <button
                      type="button"
                      onClick={async () => {
                        setIsLoading(true);
                        setErrorMessage(null);
                        try {
                          await onLoginWithGoogle();
                          onRegisterSuccess();
                        } catch (err: any) {
                          setErrorMessage(err?.message || tr('Google sign in did not finish. Please try again.'));
                        } finally {
                          setIsLoading(false);
                        }
                      }}
                      className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors"
                    >
                      <span>{tr('Continue with Google instead')}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-700/75">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage(null);
                    setStep((step - 1) as 1 | 2);
                  }}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151e30] text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50 flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
              ) : (
                <div />
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm sm:text-base font-bold bg-[#22C55E] hover:bg-[#16A34A] text-white shadow-sm transition-colors disabled:opacity-50"
              >
                <span>{isLoading ? tr('Creating...') : step === 3 ? tr('Start Now') : tr('Next Step')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>
      </main>

      <footer className="p-4 text-center text-sm text-slate-500 dark:text-slate-400 border-t border-[#E9EDEF] dark:border-slate-700/75 bg-white dark:bg-[#151e30]">
        © 2026 ModokaLinka · Kigali, Rwanda
      </footer>
    </div>
  );
};
