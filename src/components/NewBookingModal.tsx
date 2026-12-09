import React, { useState, useEffect, useRef } from 'react';
import { Vehicle, Driver, Booking, MaintenanceRecord, DispatchServiceType } from '../types';
import {
  checkBookingCollision,
  calculateDays,
  formatRwf,
  datesOverlap,
  findAlternativeAvailableVehicles,
} from '../utils/collision';
import { formatHumanDate } from '../utils/dates';
import {
  ShieldAlert,
  ShieldCheck,
  AlertCircle,
  Wrench,
  WifiOff,
  RefreshCw,
  Trash2,
  RotateCcw,
  CloudUpload,
  Upload,
  IdCard,
} from 'lucide-react';
import { ColorTheme } from '../theme';
import { useI18n } from '../utils/i18n';
import { ModalShell } from './ModalShell';
import {
  isSelfDriveBookingMode,
  validateSelfDriveCredentials,
  compressLicenseImageFile,
} from '../utils/selfDriveVerification';
import {
  QueuedBookingEntry,
  FlushQueueSummary,
  loadBookingDraft,
  saveBookingDraft,
  clearBookingDraft,
} from '../services/offlineBookingQueue';

interface NewBookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  vehicles: Vehicle[];
  drivers: Driver[];
  existingBookings: Booking[];
  maintenance?: MaintenanceRecord[];
  onSubmitBooking: (booking: Omit<Booking, 'id' | 'created_at' | 'dispatch_status'>) =>
    | Promise<{ success: boolean; error?: string; booking?: Booking; queuedOffline?: boolean }>
    | { success: boolean; error?: string; booking?: Booking; queuedOffline?: boolean };
  initialVehicleId?: string;
  initialDate?: string;
  currentTheme?: ColorTheme;
  companyId?: string;
  queuedBookings?: QueuedBookingEntry[];
  isSyncingQueue?: boolean;
  onSyncQueue?: () => Promise<FlushQueueSummary | void>;
  onDiscardQueuedBooking?: (queueId: string) => Promise<void> | void;
  onQueuedSuccess?: (booking: Booking) => void;
}

const inputCls =
  'w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white outline-none focus:border-slate-400 dark:focus:border-slate-500 transition-colors';

const getOffsetIsoDate = (daysOffset = 0): string => {
  const dt = new Date();
  dt.setDate(dt.getDate() + daysOffset);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const NewBookingModal: React.FC<NewBookingModalProps> = ({
  isOpen,
  onClose,
  vehicles,
  drivers,
  existingBookings,
  maintenance = [],
  onSubmitBooking,
  initialVehicleId,
  initialDate,
  companyId = 'default',
  queuedBookings = [],
  isSyncingQueue = false,
  onSyncQueue,
  onDiscardQueuedBooking,
  onQueuedSuccess,
}) => {
  const { formatMoney, tr } = useI18n();
  const activeVehicles = vehicles.filter((v) => v.status !== 'Archived' && !v.is_archived);
  const defaultStartDate = initialDate || getOffsetIsoDate(0);
  const defaultEndDate = initialDate || getOffsetIsoDate(3);

  const [vehicleId, setVehicleId] = useState(initialVehicleId || activeVehicles[0]?.id || '');
  const [driverId, setDriverId] = useState('');
  const [startDate, setStartDate] = useState(defaultStartDate);
  const [endDate, setEndDate] = useState(defaultEndDate);
  const [pickupTime, setPickupTime] = useState('09:00');
  const [serviceType, setServiceType] = useState<DispatchServiceType>('Airport Pickup');
  const [rentalMode, setRentalMode] = useState<'Chauffeur Driven' | 'Self-Drive'>('Chauffeur Driven');
  const [driverLicenseNumber, setDriverLicenseNumber] = useState('');
  const [driverLicenseExpiry, setDriverLicenseExpiry] = useState('');
  const [customerIdNumber, setCustomerIdNumber] = useState('');
  const [driverLicensePhotoUrl, setDriverLicensePhotoUrl] = useState('');
  const [licensePhotoError, setLicensePhotoError] = useState<string | null>(null);
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientPhone, setClientPhone] = useState('+250 78');
  const [flightNumber, setFlightNumber] = useState('');
  const [destination, setDestination] = useState('Kigali Airport -> Kigali Hotel');
  const [bookingSource, setBookingSource] = useState<
    'Walk-in' | 'Phone Call' | 'WhatsApp' | 'Corporate RFP' | 'Storefront'
  >('Walk-in');
  const [initialStatus, setInitialStatus] = useState<'Confirmed' | 'Pending Dispatch'>('Confirmed');
  const [paymentStatus, setPaymentStatus] = useState<
    'Deposit Paid (MoMo)' | 'Fully Paid' | 'Pending Payment'
  >('Deposit Paid (MoMo)');
  const [paymentMethod, setPaymentMethod] = useState<'MTN Mobile Money' | 'Airtel Money' | 'Bank Transfer' | 'Credit Card'>('MTN Mobile Money');
  const [notes, setNotes] = useState('');
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [restoredDraftAt, setRestoredDraftAt] = useState<string | null>(null);
  const draftHydratedRef = useRef(false);

  const isUpcountryAuto = /musanze|akagera|volcanoes|rubavu|nyungwe|kivu|gisenyi|karongi/i.test(destination);
  const [isUpcountry, setIsUpcountry] = useState(isUpcountryAuto);
  const [isSafariPeak, setIsSafariPeak] = useState(false);
  const [includeVat, setIncludeVat] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const resetFormToDefaults = () => {
    setVehicleId(initialVehicleId || activeVehicles[0]?.id || '');
    setDriverId('');
    setStartDate(initialDate || getOffsetIsoDate(0));
    setEndDate(initialDate || getOffsetIsoDate(3));
    setPickupTime('09:00');
    setServiceType('Airport Pickup');
    setRentalMode('Chauffeur Driven');
    setDriverLicenseNumber('');
    setDriverLicenseExpiry('');
    setCustomerIdNumber('');
    setDriverLicensePhotoUrl('');
    setLicensePhotoError(null);
    setClientName('');
    setClientEmail('');
    setClientPhone('+250 78');
    setFlightNumber('');
    setDestination('Kigali Airport -> Kigali Hotel');
    setBookingSource('Walk-in');
    setInitialStatus('Confirmed');
    setPaymentStatus('Deposit Paid (MoMo)');
    setPaymentMethod('MTN Mobile Money');
    setNotes('');
    setRestoredDraftAt(null);
    setSubmissionError(null);
  };

  useEffect(() => {
    if (!isOpen) {
      draftHydratedRef.current = false;
      return;
    }
    let cancelled = false;
    void (async () => {
      const saved = await loadBookingDraft(companyId);
      if (cancelled) return;
      const hasMeaningfulDraft =
        saved &&
        (saved.clientName.trim().length > 0 ||
          saved.clientEmail.trim().length > 0 ||
          saved.flightNumber.trim().length > 0 ||
          saved.notes.trim().length > 0 ||
          Boolean(saved.driverLicenseNumber?.trim()) ||
          Boolean(saved.customerIdNumber?.trim()) ||
          (saved.clientPhone.trim() !== '+250 78' && saved.clientPhone.trim().length > 0));

      if (saved && hasMeaningfulDraft) {
        if (!initialVehicleId && saved.vehicleId) setVehicleId(saved.vehicleId);
        if (saved.driverId) setDriverId(saved.driverId);
        if (!initialDate && saved.startDate) setStartDate(saved.startDate);
        if (!initialDate && saved.endDate) setEndDate(saved.endDate);
        if (saved.pickupTime) setPickupTime(saved.pickupTime);
        if (saved.serviceType) setServiceType(saved.serviceType);
        if (saved.rentalMode) {
          setRentalMode(saved.rentalMode);
        } else if (saved.serviceType === 'Self-Drive Rental') {
          setRentalMode('Self-Drive');
        }
        if (saved.driverLicenseNumber) setDriverLicenseNumber(saved.driverLicenseNumber);
        if (saved.driverLicenseExpiry) setDriverLicenseExpiry(saved.driverLicenseExpiry);
        if (saved.customerIdNumber) setCustomerIdNumber(saved.customerIdNumber);
        if (saved.driverLicensePhotoUrl) setDriverLicensePhotoUrl(saved.driverLicensePhotoUrl);
        setClientName(saved.clientName);
        setClientEmail(saved.clientEmail);
        setClientPhone(saved.clientPhone);
        setFlightNumber(saved.flightNumber);
        if (saved.destination) setDestination(saved.destination);
        setBookingSource(saved.bookingSource);
        setInitialStatus(saved.initialStatus);
        setPaymentStatus(saved.paymentStatus);
        setPaymentMethod(saved.paymentMethod);
        setNotes(saved.notes);
        setIsUpcountry(saved.isUpcountry);
        setIsSafariPeak(saved.isSafariPeak);
        setIncludeVat(saved.includeVat);
        setRestoredDraftAt(saved.savedAt);
      }
      draftHydratedRef.current = true;
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, companyId, initialVehicleId, initialDate]);

  useEffect(() => {
    if (!isOpen || !draftHydratedRef.current) return;
    const hasMeaningfulContent =
      clientName.trim().length > 0 ||
      clientEmail.trim().length > 0 ||
      flightNumber.trim().length > 0 ||
      notes.trim().length > 0 ||
      driverLicenseNumber.trim().length > 0 ||
      customerIdNumber.trim().length > 0 ||
      (clientPhone.trim() !== '+250 78' && clientPhone.trim().length > 0);

    const timer = window.setTimeout(() => {
      if (!hasMeaningfulContent) return;
      void saveBookingDraft(companyId, {
        vehicleId,
        driverId,
        startDate,
        endDate,
        pickupTime,
        serviceType,
        rentalMode,
        driverLicenseNumber,
        driverLicenseExpiry,
        customerIdNumber,
        driverLicensePhotoUrl,
        clientName,
        clientEmail,
        clientPhone,
        flightNumber,
        destination,
        bookingSource,
        initialStatus,
        paymentStatus,
        paymentMethod,
        notes,
        isUpcountry,
        isSafariPeak,
        includeVat,
        savedAt: new Date().toISOString(),
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [
    isOpen,
    companyId,
    vehicleId,
    driverId,
    startDate,
    endDate,
    pickupTime,
    serviceType,
    rentalMode,
    driverLicenseNumber,
    driverLicenseExpiry,
    customerIdNumber,
    driverLicensePhotoUrl,
    clientName,
    clientEmail,
    clientPhone,
    flightNumber,
    destination,
    bookingSource,
    initialStatus,
    paymentStatus,
    paymentMethod,
    notes,
    isUpcountry,
    isSafariPeak,
    includeVat,
  ]);

  useEffect(() => {
    setIsUpcountry(/musanze|akagera|volcanoes|rubavu|nyungwe|kivu|gisenyi|karongi/i.test(destination));
  }, [destination]);

  useEffect(() => {
    if (startDate) {
      const month = parseInt(startDate.split('-')[1], 10);
      if ([6, 7, 8, 9, 12].includes(month)) {
        setIsSafariPeak(true);
      }
    }
  }, [startDate]);

  useEffect(() => {
    if (initialVehicleId) {
      setVehicleId(initialVehicleId);
    } else if (!vehicleId && activeVehicles[0]?.id) {
      setVehicleId(activeVehicles[0].id);
    }
    if (initialDate) {
      setStartDate(initialDate);
      setEndDate(initialDate);
    }
  }, [initialVehicleId, initialDate, vehicleId, activeVehicles]);

  const selectedVehicle = activeVehicles.find((v) => v.id === vehicleId) || vehicles.find((v) => v.id === vehicleId);
  const days = calculateDays(startDate, endDate);
  const dailyRate = selectedVehicle?.daily_rate_rwf || 0;
  const baseRental = days * dailyRate;

  const safariSurge = isSafariPeak ? Math.round(baseRental * 0.15) : 0;
  const upcountrySurge = isUpcountry ? days * 25000 : 0;
  const subtotalRwf = baseRental + safariSurge + upcountrySurge;
  const vatRwf = includeVat ? Math.round(subtotalRwf * 0.18) : 0;
  const totalRwf = subtotalRwf + vatRwf;

  const collisionResult = checkBookingCollision(
    vehicleId,
    startDate,
    endDate,
    existingBookings,
    undefined,
    maintenance,
    {
      pickupTime,
      serviceType,
      destination,
      turnaroundBufferHours: 1,
    }
  );

  const alternativeVehicles = collisionResult.hasCollision
    ? findAlternativeAvailableVehicles({
        startDate,
        endDate,
        pickupTime,
        serviceType,
        destination,
        turnaroundBufferHours: 1,
        preferredCategory: selectedVehicle?.category,
        excludeVehicleId: vehicleId,
        vehicles: activeVehicles,
        existingBookings,
        maintenanceRecords: maintenance,
      }).slice(0, 3)
    : [];

  const isSelfDrive = isSelfDriveBookingMode({
    rentalMode,
    serviceType,
  });

  const selfDriveValidation = validateSelfDriveCredentials({
    isSelfDrive,
    licenseNumber: driverLicenseNumber,
    licenseExpiry: driverLicenseExpiry,
    idNumber: customerIdNumber,
    startDate,
    endDate,
    licensePhotoUrl: driverLicensePhotoUrl,
  });

  const handleLicensePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLicensePhotoError(null);
    try {
      const compressed = await compressLicenseImageFile(file);
      setDriverLicensePhotoUrl(compressed);
    } catch (err) {
      setLicensePhotoError(
        err instanceof Error ? err.message : 'Could not attach driving license photo.'
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setSubmissionError(null);

    if (collisionResult.hasCollision) {
      setSubmissionError(collisionResult.conflictReason || 'This car is already booked for those dates.');
      return;
    }

    if (!clientName || !clientPhone) {
      setSubmissionError('Please enter the customer name and phone number.');
      return;
    }

    if (!selfDriveValidation.valid) {
      setSubmissionError(
        selfDriveValidation.summaryMessage ||
          'Self-Drive rentals require a valid, unexpired driving license and National ID/Passport.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await onSubmitBooking({
        client_name: clientName.trim(),
        client_email: clientEmail.trim(),
        client_phone: clientPhone.trim(),
        vehicle_id: vehicleId,
        driver_id: isSelfDrive ? 'unassigned' : driverId || 'unassigned',
        start_date: startDate,
        end_date: endDate,
        pickup_time: pickupTime,
        service_type: serviceType,
        rental_mode: isSelfDrive ? 'Self-Drive' : 'Chauffeur Driven',
        driver_license_number: driverLicenseNumber.trim() || undefined,
        driver_license_expiry: driverLicenseExpiry.trim() || undefined,
        customer_id_number: customerIdNumber.trim() || undefined,
        driver_license_photo_url: driverLicensePhotoUrl || undefined,
        driver_license_verified: false,
        total_rwf: totalRwf,
        flight_number: flightNumber || undefined,
        flight_status: flightNumber ? 'Scheduled' : undefined,
        destination,
        status: initialStatus,
        source: bookingSource,
        payment_status: paymentStatus,
        payment_method: paymentMethod,
        notes,
      });

      if (result.success) {
        await clearBookingDraft(companyId);
        resetFormToDefaults();
        if (result.queuedOffline && result.booking && onQueuedSuccess) {
          onQueuedSuccess(result.booking);
        }
        onClose();
      } else {
        setSubmissionError(result.error || 'Could not save booking.');
      }
    } catch (err) {
      setSubmissionError(err instanceof Error ? err.message : 'Could not save booking.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const destinationPresets = [
    'Kigali Airport -> Kigali Hotel',
    'Kigali -> Musanze (Volcanoes Park)',
    'Kigali -> Akagera Park (3 Days)',
    'Kigali Convention Centre',
    'Kigali -> Lake Kivu',
  ];

  const flightPresets = ['WB 402', 'QR 1387', 'ET 807', 'SN 465'];

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      asForm
      onSubmit={handleSubmit}
      maxWidthClass="max-w-2xl"
      title={tr('New Booking')}
      subtitle={tr('Checks automatically so two people never book the same car on the same day.')}
      bodyClassName="px-5 sm:px-6 py-5 space-y-4 text-sm"
      footer={
        <div className="space-y-1.5 text-sm">
          <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              Car, {days} {days === 1 ? 'day' : 'days'} at {formatMoney(dailyRate)}
            </span>
            <span className="font-mono text-slate-800 dark:text-slate-200 tabular-nums">{formatMoney(baseRental)}</span>
          </div>
          {isSafariPeak && (
            <div className="flex justify-between text-xs text-amber-700 dark:text-amber-400">
              <span>{tr('Busy Season')} (+15%)</span>
              <span className="font-mono tabular-nums">+{formatMoney(safariSurge)}</span>
            </div>
          )}
          {isUpcountry && (
            <div className="flex justify-between text-xs text-amber-700 dark:text-amber-400">
              <span>
                {tr('Outside Kigali')} ({days} {days === 1 ? 'day' : 'days'})
              </span>
              <span className="font-mono tabular-nums">+{formatMoney(upcountrySurge)}</span>
            </div>
          )}
          {includeVat && (
            <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>VAT 18%</span>
              <span className="font-mono tabular-nums">+{formatMoney(vatRwf)}</span>
            </div>
          )}
          <div className="flex justify-between text-base font-bold text-slate-900 dark:text-white pt-2 mt-1 border-t border-slate-200/80 dark:border-slate-700/75">
            <span>{tr('Total')}</span>
            <span className="font-mono tabular-nums">{formatMoney(totalRwf)}</span>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-semibold bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50"
            >
              {tr('Cancel')}
            </button>
            <button
              type="submit"
              disabled={collisionResult.hasCollision || isSubmitting}
              className={`px-5 py-2 rounded-xl text-sm font-semibold transition-opacity inline-flex items-center gap-2 ${
                collisionResult.hasCollision || isSubmitting
                  ? 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed'
                  : 'accent-bg hover:opacity-95'
              }`}
            >
              {!isOnline && <WifiOff className="w-4 h-4 shrink-0" />}
              <span>
                {isSubmitting
                  ? isOnline
                    ? tr('Saving booking...')
                    : tr('Saving offline...')
                  : isOnline
                  ? tr('Create booking')
                  : tr('Save Offline (Queue)')}
              </span>
            </button>
          </div>
        </div>
      }
    >
          {/* Offline Mode & Sync Queue Status */}
          {!isOnline && (
            <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-600/40 text-amber-900 dark:text-amber-100 flex items-start gap-2.5 text-xs">
              <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-semibold">Offline-first mode active (IndexedDB)</div>
                <p className="opacity-90">
                  Internet is unavailable. Submitting saves this booking safely into local IndexedDB storage and queues background sync for when connectivity returns.
                </p>
              </div>
            </div>
          )}

          {restoredDraftAt && (
            <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-600/40 text-blue-900 dark:text-blue-100 flex items-center justify-between gap-2 text-xs">
              <span>Restored saved offline draft automatically.</span>
              <button
                type="button"
                onClick={() => {
                  void clearBookingDraft(companyId);
                  resetFormToDefaults();
                }}
                className="inline-flex items-center gap-1 font-semibold hover:underline shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset form</span>
              </button>
            </div>
          )}

          {queuedBookings.length > 0 && (
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
                  <CloudUpload className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>
                    {queuedBookings.length}{' '}
                    {queuedBookings.length === 1 ? 'booking waiting in sync queue' : 'bookings waiting in sync queue'}
                  </span>
                </div>
                {onSyncQueue && (
                  <button
                    type="button"
                    disabled={!isOnline || isSyncingQueue}
                    onClick={() => void onSyncQueue()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-semibold"
                  >
                    <RefreshCw className={`w-3 h-3 ${isSyncingQueue ? 'animate-spin' : ''}`} />
                    <span>{isSyncingQueue ? 'Syncing...' : 'Sync Now'}</span>
                  </button>
                )}
              </div>
              <div className="space-y-1.5 max-h-32 overflow-y-auto">
                {queuedBookings.map((q) => (
                  <div
                    key={q.queueId}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/80"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-semibold text-slate-900 dark:text-white">{q.bookingData.client_name}</span>{' '}
                      <span className="text-slate-500 dark:text-slate-400">
                        ({q.bookingData.start_date} – {q.bookingData.end_date})
                      </span>
                      {q.status === 'conflict' && (
                        <span className="ml-1.5 text-rose-600 dark:text-rose-400 font-semibold">
                          · Conflict: {q.lastError || 'Car booked online while offline'}
                        </span>
                      )}
                      {q.status === 'failed' && q.lastError && (
                        <span className="ml-1.5 text-amber-700 dark:text-amber-300">
                          · Retry pending ({q.lastError})
                        </span>
                      )}
                    </div>
                    {onDiscardQueuedBooking && (
                      <button
                        type="button"
                        onClick={() => void onDiscardQueuedBooking(q.queueId)}
                        className="text-rose-600 dark:text-rose-400 hover:underline inline-flex items-center gap-1 shrink-0"
                        title="Remove from offline queue"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Discard</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Availability Banner */}
          {collisionResult.hasCollision ? (
            <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200 flex items-start gap-2.5">
              <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="font-semibold">Car already booked</div>
                <p className="text-xs">{collisionResult.conflictReason}</p>
                {alternativeVehicles.length > 0 ? (
                  <div className="pt-1 space-y-1">
                    <div className="text-[11px] font-semibold uppercase tracking-wide opacity-80">
                      Available alternatives (click to switch):
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {alternativeVehicles.map((alt) => (
                        <button
                          key={alt.id}
                          type="button"
                          onClick={() => setVehicleId(alt.id)}
                          className="px-2.5 py-1 rounded-md bg-white dark:bg-[#151e30] border border-rose-200 dark:border-rose-500/40 text-xs font-medium text-slate-900 dark:text-white hover:border-emerald-500 cursor-pointer"
                        >
                          {alt.model_name} ({alt.plate_number}) · {formatRwf(alt.daily_rate_rwf)}/d
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs opacity-90">No alternative cars free for these dates — try different dates or time.</p>
                )}
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200 flex items-center gap-2.5 text-xs">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                <strong className="font-semibold">Car is free:</strong> {selectedVehicle?.model_name} is open{' '}
                {formatHumanDate(startDate)} to {formatHumanDate(endDate)} ({pickupTime}).
              </span>
            </div>
          )}

          {submissionError && (
            <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200 flex items-center gap-2 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{submissionError}</span>
            </div>
          )}

          {/* Dates, Time & Service */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                {tr('Pickup Date')}
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                {tr('Return Date')} ({tr(`${days} ${days === 1 ? 'day' : 'days'}`)})
              </label>
              <input
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Pickup Time
              </label>
              <input
                type="time"
                value={pickupTime}
                onChange={(e) => setPickupTime(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Service Type
              </label>
              <select
                value={serviceType}
                onChange={(e) => {
                  const next = e.target.value as DispatchServiceType;
                  setServiceType(next);
                  if (next === 'Self-Drive Rental') {
                    setRentalMode('Self-Drive');
                    setDriverId('');
                  } else {
                    setRentalMode('Chauffeur Driven');
                  }
                }}
                className={inputCls}
              >
                <option value="Airport Pickup">Airport Pickup</option>
                <option value="Chauffeur Transfer">Chauffeur Transfer</option>
                <option value="Self-Drive Rental">Self-Drive Rental</option>
                <option value="Safari Expedition">Safari Expedition</option>
                <option value="Corporate Contract">Corporate Contract</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Rental Mode
              </label>
              <div className="grid grid-cols-2 bg-slate-100 dark:bg-[#151e30] p-1 rounded-xl border border-slate-200 dark:border-slate-700 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setRentalMode('Chauffeur Driven');
                    if (serviceType === 'Self-Drive Rental') {
                      setServiceType('Chauffeur Transfer');
                    }
                  }}
                  className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                    !isSelfDrive
                      ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Chauffeur Driven
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRentalMode('Self-Drive');
                    setServiceType('Self-Drive Rental');
                    setDriverId('');
                  }}
                  className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                    isSelfDrive
                      ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Self-Drive (Customer)
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Choose driver ({drivers.length})
              </label>
              {isSelfDrive ? (
                <div className="px-3 py-2 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-600/40 text-xs text-amber-900 dark:text-amber-200">
                  Self-Drive active — no company driver assigned.
                </div>
              ) : (
                <select
                  value={driverId}
                  onChange={(e) => setDriverId(e.target.value)}
                  className={inputCls}
                >
                  <option value="">Assign later via Dispatch Center</option>
                  {drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.phone}) · {d.language} · {d.status}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {isSelfDrive && (
            <div className="p-4 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-600/40 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-100">
                  <IdCard className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>Self-Drive License &amp; Identity Verification (Required)</span>
                </div>
                {selfDriveValidation.valid ? (
                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    Valid License Details
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                    {selfDriveValidation.status === 'expired' || selfDriveValidation.status === 'expires_mid_trip'
                      ? 'Expired / Invalid Dates'
                      : 'Required Before Booking'}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    Driving License No. *
                  </label>
                  <input
                    type="text"
                    required={isSelfDrive}
                    placeholder="DL-RWA-2022-881"
                    value={driverLicenseNumber}
                    onChange={(e) => setDriverLicenseNumber(e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    License Expiry *
                  </label>
                  <input
                    type="date"
                    required={isSelfDrive}
                    min={startDate || undefined}
                    value={driverLicenseExpiry}
                    onChange={(e) => setDriverLicenseExpiry(e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    National ID / Passport *
                  </label>
                  <input
                    type="text"
                    required={isSelfDrive}
                    placeholder="1198980012345678"
                    value={customerIdNumber}
                    onChange={(e) => setCustomerIdNumber(e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                </div>
              </div>

              {!selfDriveValidation.valid && selfDriveValidation.summaryMessage && (
                <p className="text-xs text-rose-700 dark:text-rose-300 font-medium">
                  {selfDriveValidation.summaryMessage}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-600/50 bg-white dark:bg-[#151e30] text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-amber-50 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{driverLicensePhotoUrl ? 'Replace License Photo' : 'Attach License Photo (optional)'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleLicensePhotoUpload(e)}
                    className="sr-only"
                  />
                </label>

                {driverLicensePhotoUrl && (
                  <div className="flex items-center gap-2">
                    <img
                      src={driverLicensePhotoUrl}
                      alt="License preview"
                      className="w-16 h-10 object-cover rounded border border-amber-300 dark:border-amber-600/50"
                    />
                    <button
                      type="button"
                      onClick={() => setDriverLicensePhotoUrl('')}
                      className="text-xs text-rose-600 dark:text-rose-400 hover:underline font-medium"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>
              {licensePhotoError && (
                <p className="text-xs text-rose-700 dark:text-rose-300">{licensePhotoError}</p>
              )}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Choose car ({activeVehicles.length})
              </label>
              {selectedVehicle?.status === 'Maintenance' && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                  <Wrench className="w-3.5 h-3.5" />
                  <span>In repair</span>
                </span>
              )}
            </div>
            <select
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
              className={inputCls}
            >
              {activeVehicles.length === 0 ? (
                <option value="">No active vehicles available</option>
              ) : (
                activeVehicles.map((v) => {
                  const isGrounded =
                    v.status === 'Maintenance' ||
                    maintenance.some(
                      (m) =>
                        m.vehicle_id === v.id &&
                        m.status !== 'Completed' &&
                        datesOverlap(startDate, endDate, m.start_date, m.expected_completion_date || m.start_date)
                    );
                  return (
                    <option key={v.id} value={v.id}>
                      {v.model_name}, {v.plate_number} — {formatRwf(v.daily_rate_rwf)}/day
                      {isGrounded ? ' [In repair]' : ''}
                    </option>
                  );
                })
              )}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Customer name</label>
              <input
                type="text"
                required
                placeholder="e.g. Jean Paul or Sarah"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Phone or WhatsApp</label>
              <input
                type="text"
                required
                placeholder="+250 788 123 456"
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Customer email</label>
              <input
                type="email"
                placeholder="client@example.com"
                value={clientEmail}
                onChange={(e) => setClientEmail(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Flight (optional)
              </label>
              <input
                type="text"
                placeholder="WB 402 or QR 1387"
                value={flightNumber}
                onChange={(e) => setFlightNumber(e.target.value)}
                className={`${inputCls} font-mono`}
              />
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                {flightPresets.map((fp) => (
                  <button
                    key={fp}
                    type="button"
                    onClick={() => setFlightNumber(fp)}
                    className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs font-mono text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {fp}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Where are they going?</label>
              <input
                type="text"
                required
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                className={inputCls}
              />
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                {destinationPresets.slice(0, 3).map((dp) => (
                  <button
                    key={dp}
                    type="button"
                    onClick={() => setDestination(dp)}
                    className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
                  >
                    {dp}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Booking source</label>
              <select
                value={bookingSource}
                onChange={(e) =>
                  setBookingSource(
                    e.target.value as 'Walk-in' | 'Phone Call' | 'WhatsApp' | 'Corporate RFP' | 'Storefront'
                  )
                }
                className={inputCls}
              >
                <option value="Walk-in">Walk-in</option>
                <option value="Phone Call">Phone Call</option>
                <option value="WhatsApp">WhatsApp</option>
                <option value="Corporate RFP">Corporate RFP</option>
                <option value="Storefront">Storefront</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Initial status</label>
              <select
                value={initialStatus}
                onChange={(e) =>
                  setInitialStatus(e.target.value as 'Confirmed' | 'Pending Dispatch')
                }
                className={inputCls}
              >
                <option value="Confirmed">Confirmed</option>
                <option value="Pending Dispatch">Pending Dispatch</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Payment status</label>
              <select
                value={paymentStatus}
                onChange={(e) =>
                  setPaymentStatus(
                    e.target.value as 'Deposit Paid (MoMo)' | 'Fully Paid' | 'Pending Payment'
                  )
                }
                className={inputCls}
              >
                <option value="Deposit Paid (MoMo)">Deposit paid</option>
                <option value="Fully Paid">Fully paid</option>
                <option value="Pending Payment">Pending payment</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Payment method</label>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(
                    e.target.value as 'MTN Mobile Money' | 'Airtel Money' | 'Bank Transfer' | 'Credit Card'
                  )
                }
                className={inputCls}
              >
                <option value="MTN Mobile Money">MTN Mobile Money</option>
                <option value="Airtel Money">Airtel Money</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Credit Card">Bank Card</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Notes (optional)</label>
              <input
                type="text"
                placeholder="e.g. Baby seat or roof rack"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Extras</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isSafariPeak}
                  onChange={(e) => setIsSafariPeak(e.target.checked)}
                  className="mt-0.5 rounded"
                />
                <div className="text-xs">
                  <div className="font-semibold text-slate-900 dark:text-white">{tr('Busy Season')}</div>
                  <div className="text-slate-500 dark:text-slate-400">+15%</div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isUpcountry}
                  onChange={(e) => setIsUpcountry(e.target.checked)}
                  className="mt-0.5 rounded"
                />
                <div className="text-xs">
                  <div className="font-semibold text-slate-900 dark:text-white">{tr('Outside Kigali')}</div>
                  <div className="text-slate-500 dark:text-slate-400">
                    +{formatMoney(25000)} per day
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeVat}
                  onChange={(e) => setIncludeVat(e.target.checked)}
                  className="mt-0.5 rounded"
                />
                <div className="text-xs">
                  <div className="font-semibold text-slate-900 dark:text-white">{tr('18% Tax (VAT)')}</div>
                  <div className="text-slate-500 dark:text-slate-400">{tr('Official receipt')}</div>
                </div>
              </label>
            </div>
          </div>
    </ModalShell>
  );
};
