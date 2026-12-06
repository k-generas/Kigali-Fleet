import React, { useEffect, useRef, useState } from 'react';
import { Check, Globe } from 'lucide-react';
import { AppLanguage, useI18n } from '../utils/i18n';

interface LanguageIconMenuProps {
  className?: string;
}

const LANGUAGE_OPTIONS: Array<{ code: AppLanguage; label: string }> = [
  { code: 'EN', label: 'English' },
  { code: 'RW', label: 'Kinyarwanda' },
  { code: 'FR', label: 'Français' },
];

export const LanguageIconMenu: React.FC<LanguageIconMenuProps> = ({ className = '' }) => {
  const { language, setLanguage } = useI18n();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-10 h-10 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#075E54] dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer"
        aria-label="Choose language"
        aria-expanded={open}
        aria-haspopup="menu"
        title="Language"
      >
        <Globe className="w-5 h-5" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Language options"
          className="absolute right-0 mt-2 w-48 rounded-xl bg-white dark:bg-[#1a2438] border border-slate-200 dark:border-slate-700 shadow-lg py-1.5 z-50"
        >
          {LANGUAGE_OPTIONS.map((item) => {
            const isSelected = language === item.code;
            return (
              <button
                key={item.code}
                type="button"
                role="menuitemradio"
                aria-checked={isSelected}
                onClick={() => {
                  setLanguage(item.code);
                  setOpen(false);
                }}
                className={`w-full px-3.5 py-2 text-left text-sm flex items-center justify-between transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-[#075E54] dark:text-emerald-300 font-semibold'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span>{item.label}</span>
                {isSelected && (
                  <Check className="w-4 h-4 text-[#059669] dark:text-emerald-400 shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
