import React from 'react';
import { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-xl py-12 px-6 text-center">
      <div className="w-12 h-12 rounded-xl bg-[#F5F7FB] border border-[#E2E8F0] flex items-center justify-center mx-auto mb-4 text-[#173B69]">
        <Icon className="w-6 h-6" />
      </div>
      <h3 className="text-base font-semibold text-[#10264A] mb-1">{title}</h3>
      <p className="text-sm text-[#718096] max-w-md mx-auto mb-5 leading-relaxed">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-white bg-[#10264A] rounded-lg hover:bg-[#173B69] transition-colors cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
