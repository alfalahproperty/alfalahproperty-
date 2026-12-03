import React from 'react';
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle,
  Wrench,
  MinusCircle,
} from 'lucide-react';

interface StatusTextProps {
  status: string;
}

export function StatusText({ status }: StatusTextProps) {
  const normalized = status.toLowerCase();

  if (
    ['active', 'available', 'paid', 'completed', 'approved'].includes(normalized)
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16865B] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }

  if (['occupied', 'in progress', 'under review', 'renewed'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#173B69] whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }

  if (
    ['pending', 'partially paid', 'under maintenance', 'submitted', 'medium', 'high'].includes(
      normalized
    )
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D99A22] whitespace-nowrap">
        {normalized === 'under maintenance' ? (
          <Wrench className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>{status}</span>
      </span>
    );
  }

  if (['overdue', 'terminated', 'rejected', 'urgent'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D64545] whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#718096] whitespace-nowrap">
      <MinusCircle className="w-3.5 h-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
}
