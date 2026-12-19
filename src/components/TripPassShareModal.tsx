import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Share2, Download, Copy, Check, Ticket } from 'lucide-react';
import { ModalShell } from './ModalShell';
import { WhatsAppIcon } from './WhatsAppInquiryModal';
import { Booking, Company, Vehicle } from '../types';
import {
  buildBookingTrackUrl,
  buildTripPassWhatsAppCaption,
  downloadCanvasPng,
  drawTripPassToCanvas,
  sanitizeFilenameSegment,
  shareCanvasImage,
} from '../utils/shareMedia';
import { useI18n } from '../utils/i18n';

interface TripPassShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  booking: Booking | null;
  vehicle?: Vehicle | null;
  company?: Partial<Company>;
}

export const TripPassShareModal: React.FC<TripPassShareModalProps> = ({
  isOpen,
  onClose,
  booking,
  vehicle,
  company,
}) => {
  const { formatMoney } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const companyKey = company?.slug || company?.id || booking?.company_id || 'modokalinka-fleet';
  const refCode = booking ? booking.booking_ref || booking.id : '';

  const trackUrl = useMemo(
    () => (booking ? buildBookingTrackUrl(companyKey, refCode) : ''),
    [companyKey, refCode, booking]
  );

  const caption = useMemo(
    () => (booking ? buildTripPassWhatsAppCaption(booking, vehicle, company, trackUrl) : ''),
    [booking, vehicle, company, trackUrl]
  );

  useEffect(() => {
    if (!isOpen || !booking) return;
    let cancelled = false;
    const render = async () => {
      if (!canvasRef.current) return;
      setIsRendering(true);
      try {
        await drawTripPassToCanvas(canvasRef.current, {
          booking,
          vehicle,
          company,
          trackUrl,
          totalFormatted: formatMoney(booking.total_rwf),
        });
      } finally {
        if (!cancelled) setIsRendering(false);
      }
    };
    void render();
    return () => {
      cancelled = true;
    };
  }, [isOpen, booking, vehicle, company, trackUrl, formatMoney]);

  if (!booking) return null;

  const filename = `trip-pass-${refCode}`;

  const handleShare = async () => {
    if (!canvasRef.current) return;
    const res = await shareCanvasImage(
      canvasRef.current,
      sanitizeFilenameSegment(filename),
      `Trip Pass #${refCode}`,
      caption,
      trackUrl
    );
    setFeedback(
      res === 'downloaded'
        ? 'Trip pass saved! Share it on WhatsApp or with your driver.'
        : res === 'shared'
        ? 'Shared successfully!'
        : 'Could not share image.'
    );
    setTimeout(() => setFeedback(null), 3500);
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      icon={
        <div className="w-9 h-9 rounded-lg flex items-center justify-center accent-bg shrink-0">
          <Ticket className="w-4 h-4" />
        </div>
      }
      title={`Digital Trip Pass #${refCode}`}
      subtitle="Share this verified pass card with the guest, driver, or travel group."
      bodyClassName="p-5 sm:p-6"
      footer={
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Close
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
        <div className="md:col-span-7 flex flex-col items-center">
          <div className="relative w-full max-w-[330px] aspect-[4/5] rounded-2xl overflow-hidden bg-slate-900 shadow-lg">
            <canvas ref={canvasRef} className="w-full h-full object-contain block" />
            {isRendering && (
              <div className="absolute inset-0 bg-slate-900/50 flex items-center justify-center text-white text-xs font-semibold">
                Building pass…
              </div>
            )}
          </div>
          {feedback && (
            <p className="mt-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400 text-center">
              {feedback}
            </p>
          )}
        </div>

        <div className="md:col-span-5 space-y-3">
          <button
            type="button"
            onClick={handleShare}
            disabled={isRendering}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer disabled:opacity-60"
          >
            <Share2 className="w-4 h-4" />
            <span>Share Pass Image</span>
          </button>

          <button
            type="button"
            onClick={() => canvasRef.current && downloadCanvasPng(canvasRef.current, filename)}
            disabled={isRendering}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-bold cursor-pointer disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            <span>Download PNG</span>
          </button>

          <a
            href={`https://api.whatsapp.com/send?text=${encodeURIComponent(caption)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white text-sm font-bold"
          >
            <WhatsAppIcon className="w-4 h-4" />
            <span>Send on WhatsApp</span>
          </a>

          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(caption);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Details Copied!' : 'Copy Trip Summary'}</span>
          </button>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
            Includes a scannable QR code to verify the booking online and a subtle ModokaLinka badge so happy travelers help bring new bookings.
          </p>
        </div>
      </div>
    </ModalShell>
  );
};
