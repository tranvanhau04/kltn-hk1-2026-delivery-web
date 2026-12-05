'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface FinanceKpiCardItem {
  id: string;
  label: string;
  value: string;
  hint?: string;
  icon: React.ReactNode;
  iconBg?: string;
  valueClass?: string;
}

export function FinanceSummaryCards({
  items,
  loading = false,
  columnsClass = 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4',
}: {
  items: FinanceKpiCardItem[];
  loading?: boolean;
  columnsClass?: string;
}) {
  return (
    <div className={cn('grid gap-4', columnsClass)}>
      {items.map((item) => (
        <div
          key={item.id}
          data-testid={`kpi-${item.id}`}
          className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-5 transition-shadow hover:shadow-sm"
        >
          {loading ? (
            <div className="space-y-3 animate-pulse">
              <div className="h-3.5 w-28 bg-slate-200 rounded" />
              <div className="h-7 w-36 bg-slate-200 rounded" />
              <div className="h-3 w-24 bg-slate-100 rounded" />
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 mb-3">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider leading-4">
                  {item.label}
                </p>
                <div
                  className={cn(
                    'flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200/70 shrink-0',
                    item.iconBg ?? 'bg-slate-50 text-slate-700',
                  )}
                >
                  {item.icon}
                </div>
              </div>
              <p
                className={cn(
                  'text-2xl font-bold tracking-tight tabular-nums leading-none',
                  item.valueClass ?? 'text-slate-900',
                )}
              >
                {item.value}
              </p>
              {item.hint && <p className="text-xs text-slate-500 mt-2">{item.hint}</p>}
            </>
          )}
        </div>
      ))}
    </div>
  );
}
