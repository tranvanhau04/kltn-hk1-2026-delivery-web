'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import {
  DEBT_ENTRY_TYPE_META,
  PAYOUT_STATUS_META,
  type CodPayoutStatus,
  type ShopDebtEntryType,
} from '@/lib/financeUtils';

export function PayoutStatusBadge({
  status,
  className,
}: {
  status: CodPayoutStatus;
  className?: string;
}) {
  const meta = PAYOUT_STATUS_META[status] ?? {
    label: status,
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    dotClass: 'bg-slate-400',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap',
        meta.badgeClass,
        className,
      )}
      data-payout-status={status}
    >
      <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', meta.dotClass)} />
      {meta.label}
    </span>
  );
}

export function DebtEntryTypeBadge({
  entryType,
  className,
}: {
  entryType: ShopDebtEntryType;
  className?: string;
}) {
  const meta = DEBT_ENTRY_TYPE_META[entryType] ?? {
    label: entryType,
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap',
        meta.badgeClass,
        className,
      )}
    >
      {meta.label}
    </span>
  );
}
