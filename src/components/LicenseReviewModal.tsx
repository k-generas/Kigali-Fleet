import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  AlertCircle,
  Clock,
  FileSearch,
  Upload,
  Maximize2,
  X,
  CheckCircle2,
  Camera,
} from 'lucide-react';
import { Booking, Vehicle } from '../types';
import { ModalShell } from './ModalShell';
import {
  isSelfDriveBookingMode,
  validateSelfDriveCredentials,
  compressLicenseImageFile,
} from '../utils/selfDriveVerification';
import { formatHumanDateRange } from '../utils/dates';
import { useI18n } from '../utils/i18n';

export type SelfDriveBadgeKind = 'verified' | 'pending' | 'expired' | 'missing';

export interface SelfDriveVerificationDisplay {
  kind: SelfDriveBadgeKind;
  label: string;
  shortLabel: string;
  summary: string;
  badgeClass: string;
  bannerClass: string;
  valid: boolean;
}

export function getSelfDriveVerificationDisplay(
  booking: Pick<
    Booking,
    | 'rental_mode'
    | 'service_type'
    | 'driver_license_number'
    | 'driver_license_expiry'
    | 'customer_id_number'
    | 'driver_license_photo_url'
    | 'driver_license_verified'
    | 'start_date'
    | 'end_date'
  >
): SelfDriveVerificationDisplay | null {
  const isSelfDrive = isSelfDriveBookingMode({
    rentalMode: booking.rental_mode,
    serviceType: booking.service_type,
  });
  if (!isSelfDrive) return null;

  const validation = validateSelfDriveCredentials({
    isSelfDrive: true,
    licenseNumber: booking.driver_license_number,
    licenseExpiry: booking.driver_license_expiry,
    idNumber: booking.customer_id_number,
    licensePhotoUrl: booking.driver_license_photo_url,
    startDate: booking.start_date,
    endDate: booking.end_date,
  });

  if (!validation.valid) {
    const isExpiryIssue =
      validation.status === 'expired' || validation.status === 'expires_mid_trip';
    return {
      kind: isExpiryIssue ? 'expired' : 'missing',
      label:
        validation.status === 'expires_mid_trip'
          ? 'Expires Mid-Trip'
          : isExpiryIssue
          ? 'License Expired'
          : 'Missing Docs',
      shortLabel: isExpiryIssue ? 'Expired' : 'Missing Docs',
      summary:
        validation.summaryMessage ||
        'Driving license or National ID details are missing or invalid.',
      badgeClass:
        'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-500/30',
      bannerClass:
        'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/40 text-rose-900 dark:text-rose-200',
      valid: false,
    };
  }

  if (booking.driver_license_verified) {
    return {
      kind: 'verified',
      label: 'License Verified',
      shortLabel: 'Verified',
      summary: 'Staff checked and approved driving license and ID for key release.',
      badgeClass:
        'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30',
      bannerClass:
        'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-200',
      valid: true,
    };
  }

  return {
    kind: 'pending',
    label: booking.driver_license_photo_url ? 'Review Photo & Docs' : 'Counter Review Pending',
    shortLabel: 'Pending Review',
    summary: booking.driver_license_photo_url
      ? 'Customer uploaded license details & photo. Review and mark verified.'
      : 'Customer entered license details. Inspect physical card or upload photo at handover.',
    badgeClass:
      'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/30',
    bannerClass:
      'bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-600/40 text-amber-900 dark:text-amber-200',
    valid: true,
  };
}

interface SelfDriveVerificationBadgeProps {
  booking: Booking;
  onClick?: (e: React.MouseEvent) => void;
  compact?: boolean;
  showDocNumber?: boolean;
}

export const SelfDriveVerificationBadge: React.FC<SelfDriveVerificationBadgeProps> = ({
  booking,
  onClick,
  compact = false,
  showDocNumber = true,
}) => {
  const { tr } = useI18n();
  const display = getSelfDriveVerificationDisplay(booking);
  if (!display) return null;

  const Icon =
    display.kind === 'verified'
      ? ShieldCheck
      : display.kind === 'pending'
      ? Clock
      : display.kind === 'expired'
      ? ShieldAlert
      : AlertCircle;

  const content = (
    <>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{tr(compact ? display.shortLabel : display.label)}</span>
      {showDocNumber && booking.driver_license_number && (
        <span className="font-mono opacity-80">· {booking.driver_license_number}</span>
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={display.summary}
        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold transition-opacity hover:opacity-85 cursor-pointer ${display.badgeClass}`}
      >
        {content}
      </button>
    );
  }

  return (
    <span
      title={display.summary}
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold ${display.badgeClass}`}
    >
      {content}
    </span>
  );
};

interface LicenseReviewModalProps {
  isOpen: boolean;
  booking: Booking | null;
  vehicle?: Vehicle | null;
  onClose: () => void;
  onUpdateBooking?: (id: string, updates: Partial<Booking>) => void;
}

export const LicenseReviewModal: React.FC<LicenseReviewModalProps> = ({
  isOpen,
  booking,
  vehicle,
  onClose,
  onUpdateBooking,
}) => {
  const { tr } = useI18n();
  const [licenseNumber, setLicenseNumber] = useState('');
  const [licenseExpiry, setLicenseExpiry] = useState('');
  const [idNumber, setIdNumber] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isZoomOpen, setIsZoomOpen] = useState(false);

  useEffect(() => {
    if (!booking) return;
    setLicenseNumber(booking.driver_license_number || '');
    setLicenseExpiry(booking.driver_license_expiry || '');
    setIdNumber(booking.customer_id_number || '');
    setPhotoUrl(booking.driver_license_photo_url || '');
    setPhotoError(null);
    setFormError(null);
    setIsZoomOpen(false);
  }, [booking]);

  if (!isOpen || !booking) return null;

  const liveValidation = validateSelfDriveCredentials({
    isSelfDrive: true,
    licenseNumber,
    licenseExpiry,
    idNumber,
    licensePhotoUrl: photoUrl,
    startDate: booking.start_date,
    endDate: booking.end_date,
  });

  const previewBooking: Booking = {
    ...booking,
    driver_license_number: licenseNumber,
    driver_license_expiry: licenseExpiry,
    customer_id_number: idNumber,
    driver_license_photo_url: photoUrl,
  };
  const statusDisplay = getSelfDriveVerificationDisplay(previewBooking);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError(null);
    try {
      const compressed = await compressLicenseImageFile(file);
      setPhotoUrl(compressed);
      setFormError(null);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Could not read license image.');
    }
  };

  const buildUpdatePayload = (verified: boolean): Partial<Booking> => ({
    driver_license_number: licenseNumber.trim() || undefined,
    driver_license_expiry: licenseExpiry.trim() || undefined,
    customer_id_number: idNumber.trim() || undefined,
    driver_license_photo_url: photoUrl.trim() || undefined,
    driver_license_verified: verified,
  });

  const handleApproveAndVerify = () => {
    if (!onUpdateBooking) return;
    if (!liveValidation.valid) {
      setFormError(
        liveValidation.summaryMessage ||
          'Enter valid, unexpired license and ID numbers before approving.'
      );
      return;
    }
    onUpdateBooking(booking.id, buildUpdatePayload(true));
    onClose();
  };

  const handleSaveWithoutApproving = () => {
    if (!onUpdateBooking) return;
    const stillValid = liveValidation.valid && Boolean(booking.driver_license_verified);
    onUpdateBooking(booking.id, buildUpdatePayload(stillValid));
    onClose();
  };

  const handleRevokeVerification = () => {
    if (!onUpdateBooking) return;
    onUpdateBooking(booking.id, buildUpdatePayload(false));
    onClose();
  };

  const BannerIcon =
    statusDisplay?.kind === 'verified'
      ? ShieldCheck
      : statusDisplay?.kind === 'pending'
      ? Clock
      : ShieldAlert;

  return (
    <>
      <ModalShell
        isOpen={isOpen}
        onClose={onClose}
        maxWidthClass="max-w-2xl"
        title={tr('Self-Drive License & ID Review')}
        subtitle={
          <span className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono font-semibold accent-text">#{booking.id}</span>
            <span>·</span>
            <span className="font-medium text-slate-700 dark:text-slate-200">{booking.client_name}</span>
            <span>·</span>
            <span className="font-mono">{booking.client_phone}</span>
          </span>
        }
        bodyClassName="p-5 sm:p-6 space-y-5 text-sm"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              {onUpdateBooking && booking.driver_license_verified && (
                <button
                  type="button"
                  onClick={handleRevokeVerification}
                  className="px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                >
                  {tr('Revoke Verification')}
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {tr('Close')}
              </button>

              {onUpdateBooking && (
                <>
                  <button
                    type="button"
                    onClick={handleSaveWithoutApproving}
                    className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151e30] text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {tr('Save Details')}
                  </button>

                  {!booking.driver_license_verified && (
                    <button
                      type="button"
                      onClick={handleApproveAndVerify}
                      disabled={!liveValidation.valid}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                        liveValidation.valid
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-xs'
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{tr('Approve & Verify License')}</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        }
      >
        {/* Status Banner */}
        {statusDisplay && (
          <div className={`p-3.5 rounded-xl flex items-start gap-3 ${statusDisplay.bannerClass}`}>
            <BannerIcon className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="font-semibold text-sm">{tr(statusDisplay.label)}</div>
              <p className="text-xs opacity-90 mt-0.5">{statusDisplay.summary}</p>
            </div>
          </div>
        )}

        {/* Booking & Vehicle Context */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-slate-50/90 dark:bg-[#151e30] border border-slate-200/75 dark:border-slate-700/75 rounded-xl p-3.5">
          <div>
            <span className="text-slate-500 dark:text-slate-400 block">{tr('Assigned Vehicle')}</span>
            <span className="font-semibold text-slate-900 dark:text-white mt-0.5 block">
              {vehicle?.model_name || 'Vehicle'}
              {vehicle?.plate_number ? ` · ${vehicle.plate_number}` : ''}
            </span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400 block">{tr('Rental Dates')}</span>
            <span className="font-semibold text-slate-900 dark:text-white mt-0.5 block">
              {formatHumanDateRange(booking.start_date, booking.end_date, { includeYear: true })}
            </span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400 block">{tr('Rental Mode')}</span>
            <span className="font-semibold text-slate-900 dark:text-white mt-0.5 block">
              {booking.service_type || 'Self-Drive Rental'}
            </span>
          </div>
        </div>

        {/* Two-column Review Workspace: Photo Inspection + Verified Fields */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
          {/* Document Photo Viewer */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <FileSearch className="w-4 h-4 accent-text" />
                <span>{tr('Driving License Document Photo')}</span>
              </span>
              {photoUrl && (
                <button
                  type="button"
                  onClick={() => setIsZoomOpen(true)}
                  className="inline-flex items-center gap-1 text-xs font-semibold accent-text hover:underline cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>{tr('Full screen')}</span>
                </button>
              )}
            </div>

            {photoUrl ? (
              <div
                onClick={() => setIsZoomOpen(true)}
                className="relative h-52 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-900 cursor-pointer group"
              >
                <img
                  src={photoUrl}
                  alt={`${booking.client_name} driving license`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain group-hover:scale-[1.02] transition-transform"
                />
                <span className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-md bg-slate-900/80 text-white text-[11px] font-medium inline-flex items-center gap-1">
                  <Maximize2 className="w-3 h-3" />
                  <span>{tr('Zoom')}</span>
                </span>
              </div>
            ) : (
              <div className="h-52 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#151e30] flex flex-col items-center justify-center text-center p-4 space-y-2">
                <Camera className="w-8 h-8 text-slate-400" />
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {tr('No license photo uploaded yet')}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-[230px]">
                  {tr('Inspect the original license card in person or snap a photo at counter pickup.')}
                </p>
              </div>
            )}

            {onUpdateBooking && (
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151e30] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 accent-text" />
                  <span>{photoUrl ? tr('Replace Photo') : tr('Upload / Capture Photo')}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
                {photoUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoUrl('')}
                    className="text-xs text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    {tr('Remove photo')}
                  </button>
                )}
              </div>
            )}

            {photoError && (
              <div className="text-xs text-rose-600 dark:text-rose-400">{photoError}</div>
            )}
          </div>

          {/* Editable License Credentials */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {tr('Driving License Number')} *
              </label>
              <input
                type="text"
                value={licenseNumber}
                readOnly={!onUpdateBooking}
                onChange={(e) => {
                  setLicenseNumber(e.target.value);
                  setFormError(null);
                }}
                placeholder="e.g. RW-DL-11920384"
                className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono font-semibold text-slate-900 dark:text-white outline-none focus:border-slate-400"
              />
              {liveValidation.errors.licenseNumber && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">
                  {liveValidation.errors.licenseNumber}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {tr('License Expiry Date')} *
              </label>
              <input
                type="date"
                value={licenseExpiry}
                readOnly={!onUpdateBooking}
                onChange={(e) => {
                  setLicenseExpiry(e.target.value);
                  setFormError(null);
                }}
                className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 dark:text-white outline-none focus:border-slate-400"
              />
              {liveValidation.errors.licenseExpiry ? (
                <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">
                  {liveValidation.errors.licenseExpiry}
                </p>
              ) : (
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-1">
                  {tr('Valid through return date')} ({booking.end_date})
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {tr('National ID or Passport')} *
              </label>
              <input
                type="text"
                value={idNumber}
                readOnly={!onUpdateBooking}
                onChange={(e) => {
                  setIdNumber(e.target.value);
                  setFormError(null);
                }}
                placeholder="e.g. 1199280012345678 / PC492817"
                className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 dark:text-white outline-none focus:border-slate-400"
              />
              {liveValidation.errors.idNumber && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">
                  {liveValidation.errors.idNumber}
                </p>
              )}
            </div>

            <div className="p-3 rounded-lg bg-slate-50/90 dark:bg-[#151e30] border border-slate-200/75 dark:border-slate-700/75 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              {tr(
                'Check that the driver name, face photo, vehicle class (Category B+), and expiry match the physical card before releasing keys.'
              )}
            </div>

            {formError && (
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/40 text-xs text-rose-700 dark:text-rose-300">
                {formError}
              </div>
            )}
          </div>
        </div>
      </ModalShell>

      {/* Fullscreen License Photo Lightbox */}
      {isZoomOpen && photoUrl && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setIsZoomOpen(false)}
          className="fixed inset-0 z-[110] bg-slate-950/90 backdrop-blur-sm flex flex-col items-center justify-center p-4 sm:p-8"
        >
          <div className="w-full max-w-4xl flex items-center justify-between text-white pb-3">
            <div className="text-sm font-semibold">
              {booking.client_name} · {licenseNumber || 'Driving License'}
            </div>
            <button
              type="button"
              onClick={() => setIsZoomOpen(false)}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              aria-label={tr('Close')}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <img
            src={photoUrl}
            alt="Full size driving license"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[82vh] rounded-xl object-contain bg-slate-900 border border-white/15"
          />
        </div>
      )}
    </>
  );
};
