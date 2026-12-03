import React from 'react';
import { AL_FALAH_LOGO_URL } from '../../utils/format';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTitle?: boolean;
  subtitle?: string;
  darkSurface?: boolean;
}

export function BrandLogo({
  size = 'md',
  showTitle = true,
  subtitle,
  darkSurface = false,
}: BrandLogoProps) {
  const imgClass =
    size === 'sm'
      ? 'h-10 w-10'
      : size === 'lg'
      ? 'h-20 w-20'
      : 'h-12 w-12';

  return (
    <div className="flex items-center gap-3">
      <div className="bg-white rounded-full p-0.5 shrink-0 border border-[#E2E8F0] flex items-center justify-center">
        <img
          src={AL_FALAH_LOGO_URL}
          alt="Al Falah Property Management Official Seal"
          className={`${imgClass} object-contain`}
        />
      </div>
      {showTitle && (
        <div className="min-w-0">
          <p
            className={`font-bold tracking-tight leading-tight truncate ${
              size === 'lg' ? 'text-xl' : 'text-base'
            } ${darkSurface ? 'text-white' : 'text-[#10264A]'}`}
          >
            Al Falah PMS
          </p>
          {subtitle && (
            <p
              className={`text-xs truncate ${
                darkSurface ? 'text-slate-300' : 'text-[#718096]'
              }`}
            >
              {subtitle}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
