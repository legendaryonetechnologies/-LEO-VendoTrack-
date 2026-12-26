import React, { useState } from 'react';
import { cn } from '../../lib/utils';

interface BrandLogoProps {
  compact?: boolean;
  darkBg?: boolean;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  compact = false,
  darkBg = false,
  className,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className={cn('flex items-center gap-2.5 select-none', className)}>
      {!imgFailed ? (
        <div
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg p-1 overflow-hidden border',
            darkBg
              ? 'bg-white/95 border-white/20'
              : 'bg-white border-[#dbe5e5] dark:border-[#183e41]',
          )}
        >
          <img
            src="https://www.legendaryone.in/logo.png"
            alt="Legendary One"
            className="h-full w-full object-contain"
            onError={() => setImgFailed(true)}
          />
        </div>
      ) : (
        <div
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg font-extrabold text-xs tracking-tight border',
            darkBg
              ? 'bg-[#A3E635] text-[#052224] border-[#A3E635]'
              : 'bg-[#0B4345] text-[#A3E635] border-[#0B4345]',
          )}
          aria-label="LEO VendoTrack"
        >
          VT
        </div>
      )}
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div
            className={cn(
              'truncate text-sm font-bold tracking-tight',
              darkBg ? 'text-white' : 'text-[#0B2425] dark:text-[#EEF7F7]',
            )}
          >
            LEO VendoTrack
          </div>
          <div
            className={cn(
              'truncate text-[10px] font-medium tracking-wide uppercase',
              darkBg ? 'text-[#A3E635]/90' : 'text-[#657E7F] dark:text-[#7FA0A1]',
            )}
          >
            Legendary One
          </div>
        </div>
      )}
    </div>
  );
};
