'use client';

import React from 'react';
import Link from 'next/link';
import { BookOpen, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import type { ShopDebtLedgerItem } from '@/lib/financeApi';
import { formatSignedVnd, formatVnd } from '@/lib/financeUtils';
import { formatDateTime } from '@/lib/utils';
import { DebtEntryTypeBadge } from './PayoutStatusBadge';

export function DebtLedgerTable({
  items,
  loading = false,
  payoutDetailBasePath,
  page = 1,
  totalPages = 1,
  total = 0,
  onPageChange,
  emptyMessage = 'Chưa có bút toán công nợ nào.',
}: {
  items: ShopDebtLedgerItem[];
  loading?: boolean;
  payoutDetailBasePath: string;
  page?: number;
  totalPages?: number;
  total?: number;
  onPageChange?: (nextPage: number) => void;
  emptyMessage?: string;
}) {
  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200/80 p-5 space-y-3 animate-pulse">
        {[1, 2, 3].map((n) => (
          <div key={n} className="h-10 bg-slate-100 rounded-lg" />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200/80 p-10 text-center">
        <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-2.5">
          <BookOpen size={20} />
        </div>
        <p className="text-sm font-semibold text-slate-800">{emptyMessage}</p>
        <p className="text-xs text-slate-500 mt-1">
          Sổ công nợ hoạt động theo nguyên tắc append-only (chỉ ghi thêm, không chỉnh sửa lịch sử).
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              <th className="py-3 px-4">Thời điểm</th>
              <th className="py-3 px-4">Loại bút toán</th>
              <th className="py-3 px-4 text-right">Biến động</th>
              <th className="py-3 px-4 text-right">Số dư sau giao dịch</th>
              <th className="py-3 px-4">Mã tham chiếu / Phiếu chi</th>
              <th className="py-3 px-4">Ghi chú</th>
              <th className="py-3 px-4">Người thực hiện</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {items.map((entry) => (
              <tr
                key={entry.id}
                data-testid={`debt-ledger-row-${entry.id}`}
                className="hover:bg-slate-50/70 transition-colors"
              >
                <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                  {formatDateTime(entry.createdAt)}
                </td>
                <td className="py-3 px-4">
                  <DebtEntryTypeBadge entryType={entry.entryType} />
                </td>
                <td
                  className={`py-3 px-4 text-right font-semibold tabular-nums whitespace-nowrap ${
                    entry.amount > 0 ? 'text-rose-600' : 'text-emerald-700'
                  }`}
                >
                  {formatSignedVnd(entry.amount)}
                </td>
                <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                  {formatVnd(entry.balanceAfter)}
                </td>
                <td className="py-3 px-4 whitespace-nowrap">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-slate-700">{entry.referenceCode || '—'}</span>
                    {entry.payoutId && (
                      <Link
                        href={`${payoutDetailBasePath}/${entry.payoutId}`}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#D92D20] hover:underline"
                      >
                        Phiếu chi <ExternalLink size={11} />
                      </Link>
                    )}
                  </div>
                </td>
                <td className="py-3 px-4 text-slate-600 max-w-xs">{entry.note || '—'}</td>
                <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                  {entry.createdByName || (entry.createdBy ? entry.createdBy.slice(0, 8) : 'Hệ thống')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {onPageChange && totalPages > 1 && (
        <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 bg-slate-50/50 text-xs text-slate-600">
          <span>
            Tổng <strong className="text-slate-900">{total}</strong> bút toán · Trang{' '}
            <strong className="text-slate-900">{page}</strong> / {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft size={14} /> Trước
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
            >
              Sau <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
