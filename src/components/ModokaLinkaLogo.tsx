import React from 'react';

interface ModokaLinkaLogoProps {
  variant?: 'full' | 'icon';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const FULL_SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-8 w-[124px] rounded-lg',
  md: 'h-9 w-[144px] sm:h-10 sm:w-[160px] rounded-xl',
  lg: 'h-11 w-[176px] rounded-xl',
};

const ICON_SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-8 h-8 rounded-lg',
  md: 'w-10 h-10 rounded-xl',
  lg: 'w-12 h-12 rounded-xl',
};

export const LOGO_ASSET_PATH = '/assets/aistudio/modokalinka_real_logo_810eae21.jpeg';

export const ModokaLinkaLogo: React.FC<ModokaLinkaLogoProps> = ({
  variant = 'full',
  size = 'md',
  className = '',
}) => {
  const sizeClass =
    variant === 'icon' ? ICON_SIZE_CLASSES[size] : FULL_SIZE_CLASSES[size];

  return (
    <span
      className={`relative inline-block overflow-hidden bg-white border border-slate-200/80 dark:border-white/15 shadow-xs shrink-0 ${sizeClass} ${className}`}
    >
      <img
        src={LOGO_ASSET_PATH}
        alt="ModokaLinka"
        className={
          variant === 'icon'
            ? 'absolute top-1/2 left-1/2 -translate-y-1/2 -translate-x-[19.5%] h-[205%] w-auto max-w-none select-none pointer-events-none'
            : 'absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[225%] w-auto max-w-none select-none pointer-events-none'
        }
      />
    </span>
  );
};
