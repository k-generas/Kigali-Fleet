import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Vehicle, Driver, Booking, Company, CompanySettings, SupportTicket, QuoteRequest } from '../types';
import { calculateDays, checkBookingCollision, findAlternativeAvailableVehicles } from '../utils/collision';
import { formatHumanDate, formatHumanDateRange } from '../utils/dates';
import {
  PLATFORM_SUPPORT_EMAIL,
  PLATFORM_SUPPORT_PHONE_DISPLAY,
  PLATFORM_SUPPORT_WHATSAPP_DIGITS,
  normalizeWhatsAppDigits,
} from '../utils/support';
import { WhatsAppIcon, WhatsAppInquiryModal } from './WhatsAppInquiryModal';
import {
  Calendar,
  Car,
  ShieldCheck,
  Plane,
  CheckCircle2,
  Users,
  Fuel,
  ArrowLeft,
  Phone,
  MessageSquare,
  Check,
  Printer,
  Search,
  Compass,
  MapPin,
  Clock,
  Building,
  FileText,
  ChevronDown,
  ChevronUp,
  X,
  CreditCard,
  AlertCircle,
  CheckCircle,
  SlidersHorizontal,
  Filter,
  ChevronRight,
  Menu,
  LayoutGrid,
  List,
  RotateCcw,
  HelpCircle,
  Upload,
  ShieldAlert,
  Trash2,
  Sparkles,
  Share2,
  Ticket,
} from 'lucide-react';
import { ColorTheme, COLOR_THEMES } from '../theme';
import {
  CATEGORY_DEFAULT_IMAGES,
  getVehicleImageUrl,
  getVehicleCustomerSummary,
} from '../utils/vehicleImages';
import {
  isSelfDriveBookingMode,
  validateSelfDriveCredentials,
  compressLicenseImageFile,
} from '../utils/selfDriveVerification';
import { VehiclePhotoGallery } from './VehiclePhotoGallery';
import { AppCurrency, useI18n } from '../utils/i18n';
import { LanguageIconMenu } from './LanguageIconMenu';
import { ModalShell } from './ModalShell';
import { ModokaLinkaLogo } from './ModokaLinkaLogo';
import { ShareCarPosterModal } from './ShareCarPosterModal';
import { TripPassShareModal } from './TripPassShareModal';

interface PublicStorefrontViewProps {
  vehicles: Vehicle[];
  isLoading?: boolean;
  drivers: Driver[];
  bookings: Booking[];
  currentTheme?: ColorTheme;
  accentColorId?: string;
  onSelectAccentColor?: (themeId: string) => void;
  themeMode?: 'dark' | 'light';
  onToggleThemeMode?: () => void;
  currentCompany?: Company;
  companySettings?: CompanySettings;
  onCompleteClientBooking: (
    booking: Omit<Booking, 'id' | 'created_at' | 'dispatch_status'>
  ) =>
    | Promise<{ success: boolean; booking?: Booking; error?: string }>
    | { success: boolean; booking?: Booking; error?: string };
  onSubmitSupportTicket?: (
    ticketData: Omit<SupportTicket, 'id' | 'ticket_ref' | 'status' | 'created_at'>
  ) => SupportTicket | void;
  onSubmitQuoteRequest?: (
    req: Omit<QuoteRequest, 'id' | 'status' | 'created_at'>
  ) => Promise<QuoteRequest> | QuoteRequest;
  onReturnToManager: (newBookingId?: string) => void;
  onOpenPlatformRegister?: () => void;
}

export type StorefrontViewMode =
  | 'home'
  | 'vehicles'
  | 'vehicle-detail'
  | 'book'
  | 'verification'
  | 'checkout'
  | 'confirmation'
  | 'voucher'
  | 'track'
  | 'quote'
  | 'contact'
  | 'about'
  | 'terms'
  | 'cancellation'
  | 'faq'
  | 'account';

type ServiceType = 'self-drive' | 'chauffeur' | 'airport' | 'safari';

function getStorefrontOffsetIsoDate(daysOffset = 0): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + daysOffset);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const PublicStorefrontView: React.FC<PublicStorefrontViewProps> = ({
  vehicles,
  isLoading = false,
  drivers,
  bookings,
  currentTheme,
  accentColorId,
  themeMode = 'dark',
  currentCompany,
  companySettings,
  onCompleteClientBooking,
  onSubmitSupportTicket,
  onSubmitQuoteRequest,
  onReturnToManager,
  onOpenPlatformRegister,
}) => {
  const { formatMoney, tr, t, currency, setCurrency } = useI18n();
  const resolvedTheme = currentTheme || COLOR_THEMES[0];
  const activeThemeColor =
    themeMode === 'dark' ? resolvedTheme.darkHex : resolvedTheme.hex;

  const [currentView, setCurrentView] = useState<StorefrontViewMode>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [serviceType, setServiceType] = useState<ServiceType>('self-drive');
  const [catalogViewMode, setCatalogViewMode] = useState<'grid' | 'list'>('grid');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [isSearchEditOpen, setIsSearchEditOpen] = useState(false);
  const [quickDetailVehicleState, setQuickDetailVehicle] = useState<Vehicle | null>(null);
  const quickDetailVehicle = useMemo(
    () =>
      quickDetailVehicleState
        ? vehicles.find((v) => v.id === quickDetailVehicleState.id) || quickDetailVehicleState
        : null,
    [vehicles, quickDetailVehicleState]
  );

  const [startDate, setStartDate] = useState(() => getStorefrontOffsetIsoDate(0));
  const [endDate, setEndDate] = useState(() => getStorefrontOffsetIsoDate(3));
  const [pickupLocation, setPickupLocation] = useState('Kigali International Airport (KIA)');
  const [returnLocation, setReturnLocation] = useState('Kigali International Airport (KIA)');
  const [vehicleSearchQuery, setVehicleSearchQuery] = useState<string>('');
  const [homeCategoryFilter, setHomeCategoryFilter] = useState<string>('All');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [filterTransmission, setFilterTransmission] = useState<string>('All');
  const [filterFuel, setFilterFuel] = useState<string>('All');
  const [filterAutomaticOnly, setFilterAutomaticOnly] = useState<boolean>(false);
  const [filterMinPassengers, setFilterMinPassengers] = useState<number>(0);
  const [filterMinLuggage, setFilterMinLuggage] = useState<number>(0);
  const [filterMaxPrice, setFilterMaxPrice] = useState<number>(500000);
  const [filter4WDOnly, setFilter4WDOnly] = useState<boolean>(false);
  const [filterPopUpRoofOnly, setFilterPopUpRoofOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<'price-asc' | 'price-desc' | 'capacity' | 'rating'>('price-asc');

  const [flightNumber, setFlightNumber] = useState('');
  const [flightAirline, setFlightAirline] = useState('');
  const [hotelDestination, setHotelDestination] = useState('');
  const [passengerCount, setPassengerCount] = useState(2);
  const [luggageCount, setLuggageCount] = useState(3);
  const [meetGreetSign, setMeetGreetSign] = useState(true);

  const [safariPark, setSafariPark] = useState('Akagera National Park (Big 5 Safari)');
  const [safariPopUpRoof, setSafariPopUpRoof] = useState(true);

  const hiddenVehicleIds = companySettings?.storefront_published_vehicles || [];
  const visibleVehicles = useMemo(() => {
    return vehicles.filter(
      (v) => v.status !== 'Archived' && !v.is_archived && !hiddenVehicleIds.includes(v.id)
    );
  }, [vehicles, hiddenVehicleIds]);

  const [selectedVehicleState, setSelectedVehicle] = useState<Vehicle | null>(
    visibleVehicles[0] || null
  );
  const selectedVehicle = useMemo(
    () =>
      selectedVehicleState
        ? visibleVehicles.find((v) => v.id === selectedVehicleState.id) || visibleVehicles[0] || null
        : visibleVehicles[0] || null,
    [visibleVehicles, selectedVehicleState]
  );

  const [bookingStep, setBookingStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [isCorporateBooking, setIsCorporateBooking] = useState(false);
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [countryResidence, setCountryResidence] = useState('');
  const [organization, setOrganization] = useState('');
  const [tinNumber, setTinNumber] = useState('');
  const [purchaseOrderRef, setPurchaseOrderRef] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');

  const [drivingLicenseNumber, setDrivingLicenseNumber] = useState('');
  const [drivingLicenseExpiry, setDrivingLicenseExpiry] = useState('');
  const [passportNumber, setPassportNumber] = useState('');
  const [licensePhotoUrl, setLicensePhotoUrl] = useState('');
  const [licensePhotoError, setLicensePhotoError] = useState<string | null>(null);
  const [step4Error, setStep4Error] = useState<string | null>(null);

  const [addonChauffeur, setAddonChauffeur] = useState(false);
  const [addonChildSeat, setAddonChildSeat] = useState(false);
  const [addonWifiHotspot, setAddonWifiHotspot] = useState(false);
  const [addonSafariKit] = useState(false);

  const [paymentOption, setPaymentOption] = useState<'deposit' | 'full'>('deposit');
  const [paymentMethod, setPaymentMethod] = useState<
    'MTN Mobile Money' | 'Airtel Money' | 'Bank Transfer' | 'Credit Card'
  >('MTN Mobile Money');
  const [momoNumber, setMomoNumber] = useState('');
  const [termsAgreed, setTermsAgreed] = useState(true);
  const [isSubmittingBooking, setIsSubmittingBooking] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);
  const [bookingReferenceId, setBookingReferenceId] = useState<string>('');
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [alternativeVehicles, setAlternativeVehicles] = useState<Vehicle[]>([]);

  const [trackRefInput, setTrackRefInput] = useState('');
  const [trackPhoneInput, setTrackPhoneInput] = useState('');
  const [trackedBooking, setTrackedBooking] = useState<Booking | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);

  const [quoteLandCruisers, setQuoteLandCruisers] = useState(2);
  const [quoteCoasters, setQuoteCoasters] = useState(1);
  const [quoteDays, setQuoteDays] = useState(4);
  const [quoteOrganization, setQuoteOrganization] = useState('');
  const [quoteContactName, setQuoteContactName] = useState('');
  const [quoteEmail, setQuoteEmail] = useState('');
  const [quotePhone, setQuotePhone] = useState('');
  const [quoteNotes, setQuoteNotes] = useState('');
  const [quoteSuccessMsg, setQuoteSuccessMsg] = useState<string | null>(null);

  const [ticketName, setTicketName] = useState('');
  const [ticketEmail, setTicketEmail] = useState('');
  const [ticketPhone, setTicketPhone] = useState('');
  const [ticketBookingRef, setTicketBookingRef] = useState('');
  const [ticketCategory, setTicketCategory] = useState('Question about a booking I already have');
  const [ticketPriority, setTicketPriority] = useState<'Normal' | 'Urgent' | 'Emergency'>('Normal');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketSubmittedId, setTicketSubmittedId] = useState<string | null>(null);

  const [cancelBookingRef, setCancelBookingRef] = useState('');
  const [cancelPhone, setCancelPhone] = useState('');
  const [cancelReason, setCancelReason] = useState('My flight date changed');
  const [cancelSuccessMsg, setCancelSuccessMsg] = useState<string | null>(null);

  const [faqSearch, setFaqSearch] = useState('');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState(false);
  const [posterVehicle, setPosterVehicle] = useState<Vehicle | null>(null);
  const [sharePassBooking, setSharePassBooking] = useState<Booking | null>(null);
  const deepLinkHandledRef = useRef(false);

  const renderCardShareButton = (vehicle: Vehicle) => (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        setPosterVehicle(vehicle);
      }}
      aria-label={`${tr('Share')} ${vehicle.model_name}`}
      title={tr('Share car poster & link')}
      className="w-8 h-8 rounded-full bg-white/95 dark:bg-[#151e30]/92 hover:bg-white dark:hover:bg-[#1a2438] text-slate-700 dark:text-slate-100 hover:text-emerald-600 dark:hover:text-emerald-400 shadow-sm flex items-center justify-center transition-colors cursor-pointer"
    >
      <Share2 className="w-3.5 h-3.5" />
    </button>
  );

  const days = calculateDays(startDate, endDate);

  const companyDisplayName = currentCompany?.name || 'ModokaLinka Fleet & Safaris';
  const companyPhone = currentCompany?.phone || PLATFORM_SUPPORT_PHONE_DISPLAY;
  const whatsappDisplay = companySettings?.storefront_whatsapp || companyPhone;
  const whatsappDigits = normalizeWhatsAppDigits(whatsappDisplay, PLATFORM_SUPPORT_WHATSAPP_DIGITS);
  const heroTagline =
    companySettings?.storefront_tagline ||
    'Book clean 4x4 safari cars, city SUVs, and airport rides. Pick your dates, see real open cars, and pay easily with MTN MoMo.';

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.title = `${companyDisplayName} | Car Rental & Safari Booking`;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute('content', heroTagline);
    }
  }, [companyDisplayName, heroTagline]);

  useEffect(() => {
    if (typeof window === 'undefined' || deepLinkHandledRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const carParam = params.get('car')?.trim();
    const categoryParam = params.get('category')?.trim();
    const trackParam = params.get('track')?.trim();

    if (!carParam && !categoryParam && !trackParam) {
      deepLinkHandledRef.current = true;
      return;
    }

    if (trackParam) {
      setTrackRefInput(trackParam);
      setCurrentView('track');
      deepLinkHandledRef.current = true;
      return;
    }

    if (carParam) {
      if (isLoading || visibleVehicles.length === 0) return;
      const needle = carParam.toLowerCase();
      const matched = visibleVehicles.find(
        (v) => v.id.toLowerCase() === needle || v.plate_number.toLowerCase() === needle
      );
      if (matched) {
        setSelectedVehicle(matched);
        setCurrentView('vehicle-detail');
      } else {
        setCurrentView('vehicles');
      }
      deepLinkHandledRef.current = true;
      return;
    }

    if (categoryParam) {
      setSelectedCategory(categoryParam);
      setHomeCategoryFilter(categoryParam);
      setCurrentView('vehicles');
      deepLinkHandledRef.current = true;
    }
  }, [isLoading, visibleVehicles]);

  const activeDailyRate = selectedVehicle?.daily_rate_rwf || 120000;
  const baseRentalRwf = days * activeDailyRate;

  const isSafariPeak = useMemo(() => {
    const month = parseInt(startDate.split('-')[1] || '11', 10);
    return [6, 7, 8, 9, 12].includes(month);
  }, [startDate]);

  const isUpcountry = useMemo(() => {
    const text = `${pickupLocation} ${returnLocation} ${hotelDestination} ${safariPark}`.toLowerCase();
    return /musanze|akagera|volcanoes|rubavu|nyungwe|kivu|gisenyi|karongi/i.test(text);
  }, [pickupLocation, returnLocation, hotelDestination, safariPark]);

  const safariSurgeRwf = isSafariPeak ? Math.round(baseRentalRwf * 0.15) : 0;
  const upcountrySurgeRwf = isUpcountry ? days * 25000 : 0;

  const chauffeurCostRwf = addonChauffeur || serviceType === 'chauffeur' ? days * 15000 : 0;
  const childSeatCostRwf = addonChildSeat ? days * 5000 : 0;
  const wifiHotspotCostRwf = addonWifiHotspot ? days * 7500 : 0;
  const safariKitCostRwf =
    addonSafariKit || (serviceType === 'safari' && safariPopUpRoof) ? days * 20000 : 0;

  const totalAddonsRwf = chauffeurCostRwf + childSeatCostRwf + wifiHotspotCostRwf + safariKitCostRwf;
  const subtotalBeforeVatRwf = baseRentalRwf + safariSurgeRwf + upcountrySurgeRwf + totalAddonsRwf;
  const vatRwf = Math.round(subtotalBeforeVatRwf * 0.18);
  const grandTotalRwf = subtotalBeforeVatRwf + vatRwf;

  const depositPercent = companySettings?.storefront_deposit_percent || 30;
  const securityDepositRwf = selectedVehicle
    ? Math.max(50000, Math.round(grandTotalRwf * (depositPercent / 100)))
    : 150000;
  const depositToPayNowRwf =
    paymentOption === 'deposit' ? Math.round(grandTotalRwf * (depositPercent / 100)) : grandTotalRwf;

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: visibleVehicles.length };
    visibleVehicles.forEach((v) => {
      counts[v.category] = (counts[v.category] || 0) + 1;
    });
    return counts;
  }, [visibleVehicles]);

  const filteredVehicles = useMemo(() => {
    const q = vehicleSearchQuery.trim().toLowerCase();
    return visibleVehicles
      .filter((v) => {
        if (q) {
          const haystack = [
            v.model_name,
            v.plate_number,
            v.category,
            v.location,
            ...(v.features || []),
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        if (selectedCategory !== 'All' && v.category !== selectedCategory) return false;
        if (filterAutomaticOnly && v.transmission !== 'Automatic') return false;
        if (filterTransmission !== 'All' && v.transmission !== filterTransmission) return false;
        if (filterFuel !== 'All' && v.fuel_type !== filterFuel) return false;
        if (filterMinPassengers > 0 && v.seating_capacity < filterMinPassengers) return false;
        if (filterMinLuggage > 0) {
          const estimatedLuggage = v.seating_capacity >= 7 ? 4 : v.seating_capacity >= 5 ? 3 : 2;
          if (estimatedLuggage < filterMinLuggage) return false;
        }
        if (filterMaxPrice && v.daily_rate_rwf > filterMaxPrice) return false;
        if (filter4WDOnly && !/4x4|awd|4wd|prado|land cruiser/i.test(v.model_name)) return false;
        if (filterPopUpRoofOnly && !/safari|pop-top|photographic/i.test(v.model_name)) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'price-asc') return a.daily_rate_rwf - b.daily_rate_rwf;
        if (sortBy === 'price-desc') return b.daily_rate_rwf - a.daily_rate_rwf;
        if (sortBy === 'capacity') return b.seating_capacity - a.seating_capacity;
        if (sortBy === 'rating') return (b.year || 2022) - (a.year || 2022);
        return 0;
      });
  }, [
    visibleVehicles,
    vehicleSearchQuery,
    selectedCategory,
    filterAutomaticOnly,
    filterTransmission,
    filterFuel,
    filterMinPassengers,
    filterMinLuggage,
    filterMaxPrice,
    filter4WDOnly,
    filterPopUpRoofOnly,
    sortBy,
  ]);

  const handleResetFilters = () => {
    setVehicleSearchQuery('');
    setSelectedCategory('All');
    setFilterAutomaticOnly(false);
    setFilterTransmission('All');
    setFilterFuel('All');
    setFilterMinPassengers(0);
    setFilterMinLuggage(0);
    setFilterMaxPrice(500000);
    setFilter4WDOnly(false);
    setFilterPopUpRoofOnly(false);
    setSortBy('price-asc');
  };

  const handleStartBookingVehicle = (v: Vehicle) => {
    setSelectedVehicle(v);
    setBookingStep(1);
    setCurrentView('book');
    setSubmissionError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleViewVehicleDetails = (v: Vehicle) => {
    setSelectedVehicle(v);
    setCurrentView('vehicle-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isSelfDriveBooking = isSelfDriveBookingMode({
    serviceType,
    addonChauffeur,
  });

  const selfDriveValidation = validateSelfDriveCredentials({
    isSelfDrive: isSelfDriveBooking,
    licenseNumber: drivingLicenseNumber,
    licenseExpiry: drivingLicenseExpiry,
    idNumber: passportNumber,
    startDate,
    endDate,
    licensePhotoUrl,
  });

  const handleLicensePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLicensePhotoError(null);
    try {
      const compressed = await compressLicenseImageFile(file);
      setLicensePhotoUrl(compressed);
      setStep4Error(null);
    } catch (err) {
      setLicensePhotoError(
        err instanceof Error ? err.message : 'Could not attach driving license photo.'
      );
    }
  };

  const handleConfirmReservation = async () => {
    if (!selectedVehicle || isSubmittingBooking) return;
    if (!clientName.trim() || !clientPhone.trim() || !clientEmail.trim()) {
      setSubmissionError('Please enter your full name, phone number, and email address before confirming.');
      return;
    }
    if (!selfDriveValidation.valid) {
      setSubmissionError(
        selfDriveValidation.summaryMessage ||
          'Please enter a valid, unexpired driving license and National ID or Passport for self-drive rental.'
      );
      return;
    }
    setIsSubmittingBooking(true);
    setSubmissionError(null);
    setAlternativeVehicles([]);

    const resolvedServiceType =
      serviceType === 'airport'
        ? 'Airport Pickup'
        : serviceType === 'safari'
        ? 'Safari Expedition'
        : serviceType === 'chauffeur' || addonChauffeur
        ? 'Chauffeur Transfer'
        : 'Self-Drive Rental';

    const collision = checkBookingCollision(selectedVehicle.id, startDate, endDate, bookings);
    if (collision.hasCollision) {
      setIsSubmittingBooking(false);
      setAlternativeVehicles(
        findAlternativeAvailableVehicles({
          startDate,
          endDate,
          serviceType: resolvedServiceType,
          preferredCategory: selectedVehicle.category,
          passengerCount,
          excludeVehicleId: selectedVehicle.id,
          vehicles: visibleVehicles,
          existingBookings: bookings,
        }).slice(0, 3)
      );
      setSubmissionError(
        collision.conflictReason ||
          'This car is already booked for those dates. Choose a suggested car below or pick another date.'
      );
      return;
    }

    const refCode = `KGF-2026-${Math.floor(10000 + Math.random() * 90000)}`;

    const effectiveDestination =
      serviceType === 'airport'
        ? `${pickupLocation} (${[flightAirline, flightNumber].filter(Boolean).join(' ') || 'Arrival'}) -> ${hotelDestination || 'Kigali'}`
        : serviceType === 'safari'
        ? `Kigali -> ${safariPark}`
        : `${pickupLocation} -> ${returnLocation}`;

    try {
      const res = await onCompleteClientBooking({
        company_id: selectedVehicle.company_id || currentCompany?.id,
        booking_ref: refCode,
        client_name: isCorporateBooking && organization.trim()
          ? `${clientName.trim()} (${organization.trim()})`
          : clientName.trim(),
        client_email: clientEmail.trim(),
        client_phone: clientPhone.trim(),
        vehicle_id: selectedVehicle.id,
        driver_id: 'unassigned',
        start_date: startDate,
        end_date: endDate,
        total_rwf: grandTotalRwf,
        deposit_rwf: paymentOption === 'deposit' ? depositToPayNowRwf : undefined,
        service_type: resolvedServiceType,
        rental_mode: isSelfDriveBooking ? 'Self-Drive' : 'Chauffeur Driven',
        driver_license_number: drivingLicenseNumber.trim() || undefined,
        driver_license_expiry: drivingLicenseExpiry.trim() || undefined,
        customer_id_number: passportNumber.trim() || undefined,
        driver_license_photo_url: licensePhotoUrl || undefined,
        driver_license_verified: false,
        destination: effectiveDestination,
        flight_number:
          serviceType === 'airport' && (flightAirline || flightNumber)
            ? [flightAirline, flightNumber].filter(Boolean).join(' ')
            : undefined,
        flight_status: serviceType === 'airport' ? 'Scheduled' : undefined,
        status: companySettings?.storefront_instant_booking === false ? 'Pending Dispatch' : 'Confirmed',
        source: 'Storefront',
        payment_status: 'Pending Payment',
        payment_method: paymentMethod,
        notes: `${serviceType.toUpperCase()} | Plan: ${
          paymentOption === 'deposit' ? `${depositPercent}% deposit` : 'Full pay'
        }${momoNumber.trim() ? ` (${momoNumber.trim()})` : ''} | Extras: ${
          addonWifiHotspot ? 'Wi-Fi ' : ''
        }${addonChildSeat ? 'ChildSeat ' : ''}${isSafariPeak ? 'PeakSafari ' : ''}| Ref: ${refCode}${
          specialRequests.trim() ? ` | ${specialRequests.trim()}` : ''
        }`.slice(0, 490),
      });

      if (res.success && res.booking) {
        try {
          const rawCached = window.localStorage.getItem('modokalinka_guest_bookings_v1');
          const parsedCached: Booking[] = rawCached ? JSON.parse(rawCached) : [];
          const nextCached = [res.booking, ...parsedCached.filter((x) => x.id !== res.booking?.id)].slice(0, 20);
          window.localStorage.setItem('modokalinka_guest_bookings_v1', JSON.stringify(nextCached));
        } catch {
          // Ignore storage quota errors
        }
        void fetch('/api/storefront/track-booking/index', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: res.booking.id,
            booking_ref: res.booking.booking_ref || refCode,
            companyId: res.booking.company_id || currentCompany?.id,
            client_name: res.booking.client_name,
            client_phone: res.booking.client_phone,
            start_date: res.booking.start_date,
            end_date: res.booking.end_date,
            destination: res.booking.destination,
            status: res.booking.status,
            dispatch_status: res.booking.dispatch_status,
            payment_status: res.booking.payment_status,
            payment_method: res.booking.payment_method,
            total_rwf: res.booking.total_rwf,
          }),
        }).catch(() => {});

        setConfirmedBooking(res.booking);
        setBookingReferenceId(res.booking.id || refCode);
        setCurrentView('confirmation');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setAlternativeVehicles(
          findAlternativeAvailableVehicles({
            startDate,
            endDate,
            serviceType:
              serviceType === 'airport'
                ? 'Airport Pickup'
                : serviceType === 'safari'
                ? 'Safari Expedition'
                : serviceType === 'chauffeur'
                ? 'Chauffeur Transfer'
                : 'Self-Drive Rental',
            preferredCategory: selectedVehicle.category,
            passengerCount,
            excludeVehicleId: selectedVehicle.id,
            vehicles: visibleVehicles,
            existingBookings: bookings,
          }).slice(0, 3)
        );
        setSubmissionError(res.error || 'Could not finish booking. Please pick different dates and try again.');
      }
    } catch (err) {
      setSubmissionError(
        err instanceof Error ? err.message : 'Could not finish booking. Please try again.'
      );
    } finally {
      setIsSubmittingBooking(false);
    }
  };

  const lookupBookingByRefAndPhone = (refInput: string, phoneInput: string) => {
    const ref = refInput.trim().toLowerCase();
    const phone = phoneInput.trim().replace(/\s+/g, '');
    if (!ref) return undefined;

    let cachedList: Booking[] = [];
    try {
      const raw = window.localStorage.getItem('modokalinka_guest_bookings_v1');
      cachedList = raw ? (JSON.parse(raw) as Booking[]) : [];
    } catch {
      cachedList = [];
    }
    const combined = [...bookings, ...cachedList];
    return combined.find((b) => {
      const matchId =
        b.id.toLowerCase().includes(ref) ||
        ref.includes(b.id.toLowerCase()) ||
        Boolean(b.booking_ref && b.booking_ref.toLowerCase().includes(ref)) ||
        Boolean(b.notes && b.notes.toLowerCase().includes(ref));
      const matchPhone = !phone || b.client_phone.replace(/\s+/g, '').includes(phone);
      return matchId && matchPhone;
    });
  };

  const handleTrackBookingLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError(null);
    setTrackedBooking(null);

    const found = lookupBookingByRefAndPhone(trackRefInput, trackPhoneInput);
    if (found) {
      setTrackedBooking(found);
      return;
    }

    if (!trackPhoneInput.trim() || trackPhoneInput.replace(/\D+/g, '').length < 6) {
      setTrackError('Please enter both your booking reference code and phone number.');
      return;
    }

    try {
      const params = new URLSearchParams({
        ref: trackRefInput.trim(),
        phone: trackPhoneInput.trim(),
        ...(currentCompany?.id ? { companyId: currentCompany.id } : {}),
      });
      const resp = await fetch(`/api/storefront/track-booking?${params.toString()}`);
      if (resp.ok) {
        const data = await resp.json();
        if (data?.ok && data?.booking) {
          setTrackedBooking(data.booking as Booking);
          return;
        }
      }
    } catch {
      // Fallback error shown below when lookup fails
    }

    setTrackError(
      'We could not find a booking with that code and phone number. Check your text message or call our help desk.'
    );
  };

  const handleSubmitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    const orgLabel = quoteOrganization.trim() || quoteContactName.trim();
    const vehicleReqSummary = [
      quoteLandCruisers > 0 ? `${quoteLandCruisers}x Land Cruiser 4x4` : '',
      quoteCoasters > 0 ? `${quoteCoasters}x Coaster Bus` : '',
    ]
      .filter(Boolean)
      .join(', ') || 'Fleet rental';

    if (onSubmitQuoteRequest) {
      try {
        const quoteEndDate = getStorefrontOffsetIsoDate(Math.max(1, quoteDays));
        const created = await onSubmitQuoteRequest({
          company_id: currentCompany?.id || 'comp-kigali-fleet',
          customer_name: quoteOrganization.trim()
            ? `${quoteContactName.trim() || orgLabel} (${quoteOrganization.trim()})`
            : quoteContactName.trim() || orgLabel,
          customer_email: quoteEmail.trim(),
          customer_phone: quotePhone.trim(),
          vehicle_label: vehicleReqSummary,
          start_date: startDate,
          end_date: quoteEndDate,
          message: `${vehicleReqSummary} for ${quoteDays} days${
            quoteNotes.trim() ? ` | Notes: ${quoteNotes.trim()}` : ''
          }`,
        });
        setQuoteSuccessMsg(
          `Request #${created.id} saved for ${orgLabel}. We will email your price sheet within 2 business hours.`
        );
        return;
      } catch {
        // Fallback notice below
      }
    }
    const rfqId = `RFQ-KGF-${Math.floor(1000 + Math.random() * 9000)}`;
    setQuoteSuccessMsg(
      `Request #${rfqId} sent for ${orgLabel}. We will email your price sheet within 2 business hours.`
    );
  };

  const handleSubmitTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSubmitSupportTicket) {
      const created = onSubmitSupportTicket({
        requester_type: 'Storefront Customer',
        company_id: currentCompany?.id,
        company_name: currentCompany?.name,
        customer_name: ticketName || 'Guest',
        customer_email: ticketEmail || 'guest@modokalinka.rw',
        customer_phone: ticketPhone || '+250 788 000 000',
        booking_ref: ticketBookingRef || undefined,
        issue_category: ticketCategory,
        priority: ticketPriority,
        message: ticketMessage,
      });
      setTicketSubmittedId(
        created && 'ticket_ref' in created
          ? created.ticket_ref
          : `TCK-2026-${Math.floor(1000 + Math.random() * 9000)}`
      );
      return;
    }
    const tckId = `TCK-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    setTicketSubmittedId(tckId);
  };

  const handleSubmitCancellation = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSubmitSupportTicket) {
      const created = onSubmitSupportTicket({
        requester_type: 'Storefront Customer',
        company_id: currentCompany?.id,
        company_name: currentCompany?.name,
        customer_name: `Cancellation (${cancelBookingRef.trim()})`,
        customer_email: currentCompany?.email || PLATFORM_SUPPORT_EMAIL,
        customer_phone: cancelPhone.trim(),
        booking_ref: cancelBookingRef.trim(),
        issue_category: 'Cancellation & Refund Request',
        priority: 'Urgent',
        message: cancelReason.trim() || 'Customer requested booking cancellation via storefront.',
      });
      const canRef =
        created && 'ticket_ref' in created
          ? created.ticket_ref
          : `CAN-2026-${Math.floor(1000 + Math.random() * 9000)}`;
      setCancelSuccessMsg(
        `Cancel request #${canRef} saved for booking ${cancelBookingRef}. Our team will check and refund eligible deposits to ${cancelPhone}.`
      );
      return;
    }
    const canId = `CAN-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    setCancelSuccessMsg(
      `Cancel request #${canId} saved for booking ${cancelBookingRef}. Our team will check and refund eligible deposits to ${cancelPhone}.`
    );
  };

  const serviceLabel = (st: ServiceType) => {
    if (st === 'self-drive') return 'Drive Yourself';
    if (st === 'chauffeur') return 'With Driver';
    if (st === 'airport') return 'Airport Pickup';
    return 'Safari & Parks';
  };

  const navigateStorefrontView = (view: StorefrontViewMode, nextService?: ServiceType) => {
    if (nextService) setServiceType(nextService);
    setCurrentView(view);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const inputClass =
    'w-full bg-slate-50/70 dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-slate-400 dark:focus:border-slate-500 transition-colors';
  const cardClass =
    'bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl kf-card';
  const subBoxClass =
    'bg-slate-50/90 dark:bg-[#151e30] border border-slate-200/70 dark:border-slate-700/75 rounded-xl';

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#F0F2F5] dark:bg-[#111927] text-[#111B21] dark:text-slate-100 flex flex-col transition-colors">
      {/* Main Navigation Header (Platform Design) */}
      <header className="bg-white/95 dark:bg-[#151e30]/95 backdrop-blur-md border-b border-[#E9EDEF] dark:border-slate-700/75 sticky top-0 z-40 px-4 sm:px-6 py-3 w-full print:hidden">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4 w-full">
          <button
            type="button"
            onClick={() => navigateStorefrontView('home')}
            className="flex items-center gap-2.5 text-left text-[#111B21] dark:text-white min-w-0 shrink cursor-pointer"
          >
            <ModokaLinkaLogo variant="icon" size="md" />
            <span className="text-lg font-black font-display tracking-tight truncate max-w-[170px] sm:max-w-[260px]">
              {companyDisplayName}
            </span>
          </button>

          <nav
            aria-label="Storefront navigation"
            className="hidden lg:flex items-center gap-1 text-sm font-medium text-slate-600 dark:text-slate-300 min-w-0 shrink"
          >
            <button
              type="button"
              onClick={() => navigateStorefrontView('home')}
              className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                currentView === 'home'
                  ? 'accent-tint accent-text font-semibold'
                  : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tr('Home')}
            </button>
            <button
              type="button"
              onClick={() => navigateStorefrontView('vehicles')}
              className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                currentView === 'vehicles'
                  ? 'accent-tint accent-text font-semibold'
                  : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tr('Cars & Prices')}
            </button>
            <button
              type="button"
              onClick={() => navigateStorefrontView('home', 'airport')}
              className="px-3 py-1.5 rounded-lg hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              {tr('Airport Pickup')}
            </button>
            <button
              type="button"
              onClick={() => navigateStorefrontView('home', 'safari')}
              className="px-3 py-1.5 rounded-lg hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              {tr('Safari Trips')}
            </button>
            <button
              type="button"
              onClick={() => navigateStorefrontView('track')}
              className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                currentView === 'track'
                  ? 'accent-tint accent-text font-semibold'
                  : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tr('Check Booking')}
            </button>
            <button
              type="button"
              onClick={() => navigateStorefrontView('contact')}
              className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                currentView === 'contact'
                  ? 'accent-tint accent-text font-semibold'
                  : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tr('Help')}
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0 z-10">
            <LanguageIconMenu />

            <button
              type="button"
              onClick={() => {
                if (currentView === 'home') {
                  const el = document.getElementById('adaptive-search');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                } else {
                  navigateStorefrontView('vehicles');
                }
              }}
              className="px-3.5 sm:px-4 py-1.5 rounded-lg text-xs sm:text-sm font-semibold accent-bg hover:opacity-95 whitespace-nowrap transition-opacity shrink-0 cursor-pointer"
            >
              {tr('Book a Car')}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 lg:hidden transition-colors shrink-0 cursor-pointer"
              aria-label="Open menu"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-700/75 flex flex-col gap-1 text-sm font-medium text-slate-600 dark:text-slate-300 pb-2">
            {[
              { label: 'Home', action: () => setCurrentView('home'), active: currentView === 'home' },
              {
                label: `Cars & Prices (${visibleVehicles.length} Cars)`,
                action: () => setCurrentView('vehicles'),
                active: currentView === 'vehicles',
              },
              {
                label: 'Airport Pickup (Kigali Airport)',
                action: () => {
                  setServiceType('airport');
                  setCurrentView('home');
                },
              },
              {
                label: 'Safari Trips (Akagera & Volcanoes)',
                action: () => {
                  setServiceType('safari');
                  setCurrentView('home');
                },
              },
              { label: 'Check My Booking', action: () => setCurrentView('track'), active: currentView === 'track' },
              { label: 'Group & Business Quote', action: () => setCurrentView('quote'), active: currentView === 'quote' },
              { label: 'Help & Support', action: () => setCurrentView('contact'), active: currentView === 'contact' },
              { label: 'Common Questions (FAQ)', action: () => setCurrentView('faq'), active: currentView === 'faq' },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  item.action();
                  setMobileMenuOpen(false);
                }}
                className={`text-left py-2 px-3 rounded-lg transition-colors ${
                  item.active
                    ? 'accent-tint accent-text font-semibold'
                    : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* VIEW 1: HOMEPAGE */}
        {currentView === 'home' && (
          <div className="space-y-10 pb-20">
            <section className="bg-gradient-to-b from-[#FFFFFF] via-[#F0F2F5] to-[#EFEAE2]/45 dark:from-[#151e30] dark:via-[#111927] dark:to-[#132229] border-b border-[#E9EDEF] dark:border-slate-700/75 py-12 sm:py-16 lg:py-20 px-4 sm:px-6">
              <div className="max-w-5xl mx-auto text-center space-y-5">
                <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#059669] dark:text-emerald-400">
                  <span>
                    {t({
                      EN: 'Licensed Rwanda Car Rental',
                      RW: 'Ikigo Cyemewe mu Rwanda',
                      FR: 'Location agréée au Rwanda',
                    })}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{tr('Airport Pickup')}</span>
                </div>

                <h1 className="kf-page-title text-4xl sm:text-5xl lg:text-[60px] text-[#111B21] dark:text-white max-w-4xl mx-auto leading-[1.03]">
                  {t({
                    EN: 'Rent the Right Car in ',
                    RW: 'Kodesha Imodoka Ikubereye ',
                    FR: 'Louez la voiture idéale ',
                  })}
                  <span className="text-[#059669] dark:text-emerald-400">
                    {t({ EN: 'Rwanda.', RW: 'mu Rwanda.', FR: 'au Rwanda.' })}
                  </span>
                </h1>

                <p className="text-lg sm:text-xl text-slate-600 dark:text-slate-300 max-w-2xl mx-auto leading-relaxed">
                  {heroTagline}
                </p>

                <div className="pt-2 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById('adaptive-search');
                      if (el) el.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="px-6 py-3 rounded-xl text-sm sm:text-base font-bold bg-[#22C55E] hover:bg-[#16A34A] text-white shadow-sm transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {t({
                      EN: 'Find an Open Car',
                      RW: 'Shaka Imodoka Iboneka',
                      FR: 'Trouver une voiture libre',
                    })}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentView('vehicles')}
                    className="px-6 py-3 rounded-xl text-sm sm:text-base font-bold bg-white dark:bg-[#151e30] hover:bg-slate-50 dark:hover:bg-slate-800 text-[#111B21] dark:text-slate-100 border border-slate-200 dark:border-slate-700 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {tr('Cars & Prices')} ({visibleVehicles.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentView('track')}
                    className="px-4 py-3 rounded-xl text-sm sm:text-base font-bold text-[#059669] dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {tr('Check Booking')} →
                  </button>
                </div>

                {/* 3-step micro-guide for < 5-second clarity */}
                <div className="pt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left max-w-3xl mx-auto">
                  {[
                    {
                      step: '01',
                      label: t({
                        EN: 'Pick trip & dates below',
                        RW: 'Hitamo urugendo n’amatariki',
                        FR: 'Choisissez trajet et dates',
                      }),
                    },
                    {
                      step: '02',
                      label: t({
                        EN: 'Compare open cars & photos',
                        RW: 'Reba imodoka ziboneka n’amafoto',
                        FR: 'Comparez voitures et photos',
                      }),
                    },
                    {
                      step: '03',
                      label: t({
                        EN: 'Pay safely via MoMo or Card',
                        RW: 'Ishyura na MoMo cyangwa Ikarita',
                        FR: 'Payez par MoMo ou Carte',
                      }),
                    },
                  ].map((item) => (
                    <div
                      key={item.step}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-slate-50/90 dark:bg-[#151e30] border border-slate-200/70 dark:border-slate-700/75 text-xs sm:text-[13px] text-slate-700 dark:text-slate-200"
                    >
                      <span className="font-mono font-semibold accent-text shrink-0">{item.step}</span>
                      <span className="font-medium truncate">{item.label}</span>
                    </div>
                  ))}
                </div>

                <div className="pt-3 flex flex-wrap items-center justify-center gap-5 sm:gap-8 text-[13px] text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-700/75 max-w-4xl mx-auto">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>{tr('Zero Double Bookings')}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>
                      {t({
                        EN: 'Safety Checked Cars',
                        RW: 'Imodoka Zisuzumwe',
                        FR: 'Voitures contrôlées',
                      })}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>
                      {t({
                        EN: 'Official 18% Tax Receipt',
                        RW: 'Inyemezabuguzi ya RRA (18%)',
                        FR: 'Reçu fiscal officiel 18%',
                      })}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>
                      {t({
                        EN: '24/7 Road Help',
                        RW: 'Ubufasha mu Muhanda 24/7',
                        FR: 'Assistance 24h/7',
                      })}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Adaptive Search Box */}
            <section id="adaptive-search" className="max-w-5xl mx-auto px-4">
              <div className={`${cardClass} p-5 sm:p-6 space-y-5`}>
                <div className="grid grid-cols-2 sm:grid-cols-4 bg-slate-100 dark:bg-slate-800/70 p-1 rounded-lg gap-1">
                  {(
                    [
                      { id: 'self-drive', label: tr('Self-Drive'), icon: Car },
                      { id: 'chauffeur', label: tr('With Driver'), icon: Users },
                      { id: 'airport', label: tr('Airport Pickup'), icon: Plane },
                      { id: 'safari', label: tr('Safari Trips'), icon: Compass },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const active = serviceType === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setServiceType(tab.id)}
                        className={`p-2.5 rounded-md text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
                          active
                            ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white font-semibold shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Icon className="w-4 h-4 accent-text shrink-0" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {serviceType === 'airport' ? (
                  <div className="space-y-4 text-sm">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-[13px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Airport
                        </label>
                        <input
                          type="text"
                          disabled
                          value="Kigali International Airport (KIA)"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Airline & Flight Number
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={flightAirline}
                            onChange={(e) => setFlightAirline(e.target.value)}
                            className={inputClass}
                          >
                            <option value="RwandAir">RwandAir</option>
                            <option value="Ethiopian">Ethiopian</option>
                            <option value="Qatar">Qatar Airways</option>
                            <option value="KLM">KLM</option>
                            <option value="Brussels">Brussels Airlines</option>
                            <option value="Kenya Airways">Kenya Airways</option>
                          </select>
                          <input
                            type="text"
                            value={flightNumber}
                            onChange={(e) => setFlightNumber(e.target.value)}
                            placeholder="WB 402"
                            className={`${inputClass} font-mono font-semibold`}
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Arrival Day
                        </label>
                        <input
                          type="date"
                          value={startDate}
                          onChange={(e) => {
                            setStartDate(e.target.value);
                            setEndDate(e.target.value);
                          }}
                          className={`${inputClass} font-mono`}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-[13px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Hotel or Drop-off Place
                        </label>
                        <input
                          type="text"
                          value={hotelDestination}
                          onChange={(e) => setHotelDestination(e.target.value)}
                          placeholder="e.g. Kigali Marriott Hotel"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                          People & Bags
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={passengerCount}
                            onChange={(e) => setPassengerCount(Number(e.target.value))}
                            className={inputClass}
                          >
                            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                              <option key={n} value={n}>
                                {n} People
                              </option>
                            ))}
                          </select>
                          <select
                            value={luggageCount}
                            onChange={(e) => setLuggageCount(Number(e.target.value))}
                            className={inputClass}
                          >
                            {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                              <option key={n} value={n}>
                                {n} Bags
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div className="flex items-center pt-5">
                        <label className="flex items-center gap-2 cursor-pointer text-slate-800 dark:text-slate-200">
                          <input
                            type="checkbox"
                            checked={meetGreetSign}
                            onChange={(e) => setMeetGreetSign(e.target.checked)}
                            className="w-4 h-4 rounded"
                          />
                          <span>Driver holds your name sign at Gate 1</span>
                        </label>
                      </div>
                    </div>
                  </div>
                ) : serviceType === 'safari' ? (
                  <div className="space-y-4 text-sm">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-[13px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Which Park?
                        </label>
                        <select
                          value={safariPark}
                          onChange={(e) => setSafariPark(e.target.value)}
                          className={inputClass}
                        >
                          <option value="Akagera National Park (Big 5 Safari)">
                            Akagera National Park (Big 5 Safari)
                          </option>
                          <option value="Volcanoes National Park (Gorilla Trekking)">
                            Volcanoes National Park (Gorillas)
                          </option>
                          <option value="Nyungwe National Park (Canopy Walk)">
                            Nyungwe Forest Park (Canopy Walk)
                          </option>
                          <option value="Lake Kivu & Rubavu">Lake Kivu & Rubavu</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Start Day
                        </label>
                        <input
                          type="date"
                          value={startDate}
                          onChange={(e) => setStartDate(e.target.value)}
                          className={`${inputClass} font-mono`}
                        />
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Return Day
                        </label>
                        <input
                          type="date"
                          value={endDate}
                          onChange={(e) => setEndDate(e.target.value)}
                          className={`${inputClass} font-mono`}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <label className="flex items-center gap-2 cursor-pointer text-slate-800 dark:text-slate-200">
                        <input
                          type="checkbox"
                          checked={safariPopUpRoof}
                          onChange={(e) => setSafariPopUpRoof(e.target.checked)}
                          className="w-4 h-4 rounded"
                        />
                        <span>Open-up safari roof for photos</span>
                      </label>
                      <span className="font-mono font-semibold accent-text">{days} Days Trip</span>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-sm">
                    <div>
                      <label className="block text-[13px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Pick-up Place
                      </label>
                      <input
                        type="text"
                        value={pickupLocation}
                        onChange={(e) => setPickupLocation(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Return Place
                      </label>
                      <input
                        type="text"
                        value={returnLocation}
                        onChange={(e) => setReturnLocation(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Pick-up Day
                      </label>
                      <input
                        type="date"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Return Day
                      </label>
                      <input
                        type="date"
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                  </div>
                )}

                <div className="pt-4 border-t border-slate-100 dark:border-slate-700/75 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
                    <span>
                      {formatHumanDateRange(startDate, endDate, { includeYear: true })} (
                      <strong className="font-semibold text-slate-900 dark:text-white font-mono">
                        {days} {tr('days')}
                      </strong>
                      )
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Trip: <strong className="font-semibold accent-text">{serviceLabel(serviceType)}</strong>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setCurrentView('vehicles')}
                    className="px-5 py-2.5 rounded-lg text-sm font-semibold accent-bg hover:opacity-95 transition-opacity cursor-pointer"
                  >
                    Show Open Cars ({visibleVehicles.length}) →
                  </button>
                </div>
              </div>
            </section>

            {/* Browse Available Cars & Real Photos (Platform Fonts + Airbnb-Style Clean Grid) */}
            <section id="fleet-showcase" className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
                <div>
                  <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#F97316] dark:text-orange-400">
                    {t({
                      EN: 'Inspect Real Cars & Photos First',
                      RW: 'Reba Imodoka n’Amafoto Mbere yo Gufata',
                      FR: 'Explorez voitures et photos réelles avant de réserver',
                    })}
                  </span>
                  <h2 className="kf-page-title text-3xl sm:text-[42px] text-[#111B21] dark:text-white leading-[1.06]">
                    {t({
                      EN: 'Browse Available Fleet & Cabin Photos',
                      RW: 'Imodoka Ziboneka n’Amafoto y’Imbere',
                      FR: 'Flotte disponible & photos intérieures',
                    })}
                  </h2>
                </div>

                <div className="flex items-center gap-3 self-start md:self-auto">
                  <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800/80 p-0.5 rounded-lg border border-slate-200/80 dark:border-slate-700/80">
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

                  <button
                    type="button"
                    onClick={() => setCurrentView('vehicles')}
                    className="text-sm font-semibold accent-text flex items-center gap-1 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    <span>
                      {tr('See all')} {visibleVehicles.length} {tr('cars')}
                    </span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Clean Single-Row Horizontal Category Strip (Platform Fonts + Icons) */}
              <div className="border-b border-slate-200/80 dark:border-slate-700/75 flex items-center gap-5 sm:gap-7 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {[
                  { id: 'All', label: tr('All Cars'), icon: Sparkles },
                  { id: 'LandCruiser', label: '4x4 & Luxury SUVs', icon: Compass },
                  { id: 'RAV4', label: 'SUVs & Crossovers', icon: Car },
                  { id: 'Safari Van', label: 'Safari & MPV Vans', icon: Users },
                  { id: 'Coaster', label: 'Buses & Shuttles', icon: Building },
                  { id: 'Luxury Sedan', label: 'Sedans & VIP', icon: ShieldCheck },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const active = homeCategoryFilter === tab.id;
                  const count =
                    tab.id === 'All'
                      ? visibleVehicles.length
                      : visibleVehicles.filter((v) => v.category === tab.id).length;
                  if (tab.id !== 'All' && count === 0) return null;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setHomeCategoryFilter(tab.id)}
                      className={`inline-flex items-center gap-2 pb-2.5 border-b-2 text-xs sm:text-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? 'accent-border accent-text font-semibold'
                          : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>
                        {tab.label} ({count})
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Airbnb-Style Clean Photo-First Grid Using Platform Fonts */}
              {isLoading && visibleVehicles.length === 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-3.5 gap-y-6 sm:gap-x-5 sm:gap-y-7">
                  {Array.from({ length: 8 }).map((_, idx) => (
                    <div key={idx} className="flex flex-col gap-2.5 animate-pulse">
                      <div className="aspect-[4/3] w-full rounded-2xl bg-slate-200 dark:bg-slate-800" />
                      <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-slate-800" />
                      <div className="h-3 w-1/2 rounded bg-slate-200 dark:bg-slate-800" />
                      <div className="h-3.5 w-2/5 rounded bg-slate-200 dark:bg-slate-800" />
                    </div>
                  ))}
                </div>
              ) : visibleVehicles.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-700/75 bg-white dark:bg-[#1a2438] p-10 text-center space-y-2">
                  <Car className="w-8 h-8 mx-auto text-slate-400" />
                  <h3 className="text-base font-display font-bold text-[#111B21] dark:text-white">
                    {tr('No cars published yet')}
                  </h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    {tr('This company has not added rental vehicles to its booking page yet. Please check back shortly or request a quote.')}
                  </p>
                </div>
              ) : (
              <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-3.5 gap-y-6 sm:gap-x-5 sm:gap-y-7">
                {(homeCategoryFilter === 'All'
                  ? visibleVehicles
                  : visibleVehicles.filter((v) => v.category === homeCategoryFilter)
                )
                  .slice(0, 20)
                  .map((vehicle) => {
                    const collision = checkBookingCollision(vehicle.id, startDate, endDate, bookings);
                    const isAvailable = !collision.hasCollision;
                    const tripTotalRwf = vehicle.daily_rate_rwf * days;

                    return (
                      <article key={vehicle.id} className="group flex flex-col">
                        <VehiclePhotoGallery
                          vehicle={vehicle}
                          aspectClass="aspect-[4/3]"
                          showThumbnails={false}
                          compactThumbnails={false}
                          enableLightbox={true}
                          cleanFrame={true}
                          accentColor={activeThemeColor}
                          onImageClick={() => setQuickDetailVehicle(vehicle)}
                          topLeftSlot={
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/95 dark:bg-[#151e30]/90 text-[#111B21] dark:text-white shadow-xs">
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isAvailable ? 'bg-emerald-500' : 'bg-rose-500'
                                }`}
                              />
                              <span>{isAvailable ? tr('Open') : tr('Booked')}</span>
                            </span>
                          }
                          topRightSlot={renderCardShareButton(vehicle)}
                        />

                        <div className="pt-2.5 space-y-0.5">
                          <div className="flex items-start justify-between gap-2">
                            <h3
                              onClick={() => setQuickDetailVehicle(vehicle)}
                              className="text-sm sm:text-base font-display font-bold text-[#111B21] dark:text-white truncate cursor-pointer hover:underline"
                            >
                              {vehicle.model_name}
                            </h3>
                            <span className="hidden sm:inline font-mono text-xs text-slate-500 dark:text-slate-400 shrink-0">
                              {vehicle.year || 2023}
                            </span>
                          </div>

                          <p className="text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 truncate">
                            {vehicle.seating_capacity} {tr('Seats')} · {tr(vehicle.transmission || 'Automatic')} ·{' '}
                            {tr(vehicle.fuel_type || 'Diesel')}
                          </p>

                          <div className="pt-1 flex items-center justify-between gap-2">
                            <div className="text-xs sm:text-sm text-[#111B21] dark:text-white font-mono tabular-nums truncate">
                              <span className="font-semibold">
                                {formatMoney(days > 1 ? tripTotalRwf : vehicle.daily_rate_rwf)}
                              </span>{' '}
                              <span className="font-sans text-slate-500 dark:text-slate-400 font-normal">
                                {days > 1 ? `/ ${days} ${tr('days')}` : `/ ${tr('Per day:').replace(':', '').toLowerCase()}`}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleStartBookingVehicle(vehicle)}
                              disabled={!isAvailable}
                              className={`text-xs font-semibold shrink-0 cursor-pointer ${
                                isAvailable
                                  ? 'accent-text hover:underline'
                                  : 'text-slate-400 cursor-not-allowed'
                              }`}
                            >
                              {isAvailable ? tr('Book') : tr('Booked')}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
              </div>
              )}

              {(() => {
                const homeFilteredCount =
                  homeCategoryFilter === 'All'
                    ? visibleVehicles.length
                    : visibleVehicles.filter((v) => v.category === homeCategoryFilter).length;
                if (homeFilteredCount <= 20) return null;
                return (
                  <div className="pt-2 flex justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory(homeCategoryFilter);
                        setCurrentView('vehicles');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold bg-white dark:bg-[#1a2438] border border-slate-200 dark:border-slate-700 text-[#111B21] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 shadow-xs transition-colors cursor-pointer"
                    >
                      <span>
                        {tr('See all')} {homeFilteredCount} {tr('cars')}
                      </span>
                      <ChevronRight className="w-4 h-4 accent-text" />
                    </button>
                  </div>
                );
              })()}
            </section>

            {/* 4 Ways to Travel */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#059669] dark:text-emerald-400">
                  Ways to Travel
                </span>
                <h2 className="kf-page-title text-3xl sm:text-[42px] text-[#111B21] dark:text-white mt-1">
                  What We <span className="text-[#059669] dark:text-emerald-400">Offer</span>
                </h2>
              </div>

              <div className="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 -mx-4 px-4 md:mx-0 md:px-0 md:pb-0 md:grid md:grid-cols-4 md:gap-5">
                {[
                  {
                    num: '01',
                    icon: Car,
                    title: 'Drive Yourself',
                    body: 'Pick up a car and drive anywhere in Rwanda. Foreign licenses in English or French work for 90 days.',
                  },
                  {
                    num: '02',
                    icon: Users,
                    title: 'With a Driver',
                    body: 'Friendly local drivers who speak English and Kinyarwanda and know every road across Rwanda.',
                  },
                  {
                    num: '03',
                    icon: Plane,
                    title: 'Airport Pickup',
                    body: 'Your driver meets you right at Kigali Airport arrivals. Even if your plane is late, we wait at no extra cost.',
                  },
                  {
                    num: '04',
                    icon: Compass,
                    title: 'Safari & Parks',
                    body: 'Strong 4x4 cars with open roofs for Akagera game drives and Volcanoes gorilla trips.',
                  },
                ].map((svc) => {
                  const Icon = svc.icon;
                  return (
                    <div
                      key={svc.num}
                      className={`${cardClass} w-[76vw] max-w-[290px] shrink-0 snap-start md:w-auto md:max-w-none p-6 flex flex-col gap-3.5`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display font-black text-3xl tracking-tight text-[#059669] dark:text-emerald-400 leading-none">
                          {svc.num}
                        </span>
                        <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 flex items-center justify-center">
                          <Icon className="w-5 h-5 text-[#059669] dark:text-emerald-400" />
                        </div>
                      </div>
                      <h3 className="font-display font-extrabold text-[22px] tracking-[-0.025em] leading-tight text-[#111B21] dark:text-white">
                        {svc.title}
                      </h3>
                      <p className="text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed">{svc.body}</p>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Why Book Here + Testimonials + 4 Steps + Quick Check Booking */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
              <div className={`${cardClass} overflow-hidden`}>
                <div className="p-6 sm:p-8 border-b border-slate-100 dark:border-slate-700/75 grid grid-cols-1 md:grid-cols-3 gap-7">
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 flex items-center justify-center shrink-0">
                        <ShieldCheck className="w-5 h-5 text-[#059669] dark:text-emerald-400" />
                      </div>
                      <h3 className="font-display font-extrabold text-xl tracking-[-0.02em] text-[#111B21] dark:text-white">
                        No Double-Bookings
                      </h3>
                    </div>
                    <p className="text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      Once you book a car, those dates lock right away so nobody else can take your car.
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5 text-[#059669] dark:text-emerald-400" />
                      </div>
                      <h3 className="font-display font-extrabold text-xl tracking-[-0.02em] text-[#111B21] dark:text-white">
                        Official Tax Receipt
                      </h3>
                    </div>
                    <p className="text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      Every payment gives you an official Rwanda tax receipt for personal or work records.
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 flex items-center justify-center shrink-0">
                        <CreditCard className="w-5 h-5 text-[#059669] dark:text-emerald-400" />
                      </div>
                      <h3 className="font-display font-extrabold text-xl tracking-[-0.02em] text-[#111B21] dark:text-white">
                        Easy MoMo &amp; Card Pay
                      </h3>
                    </div>
                    <p className="text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      Pay {depositPercent}% now or all at once using MTN MoMo, Airtel Money, bank transfer, or Visa/Mastercard.
                    </p>
                  </div>
                </div>

                {/* Customer Reviews (Dynamic per Company) */}
                {companySettings?.storefront_reviews && companySettings.storefront_reviews.length > 0 ? (
                  <div className="p-6 sm:p-7 flex overflow-x-auto snap-x snap-mandatory gap-4 md:grid md:grid-cols-3 md:gap-5 border-b border-slate-100 dark:border-slate-700/75 bg-slate-50/60 dark:bg-slate-800/25">
                    {companySettings.storefront_reviews.slice(0, 3).map((rev) => (
                      <div
                        key={rev.id}
                        className="w-[80vw] max-w-[320px] shrink-0 snap-start md:w-auto md:max-w-none p-5 rounded-xl bg-white dark:bg-[#151e30] border border-slate-200/70 dark:border-slate-700/70 space-y-2.5"
                      >
                        <p className="text-[15px] text-slate-800 dark:text-slate-200 leading-relaxed">&ldquo;{rev.comment}&rdquo;</p>
                        <div className="font-display font-bold text-sm text-[#111B21] dark:text-white">
                          {rev.author_name}
                          {rev.trip_label ? <span className="font-sans font-normal text-slate-500 dark:text-slate-400">, {rev.trip_label}</span> : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="px-6 sm:px-8 py-6 grid grid-cols-1 md:grid-cols-3 gap-6 border-b border-slate-100 dark:border-slate-700/75 bg-slate-50/70 dark:bg-slate-800/25">
                    <div className="space-y-1.5">
                      <h4 className="font-display font-bold text-lg tracking-[-0.015em] text-[#111B21] dark:text-white">
                        Live Driver Dispatch
                      </h4>
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        Confirmed bookings go straight to our dispatch queue with driver SMS and email updates.
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <h4 className="font-display font-bold text-lg tracking-[-0.015em] text-[#111B21] dark:text-white">
                        Corporate &amp; NGO Billing
                      </h4>
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        Organizations receive official RRA EBM receipts and clear multi-day trip invoices.
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <h4 className="font-display font-bold text-lg tracking-[-0.015em] text-[#111B21] dark:text-white">
                        24/7 Kigali Desk Support
                      </h4>
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        Reach our local team anytime by phone, WhatsApp, or your booking code tracker.
                      </p>
                    </div>
                  </div>
                )}

                {/* 4 Numbered Steps */}
                <div className="p-6 sm:p-8 grid grid-cols-2 sm:grid-cols-4 gap-5 border-b border-slate-100 dark:border-slate-700/75">
                  {[
                    { n: '1', title: 'Pick trip type', text: 'Self-drive, driver, airport pickup, or safari.' },
                    { n: '2', title: 'Pick a car', text: 'Check photos, seats, and open dates.' },
                    { n: '3', title: 'Pay & confirm', text: `Pay ${depositPercent}% or full with MoMo or card.` },
                    { n: '4', title: 'Get your pass', text: 'Receive pickup steps and driver phone.' },
                  ].map((step) => (
                    <div key={step.n} className="space-y-1">
                      <span className="font-display font-black text-3xl tracking-tight text-[#059669] dark:text-emerald-400 block leading-none">
                        0{step.n}
                      </span>
                      <h4 className="font-display font-extrabold text-lg tracking-[-0.02em] text-[#111B21] dark:text-white pt-1">
                        {step.title}
                      </h4>
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{step.text}</p>
                    </div>
                  ))}
                </div>

                {/* Inline Check Booking Bar */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const found = lookupBookingByRefAndPhone(trackRefInput, trackPhoneInput);
                    setTrackedBooking(found || null);
                    setTrackError(
                      found
                        ? null
                        : 'We could not find a booking with that code and phone number. Check your text message or call our help desk.'
                    );
                    setCurrentView('track');
                  }}
                  className="p-5 bg-slate-50/80 dark:bg-[#151e30] flex flex-col sm:flex-row sm:items-end gap-3"
                >
                  <div className="flex-1">
                    <label className="block text-[13px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Booking code
                    </label>
                    <input
                      type="text"
                      value={trackRefInput}
                      onChange={(e) => setTrackRefInput(e.target.value)}
                      placeholder="bk-2026-089"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div className="flex-1">
                    <label className="block text-[13px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Phone number
                    </label>
                    <input
                      type="text"
                      value={trackPhoneInput}
                      onChange={(e) => setTrackPhoneInput(e.target.value)}
                      placeholder="+250 788 123 456"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-lg text-sm font-semibold accent-bg hover:opacity-95 shrink-0 cursor-pointer"
                  >
                    Find my booking
                  </button>
                </form>
              </div>
            </section>

            {/* Quick Questions */}
            <section className="max-w-4xl mx-auto px-4 space-y-5">
              <div className="flex items-center justify-between pb-1">
                <h2 className="kf-page-title text-3xl sm:text-[40px] text-[#111B21] dark:text-white">
                  Common <span className="text-[#059669] dark:text-emerald-400">Questions</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setCurrentView('faq')}
                  className="text-sm font-semibold accent-text hover:underline"
                >
                  See all questions →
                </button>
              </div>

              <div className={`${cardClass} divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden`}>
                {[
                  {
                    q: 'What papers do I need to drive myself in Rwanda?',
                    a: 'You need a valid driving license and a passport or national ID. Foreign licenses in English or French are accepted for up to 90 days.',
                  },
                  {
                    q: 'How do I know my car will really be there?',
                    a: 'Every car shown here is checked against all live bookings. As soon as you book, that car is saved only for you.',
                  },
                  {
                    q: 'What if my flight to Kigali is late?',
                    a: 'Share your flight number when booking. We track your plane and move your driver pickup time for free if it arrives late.',
                  },
                ].map((faq, idx) => (
                  <div key={idx}>
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(openFaqIndex === idx ? null : idx)}
                      className="w-full p-4 text-left flex items-center justify-between text-sm sm:text-base font-semibold text-slate-900 dark:text-white hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <span>{faq.q}</span>
                      {openFaqIndex === idx ? (
                        <ChevronUp className="w-4 h-4 accent-text shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>
                    {openFaqIndex === idx && (
                      <div className="px-4 pb-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {faq.a}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* VIEW 2: CARS LIST */}
        {currentView === 'vehicles' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5 w-full">
            <div className={`${cardClass} p-4 flex flex-col md:flex-row md:items-center justify-between gap-4`}>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block text-[13px]">Pick-up & Return</span>
                  <span className="text-slate-900 dark:text-white font-semibold flex items-center gap-1.5 mt-0.5">
                    <MapPin className="w-4 h-4 accent-text shrink-0" />
                    <span>{pickupLocation}</span>
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block text-[13px]">Dates</span>
                  <span className="text-slate-900 dark:text-white font-semibold flex items-center gap-1.5 mt-0.5">
                    <Calendar className="w-4 h-4 accent-text shrink-0" />
                    <span>
                      {formatHumanDateRange(startDate, endDate, { includeYear: true })} ({days} {tr('days')})
                    </span>
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block text-[13px]">Trip Type</span>
                  <span className="font-semibold accent-text flex items-center gap-1.5 mt-0.5">
                    <Car className="w-4 h-4 shrink-0" />
                    <span>{serviceLabel(serviceType)}</span>
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsSearchEditOpen(!isSearchEditOpen)}
                className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold flex items-center gap-2 self-start md:self-auto"
              >
                <SlidersHorizontal className="w-4 h-4 accent-text" />
                <span>{isSearchEditOpen ? 'Close Edit' : 'Change Dates or Place'}</span>
              </button>
            </div>

            {isSearchEditOpen && (
              <div className={`${cardClass} p-5 space-y-4`}>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-sm">
                  <div>
                    <label className="block text-[13px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Pick-up Place
                    </label>
                    <input
                      type="text"
                      value={pickupLocation}
                      onChange={(e) => setPickupLocation(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Return Place
                    </label>
                    <input
                      type="text"
                      value={returnLocation}
                      onChange={(e) => setReturnLocation(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Pick-up Day
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Return Day
                    </label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-700/75">
                  <span className="text-sm text-slate-500 dark:text-slate-400 font-mono">
                    Total Days: <strong className="text-slate-900 dark:text-white">{days} Days</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsSearchEditOpen(false)}
                    className="px-4 py-2 rounded-lg font-semibold text-sm accent-bg"
                  >
                    Update Search
                  </button>
                </div>
              </div>
            )}

            {/* Mobile Filter Trigger */}
            <div className={`lg:hidden flex items-center justify-between gap-3 ${cardClass} p-3`}>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}
                className="flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-sm accent-bg"
              >
                <Filter className="w-4 h-4" />
                <span>Filter Cars ({filteredVehicles.length})</span>
              </button>

              <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => setCatalogViewMode('list')}
                  className={`p-1.5 rounded-md text-sm ${
                    catalogViewMode === 'list' ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white shadow-xs' : 'text-slate-500 dark:text-slate-400'
                  }`}
                  aria-label="List view"
                >
                  <List className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setCatalogViewMode('grid')}
                  className={`p-1.5 rounded-md text-sm ${
                    catalogViewMode === 'grid' ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white shadow-xs' : 'text-slate-500 dark:text-slate-400'
                  }`}
                  aria-label="Grid view"
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Unified Two-Column Catalog Frame */}
            <div className={`${cardClass} flex flex-col lg:flex-row items-stretch overflow-hidden`}>
              {/* Filter Sidebar */}
              <aside
                className={`w-full lg:w-60 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-700/75 p-4 sm:p-5 space-y-5 ${
                  mobileFiltersOpen ? 'block' : 'hidden lg:block'
                }`}
              >
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700/75 pb-2.5">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Filter className="w-4 h-4 accent-text" />
                    <span>{tr('Filters')}</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center gap-1 text-[13px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{tr('Reset')}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-800 dark:text-slate-200">{tr('Automatic Only')}</span>
                  <button
                    type="button"
                    onClick={() => setFilterAutomaticOnly(!filterAutomaticOnly)}
                    className={`px-2.5 py-1 rounded-md text-[13px] font-semibold border ${
                      filterAutomaticOnly
                        ? 'accent-bg border-transparent'
                        : 'bg-slate-50 dark:bg-[#151e30] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {filterAutomaticOnly ? 'On' : 'Off'}
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-slate-900 dark:text-white block">
                    {tr('Car Type')}
                  </label>
                  <div className="space-y-1 text-sm">
                    {[
                      { id: 'All', label: tr('All Cars') },
                      { id: 'LandCruiser', label: '4x4 & Luxury SUVs' },
                      { id: 'RAV4', label: 'SUVs & Crossovers' },
                      { id: 'Safari Van', label: 'Safari & MPV Vans' },
                      { id: 'Coaster', label: 'Buses & Shuttles' },
                      { id: 'Luxury Sedan', label: 'Sedans & VIP' },
                    ].map((cat) => {
                      const count = categoryCounts[cat.id] ?? 0;
                      const isSelected = selectedCategory === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setSelectedCategory(cat.id)}
                          className={`w-full flex items-center justify-between py-1.5 px-2.5 rounded-lg text-left transition-colors ${
                            isSelected
                              ? 'accent-tint accent-text font-semibold'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <span>{cat.label}</span>
                          <span className="font-mono text-[13px] tabular-nums">{count}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-slate-900 dark:text-white block">
                    {tr('Seats Needed')}
                  </label>
                  <div className="grid grid-cols-5 bg-slate-100 dark:bg-slate-800/70 p-0.5 rounded-lg text-[13px]">
                    {[
                      { label: tr('All'), value: 0 },
                      { label: '2+', value: 2 },
                      { label: '4+', value: 4 },
                      { label: '5+', value: 5 },
                      { label: '7+', value: 7 },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setFilterMinPassengers(opt.value)}
                        className={`py-1.5 text-center font-mono rounded-md transition-all ${
                          filterMinPassengers === opt.value
                            ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white font-semibold shadow-xs'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <label className="font-semibold text-slate-900 dark:text-white">
                      {tr('Max Price / Day')}
                    </label>
                    <span className="font-mono font-semibold accent-text tabular-nums">
                      {formatMoney(filterMaxPrice)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={50000}
                    max={500000}
                    step={10000}
                    value={filterMaxPrice}
                    onChange={(e) => setFilterMaxPrice(Number(e.target.value))}
                    className="w-full cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-slate-900 dark:text-white block">
                    {tr('Fuel')}
                  </label>
                  <div className="grid grid-cols-3 bg-slate-100 dark:bg-slate-800/70 p-0.5 rounded-lg text-[13px]">
                    {['All', 'Diesel', 'Petrol'].map((fuel) => (
                      <button
                        key={fuel}
                        type="button"
                        onClick={() => setFilterFuel(fuel)}
                        className={`py-1.5 rounded-md transition-all ${
                          filterFuel === fuel
                            ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white font-semibold shadow-xs'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {tr(fuel)}
                      </button>
                    ))}
                  </div>
                </div>
              </aside>

              {/* Results Column */}
              <div className="flex-1 min-w-0 flex flex-col">
                <div className="px-4 sm:px-5 py-3 border-b border-slate-200/80 dark:border-slate-700/75 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-[#151e30]">
                  <div className="text-sm text-slate-500 dark:text-slate-400">
                    Showing <strong className="font-semibold text-slate-900 dark:text-white">{filteredVehicles.length}</strong> of{' '}
                    {visibleVehicles.length} cars · Prices for{' '}
                    <strong className="font-semibold text-slate-900 dark:text-white">
                      {days} {tr('days')}
                    </strong>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 flex-1 sm:flex-initial justify-end">
                    <div className="relative flex-1 sm:w-52 min-w-[160px]">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={vehicleSearchQuery}
                        onChange={(e) => setVehicleSearchQuery(e.target.value)}
                        placeholder={t({
                          EN: 'Search car, plate, city...',
                          RW: 'Shaka imodoka cyangwa pulaki...',
                          FR: 'Rechercher voiture, plaque...',
                        })}
                        className="w-full bg-white dark:bg-[#1a2438] border border-slate-200 dark:border-slate-700 rounded-lg pl-8 pr-7 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-slate-400 dark:focus:border-slate-500"
                      />
                      {vehicleSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setVehicleSearchQuery('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                          aria-label="Clear car search"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="hidden sm:inline-flex items-center bg-slate-100 dark:bg-slate-800/70 p-1 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setCatalogViewMode('list')}
                        className={`px-3 py-1 rounded-md text-sm font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                          catalogViewMode === 'list' ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white shadow-xs' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <List className="w-4 h-4" />
                        <span>List</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCatalogViewMode('grid')}
                        className={`px-3 py-1 rounded-md text-sm font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                          catalogViewMode === 'grid' ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white shadow-xs' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <LayoutGrid className="w-4 h-4" />
                        <span>Grid</span>
                      </button>
                    </div>

                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as any)}
                      className="bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 outline-none"
                    >
                      <option value="price-asc">Lowest Price First</option>
                      <option value="price-desc">Highest Price First</option>
                      <option value="capacity">Most Seats</option>
                      <option value="rating">Newest Car</option>
                    </select>
                  </div>
                </div>

                {isLoading && visibleVehicles.length === 0 ? (
                  <div className="p-4 sm:p-5 grid grid-cols-2 lg:grid-cols-3 gap-x-3.5 gap-y-6 sm:gap-x-5 sm:gap-y-7">
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div key={idx} className="flex flex-col gap-2.5 animate-pulse">
                        <div className="aspect-[4/3] w-full rounded-2xl bg-slate-200 dark:bg-slate-800" />
                        <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-slate-800" />
                        <div className="h-3 w-1/2 rounded bg-slate-200 dark:bg-slate-800" />
                      </div>
                    ))}
                  </div>
                ) : filteredVehicles.length > 0 ? (
                  catalogViewMode === 'list' ? (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredVehicles.map((vehicle) => {
                        const collision = checkBookingCollision(vehicle.id, startDate, endDate, bookings);
                        const isAvailable = !collision.hasCollision;
                        const tripTotalRwf = vehicle.daily_rate_rwf * days;
                        const bagCount = vehicle.seating_capacity >= 7 ? 4 : vehicle.seating_capacity >= 5 ? 3 : 2;

                        return (
                          <div
                            key={vehicle.id}
                            className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                          >
                            <div className="w-full md:w-56 shrink-0">
                              <VehiclePhotoGallery
                                vehicle={vehicle}
                                aspectClass="h-40 md:h-32"
                                showThumbnails={false}
                                compactThumbnails={true}
                                enableLightbox={true}
                                accentColor={activeThemeColor}
                                onImageClick={() => setQuickDetailVehicle(vehicle)}
                              />
                            </div>

                            <div className="flex-1 min-w-0 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                <h3
                                  onClick={() => setQuickDetailVehicle(vehicle)}
                                  className="text-base font-semibold text-slate-900 dark:text-white cursor-pointer hover:underline"
                                >
                                  {vehicle.model_name}
                                </h3>
                                <span
                                  className={`inline-flex items-center gap-1.5 text-[13px] font-semibold ${
                                    isAvailable
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-rose-600 dark:text-rose-400'
                                  }`}
                                >
                                  <span
                                    className={`w-2 h-2 rounded-full ${
                                      isAvailable ? 'bg-emerald-500' : 'bg-rose-500'
                                    }`}
                                  />
                                  <span>{isAvailable ? tr('Open') : tr('Booked')}</span>
                                </span>
                              </div>

                              <div className="text-[13px] font-mono text-slate-500 dark:text-slate-400">
                                {vehicle.plate_number} · {vehicle.year || 2023} · {vehicle.category} · {vehicle.location}
                              </div>

                              <div className="text-sm text-slate-800 dark:text-slate-200">
                                {vehicle.seating_capacity} {tr('Seats')}, {bagCount} {tr('Bags')},{' '}
                                {tr(vehicle.transmission || 'Automatic')}, {tr(vehicle.fuel_type || 'Diesel')}
                              </div>

                              <p className="text-[13px] text-slate-500 dark:text-slate-400 line-clamp-1">
                                {getVehicleCustomerSummary(vehicle)}
                              </p>
                            </div>

                            <div className="md:w-48 shrink-0 flex flex-row md:flex-col items-center md:items-end justify-between gap-2 pt-3 md:pt-0 border-t md:border-t-0 border-slate-100 dark:border-slate-700/75">
                              <div className="md:text-right">
                                <div className="font-mono font-semibold text-xl text-slate-900 dark:text-white tabular-nums">
                                  {formatMoney(tripTotalRwf)}
                                </div>
                                <div className="text-[13px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                                  {formatMoney(vehicle.daily_rate_rwf)} {tr('Per day:').replace(':', '').toLowerCase()}
                                </div>
                              </div>

                              <div className="flex items-center gap-3 md:flex-col md:items-end md:gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleStartBookingVehicle(vehicle)}
                                  disabled={!isAvailable}
                                  className={`px-4 py-2 rounded-lg font-semibold text-sm whitespace-nowrap ${
                                    isAvailable
                                      ? 'accent-bg hover:opacity-95'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                                  }`}
                                >
                                  {tr('Pick & Book')}
                                </button>
                                <div className="flex items-center gap-3">
                                  <button
                                    type="button"
                                    onClick={() => setQuickDetailVehicle(vehicle)}
                                    className="text-[13px] font-semibold accent-text hover:underline cursor-pointer"
                                  >
                                    {tr('Photos & Full Info')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPosterVehicle(vehicle)}
                                    className="inline-flex items-center gap-1 text-[13px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                                    title={tr('Share car poster & link')}
                                  >
                                    <Share2 className="w-3.5 h-3.5" />
                                    <span>{tr('Share')}</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-4 sm:p-6 grid grid-cols-2 md:grid-cols-2 xl:grid-cols-3 gap-x-3.5 gap-y-6 sm:gap-x-5 sm:gap-y-7">
                      {filteredVehicles.map((vehicle) => {
                        const collision = checkBookingCollision(vehicle.id, startDate, endDate, bookings);
                        const isAvailable = !collision.hasCollision;
                        const tripTotalRwf = vehicle.daily_rate_rwf * days;

                        return (
                          <article key={vehicle.id} className="group flex flex-col">
                            <VehiclePhotoGallery
                              vehicle={vehicle}
                              aspectClass="aspect-[4/3]"
                              showThumbnails={false}
                              compactThumbnails={false}
                              enableLightbox={true}
                              cleanFrame={true}
                              accentColor={activeThemeColor}
                              onImageClick={() => setQuickDetailVehicle(vehicle)}
                              topLeftSlot={
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/95 dark:bg-[#151e30]/90 text-[#111B21] dark:text-white shadow-xs">
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      isAvailable ? 'bg-emerald-500' : 'bg-rose-500'
                                    }`}
                                  />
                                  <span>{isAvailable ? tr('Open') : tr('Booked')}</span>
                                </span>
                              }
                              topRightSlot={renderCardShareButton(vehicle)}
                            />

                            <div className="pt-2.5 space-y-0.5">
                              <div className="flex items-start justify-between gap-2">
                                <h3
                                  onClick={() => setQuickDetailVehicle(vehicle)}
                                  className="text-sm sm:text-base font-display font-bold text-[#111B21] dark:text-white truncate cursor-pointer hover:underline"
                                >
                                  {vehicle.model_name}
                                </h3>
                                <span className="hidden sm:inline font-mono text-xs text-slate-500 dark:text-slate-400 shrink-0">
                                  {vehicle.year || 2023}
                                </span>
                              </div>

                              <p className="text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 truncate">
                                {vehicle.seating_capacity} {tr('Seats')} · {tr(vehicle.transmission || 'Automatic')} ·{' '}
                                {tr(vehicle.fuel_type || 'Diesel')}
                              </p>

                              <div className="pt-1 flex items-center justify-between gap-2">
                                <div className="text-xs sm:text-sm text-[#111B21] dark:text-white font-mono tabular-nums truncate">
                                  <span className="font-semibold">
                                    {formatMoney(days > 1 ? tripTotalRwf : vehicle.daily_rate_rwf)}
                                  </span>{' '}
                                  <span className="font-sans text-slate-500 dark:text-slate-400 font-normal">
                                    {days > 1
                                      ? `/ ${days} ${tr('days')}`
                                      : `/ ${tr('Per day:').replace(':', '').toLowerCase()}`}
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleStartBookingVehicle(vehicle)}
                                  disabled={!isAvailable}
                                  className={`text-xs font-semibold shrink-0 cursor-pointer ${
                                    isAvailable
                                      ? 'accent-text hover:underline'
                                      : 'text-slate-400 cursor-not-allowed'
                                  }`}
                                >
                                  {isAvailable ? tr('Book') : tr('Booked')}
                                </button>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )
                ) : (
                  <div className="p-12 text-center space-y-4">
                    <AlertCircle className="w-10 h-10 mx-auto accent-text" />
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                      {tr('No cars match your filters')}
                    </h3>
                    <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                      {tr('Try clearing your filters or ask our Kigali help desk.')}
                    </p>
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="px-4 py-2 rounded-lg font-semibold text-sm accent-bg"
                    >
                      {tr('Show All Cars')}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Quick Vehicle Info & Multi-Photo Explorer Modal (Accessible from Home & Catalog) */}
        <ModalShell
          isOpen={!!quickDetailVehicle}
          onClose={() => setQuickDetailVehicle(null)}
          maxWidthClass="max-w-2xl"
          title={quickDetailVehicle?.model_name || ''}
          subtitle={
            quickDetailVehicle ? (
              <span className="font-mono">
                {quickDetailVehicle.category} · {quickDetailVehicle.year || 2023} · {quickDetailVehicle.plate_number}
              </span>
            ) : undefined
          }
          headerActions={
            quickDetailVehicle ? (
              <button
                type="button"
                onClick={() => setPosterVehicle(quickDetailVehicle)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 whitespace-nowrap cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{tr('Share Poster')}</span>
              </button>
            ) : undefined
          }
          footer={
            quickDetailVehicle ? (() => {
              const modalCollision = checkBookingCollision(quickDetailVehicle.id, startDate, endDate, bookings);
              const modalAvailable = !modalCollision.hasCollision;
              return (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const target = quickDetailVehicle;
                      setQuickDetailVehicle(null);
                      handleViewVehicleDetails(target);
                    }}
                    className="text-sm font-semibold accent-text hover:underline cursor-pointer"
                  >
                    {tr('Open Full Car Page')} →
                  </button>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setQuickDetailVehicle(null)}
                      className="px-4 py-2 rounded-lg bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {tr('Close')}
                    </button>
                    <button
                      type="button"
                      disabled={!modalAvailable}
                      onClick={() => {
                        const target = quickDetailVehicle;
                        setQuickDetailVehicle(null);
                        handleStartBookingVehicle(target);
                      }}
                      className={`px-5 py-2 rounded-lg text-sm font-semibold ${
                        modalAvailable
                          ? 'accent-bg cursor-pointer hover:opacity-95'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      {modalAvailable ? `${tr('Book This Car')} →` : tr('Booked for These Dates')}
                    </button>
                  </div>
                </div>
              );
            })() : undefined
          }
        >
          {quickDetailVehicle && (
            <>
              <VehiclePhotoGallery
                vehicle={quickDetailVehicle}
                aspectClass="h-56 sm:h-64"
                showThumbnails={true}
                enableLightbox={true}
                accentColor={activeThemeColor}
              />

              <div className={`${subBoxClass} p-4 space-y-1.5`}>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tr('About This Car')}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {getVehicleCustomerSummary(quickDetailVehicle)}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                <div className={`${subBoxClass} p-3`}>
                  <span className="text-[13px] text-slate-500 dark:text-slate-400 block">{tr('Seats')}</span>
                  <strong className="font-semibold text-slate-900 dark:text-white">
                    {quickDetailVehicle.seating_capacity} {tr('Seats')}
                  </strong>
                </div>
                <div className={`${subBoxClass} p-3`}>
                  <span className="text-[13px] text-slate-500 dark:text-slate-400 block">{tr('Gears')}</span>
                  <strong className="font-semibold text-slate-900 dark:text-white">
                    {tr(quickDetailVehicle.transmission || 'Automatic')}
                  </strong>
                </div>
                <div className={`${subBoxClass} p-3`}>
                  <span className="text-[13px] text-slate-500 dark:text-slate-400 block">{tr('Fuel')}</span>
                  <strong className="font-semibold text-slate-900 dark:text-white">
                    {tr(quickDetailVehicle.fuel_type || 'Diesel')}
                  </strong>
                </div>
                <div className={`${subBoxClass} p-3`}>
                  <span className="text-[13px] text-slate-500 dark:text-slate-400 block">{tr('Pickup Hub')}</span>
                  <strong className="font-semibold text-slate-900 dark:text-white truncate block">
                    {quickDetailVehicle.location}
                  </strong>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tr('Included Features & Comfort')}
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[13px]">
                  {(quickDetailVehicle.features && quickDetailVehicle.features.length > 0
                    ? quickDetailVehicle.features
                    : ['Air Conditioning', 'Unlimited Rwanda km', 'Safety Checked & Insured']
                  ).map((feat) => (
                    <div
                      key={feat}
                      className={`flex items-center gap-2 p-2.5 ${subBoxClass} text-slate-800 dark:text-slate-200`}
                    >
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span className="truncate">{tr(feat)}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className={`${subBoxClass} p-4 space-y-2 text-sm`}>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">{tr('Price per day:')}</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {formatMoney(quickDetailVehicle.daily_rate_rwf)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">{tr('Trip length:')}</span>
                  <span className="font-mono text-slate-900 dark:text-white">
                    {days} {tr('Days')}
                  </span>
                </div>
                <div className="flex justify-between font-semibold pt-2 border-t border-slate-200/70 dark:border-slate-700 text-base">
                  <span>{tr('Estimated Total:')}</span>
                  <span className="font-mono accent-text tabular-nums">
                    {formatMoney(quickDetailVehicle.daily_rate_rwf * days)}
                  </span>
                </div>
              </div>
            </>
          )}
        </ModalShell>

        {/* VIEW 3: CAR DETAILS PAGE */}
        {currentView === 'vehicle-detail' && selectedVehicle && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
            <button
              type="button"
              onClick={() => setCurrentView('vehicles')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{tr('Back to all cars')}</span>
            </button>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-6">
                <div className={`${cardClass} p-5 sm:p-6 space-y-5`}>
                  <div className="flex items-center justify-between text-sm text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-700/75 pb-3">
                    <span className="font-mono font-semibold accent-text">{selectedVehicle.plate_number}</span>
                    <span>
                      {selectedVehicle.category} · {selectedVehicle.year || 2023}
                    </span>
                  </div>

                  <VehiclePhotoGallery
                    vehicle={selectedVehicle}
                    aspectClass="h-64 sm:h-80"
                    showThumbnails={true}
                    accentColor={activeThemeColor}
                  />

                  <div className="space-y-1.5">
                    <h1 className="kf-page-title text-3xl sm:text-[40px] text-[#111B21] dark:text-white">
                      {selectedVehicle.model_name}
                    </h1>
                    <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                      {getVehicleCustomerSummary(selectedVehicle)}
                    </p>
                  </div>
                </div>

                <div className={`${cardClass} p-5 sm:p-6 space-y-4`}>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    {tr('Car Info & Specs')}
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
                    <div className={`${subBoxClass} p-3`}>
                      <span className="text-[13px] text-slate-500 dark:text-slate-400 block">{tr('Seats')}</span>
                      <strong className="font-semibold text-slate-900 dark:text-white">
                        {selectedVehicle.seating_capacity} {tr('Seats')}
                      </strong>
                    </div>
                    <div className={`${subBoxClass} p-3`}>
                      <span className="text-[13px] text-slate-500 dark:text-slate-400 block">{tr('Bags')}</span>
                      <strong className="font-semibold text-slate-900 dark:text-white">
                        {selectedVehicle.seating_capacity >= 7 ? '4' : '3'} {tr('Suitcases')}
                      </strong>
                    </div>
                    <div className={`${subBoxClass} p-3`}>
                      <span className="text-[13px] text-slate-500 dark:text-slate-400 block">{tr('Gears')}</span>
                      <strong className="font-semibold text-slate-900 dark:text-white">
                        {tr(selectedVehicle.transmission || 'Automatic')}
                      </strong>
                    </div>
                    <div className={`${subBoxClass} p-3`}>
                      <span className="text-[13px] text-slate-500 dark:text-slate-400 block">{tr('Fuel')}</span>
                      <strong className="font-semibold text-slate-900 dark:text-white">
                        {tr(selectedVehicle.fuel_type || 'Diesel')}
                      </strong>
                    </div>
                    <div className={`${subBoxClass} p-3`}>
                      <span className="text-[13px] text-slate-500 dark:text-slate-400 block">{tr('Pickup Hub')}</span>
                      <strong className="font-semibold text-slate-900 dark:text-white truncate block">
                        {selectedVehicle.location}
                      </strong>
                    </div>
                    <div className={`${subBoxClass} p-3`}>
                      <span className="text-[13px] text-slate-500 dark:text-slate-400 block">{tr('Safety Papers')}</span>
                      <strong className="font-semibold text-emerald-600 dark:text-emerald-400">
                        {selectedVehicle.controle_technique_expiry
                          ? `${tr('Valid to')} ${formatHumanDate(selectedVehicle.controle_technique_expiry)}`
                          : tr('Verified Ready')}
                      </strong>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-700/75">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {tr('What This Car Has')}
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                      {(selectedVehicle.features && selectedVehicle.features.length > 0
                        ? selectedVehicle.features
                        : [
                            'Air Conditioning',
                            'Unlimited Rwanda km',
                            'First-Aid & Spare Tire',
                            'Comprehensive Rwanda Insurance',
                          ]
                      ).map((feat) => (
                        <div
                          key={feat}
                          className={`flex items-center gap-2 p-2.5 ${subBoxClass} text-slate-800 dark:text-slate-200`}
                        >
                          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>{tr(feat)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <div className={`${cardClass} p-5 space-y-4 sticky top-20`}>
                  <div className="border-b border-slate-100 dark:border-slate-700/75 pb-3">
                    <span className="text-[13px] text-slate-500 dark:text-slate-400 block">
                      {tr('Price per day')}
                    </span>
                    <span className="kf-page-title text-[28px] sm:text-[36px] text-[#059669] dark:text-emerald-400 font-display font-black tabular-nums">
                      {formatMoney(selectedVehicle.daily_rate_rwf)}
                    </span>
                  </div>

                  <div className="space-y-2 text-sm font-mono tabular-nums">
                    <div className="flex justify-between text-slate-500 dark:text-slate-400">
                      <span>{tr('Days:')}</span>
                      <span className="text-slate-900 dark:text-white">
                        {days} {tr('Days')}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-500 dark:text-slate-400">
                      <span>{tr('Car rent:')}</span>
                      <span className="text-slate-900 dark:text-white">{formatMoney(baseRentalRwf)}</span>
                    </div>
                    <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                      <span>+ 18% {tr('VAT tax:')}</span>
                      <span>+{formatMoney(vatRwf)}</span>
                    </div>
                    <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/75 flex justify-between font-semibold text-base">
                      <span>{tr('Total:')}</span>
                      <span className="accent-text">{formatMoney(grandTotalRwf)}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleStartBookingVehicle(selectedVehicle)}
                    className="w-full py-2.5 rounded-lg font-semibold text-sm accent-bg hover:opacity-95"
                  >
                    {tr('Book This Car')} →
                  </button>
                  <button
                    type="button"
                    onClick={() => setPosterVehicle(selectedVehicle)}
                    className="w-full py-2.5 rounded-lg font-semibold text-sm bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Share2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>{tr('Share Poster & Link')}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 4: 5-STEP BOOKING */}
        {currentView === 'book' && selectedVehicle && (
          <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-700/75 pb-4">
              <div className="flex items-center gap-3.5">
                <img
                  src={getVehicleImageUrl(selectedVehicle)}
                  alt={selectedVehicle.model_name}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.src = CATEGORY_DEFAULT_IMAGES[selectedVehicle.category];
                  }}
                  className="w-20 h-14 rounded-lg object-cover border border-slate-200/80 dark:border-slate-700 shrink-0"
                />
                <div>
                  <button
                    type="button"
                    onClick={() => setCurrentView('vehicles')}
                    className="text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center gap-1 mb-0.5"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Pick another car</span>
                  </button>
                  <h1 className="kf-page-title text-3xl sm:text-[36px] text-[#111B21] dark:text-white">
                    Book {selectedVehicle.model_name}
                  </h1>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-sm">
                {[
                  { s: 1, l: '1. Dates' },
                  { s: 2, l: '2. Extras' },
                  { s: 3, l: '3. Your Info' },
                  { s: 4, l: '4. ID' },
                  { s: 5, l: '5. Pay' },
                ].map((st, idx) => (
                  <React.Fragment key={st.s}>
                    {idx > 0 && <span className="text-slate-400">→</span>}
                    <span
                      className={
                        bookingStep >= st.s ? 'font-semibold accent-text' : 'text-slate-500 dark:text-slate-400'
                      }
                    >
                      {st.l}
                    </span>
                  </React.Fragment>
                ))}
              </div>
            </div>

            {bookingStep === 1 && (
              <div className={`${cardClass} p-6 space-y-5`}>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  Step 1: Trip Type & Dates
                </h2>

                <div className="grid grid-cols-2 sm:grid-cols-4 bg-slate-100 dark:bg-slate-800/70 p-1 rounded-lg gap-1">
                  {(['self-drive', 'chauffeur', 'airport', 'safari'] as ServiceType[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setServiceType(st)}
                      className={`py-2 rounded-md text-sm transition-all ${
                        serviceType === st
                          ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white font-semibold shadow-xs'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {serviceLabel(st)}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <label className="block text-[13px] font-medium mb-1">Pick-up Day</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium mb-1">Return Day</label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium mb-1">Pick-up Place</label>
                    <input
                      type="text"
                      value={pickupLocation}
                      onChange={(e) => setPickupLocation(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium mb-1">Return Place</label>
                    <input
                      type="text"
                      value={returnLocation}
                      onChange={(e) => setReturnLocation(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-slate-700/75 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setBookingStep(2)}
                    className="px-5 py-2 rounded-lg font-semibold text-sm accent-bg"
                  >
                    Next: Add Extras →
                  </button>
                </div>
              </div>
            )}

            {bookingStep === 2 && (
              <div className={`${cardClass} p-6 space-y-5`}>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  Step 2: Optional Extras
                </h2>

                <div className="space-y-2.5 text-sm">
                  <label className="flex items-start justify-between p-4 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/75 cursor-pointer">
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={addonChauffeur}
                        onChange={(e) => setAddonChauffeur(e.target.checked)}
                        className="mt-1 w-4 h-4 rounded"
                      />
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">Add a Driver</div>
                        <div className="text-slate-500 dark:text-slate-400">
                          Experienced local driver who speaks English & Kinyarwanda
                        </div>
                      </div>
                    </div>
                    <span className="font-mono font-semibold tabular-nums">+{formatMoney(15000)}/day</span>
                  </label>

                  <label className="flex items-start justify-between p-4 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/75 cursor-pointer">
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={addonWifiHotspot}
                        onChange={(e) => setAddonWifiHotspot(e.target.checked)}
                        className="mt-1 w-4 h-4 rounded"
                      />
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">Car Wi-Fi Box</div>
                        <div className="text-slate-500 dark:text-slate-400">
                          Fast MTN internet inside the car for up to 5 phones
                        </div>
                      </div>
                    </div>
                    <span className="font-mono font-semibold tabular-nums">+{formatMoney(7500)}/day</span>
                  </label>

                  <label className="flex items-start justify-between p-4 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/75 cursor-pointer">
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={addonChildSeat}
                        onChange={(e) => setAddonChildSeat(e.target.checked)}
                        className="mt-1 w-4 h-4 rounded"
                      />
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">Child Car Seat</div>
                        <div className="text-slate-500 dark:text-slate-400">Safe baby or child seat</div>
                      </div>
                    </div>
                    <span className="font-mono font-semibold tabular-nums">+{formatMoney(5000)}/day</span>
                  </label>
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-slate-700/75 flex justify-between">
                  <button
                    type="button"
                    onClick={() => setBookingStep(1)}
                    className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-600 dark:text-slate-300"
                  >
                    ← Back
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookingStep(3)}
                    className="px-5 py-2 rounded-lg font-semibold text-sm accent-bg"
                  >
                    Next: Your Details →
                  </button>
                </div>
              </div>
            )}

            {bookingStep === 3 && (
              <div className={`${cardClass} p-6 space-y-5 text-sm`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                    Step 3: Your Details
                  </h2>
                  <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800/70 p-1 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setIsCorporateBooking(false)}
                      className={`px-3 py-1 rounded-md text-sm transition-all ${
                        !isCorporateBooking ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white font-semibold shadow-xs' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Personal
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsCorporateBooking(true)}
                      className={`px-3 py-1 rounded-md text-sm transition-all ${
                        isCorporateBooking ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white font-semibold shadow-xs' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Company / NGO
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[13px] font-medium mb-1">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="e.g. Jean Paul Nkurunziza"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium mb-1">Phone / WhatsApp *</label>
                    <input
                      type="text"
                      required
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      placeholder="+250 788 123 456"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium mb-1">Email (for your receipt) *</label>
                    <input
                      type="email"
                      required
                      value={clientEmail}
                      onChange={(e) => setClientEmail(e.target.value)}
                      placeholder="name@company.com"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium mb-1">Country</label>
                    <input
                      type="text"
                      value={countryResidence}
                      onChange={(e) => setCountryResidence(e.target.value)}
                      placeholder="e.g. Rwanda"
                      className={inputClass}
                    />
                  </div>
                </div>

                {isCorporateBooking && (
                  <div className="p-4 rounded-xl bg-blue-50/80 dark:bg-blue-500/10 border border-blue-200/80 dark:border-blue-500/30 space-y-3">
                    <span className="font-semibold text-blue-700 dark:text-blue-400 block">
                      Company Tax Receipt Info:
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[13px] font-medium mb-1">Company Name</label>
                        <input
                          type="text"
                          value={organization}
                          onChange={(e) => setOrganization(e.target.value)}
                          placeholder="Organization name"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium mb-1">TIN Number</label>
                        <input
                          type="text"
                          value={tinNumber}
                          onChange={(e) => setTinNumber(e.target.value)}
                          placeholder="100000000"
                          className={`${inputClass} font-mono`}
                        />
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium mb-1">Order Number</label>
                        <input
                          type="text"
                          value={purchaseOrderRef}
                          onChange={(e) => setPurchaseOrderRef(e.target.value)}
                          placeholder="PO-2026-001"
                          className={`${inputClass} font-mono`}
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[13px] font-medium mb-1">Any Notes for Us?</label>
                  <textarea
                    rows={2}
                    value={specialRequests}
                    onChange={(e) => setSpecialRequests(e.target.value)}
                    placeholder="Pickup instructions, child seat needs, or itinerary notes..."
                    className={inputClass}
                  />
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-slate-700/75 flex justify-between">
                  <button
                    type="button"
                    onClick={() => setBookingStep(2)}
                    className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-600 dark:text-slate-300"
                  >
                    ← Back
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookingStep(4)}
                    className="px-5 py-2 rounded-lg font-semibold text-sm accent-bg"
                  >
                    Next: ID Check →
                  </button>
                </div>
              </div>
            )}

            {bookingStep === 4 && (
              <div className={`${cardClass} p-6 space-y-5 text-sm`}>
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                    Step 4: License & ID
                  </h2>
                  <p className="text-slate-500 dark:text-slate-400 mt-1">
                    {isSelfDriveBooking
                      ? 'Required for Self-Drive insurance & trust verification in Rwanda. Bring the original cards at pickup.'
                      : 'Optional for chauffeur-driven trips — helps your driver confirm it is you at pickup.'}
                  </p>
                </div>

                {isSelfDriveBooking && (
                  <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                    <span>
                      You selected <strong>Drive Yourself (Self-Drive)</strong>. We enforce an unexpired driving license and matching National ID or Passport before confirming your car.
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[13px] font-medium mb-1">
                      Driving License Number {isSelfDriveBooking ? '*' : '(optional)'}
                    </label>
                    <input
                      type="text"
                      required={isSelfDriveBooking}
                      value={drivingLicenseNumber}
                      onChange={(e) => {
                        setDrivingLicenseNumber(e.target.value);
                        setStep4Error(null);
                      }}
                      placeholder="DL-RWA-2022-881"
                      className={`${inputClass} font-mono`}
                    />
                    {isSelfDriveBooking && selfDriveValidation.errors.licenseNumber && step4Error && (
                      <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                        {selfDriveValidation.errors.licenseNumber}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[13px] font-medium mb-1">
                      License Expiry Date {isSelfDriveBooking ? '*' : '(optional)'}
                    </label>
                    <input
                      type="date"
                      required={isSelfDriveBooking}
                      min={startDate || undefined}
                      value={drivingLicenseExpiry}
                      onChange={(e) => {
                        setDrivingLicenseExpiry(e.target.value);
                        setStep4Error(null);
                      }}
                      className={`${inputClass} font-mono`}
                    />
                    {isSelfDriveBooking && selfDriveValidation.errors.licenseExpiry && (step4Error || drivingLicenseExpiry) && (
                      <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                        {selfDriveValidation.errors.licenseExpiry}
                      </p>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[13px] font-medium mb-1">
                      Passport or National ID {isSelfDriveBooking ? '*' : '(optional)'}
                    </label>
                    <input
                      type="text"
                      required={isSelfDriveBooking}
                      value={passportNumber}
                      onChange={(e) => {
                        setPassportNumber(e.target.value);
                        setStep4Error(null);
                      }}
                      placeholder="1198980012345678 or PC123456"
                      className={`${inputClass} font-mono`}
                    />
                    {isSelfDriveBooking && selfDriveValidation.errors.idNumber && step4Error && (
                      <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                        {selfDriveValidation.errors.idNumber}
                      </p>
                    )}
                  </div>
                </div>

                {/* Optional Driving License Photo Upload for faster counter clearance */}
                <div className={`${subBoxClass} p-4 space-y-2.5`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white block">
                        Driving License Photo (optional, speeds up key pickup)
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Upload a clear front photo of your license so staff can pre-verify before you arrive.
                      </span>
                    </div>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1a2438] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{licensePhotoUrl ? 'Replace Photo' : 'Upload License'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleLicensePhotoSelected(e)}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  {licensePhotoError && (
                    <div className="text-xs text-rose-600 dark:text-rose-400">{licensePhotoError}</div>
                  )}

                  {licensePhotoUrl && (
                    <div className="flex items-center gap-3 pt-1">
                      <img
                        src={licensePhotoUrl}
                        alt="Uploaded driving license preview"
                        className="w-28 h-18 object-cover rounded-lg border border-slate-200 dark:border-slate-700"
                      />
                      <button
                        type="button"
                        onClick={() => setLicensePhotoUrl('')}
                        className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove photo</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className={`${subBoxClass} p-4 flex items-center justify-between gap-3`}>
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white block">Verification Status</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {isSelfDriveBooking
                        ? 'Staff will match original license & ID at car handover'
                        : 'Chauffeur included — ID checked privately at pickup'}
                    </span>
                  </div>
                  {!isSelfDriveBooking ? (
                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1.5 shrink-0">
                      <CheckCircle className="w-4 h-4" />
                      <span>Chauffeur Mode</span>
                    </span>
                  ) : selfDriveValidation.valid ? (
                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1.5 shrink-0">
                      <CheckCircle className="w-4 h-4" />
                      <span>Details Ready</span>
                    </span>
                  ) : selfDriveValidation.status === 'expired' || selfDriveValidation.status === 'expires_mid_trip' ? (
                    <span className="text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1.5 shrink-0">
                      <ShieldAlert className="w-4 h-4" />
                      <span>Expired License</span>
                    </span>
                  ) : (
                    <span className="text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1.5 shrink-0">
                      <AlertCircle className="w-4 h-4" />
                      <span>Required for Self-Drive</span>
                    </span>
                  )}
                </div>

                {step4Error && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200/80 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>{step4Error}</span>
                  </div>
                )}

                <div className="pt-4 border-t border-slate-100 dark:border-slate-700/75 flex justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      setStep4Error(null);
                      setBookingStep(3);
                    }}
                    className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-600 dark:text-slate-300"
                  >
                    ← Back
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!selfDriveValidation.valid) {
                        setStep4Error(
                          selfDriveValidation.summaryMessage ||
                            'Please fill in your valid driving license number, unexpired expiry date, and National ID/Passport.'
                        );
                        return;
                      }
                      setStep4Error(null);
                      setBookingStep(5);
                    }}
                    className="px-5 py-2 rounded-lg font-semibold text-sm accent-bg"
                  >
                    Next: Review & Pay →
                  </button>
                </div>
              </div>
            )}

            {bookingStep === 5 && (
              <div className={`${cardClass} p-6 space-y-5 text-sm`}>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  Step 5: Check Price & Pay
                </h2>

                <div className={`${subBoxClass} p-4 space-y-2 font-mono tabular-nums`}>
                  <div className="flex justify-between text-slate-500 dark:text-slate-400">
                    <span>
                      Car rent ({days} days × {formatMoney(selectedVehicle.daily_rate_rwf)}):
                    </span>
                    <span className="text-slate-900 dark:text-white">{formatMoney(baseRentalRwf)}</span>
                  </div>

                  {isSafariPeak && (
                    <div className="flex justify-between accent-text">
                      <span>+ Busy Season (+15%):</span>
                      <span>+{formatMoney(safariSurgeRwf)}</span>
                    </div>
                  )}

                  {isUpcountry && (
                    <div className="flex justify-between accent-text">
                      <span>+ Outside Kigali Trip Fee:</span>
                      <span>+{formatMoney(upcountrySurgeRwf)}</span>
                    </div>
                  )}

                  {totalAddonsRwf > 0 && (
                    <div className="flex justify-between text-slate-500 dark:text-slate-400">
                      <span>+ Extras:</span>
                      <span>+{formatMoney(totalAddonsRwf)}</span>
                    </div>
                  )}

                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                    <span>+ Tax (18% VAT):</span>
                    <span>+{formatMoney(vatRwf)}</span>
                  </div>

                  <div className="flex justify-between text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200/70 dark:border-slate-700">
                    <span>Refundable Deposit (returned after trip):</span>
                    <span>{formatMoney(securityDepositRwf)}</span>
                  </div>

                  <div className="flex justify-between text-base font-semibold text-slate-900 dark:text-white pt-2 border-t border-slate-200/80 dark:border-slate-700">
                    <span>Total Price:</span>
                    <span className="accent-text">{formatMoney(grandTotalRwf)}</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label
                    className={`p-4 rounded-xl border cursor-pointer transition-colors ${
                      paymentOption === 'deposit'
                        ? 'accent-tint accent-border'
                        : 'bg-slate-50/80 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-700/75'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentOption"
                      checked={paymentOption === 'deposit'}
                      onChange={() => setPaymentOption('deposit')}
                      className="sr-only"
                    />
                    <div className="font-semibold text-slate-900 dark:text-white">Pay {depositPercent}% Now</div>
                    <div className="font-mono text-base font-semibold mt-1 accent-text tabular-nums">
                      {formatMoney(depositToPayNowRwf)}
                    </div>
                    <div className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Pay the rest at pickup
                    </div>
                  </label>

                  <label
                    className={`p-4 rounded-xl border cursor-pointer transition-colors ${
                      paymentOption === 'full'
                        ? 'accent-tint accent-border'
                        : 'bg-slate-50/80 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-700/75'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentOption"
                      checked={paymentOption === 'full'}
                      onChange={() => setPaymentOption('full')}
                      className="sr-only"
                    />
                    <div className="font-semibold text-slate-900 dark:text-white">Pay Full Amount Now</div>
                    <div className="font-mono text-base text-emerald-600 dark:text-emerald-400 font-semibold mt-1 tabular-nums">
                      {formatMoney(grandTotalRwf)}
                    </div>
                    <div className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
                      All paid, nothing owed later
                    </div>
                  </label>
                </div>

                <div>
                  <label className="block text-[13px] font-medium mb-1">How Will You Pay?</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as any)}
                    className={inputClass}
                  >
                    <option value="MTN Mobile Money">MTN Mobile Money (*182#)</option>
                    <option value="Airtel Money">Airtel Money</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Credit Card">Visa / Mastercard</option>
                  </select>
                </div>

                {paymentMethod === 'MTN Mobile Money' && (
                  <div>
                    <label className="block text-[13px] font-medium mb-1">Your MTN MoMo Phone Number</label>
                    <input
                      type="text"
                      value={momoNumber}
                      onChange={(e) => setMomoNumber(e.target.value)}
                      placeholder="+250 788 123 456"
                      className={`${inputClass} font-mono font-semibold`}
                    />
                  </div>
                )}

                <label className="flex items-start gap-2.5 pt-1 text-sm text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={termsAgreed}
                    onChange={(e) => setTermsAgreed(e.target.checked)}
                    className="mt-1 w-4 h-4 rounded"
                  />
                  <span>
                    I agree to the rental rules (return full fuel tank, free cancel 3+ days before) of{' '}
                    {companyDisplayName}.
                  </span>
                </label>

                {submissionError && (
                  <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200/80 dark:border-rose-500/30 text-sm text-rose-700 dark:text-rose-400 space-y-2.5">
                    <div>{submissionError}</div>
                    {alternativeVehicles.length > 0 && (
                      <div className="pt-2 border-t border-rose-200/70 dark:border-rose-500/20">
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                          Available alternative vehicles for {formatHumanDateRange(startDate, endDate)}:
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {alternativeVehicles.map((alt) => (
                            <button
                              key={alt.id}
                              type="button"
                              onClick={() => {
                                setSelectedVehicle(alt);
                                setSubmissionError(null);
                                setAlternativeVehicles([]);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#151e30] border border-emerald-300 dark:border-emerald-500/40 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 cursor-pointer"
                            >
                              Switch to {alt.model_name} ({formatMoney(alt.daily_rate_rwf)}/day)
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-4 border-t border-slate-100 dark:border-slate-700/75 flex justify-between">
                  <button
                    type="button"
                    onClick={() => setBookingStep(4)}
                    className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-600 dark:text-slate-300"
                  >
                    ← Back
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmReservation}
                    disabled={!termsAgreed || isSubmittingBooking}
                    className={`py-2.5 px-5 rounded-lg font-semibold text-sm ${
                      termsAgreed && !isSubmittingBooking
                        ? 'accent-bg hover:opacity-95'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    {isSubmittingBooking
                      ? 'Saving Your Car...'
                      : `Confirm Reservation (${formatMoney(depositToPayNowRwf)} due)`}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* VIEW 7: CONFIRMATION */}
        {currentView === 'confirmation' && confirmedBooking && (
          <div className="max-w-2xl mx-auto px-4 py-10 space-y-5">
            <div className="p-6 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 text-center space-y-2.5">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto" />
              <h1 className="kf-page-title text-3xl sm:text-[40px] text-[#111B21] dark:text-white">
                {confirmedBooking.status === 'Pending Dispatch' ? (
                  <>Booking Request <span className="text-[#059669] dark:text-emerald-400">Saved!</span></>
                ) : (
                  <>Your Car Is <span className="text-[#059669] dark:text-emerald-400">Booked!</span></>
                )}
              </h1>
              <div className="font-mono text-sm font-semibold accent-text">
                Booking code: #{confirmedBooking.id || bookingReferenceId}
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
                We sent a text and email to <strong className="font-mono">{confirmedBooking.client_phone}</strong>. Your
                payment status is <strong className="font-semibold">{confirmedBooking.payment_status}</strong> — settle via {confirmedBooking.payment_method} or at pickup verification.
              </p>
            </div>

            <div className={`${cardClass} p-5 space-y-3 text-sm`}>
              <h3 className="font-semibold text-slate-900 dark:text-white text-base">What Happens Next</h3>
              <div className="space-y-2.5">
                <div className="flex items-start gap-3">
                  <span className="font-mono font-semibold accent-text">1.</span>
                  <div>
                    <strong className="font-semibold">Car Prep:</strong> Car {selectedVehicle.plate_number} is cleaned
                    and checked.
                  </div>
                </div>
                {isSelfDriveBooking && (
                  <div className="flex items-start gap-3">
                    <span className="font-mono font-semibold accent-text">2.</span>
                    <div>
                      <strong className="font-semibold">License &amp; ID Check:</strong> Bring original Driving License{' '}
                      <span className="font-mono">{confirmedBooking.driver_license_number || drivingLicenseNumber}</span>{' '}
                      and National ID / Passport{' '}
                      <span className="font-mono">{confirmedBooking.customer_id_number || passportNumber}</span> at pickup.
                    </div>
                  </div>
                )}
                {!isSelfDriveBooking && (
                  <div className="flex items-start gap-3">
                    <span className="font-mono font-semibold accent-text">2.</span>
                    <div>
                      <strong className="font-semibold">Driver Message:</strong> We text you your driver&apos;s phone
                      number 4 hours before pickup.
                    </div>
                  </div>
                )}
                <div className="flex items-start gap-3">
                  <span className="font-mono font-semibold accent-text">3.</span>
                  <div>
                    <strong className="font-semibold">Meet &amp; Drive:</strong> Meet at Kigali Airport Gate 1 or your
                    chosen pickup spot.
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => setSharePassBooking(confirmedBooking)}
                className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Ticket className="w-4 h-4" />
                <span>Share Trip Pass</span>
              </button>
              <button
                type="button"
                onClick={() => setCurrentView('voucher')}
                className="w-full py-2.5 rounded-lg bg-white dark:bg-[#1a2438] text-slate-800 dark:text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Printer className="w-4 h-4" />
                <span>Print Booking Pass</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTrackRefInput(confirmedBooking.id || bookingReferenceId);
                  setTrackPhoneInput(confirmedBooking.client_phone);
                  setTrackedBooking(confirmedBooking);
                  setCurrentView('track');
                }}
                className="w-full py-2.5 rounded-lg font-semibold text-sm accent-bg"
              >
                Check Status →
              </button>
            </div>
          </div>
        )}

        {/* VIEW 8: PRINTABLE PASS */}
        {currentView === 'voucher' && (
          <div className="max-w-3xl mx-auto px-4 py-8 space-y-5">
            <div className="flex items-center justify-between print:hidden">
              <button
                type="button"
                onClick={() => setCurrentView('home')}
                className="text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center gap-1"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back Home</span>
              </button>
              <div className="flex items-center gap-2">
                {confirmedBooking && (
                  <button
                    type="button"
                    onClick={() => setSharePassBooking(confirmedBooking)}
                    className="px-4 py-2 rounded-lg font-semibold text-sm flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer transition-colors"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>Share Pass</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 rounded-lg font-semibold text-sm flex items-center gap-2 accent-bg"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print / Save PDF</span>
                </button>
              </div>
            </div>

            <div className="p-6 sm:p-8 rounded-xl bg-white text-slate-900 border border-slate-200 kf-card space-y-5">
              <div className="flex items-start justify-between border-b border-slate-200 pb-4">
                <div>
                  <h1 className="kf-page-title text-3xl sm:text-[36px] text-[#111B21]">{companyDisplayName}</h1>
                  <div className="text-sm text-slate-500 mt-0.5">Licensed Car Rental · Safety Checked</div>
                  <div className="text-sm text-slate-500">Kigali Airport & Remera Office, Rwanda</div>
                </div>

                <div className="text-right">
                  <span className="inline-block text-[13px] font-semibold px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Confirmed
                  </span>
                  <div className="text-sm font-mono font-semibold text-slate-900 mt-1">
                    Pass #{bookingReferenceId || confirmedBooking?.id || 'KGF-2026-90412'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-slate-500 block text-[13px]">Guest Name</span>
                  <strong className="font-semibold text-slate-900">
                    {confirmedBooking?.client_name || clientName}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[13px]">Phone / WhatsApp</span>
                  <strong className="font-semibold text-slate-900 font-mono">
                    {confirmedBooking?.client_phone || clientPhone}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[13px]">Car</span>
                  <strong className="font-semibold text-slate-900">
                    {selectedVehicle.model_name} [<span className="font-mono">{selectedVehicle.plate_number}</span>]
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[13px]">Dates</span>
                  <strong className="font-semibold text-slate-900">
                    {formatHumanDateRange(startDate, endDate, { includeYear: true })} ({days} days)
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[13px]">Route</span>
                  <strong className="font-semibold text-slate-900">
                    {confirmedBooking?.destination || `${pickupLocation} -> ${returnLocation}`}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[13px]">24/7 Help Phone</span>
                  <strong className="font-semibold font-mono">{companyPhone}</strong>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4 text-sm font-mono tabular-nums">
                <div className="flex justify-between font-semibold text-slate-900 text-base">
                  <span>{tr('Total')}:</span>
                  <span>{formatMoney(confirmedBooking?.total_rwf || grandTotalRwf)}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 9: CHECK BOOKING */}
        {currentView === 'track' && (
          <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
            <div className={`${cardClass} p-6 sm:p-8 space-y-5`}>
              <div>
                <h1 className="kf-page-title text-3xl sm:text-[40px] text-[#111B21] dark:text-white flex items-center gap-3">
                  <Search className="w-7 h-7 text-[#059669] dark:text-emerald-400 shrink-0" />
                  <span>
                    Check Your <span className="text-[#059669] dark:text-emerald-400">Booking</span>
                  </span>
                </h1>
                <p className="text-base text-slate-600 dark:text-slate-300 mt-1.5">
                  Enter your booking code (for example bk-2026-089) and phone number.
                </p>
              </div>

              <form onSubmit={handleTrackBookingLookup} className="space-y-4 text-sm">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[13px] font-medium mb-1">Booking Code</label>
                    <input
                      type="text"
                      required
                      placeholder="bk-2026-089"
                      value={trackRefInput}
                      onChange={(e) => setTrackRefInput(e.target.value)}
                      className={`${inputClass} font-mono font-semibold`}
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium mb-1">Phone Number</label>
                    <input
                      type="text"
                      placeholder="+250 788 123 456"
                      value={trackPhoneInput}
                      onChange={(e) => setTrackPhoneInput(e.target.value)}
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                </div>

                {trackError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200/80 dark:border-rose-500/30 text-sm text-rose-700 dark:text-rose-400">
                    {trackError}
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg font-semibold text-sm accent-bg"
                >
                  Find My Booking
                </button>
              </form>

              {trackedBooking && (
                <div className={`${subBoxClass} p-5 space-y-4`}>
                  <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-slate-700 pb-3">
                    <div>
                      <span className="text-sm font-mono font-semibold accent-text">#{trackedBooking.id}</span>
                      <h3 className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                        {trackedBooking.client_name}
                      </h3>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      <span>{trackedBooking.status}</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-sm bg-white dark:bg-[#1a2438] p-4 rounded-xl border border-slate-200/80 dark:border-slate-700/75">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block text-[13px]">Dates:</span>
                      <span className="font-semibold">
                        {formatHumanDateRange(trackedBooking.start_date, trackedBooking.end_date, {
                          includeYear: true,
                        })}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block text-[13px]">Where:</span>
                      <span className="font-semibold truncate block">{trackedBooking.destination}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block text-[13px]">Payment:</span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        {trackedBooking.payment_status}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block text-[13px]">{tr('Total')}:</span>
                      <span className="font-mono font-semibold accent-text tabular-nums">
                        {formatMoney(trackedBooking.total_rwf)}
                      </span>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmedBooking(trackedBooking);
                        setCurrentView('voucher');
                      }}
                      className="px-4 py-2 rounded-lg bg-white dark:bg-[#1a2438] text-slate-800 dark:text-slate-100 font-semibold text-sm border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
                    >
                      <Printer className="w-4 h-4" />
                      <span>Open Booking Pass</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* VIEW 10: GROUP QUOTE */}
        {currentView === 'quote' && (
          <div className="max-w-2xl mx-auto px-4 py-10 space-y-5">
            <div className={`${cardClass} p-6 sm:p-8 space-y-5 text-sm`}>
              <div>
                <h1 className="kf-page-title text-3xl sm:text-[40px] text-[#111B21] dark:text-white flex items-center gap-3">
                  <Building className="w-7 h-7 text-[#059669] dark:text-emerald-400 shrink-0" />
                  <span>
                    Ask for a <span className="text-[#059669] dark:text-emerald-400">Group Price</span>
                  </span>
                </h1>
                <p className="text-base text-slate-600 dark:text-slate-300 mt-1.5">
                  For NGOs, embassies, offices, and large events needing more than one car.
                </p>
              </div>

              <form onSubmit={handleSubmitQuote} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[13px] font-medium mb-1">Group or Company Name *</label>
                    <input
                      type="text"
                      required
                      value={quoteOrganization}
                      onChange={(e) => setQuoteOrganization(e.target.value)}
                      placeholder="e.g. Kigali Conference Delegation"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium mb-1">Your Name *</label>
                    <input
                      type="text"
                      required
                      value={quoteContactName}
                      onChange={(e) => setQuoteContactName(e.target.value)}
                      placeholder="Full name"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium mb-1">Email *</label>
                    <input
                      type="email"
                      required
                      value={quoteEmail}
                      onChange={(e) => setQuoteEmail(e.target.value)}
                      placeholder="contact@organization.org"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium mb-1">Phone / WhatsApp *</label>
                    <input
                      type="text"
                      required
                      value={quotePhone}
                      onChange={(e) => setQuotePhone(e.target.value)}
                      placeholder="+250 788 123 456"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                </div>

                <div className={`${subBoxClass} p-4 space-y-3`}>
                  <span className="font-semibold text-slate-900 dark:text-white block">Cars Needed:</span>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[13px] text-slate-500 dark:text-slate-400 font-medium mb-1">
                        4x4 Cars
                      </label>
                      <select
                        value={quoteLandCruisers}
                        onChange={(e) => setQuoteLandCruisers(Number(e.target.value))}
                        className={inputClass}
                      >
                        {[0, 1, 2, 3, 5, 8, 10].map((n) => (
                          <option key={n} value={n}>
                            {n} Cars
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[13px] text-slate-500 dark:text-slate-400 font-medium mb-1">
                        Coaster Buses
                      </label>
                      <select
                        value={quoteCoasters}
                        onChange={(e) => setQuoteCoasters(Number(e.target.value))}
                        className={inputClass}
                      >
                        {[0, 1, 2, 3, 4].map((n) => (
                          <option key={n} value={n}>
                            {n} Buses
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[13px] text-slate-500 dark:text-slate-400 font-medium mb-1">
                        Days
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={quoteDays}
                        onChange={(e) => setQuoteDays(Number(e.target.value))}
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[13px] font-medium mb-1">Trip Notes</label>
                  <textarea
                    rows={3}
                    value={quoteNotes}
                    onChange={(e) => setQuoteNotes(e.target.value)}
                    className={inputClass}
                  />
                </div>

                {quoteSuccessMsg && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400">
                    {quoteSuccessMsg}
                  </div>
                )}

                <div className="pt-2 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setCurrentView('home')}
                    className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="py-2 px-5 rounded-lg font-semibold text-sm accent-bg"
                  >
                    Send Request
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* VIEW 11: HELP & CONTACT */}
        {currentView === 'contact' && (
          <div className="pb-14 space-y-10">
            <section className="bg-gradient-to-b from-[#FFFFFF] via-[#F0F2F5] to-[#EFEAE2]/40 dark:from-[#151e30] dark:via-[#111927] dark:to-[#132229] border-b border-[#E9EDEF] dark:border-slate-700/75 py-12 sm:py-16 px-4 text-center">
              <div className="max-w-3xl mx-auto space-y-3">
                <p className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#059669] dark:text-emerald-400">
                  24/7 Rwanda Fleet Support
                </p>
                <h1 className="kf-page-title text-4xl sm:text-5xl lg:text-[52px] text-[#111B21] dark:text-white leading-[1.04]">
                  We are here to <span className="text-[#059669] dark:text-emerald-400">help your trip</span>
                </h1>
                <p className="text-lg text-slate-600 dark:text-slate-300">
                  Reach our Kigali Airport or Remera desk anytime by phone, WhatsApp, or support form.
                </p>
              </div>
            </section>

            <div className="max-w-5xl mx-auto px-4 grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <div className={`${cardClass} p-6 space-y-5 text-sm`}>
                  <h3 className="text-lg font-extrabold text-[#111B21] dark:text-white">Call or Message Us</h3>
                  <div className="space-y-4">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                        <Phone className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 block text-[13px]">Phone:</span>
                        <strong className="font-mono font-bold text-[#111B21] dark:text-white">{companyPhone}</strong>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <MessageSquare className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 block text-[13px]">WhatsApp:</span>
                        <button
                          type="button"
                          onClick={() => setIsWhatsAppModalOpen(true)}
                          className="text-emerald-600 dark:text-emerald-400 font-mono font-bold hover:underline cursor-pointer"
                        >
                          {whatsappDisplay}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-xl bg-orange-50 dark:bg-orange-500/15 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                        <MapPin className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 block text-[13px]">Office:</span>
                        <span className="font-semibold">Kigali Airport Gate 1 & Remera</span>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-xl bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                        <Clock className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 block text-[13px]">Hours:</span>
                        <span className="font-semibold">Open 24 hours, every day</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className={`md:col-span-2 ${cardClass} p-6 sm:p-8 space-y-5 text-sm`}>
                <div>
                  <h2 className="kf-page-title text-2xl sm:text-[34px] text-[#111B21] dark:text-white">
                    Send Us a <span className="text-[#F97316] dark:text-orange-400">Help Message</span>
                  </h2>
                  <p className="text-base text-slate-600 dark:text-slate-300 mt-1">
                    Our team reads every message and replies quickly.
                  </p>
                </div>

                {ticketSubmittedId ? (
                  <div className="p-6 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 text-center space-y-3">
                    <CheckCircle2 className="w-9 h-9 text-emerald-600 dark:text-emerald-400 mx-auto" />
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                      Message #{ticketSubmittedId} Sent
                    </h3>
                    <p className="text-slate-500 dark:text-slate-400">
                      We will reply by SMS or email within 30 minutes.
                    </p>
                    <button
                      type="button"
                      onClick={() => setTicketSubmittedId(null)}
                      className="px-4 py-2 rounded-lg bg-white dark:bg-[#151e30] text-slate-800 dark:text-slate-100 font-semibold text-sm border border-slate-200 dark:border-slate-700"
                    >
                      Send Another Message
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitTicket} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[13px] font-medium mb-1">Your Name</label>
                        <input
                          type="text"
                          required
                          value={ticketName}
                          onChange={(e) => setTicketName(e.target.value)}
                          placeholder="David Henderson"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium mb-1">Phone / WhatsApp</label>
                        <input
                          type="text"
                          required
                          value={ticketPhone}
                          onChange={(e) => setTicketPhone(e.target.value)}
                          placeholder="+250 788 000 000"
                          className={`${inputClass} font-mono`}
                        />
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium mb-1">Email</label>
                        <input
                          type="email"
                          required
                          value={ticketEmail}
                          onChange={(e) => setTicketEmail(e.target.value)}
                          placeholder="name@example.com"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium mb-1">Booking Code (optional)</label>
                        <input
                          type="text"
                          value={ticketBookingRef}
                          onChange={(e) => setTicketBookingRef(e.target.value)}
                          placeholder="bk-2026-089"
                          className={`${inputClass} font-mono`}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[13px] font-medium mb-1">Topic</label>
                        <select
                          value={ticketCategory}
                          onChange={(e) => setTicketCategory(e.target.value)}
                          className={inputClass}
                        >
                          <option value="New booking question">New booking question</option>
                          <option value="Question about a booking I already have">About my booking</option>
                          <option value="Flight time changed">Flight time changed</option>
                          <option value="Payment or tax receipt">Payment or tax receipt</option>
                          <option value="Cancel or refund request">Cancel or refund</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium mb-1">How Urgent?</label>
                        <select
                          value={ticketPriority}
                          onChange={(e) => setTicketPriority(e.target.value as any)}
                          className={inputClass}
                        >
                          <option value="Normal">Normal</option>
                          <option value="Urgent">Urgent (Flight soon)</option>
                          <option value="Emergency">Emergency on the road</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[13px] font-medium mb-1">How Can We Help?</label>
                      <textarea
                        rows={4}
                        required
                        value={ticketMessage}
                        onChange={(e) => setTicketMessage(e.target.value)}
                        placeholder="Write your question here..."
                        className={inputClass}
                      />
                    </div>

                    <div className="pt-1 flex justify-end">
                      <button
                        type="submit"
                        className="py-2 px-5 rounded-lg font-semibold text-sm accent-bg"
                      >
                        Send Help Message
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        )}

        {/* VIEW 12: RENTAL RULES */}
        {currentView === 'terms' && (
          <div className="max-w-4xl mx-auto px-4 py-10 space-y-5 text-sm leading-relaxed">
            <button
              type="button"
              onClick={() => setCurrentView('home')}
              className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-semibold flex items-center gap-1"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back Home</span>
            </button>

            <div className={`${cardClass} p-6 sm:p-8 space-y-5`}>
              <h1 className="kf-page-title text-3xl sm:text-[40px] text-[#111B21] dark:text-white">
                Simple <span className="text-[#059669] dark:text-emerald-400">Rental Rules</span>
              </h1>

              <div className="space-y-4 text-slate-600 dark:text-slate-300">
                <div>
                  <h3 className="text-slate-900 dark:text-white font-semibold text-base">01. Driver License</h3>
                  <p>
                    Drivers must be 21 or older with a valid license held for at least 1 year. Visitors may use an
                    English or French license for 90 days.
                  </p>
                </div>
                <div>
                  <h3 className="text-slate-900 dark:text-white font-semibold text-base">02. Fuel</h3>
                  <p>We give you the car with a full tank. Please return it with a full tank.</p>
                </div>
                <div>
                  <h3 className="text-slate-900 dark:text-white font-semibold text-base">03. Distance</h3>
                  <p>
                    Drive as many kilometers as you want inside Rwanda. Leaving Rwanda requires written permission
                    first.
                  </p>
                </div>
                <div>
                  <h3 className="text-slate-900 dark:text-white font-semibold text-base">04. Deposit</h3>
                  <p>
                    {t({
                      EN: `A ${depositPercent}% booking deposit (from ${formatMoney(securityDepositRwf)}) secures your reservation and refundable security holds are returned within 24 hours after inspection.`,
                      RW: `Ingwate ya ${depositPercent}% (${formatMoney(securityDepositRwf)}) yemeza imodoka yawe kandi ingwate y'umutekano isubizwa mu masaha 24 nyuma yo kugenzura.`,
                      FR: `Un acompte de ${depositPercent}% (à partir de ${formatMoney(securityDepositRwf)}) confirme votre réservation et la caution est remboursée sous 24 heures après contrôle.`,
                    })}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 13: CANCEL & REFUNDS */}
        {currentView === 'cancellation' && (
          <div className="max-w-4xl mx-auto px-4 py-10 space-y-5 text-sm leading-relaxed">
            <button
              type="button"
              onClick={() => setCurrentView('home')}
              className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-semibold flex items-center gap-1"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back Home</span>
            </button>

            <div className={`${cardClass} p-6 sm:p-8 space-y-5`}>
              <h1 className="kf-page-title text-3xl sm:text-[40px] text-[#111B21] dark:text-white">
                Cancel &amp; <span className="text-[#F97316] dark:text-orange-400">Refund Rules</span>
              </h1>

              <div className={`${subBoxClass} p-4 space-y-2.5 font-mono`}>
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                  <span>7+ days before pickup:</span>
                  <span>100% refund</span>
                </div>
                <div className="flex justify-between text-amber-700 dark:text-amber-400">
                  <span>3 to 7 days before pickup:</span>
                  <span>50% refund</span>
                </div>
                <div className="flex justify-between text-rose-600 dark:text-rose-400">
                  <span>Under 3 days before pickup:</span>
                  <span>No deposit refund</span>
                </div>
              </div>

              <form
                onSubmit={handleSubmitCancellation}
                className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-700/75"
              >
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">Ask to Cancel a Booking</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[13px] font-medium mb-1">Booking Code</label>
                    <input
                      type="text"
                      required
                      value={cancelBookingRef}
                      onChange={(e) => setCancelBookingRef(e.target.value)}
                      placeholder="bk-2026-089"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium mb-1">MoMo Phone for Refund</label>
                    <input
                      type="text"
                      required
                      value={cancelPhone}
                      onChange={(e) => setCancelPhone(e.target.value)}
                      placeholder="+250 788 123 456"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[13px] font-medium mb-1">Why are you canceling?</label>
                  <textarea
                    rows={2}
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    className={inputClass}
                  />
                </div>
                {cancelSuccessMsg && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400">
                    {cancelSuccessMsg}
                  </div>
                )}
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold text-sm transition-colors"
                  >
                    Send Cancel Request
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* VIEW 14: FAQ */}
        {currentView === 'faq' && (
          <div className="max-w-4xl mx-auto px-4 py-10 space-y-6">
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setCurrentView('home')}
                className="text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center gap-1"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back Home</span>
              </button>
              <h1 className="kf-page-title text-3xl sm:text-[44px] text-[#111B21] dark:text-white">
                Common <span className="text-[#059669] dark:text-emerald-400">Questions</span>
              </h1>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  placeholder="Type a word (e.g. airport, deposit, park, MoMo)..."
                  value={faqSearch}
                  onChange={(e) => setFaqSearch(e.target.value)}
                  className={`${inputClass} pl-9`}
                />
              </div>
            </div>

            <div className={`${cardClass} divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden`}>
              {[
                {
                  q: 'What papers do I need to drive myself in Rwanda?',
                  a: 'A valid driving license and your passport or national ID. Foreign licenses in English or French work for up to 90 days.',
                },
                {
                  q: 'How do I know nobody else took my car?',
                  a: 'When you book, the car dates lock right away so no one else can book the same car.',
                },
                {
                  q: 'What if my flight to Kigali is late?',
                  a: 'We watch your flight time and hold your driver at no extra waiting fee.',
                },
                {
                  q: 'Can I drive to Akagera, Nyungwe, or Volcanoes Park?',
                  a: 'Yes! Our 4x4 cars and safari vans can travel to every park and district in Rwanda.',
                },
                {
                  q: 'How do I get my deposit back?',
                  a: `After you return the car in good shape, we release any refundable security deposit (${formatMoney(securityDepositRwf)}) via MoMo or card within 24 hours.`,
                },
                {
                  q: 'Can my office book several cars together?',
                  a: 'Yes, use the "Group & Business Quote" page to ask for a price on multiple 4x4s, buses, or sedans.',
                },
              ]
                .filter(
                  (f) =>
                    !faqSearch ||
                    f.q.toLowerCase().includes(faqSearch.toLowerCase()) ||
                    f.a.toLowerCase().includes(faqSearch.toLowerCase())
                )
                .map((faq, idx) => (
                  <div key={idx}>
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(openFaqIndex === idx ? null : idx)}
                      className="w-full p-4 text-left flex items-center justify-between text-sm sm:text-base font-semibold text-slate-900 dark:text-white hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <span>{faq.q}</span>
                      {openFaqIndex === idx ? (
                        <ChevronUp className="w-4 h-4 accent-text shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>
                    {openFaqIndex === idx && (
                      <div className="px-4 pb-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {faq.a}
                      </div>
                    )}
                  </div>
                ))}
            </div>
          </div>
        )}
      </main>

      <footer className="mt-auto border-t border-slate-200/80 dark:border-slate-700/75 bg-white dark:bg-[#1a2438] pt-10 pb-24 lg:pb-10 px-4 sm:px-6 text-sm print:hidden">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <ModokaLinkaLogo variant="icon" size="md" />
              <span className="font-semibold text-slate-900 dark:text-white text-base">
                {companyDisplayName}
              </span>
            </div>
            <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
              Trusted car rental in Rwanda. Clean cars, clear prices, and official tax receipts.
            </p>
          </div>

          <div className="space-y-2">
            <span className="font-semibold text-slate-900 dark:text-white block">Trips</span>
            <ul className="space-y-1.5 text-slate-500 dark:text-slate-400">
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setServiceType('self-drive');
                    setCurrentView('home');
                  }}
                  className="hover:text-slate-900 dark:hover:text-white"
                >
                  Drive Yourself 4x4
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setServiceType('chauffeur');
                    setCurrentView('home');
                  }}
                  className="hover:text-slate-900 dark:hover:text-white"
                >
                  With a Driver
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setServiceType('airport');
                    setCurrentView('home');
                  }}
                  className="hover:text-slate-900 dark:hover:text-white"
                >
                  Kigali Airport Pickup
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setCurrentView('quote')}
                  className="hover:text-slate-900 dark:hover:text-white"
                >
                  Group & Business Quote
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <span className="font-semibold text-slate-900 dark:text-white block">Rules & Help</span>
            <ul className="space-y-1.5 text-slate-500 dark:text-slate-400">
              <li>
                <button
                  type="button"
                  onClick={() => setCurrentView('terms')}
                  className="hover:text-slate-900 dark:hover:text-white"
                >
                  Rental Rules
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setCurrentView('cancellation')}
                  className="hover:text-slate-900 dark:hover:text-white"
                >
                  Cancel & Refunds
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setCurrentView('faq')}
                  className="hover:text-slate-900 dark:hover:text-white"
                >
                  Common Questions
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setCurrentView('contact')}
                  className="hover:text-slate-900 dark:hover:text-white"
                >
                  Contact Help Desk
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <span className="font-semibold text-slate-900 dark:text-white block">24/7 Phone Desk</span>
            <div className="space-y-1.5 text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 accent-text" />
                <span className="font-mono">{companyPhone}</span>
              </div>
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>
                  WhatsApp: <span className="font-mono">{whatsappDisplay}</span>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-slate-400" />
                <span>Kigali Airport & Remera</span>
              </div>
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto pt-6 mt-6 border-t border-slate-100 dark:border-slate-700/75 flex flex-col sm:flex-row items-center justify-between gap-3 text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2 gap-y-1 text-sm">
            <span>© 2026 {companyDisplayName}. All rights reserved.</span>
            <span aria-hidden="true" className="hidden sm:inline text-slate-300 dark:text-slate-600">·</span>
            <span>
              Powered by <strong className="font-semibold text-slate-700 dark:text-slate-200">ModokaLinka</strong>
              {' — '}
              {onOpenPlatformRegister ? (
                <button
                  type="button"
                  onClick={onOpenPlatformRegister}
                  className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Create your own booking site →
                </button>
              ) : (
                <a
                  href="/?tab=register"
                  className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  Create your own booking site →
                </a>
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onReturnToManager()}
            className="text-sm font-semibold accent-text hover:underline shrink-0 cursor-pointer"
          >
            Company Office Login →
          </button>
        </div>
      </footer>

      {/* Fixed Mobile Bottom App Tab Bar */}
      <nav
        aria-label="Mobile storefront navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 print:hidden bg-white/95 dark:bg-[#151e30]/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-700/80 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
          {[
            { id: 'home' as StorefrontViewMode, label: tr('Home'), icon: Compass },
            { id: 'vehicles' as StorefrontViewMode, label: tr('Cars'), icon: Car },
            { id: 'track' as StorefrontViewMode, label: tr('Trips'), icon: Search },
            { id: 'quote' as StorefrontViewMode, label: tr('Quote'), icon: FileText },
            { id: 'contact' as StorefrontViewMode, label: tr('Help'), icon: HelpCircle },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive =
              currentView === tab.id ||
              (tab.id === 'vehicles' && currentView === 'checkout') ||
              (tab.id === 'contact' && (currentView === 'faq' || currentView === 'terms' || currentView === 'cancellation'));

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigateStorefrontView(tab.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 transition-colors cursor-pointer ${
                  isActive
                    ? 'accent-text font-semibold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {isActive && (
                  <span
                    className="absolute top-0 inset-x-3 h-0.5 rounded-full accent-bg"
                    aria-hidden="true"
                  />
                )}
                <Icon className="w-5 h-5 shrink-0" />
                <span className="text-[11px] leading-tight truncate max-w-full">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Floating WhatsApp Chat Button (Opens quick question modal first to avoid empty messages) */}
      <button
        type="button"
        onClick={() => setIsWhatsAppModalOpen(true)}
        aria-label="Chat on WhatsApp"
        title="Ask a quick question on WhatsApp"
        className="fixed bottom-20 right-3 lg:bottom-6 lg:right-6 z-40 print:hidden inline-flex items-center justify-center gap-2 w-11 h-11 lg:w-auto lg:h-auto lg:px-4 lg:py-2.5 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white font-semibold text-sm shadow-lg hover:shadow-xl transition-all cursor-pointer"
      >
        <WhatsAppIcon className="w-5 h-5" />
        <span className="hidden lg:inline">WhatsApp</span>
      </button>

      <WhatsAppInquiryModal
        isOpen={isWhatsAppModalOpen}
        onClose={() => setIsWhatsAppModalOpen(false)}
        mode="booking"
        recipientName={companyDisplayName}
        phoneDigits={whatsappDigits}
        phoneDisplay={whatsappDisplay}
        vehicles={visibleVehicles}
        defaultVehicleLabel={
          selectedVehicle ? `${selectedVehicle.model_name} (${selectedVehicle.plate_number})` : ''
        }
        defaultStartDate={startDate}
        defaultEndDate={endDate}
      />

      <ShareCarPosterModal
        isOpen={!!posterVehicle}
        onClose={() => setPosterVehicle(null)}
        vehicle={posterVehicle}
        company={
          currentCompany
            ? { ...currentCompany, phone: whatsappDisplay }
            : { name: companyDisplayName, phone: whatsappDisplay }
        }
      />

      <TripPassShareModal
        isOpen={!!sharePassBooking}
        onClose={() => setSharePassBooking(null)}
        booking={sharePassBooking}
        vehicle={selectedVehicle}
        company={
          currentCompany
            ? { ...currentCompany, phone: whatsappDisplay }
            : { name: companyDisplayName, phone: whatsappDisplay }
        }
      />
    </div>
  );
};
