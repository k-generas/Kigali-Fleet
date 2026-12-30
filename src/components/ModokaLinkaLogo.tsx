import React from 'react';

interface ModokaLinkaLogoProps {
  variant?: 'full' | 'icon';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  forceLight?: boolean;
}

const FULL_SIZE_CLASSES: Record<'sm' | 'md' | 'lg' | 'xl', string> = {
  sm: 'h-10 aspect-[19/5] rounded-xl',
  md: 'h-11 sm:h-12 aspect-[19/5] rounded-xl',
  lg: 'h-12 sm:h-14 aspect-[19/5] rounded-xl',
  xl: 'h-14 sm:h-16 aspect-[19/5] rounded-2xl',
};

const ICON_SIZE_CLASSES: Record<'sm' | 'md' | 'lg' | 'xl', string> = {
  sm: 'w-9 h-9 rounded-lg',
  md: 'w-11 h-11 rounded-xl',
  lg: 'w-12 h-12 rounded-xl',
  xl: 'w-14 h-14 rounded-2xl',
};

export const LOGO_ASSET_PATH = '/assets/aistudio/modokalinka_real_logo_810eae21.jpeg';

export const ModokaLinkaLogo: React.FC<ModokaLinkaLogoProps> = ({
  variant = 'full',
  size = 'md',
  className = '',
  forceLight = false,
}) => {
  const sizeClass =
    variant === 'icon' ? ICON_SIZE_CLASSES[size] : FULL_SIZE_CLASSES[size];

  const surfaceClass = forceLight
    ? 'bg-white ring-1 ring-white/20 shadow-sm'
    : 'bg-transparent dark:bg-white dark:ring-1 dark:ring-white/15';

  const blendClass = forceLight
    ? 'mix-blend-normal'
    : 'mix-blend-multiply dark:mix-blend-normal';

  return (
    <span
      className={`relative inline-block overflow-hidden shrink-0 ${surfaceClass} ${sizeClass} ${className}`}
    >
      <img
        src={LOGO_ASSET_PATH}
        alt="ModokaLinka"
        className={
          variant === 'icon'
            ? `absolute top-1/2 left-1/2 -translate-y-1/2 -translate-x-[19.5%] h-[205%] w-auto max-w-none select-none pointer-events-none ${blendClass}`
            : `absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[112%] h-auto max-w-none select-none pointer-events-none ${blendClass}`
        }
      />
    </span>
  );
};
