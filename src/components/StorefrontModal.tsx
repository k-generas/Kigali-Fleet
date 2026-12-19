import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import {
  Share2,
  Copy,
  Check,
  ExternalLink,
  Globe,
  CheckCircle2,
  Sparkles,
  Download,
} from 'lucide-react';
import { ColorTheme } from '../theme';
import { Company } from '../types';
import { useI18n } from '../utils/i18n';
import { ModalShell } from './ModalShell';
import { WhatsAppIcon } from './WhatsAppInquiryModal';
import {
  buildCompanyShareUrl,
  buildPackageShareUrl,
  buildPackageWhatsAppCaption,
} from '../utils/shareMedia';

interface StorefrontModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateToStorefront?: () => void;
  currentTheme?: ColorTheme;
  currentCompany?: Company;
}

const SHARE_PACKAGES = [
  {
    id: '4x4',
    title: '4x4 Safari Fleet',
    subtitle: 'Land Cruisers & safari-ready 4x4 cars for Akagera, Volcanoes & Nyungwe.',
    category: 'Land Cruiser 4x4',
  },
  {
    id: 'suv',
    title: 'City SUVs & RAV4',
    subtitle: 'Clean, fuel-smart SUVs ideal for Kigali business trips & weekend getaways.',
    category: 'Toyota RAV4',
  },
  {
    id: 'vip',
    title: 'VIP & Airport Pickup',
    subtitle: 'Executive sedans & airport meet-and-greet transfers across Kigali.',
    category: 'VIP Sedan',
  },
] as const;

export const StorefrontModal: React.FC<StorefrontModalProps> = ({
  isOpen,
  onClose,
  onNavigateToStorefront,
  currentCompany,
}) => {
  const { tr } = useI18n();
  const [copied, setCopied] = useState(false);
  const [copiedPkgId, setCopiedPkgId] = useState<string | null>(null);
  const [liveUrl, setLiveUrl] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const companyKey = currentCompany?.slug || currentCompany?.id || 'modokalinka-fleet';
  const vanityUrl = `https://modokalinka.rw/rent/${companyKey}`;

  useEffect(() => {
    if (!isOpen) return;
    const url = buildCompanyShareUrl(companyKey);
    setLiveUrl(url);
    QRCode.toDataURL(url, {
      margin: 1,
      width: 240,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((data) => setQrDataUrl(data))
      .catch(() => setQrDataUrl(''));
  }, [isOpen, companyKey]);

  const handleCopyLive = () => {
    if (!liveUrl) return;
    navigator.clipboard?.writeText(liveUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `${companyKey}-booking-qr.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const whatsappMessage = encodeURIComponent(
    `${tr('Muraho! Book your 4x4 SUV, Land Cruiser, or airport ride in Kigali right here:')}\n${liveUrl || vanityUrl}\n\nVerified & Bookable on ModokaLinka`
  );

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      icon={
        <div className="w-9 h-9 rounded-lg flex items-center justify-center accent-bg shrink-0">
          <Share2 className="w-4 h-4" />
        </div>
      }
      title={tr('Share Your Booking Website')}
      subtitle={tr('Rich preview links, QR code, and ready-to-post category links for WhatsApp & social media')}
      bodyClassName="p-5 sm:p-6 space-y-5 text-sm"
      footer={
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/50 rounded-xl transition-colors cursor-pointer"
          >
            {tr('Close')}
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-4 items-center p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/25">
        <div className="flex flex-col items-center gap-2">
          <div className="w-32 h-32 rounded-xl bg-white p-2 shadow-sm flex items-center justify-center">
            {qrDataUrl ? (
              <img src={qrDataUrl} alt="Booking website QR code" className="w-full h-full object-contain" />
            ) : (
              <span className="text-[11px] text-slate-400">QR ready</span>
            )}
          </div>
          {qrDataUrl && (
            <button
              type="button"
              onClick={handleDownloadQr}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>Save QR PNG</span>
            </button>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{currentCompany?.name || 'ModokaLinka Fleet & Safaris'}</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Links shared on WhatsApp, Facebook, X, or LinkedIn now show your car brand, photo, and price automatically — plus a clean ModokaLinka trust badge. Print this QR for office desks, hotel flyers, or car windshields.
          </p>
          <div className="flex items-center gap-2 bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5">
            <input
              type="text"
              readOnly
              value={liveUrl}
              className="bg-transparent font-mono text-[11px] w-full outline-none select-all text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={handleCopyLive}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shrink-0 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? tr('Copied!') : tr('Copy')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {onNavigateToStorefront && (
          <button
            type="button"
            onClick={() => {
              onNavigateToStorefront();
              onClose();
            }}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs accent-bg hover:opacity-95 transition-opacity cursor-pointer"
          >
            <Globe className="w-4 h-4" />
            <span>{tr('Open Booking Page')}</span>
          </button>
        )}

        <a
          href={liveUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-[#151e30] hover:bg-slate-50 text-slate-700 dark:text-slate-200 font-semibold text-xs border border-slate-200 dark:border-slate-700 transition-colors"
        >
          <ExternalLink className="w-4 h-4" />
          <span>{tr('New Tab')}</span>
        </a>

        <a
          href={`https://api.whatsapp.com/send?text=${whatsappMessage}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white font-bold text-xs transition-colors"
        >
          <WhatsAppIcon className="w-4 h-4" />
          <span>{tr('Share on WhatsApp')}</span>
        </a>
      </div>

      {/* Curated Package Share Links */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>Quick Package Links for WhatsApp Groups</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {SHARE_PACKAGES.map((pkg) => {
            const pkgUrl = buildPackageShareUrl(companyKey, pkg.category);
            const pkgCaption = buildPackageWhatsAppCaption(pkg.title, pkg.subtitle, currentCompany, pkgUrl);
            const isCopied = copiedPkgId === pkg.id;
            return (
              <div
                key={pkg.id}
                className="p-3 rounded-xl bg-slate-50/90 dark:bg-[#151e30] border border-slate-200/75 dark:border-slate-700/75 flex flex-col justify-between gap-2.5"
              >
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">{pkg.title}</div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    {pkg.subtitle}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <a
                    href={`https://api.whatsapp.com/send?text=${encodeURIComponent(pkgCaption)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1EBE5D] text-white text-[11px] font-bold"
                  >
                    <WhatsAppIcon className="w-3.5 h-3.5" />
                    <span>Send</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(pkgUrl);
                      setCopiedPkgId(pkg.id);
                      setTimeout(() => setCopiedPkgId(null), 1800);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    {isCopied ? 'Copied' : 'Link'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ModalShell>
  );
};
