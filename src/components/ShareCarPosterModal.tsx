import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Share2,
  Download,
  Copy,
  Check,
  Smartphone,
  Square,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import { ModalShell } from './ModalShell';
import { WhatsAppIcon } from './WhatsAppInquiryModal';
import { Company, Vehicle } from '../types';
import {
  PosterFormat,
  PosterTheme,
  buildCarShareUrl,
  buildCarWhatsAppCaption,
  downloadCanvasPng,
  drawCarPosterToCanvas,
  sanitizeFilenameSegment,
  shareCanvasImage,
} from '../utils/shareMedia';
import { getVehicleGalleryImages } from '../utils/vehicleImages';

interface ShareCarPosterModalProps {
  isOpen: boolean;
  onClose: () => void;
  vehicle: Vehicle | null;
  company?: Partial<Company>;
}

export const ShareCarPosterModal: React.FC<ShareCarPosterModalProps> = ({
  isOpen,
  onClose,
  vehicle,
  company,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [format, setFormat] = useState<PosterFormat>('status');
  const [theme, setTheme] = useState<PosterTheme>('dark');
  const [includeAllPhotos, setIncludeAllPhotos] = useState(true);
  const [heroPhotoIndex, setHeroPhotoIndex] = useState(0);
  const [isRendering, setIsRendering] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const galleryUrls = useMemo(
    () => (vehicle ? getVehicleGalleryImages(vehicle) : []),
    [vehicle]
  );

  useEffect(() => {
    setHeroPhotoIndex(0);
    setIncludeAllPhotos(true);
  }, [vehicle?.id]);

  const companyKey = company?.slug || company?.id || vehicle?.company_id || 'modokalinka-fleet';

  const shareUrl = useMemo(
    () => (vehicle ? buildCarShareUrl(companyKey, vehicle.id) : ''),
    [companyKey, vehicle]
  );

  const caption = useMemo(
    () => (vehicle ? buildCarWhatsAppCaption(vehicle, company, shareUrl) : ''),
    [vehicle, company, shareUrl]
  );

  useEffect(() => {
    if (!isOpen || !vehicle) return;
    let cancelled = false;

    const renderPoster = async () => {
      if (!canvasRef.current) return;
      setIsRendering(true);
      try {
        await drawCarPosterToCanvas(canvasRef.current, {
          vehicle,
          company,
          format,
          theme,
          shareUrl,
          includeAllPhotos,
          heroPhotoIndex,
        });
      } finally {
        if (!cancelled) setIsRendering(false);
      }
    };

    void renderPoster();
    return () => {
      cancelled = true;
    };
  }, [isOpen, vehicle, company, format, theme, shareUrl, includeAllPhotos, heroPhotoIndex]);

  if (!vehicle) return null;

  const filename = `${company?.name || 'modokalinka'}-${vehicle.model_name}-${format}`;

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2200);
  };

  const handleCopyCaption = () => {
    navigator.clipboard?.writeText(caption);
    setCopiedCaption(true);
    setTimeout(() => setCopiedCaption(false), 2200);
  };

  const handleDownload = () => {
    if (!canvasRef.current) return;
    downloadCanvasPng(canvasRef.current, filename);
    setShareFeedback('Poster downloaded as high-resolution PNG.');
    setTimeout(() => setShareFeedback(null), 3000);
  };

  const handleNativeShare = async () => {
    if (!canvasRef.current) return;
    const outcome = await shareCanvasImage(
      canvasRef.current,
      sanitizeFilenameSegment(filename),
      `${vehicle.model_name} — ${company?.name || 'ModokaLinka'}`,
      caption,
      shareUrl
    );
    if (outcome === 'downloaded') {
      setShareFeedback('Poster saved! Attach it inside WhatsApp, Instagram, or Facebook.');
      setTimeout(() => setShareFeedback(null), 4000);
    } else if (outcome === 'shared') {
      setShareFeedback('Shared successfully!');
      setTimeout(() => setShareFeedback(null), 3000);
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-4xl"
      icon={
        <div className="w-9 h-9 rounded-lg flex items-center justify-center accent-bg shrink-0">
          <Sparkles className="w-4 h-4" />
        </div>
      }
      title={`Share ${vehicle.model_name}`}
      subtitle="Post a ready-made branded car poster with QR code straight to WhatsApp Status, groups, or Instagram."
      bodyClassName="p-5 sm:p-6"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>Every shared poster includes a QR code straight to this car &amp; ModokaLinka branding.</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Close
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Live Poster Preview */}
        <div className="lg:col-span-6 flex flex-col items-center">
          <div
            className={`relative w-full rounded-2xl overflow-hidden bg-slate-900 shadow-lg flex items-center justify-center ${
              format === 'status' ? 'max-w-[290px] aspect-[9/16]' : 'max-w-[360px] aspect-square'
            }`}
          >
            <canvas ref={canvasRef} className="w-full h-full object-contain block" />
            {isRendering && (
              <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center text-white text-xs font-semibold">
                Generating poster…
              </div>
            )}
          </div>
          {shareFeedback && (
            <p className="mt-2.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 text-center">
              {shareFeedback}
            </p>
          )}
        </div>

        {/* Right: Controls & Share Buttons */}
        <div className="lg:col-span-6 space-y-4">
          {/* Format Toggle */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Poster Size
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFormat('status')}
                className={`inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  format === 'status'
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-slate-50 dark:bg-[#151e30] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                <Smartphone className="w-4 h-4" />
                <span>WhatsApp Status (9:16)</span>
              </button>
              <button
                type="button"
                onClick={() => setFormat('square')}
                className={`inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  format === 'square'
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-slate-50 dark:bg-[#151e30] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                <Square className="w-4 h-4" />
                <span>Group / IG Post (1:1)</span>
              </button>
            </div>
          </div>

          {/* Style Toggle */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Design Style
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'dark', label: 'Dark Luxe', swatch: 'bg-slate-900' },
                  { id: 'emerald', label: 'Emerald', swatch: 'bg-emerald-800' },
                  { id: 'safari', label: 'Clean Light', swatch: 'bg-amber-50 border border-slate-300' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTheme(t.id)}
                  className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    theme === t.id
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151e30] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <span className={`w-3 h-3 rounded-full shrink-0 ${t.swatch}`} />
                  <span>{t.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Multi-photo gallery selector when car has more than 1 photo */}
          {galleryUrls.length > 1 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Car Photos ({galleryUrls.length})
                </label>
                <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setIncludeAllPhotos(true)}
                    className={`px-2.5 py-1 cursor-pointer transition-colors ${
                      includeAllPhotos
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white dark:bg-[#151e30] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Show All
                  </button>
                  <button
                    type="button"
                    onClick={() => setIncludeAllPhotos(false)}
                    className={`px-2.5 py-1 cursor-pointer transition-colors ${
                      !includeAllPhotos
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white dark:bg-[#151e30] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Main Only
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {galleryUrls.map((url, idx) => (
                  <button
                    key={`${url}-${idx}`}
                    type="button"
                    onClick={() => setHeroPhotoIndex(idx)}
                    title={idx === heroPhotoIndex ? 'Main photo on poster' : 'Tap to make this the main photo'}
                    className={`relative w-12 h-10 rounded-lg overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${
                      idx === heroPhotoIndex
                        ? 'border-emerald-500 ring-2 ring-emerald-500/30'
                        : 'border-slate-200 dark:border-slate-700 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img src={url} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Primary Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleNativeShare}
              disabled={isRendering}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm transition-colors cursor-pointer disabled:opacity-60"
            >
              <Share2 className="w-4 h-4" />
              <span>Share Poster</span>
            </button>

            <button
              type="button"
              onClick={handleDownload}
              disabled={isRendering}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white hover:opacity-90 text-white dark:text-slate-900 text-sm font-bold transition-opacity cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              <span>Download PNG</span>
            </button>
          </div>

          <a
            href={`https://api.whatsapp.com/send?text=${encodeURIComponent(caption)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white text-sm font-bold shadow-sm transition-colors"
          >
            <WhatsAppIcon className="w-4 h-4" />
            <span>Send to WhatsApp Group</span>
          </a>

          {/* Direct Car Link */}
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-300">Direct car booking link</span>
              <a
                href={shareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 hover:underline font-medium"
              >
                <span>Open</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="flex items-center gap-2 bg-slate-50 dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5">
              <input
                type="text"
                readOnly
                value={shareUrl}
                className="bg-transparent font-mono text-[11px] w-full outline-none select-all text-slate-800 dark:text-slate-200"
              />
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          {/* Pre-written Caption */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-300">Ready caption for WhatsApp &amp; social media</span>
              <button
                type="button"
                onClick={handleCopyCaption}
                className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
              >
                {copiedCaption ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCaption ? 'Copied!' : 'Copy caption'}</span>
              </button>
            </div>
            <pre className="p-3 rounded-xl bg-slate-50 dark:bg-[#151e30] border border-slate-200/80 dark:border-slate-700/75 text-[11px] font-sans text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed max-h-36 overflow-y-auto">
              {caption}
            </pre>
          </div>
        </div>
      </div>
    </ModalShell>
  );
};
