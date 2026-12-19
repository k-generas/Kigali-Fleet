import React, { useMemo, useState, useEffect } from 'react';
import {
  Send,
  Phone,
  Mail,
  Car,
  Calendar,
  Building2,
  CheckCircle2,
  AlertCircle,
  MessageSquare,
} from 'lucide-react';
import { ModalShell } from './ModalShell';
import { Vehicle } from '../types';
import {
  buildWhatsAppUrl,
  normalizeWhatsAppDigits,
  PLATFORM_SUPPORT_EMAIL,
  PLATFORM_SUPPORT_PHONE_DISPLAY,
  PLATFORM_SUPPORT_WHATSAPP_DIGITS,
} from '../utils/support';

export interface WhatsAppInquiryModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'booking' | 'platform';
  recipientName: string;
  phoneDigits?: string;
  phoneDisplay?: string;
  supportEmail?: string;
  vehicles?: Vehicle[];
  defaultVehicleLabel?: string;
  defaultStartDate?: string;
  defaultEndDate?: string;
}

const BOOKING_TOPICS = [
  { id: 'book', label: 'Book a car & confirm price' },
  { id: 'availability', label: 'Check if dates are available' },
  { id: 'airport_safari', label: 'Airport pickup / safari quote' },
  { id: 'existing', label: 'Help with an existing booking' },
  { id: 'self_drive', label: 'Self-drive rules & license check' },
] as const;

const PLATFORM_TOPICS = [
  { id: 'setup', label: 'Setting up my rental company' },
  { id: 'pricing', label: 'Plans, billing & free trial' },
  { id: 'tech_issue', label: 'Technical issue or bug report' },
  { id: 'rra_momo', label: 'RRA / EBM, MTN MoMo or SMS setup' },
  { id: 'custom_fleet', label: 'Custom setup for 20+ cars' },
] as const;

const FLEET_SIZES = ['1–5 cars', '6–20 cars', '20+ cars'] as const;

export const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg className={`${className} shrink-0 fill-current`} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.59 5.96L0 24l6.33-1.66a11.87 11.87 0 0 0 5.72 1.46h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.44-8.42ZM12.06 21.79h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.76.99 1-3.66-.24-.38a9.85 9.85 0 0 1-1.51-5.25c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 7 2.9a9.82 9.82 0 0 1 2.9 7c0 5.45-4.44 9.88-9.89 9.88Zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35Z" />
  </svg>
);

const inputCls =
  'w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3 py-2 text-sm outline-none focus:border-emerald-500 transition-colors';

export const WhatsAppInquiryModal: React.FC<WhatsAppInquiryModalProps> = ({
  isOpen,
  onClose,
  mode,
  recipientName,
  phoneDigits,
  phoneDisplay,
  supportEmail,
  vehicles = [],
  defaultVehicleLabel = '',
  defaultStartDate = '',
  defaultEndDate = '',
}) => {
  const topics = mode === 'booking' ? BOOKING_TOPICS : PLATFORM_TOPICS;
  const [selectedTopicId, setSelectedTopicId] = useState<string>('');
  const [senderName, setSenderName] = useState('');
  const [selectedVehicleLabel, setSelectedVehicleLabel] = useState(defaultVehicleLabel);
  const [tripStartDate, setTripStartDate] = useState(defaultStartDate);
  const [tripEndDate, setTripEndDate] = useState(defaultEndDate);
  const [driverOption, setDriverOption] = useState<'with_driver' | 'self_drive' | 'unsure'>('with_driver');
  const [companyName, setCompanyName] = useState('');
  const [fleetSize, setFleetSize] = useState<string>('1–5 cars');
  const [bookingRef, setBookingRef] = useState('');
  const [questionText, setQuestionText] = useState('');
  const [showValidationHint, setShowValidationHint] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedVehicleLabel(defaultVehicleLabel);
    setTripStartDate(defaultStartDate);
    setTripEndDate(defaultEndDate);
    setShowValidationHint(false);
  }, [isOpen, defaultVehicleLabel, defaultStartDate, defaultEndDate]);

  const resolvedPhoneDigits = useMemo(
    () =>
      normalizeWhatsAppDigits(
        phoneDigits || (mode === 'platform' ? PLATFORM_SUPPORT_WHATSAPP_DIGITS : '')
      ),
    [phoneDigits, mode]
  );

  const resolvedPhoneDisplay =
    phoneDisplay || (mode === 'platform' ? PLATFORM_SUPPORT_PHONE_DISPLAY : `+${resolvedPhoneDigits}`);
  const resolvedEmail = supportEmail || (mode === 'platform' ? PLATFORM_SUPPORT_EMAIL : undefined);

  const selectedTopicLabel = useMemo(
    () => topics.find((t) => t.id === selectedTopicId)?.label || '',
    [topics, selectedTopicId]
  );

  const trimmedQuestion = questionText.trim();
  const isReady = Boolean(selectedTopicId) && trimmedQuestion.length >= 8;

  const composedMessage = useMemo(() => {
    const lines: string[] = [];
    if (mode === 'booking') {
      lines.push(`Muraho ${recipientName},`);
      if (selectedTopicLabel) lines.push(`Topic: ${selectedTopicLabel}`);
      if (senderName.trim()) lines.push(`Name: ${senderName.trim()}`);
      if (selectedTopicId === 'existing' && bookingRef.trim()) {
        lines.push(`Booking Ref: ${bookingRef.trim()}`);
      } else {
        if (selectedVehicleLabel) lines.push(`Car: ${selectedVehicleLabel}`);
        if (tripStartDate) {
          lines.push(
            `Dates: ${tripStartDate}${tripEndDate ? ` to ${tripEndDate}` : ''}`
          );
        }
        const driverText =
          driverOption === 'self_drive'
            ? 'Self-drive'
            : driverOption === 'with_driver'
            ? 'With driver'
            : 'Not sure yet';
        lines.push(`Driver: ${driverText}`);
      }
      if (trimmedQuestion) lines.push(`Question: ${trimmedQuestion}`);
    } else {
      lines.push('Hello ModokaLinka Support,');
      if (selectedTopicLabel) lines.push(`Topic: ${selectedTopicLabel}`);
      if (senderName.trim()) lines.push(`Name: ${senderName.trim()}`);
      if (companyName.trim()) lines.push(`Company: ${companyName.trim()} (${fleetSize})`);
      else lines.push(`Fleet Size: ${fleetSize}`);
      if (trimmedQuestion) lines.push(`Details: ${trimmedQuestion}`);
    }
    return lines.join('\n');
  }, [
    mode,
    recipientName,
    selectedTopicId,
    selectedTopicLabel,
    senderName,
    bookingRef,
    selectedVehicleLabel,
    tripStartDate,
    tripEndDate,
    driverOption,
    companyName,
    fleetSize,
    trimmedQuestion,
  ]);

  const waUrl = useMemo(
    () => buildWhatsAppUrl(resolvedPhoneDigits, composedMessage),
    [resolvedPhoneDigits, composedMessage]
  );

  const handleResetAndClose = () => {
    setShowValidationHint(false);
    onClose();
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={handleResetAndClose}
      maxWidthClass="max-w-lg"
      title={
        <span className="inline-flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-full bg-[#25D366] text-white inline-flex items-center justify-center shrink-0">
            <WhatsAppIcon className="w-4 h-4" />
          </span>
          <span>
            {mode === 'platform'
              ? 'ModokaLinka Platform Support'
              : `Ask ${recipientName} on WhatsApp`}
          </span>
        </span>
      }
      subtitle={
        mode === 'platform'
          ? 'Answer two quick questions so our team can reply with the right fix immediately.'
          : 'Share quick trip details first so the team can answer faster with exact pricing and availability.'
      }
      bodyClassName="p-5 sm:p-6 space-y-4 text-sm"
      footer={
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1 font-mono">
              <Phone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              {resolvedPhoneDisplay}
            </span>
            {resolvedEmail && (
              <a
                href={`mailto:${resolvedEmail}?subject=${encodeURIComponent(
                  selectedTopicLabel || 'ModokaLinka Platform Support'
                )}&body=${encodeURIComponent(composedMessage)}`}
                className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline font-medium"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>{resolvedEmail}</span>
              </a>
            )}
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleResetAndClose}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            {isReady ? (
              <a
                href={waUrl}
                target="_blank"
                rel="noreferrer"
                onClick={() => handleResetAndClose()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white text-xs font-bold shadow-sm transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send on WhatsApp</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => setShowValidationHint(true)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-300 text-xs font-bold cursor-not-allowed"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send on WhatsApp</span>
              </button>
            )}
          </div>
        </div>
      }
    >
      {/* Step 1: Required Topic */}
      <div className="space-y-2">
        <label className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          <span>1. What do you need help with? *</span>
          {selectedTopicId && (
            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 normal-case font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Selected
            </span>
          )}
        </label>
        <div className="grid grid-cols-1 gap-1.5">
          {topics.map((topic) => {
            const active = selectedTopicId === topic.id;
            return (
              <button
                key={topic.id}
                type="button"
                onClick={() => {
                  setSelectedTopicId(topic.id);
                  setShowValidationHint(false);
                }}
                className={`text-left px-3.5 py-2.5 rounded-xl border text-sm font-medium transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                  active
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500 text-emerald-900 dark:text-emerald-200'
                    : 'bg-slate-50/70 dark:bg-[#151e30] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <span>{topic.label}</span>
                <span
                  className={`w-4 h-4 rounded-full border-2 shrink-0 ${
                    active
                      ? 'border-emerald-500 bg-emerald-500'
                      : 'border-slate-300 dark:border-slate-600'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2: Context Details */}
      {mode === 'booking' ? (
        <div className="space-y-3 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Your name (optional)
              </label>
              <input
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="e.g. Aline Mukamana"
                className={inputCls}
              />
            </div>

            {selectedTopicId === 'existing' ? (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Booking reference (optional)
                </label>
                <input
                  type="text"
                  value={bookingRef}
                  onChange={(e) => setBookingRef(e.target.value)}
                  placeholder="e.g. MLK-2026-089"
                  className={`${inputCls} font-mono`}
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 inline-flex items-center gap-1">
                  <Car className="w-3.5 h-3.5 text-slate-400" />
                  <span>Which car? (optional)</span>
                </label>
                {vehicles.length > 0 ? (
                  <select
                    value={selectedVehicleLabel}
                    onChange={(e) => setSelectedVehicleLabel(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">Any suitable car</option>
                    {vehicles.map((v) => {
                      const label = `${v.model_name} (${v.plate_number})`;
                      return (
                        <option key={v.id} value={label}>
                          {label}
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={selectedVehicleLabel}
                    onChange={(e) => setSelectedVehicleLabel(e.target.value)}
                    placeholder="e.g. Land Cruiser Prado"
                    className={inputCls}
                  />
                )}
              </div>
            )}
          </div>

          {selectedTopicId !== 'existing' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span>Start date</span>
                  </label>
                  <input
                    type="date"
                    value={tripStartDate}
                    onChange={(e) => setTripStartDate(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    End date
                  </label>
                  <input
                    type="date"
                    value={tripEndDate}
                    onChange={(e) => setTripEndDate(e.target.value)}
                    min={tripStartDate || undefined}
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'with_driver', label: 'With driver' },
                    { id: 'self_drive', label: 'Self-drive' },
                    { id: 'unsure', label: 'Not sure yet' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDriverOption(opt.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      driverOption === opt.id
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-white dark:bg-[#151e30] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-3 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Your name (optional)
              </label>
              <input
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="e.g. Jean-Paul Habimana"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 inline-flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5 text-slate-400" />
                <span>Company name (optional)</span>
              </label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. Kigali Drive Tours"
                className={inputCls}
              />
            </div>
          </div>

          <div className="space-y-1">
            <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Fleet size
            </span>
            <div className="flex flex-wrap gap-2">
              {FLEET_SIZES.map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => setFleetSize(size)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    fleetSize === size
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white dark:bg-[#151e30] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Step 3: Required Brief Question */}
      <div className="space-y-1.5">
        <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          2. Brief question or details *
        </label>
        <textarea
          rows={3}
          value={questionText}
          onChange={(e) => {
            setQuestionText(e.target.value);
            if (showValidationHint && e.target.value.trim().length >= 8) {
              setShowValidationHint(false);
            }
          }}
          placeholder={
            mode === 'booking'
              ? 'e.g. Need a 4x4 from Kigali Airport to Musanze for 4 passengers, please share total price with fuel.'
              : 'e.g. I want help uploading my 12 cars and turning on my booking website.'
          }
          className={`${inputCls} resize-none`}
        />
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span>Prevents empty or accidental WhatsApp chats.</span>
          <span className={trimmedQuestion.length >= 8 ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : ''}>
            {trimmedQuestion.length}/8 min chars
          </span>
        </div>
      </div>

      {showValidationHint && !isReady && (
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-200 text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            {!selectedTopicId
              ? 'Please pick a topic first.'
              : 'Please write at least 8 characters describing your question before opening WhatsApp.'}
          </span>
        </div>
      )}

      {/* Live Preview */}
      {isReady && (
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#151e30] border border-slate-200/80 dark:border-slate-700/75 space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <MessageSquare className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Message preview</span>
          </div>
          <pre className="whitespace-pre-wrap font-sans text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
            {composedMessage}
          </pre>
        </div>
      )}
    </ModalShell>
  );
};
