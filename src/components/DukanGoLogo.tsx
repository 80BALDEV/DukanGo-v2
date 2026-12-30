import React from 'react';
import { resolveIsolatedPortal } from '../config/appRelease';
import { UserRole } from '../types/domain';

interface DukanGoLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  variant?: UserRole;
  showWordmark?: boolean;
  wordmarkSuffix?: string;
  className?: string;
}

const SIZE_MAP: Record<NonNullable<DukanGoLogoProps['size']>, string> = {
  xs: 'h-8 w-8 rounded-lg',
  sm: 'h-9 w-9 rounded-xl',
  md: 'h-12 w-12 rounded-2xl',
  lg: 'h-16 w-16 rounded-2xl',
  xl: 'h-20 w-20 rounded-3xl',
};

const ICON_BG_MAP: Record<UserRole, string> = {
  customer: 'bg-[#ff5a1f]',
  shopkeeper: 'bg-[#141821]',
  rider: 'bg-[#059669]',
  admin: 'bg-[#0f172a]',
};

export const DukanGoLogo: React.FC<DukanGoLogoProps> = ({
  size = 'sm',
  variant,
  showWordmark = false,
  wordmarkSuffix,
  className = '',
}) => {
  const activePortal = variant ?? resolveIsolatedPortal();
  const iconSrc = `/icons/${activePortal}.png`;

  return (
    <div className={`inline-flex items-center gap-2.5 min-w-0 ${className}`}>
      <div
        className={`relative shrink-0 overflow-hidden shadow-md ring-1 ring-black/5 ${ICON_BG_MAP[activePortal]} ${SIZE_MAP[size]}`}
      >
        <img
          src={iconSrc}
          alt="DukanGo Logo"
          className="h-full w-full object-cover select-none pointer-events-none"
          draggable={false}
        />
      </div>
      {showWordmark && (
        <span className="truncate text-lg font-extrabold tracking-tight text-neutral-950 whitespace-nowrap">
          Dukan<span className="text-[#ff5a1f]">Go</span>
          {wordmarkSuffix ? (
            <span className="ml-1 text-neutral-700 font-bold">{wordmarkSuffix}</span>
          ) : null}
        </span>
      )}
    </div>
  );
};
