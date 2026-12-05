'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Eye, FileSpreadsheet } from 'lucide-react';
import type { PayoutRecord } from '@/lib/financeApi';
import { formatVnd } from '@/lib/financeUtils';
import { formatDateTime } from '@/lib/utils';
import { PayoutStatusBadge } from './PayoutStatusBadge';

export function PayoutTable({
  items,
  loading,
  detailBasePath,
  showShopColumn = true,
  showPaymentRef = false,
  page = 1,
  totalPages = 1,
  total = 0,
  onPageChange,
  emptyMessage = 'Chưa có phiếu chi COD nào.',
}: {
  items: PayoutRecord[];
  loading?: boolean;
  detailBasePath: string;
  showShopColumn?: boolean;
  showPaymentRef?: boolean;
  page?: number;
  totalPages?: number;
  total?: number;
  onPageChange?: (nextPage: number) => void;
  emptyMessage?: string;
}) {
  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
        <div className="p-5 space-y-3 animate-pulse">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-11 bg-slate-100 rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200/80 p-10 text-center">
        <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
          <FileSpreadsheet size={22} />
        </div>
        <p className="text-sm font-semibold text-slate-800">{emptyMessage}</p>
        <p className="text-xs text-slate-500 mt-1">
          Dữ liệu được đồng bộ trực tiếp từ hệ thống đối soát COD SmartExpress.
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
              <th className="py-3 px-4">Mã phiếu chi</th>
              {showShopColumn && <th className="py-3 px-4">Shop</th>}
              <th className="py-3 px-4 text-right">Số đơn</th>
              <th className="py-3 px-4 text-right">Tổng COD</th>
              <th className="py-3 px-4 text-right">Tổng phí</th>
              <th className="py-3 px-4 text-right">Khấu trừ nợ</th>
              <th className="py-3 px-4 text-right">Thực nhận</th>
              <th className="py-3 px-4">Trạng thái</th>
              {showPaymentRef && <th className="py-3 px-4">Mã giao dịch</th>}
              <th className="py-3 px-4">Ngày tạo</th>
              <th className="py-3 px-4 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {items.map((p) => {
              const totalFees = Number(p.totalShippingFee) + Number(p.totalReturnFee);
              return (
                <tr
                  key={p.id}
                  data-testid={`payout-row-${p.id}`}
                  className="hover:bg-slate-50/70 transition-colors"
                >
                  <td className="py-3.5 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                    <Link
                      href={`${detailBasePath}/${p.id}`}
                      className="hover:text-[#D92D20] hover:underline"
                    >
                      {p.code}
                    </Link>
                  </td>
                  {showShopColumn && (
                    <td className="py-3.5 px-4">
                      <p className="text-xs font-semibold text-slate-900 truncate max-w-[180px]">
                        {p.customer?.fullName || p.customerId.slice(0, 8)}
                      </p>
                      {p.customer?.phone && (
                        <p className="text-[11px] text-slate-500">{p.customer.phone}</p>
                      )}
                    </td>
                  )}
                  <td className="py-3.5 px-4 text-right tabular-nums text-xs font-medium text-slate-700">
                    {p.totalOrders}
                  </td>
                  <td className="py-3.5 px-4 text-right tabular-nums text-xs font-medium text-slate-800 whitespace-nowrap">
                    {formatVnd(p.totalCodCollected)}
                  </td>
                  <td className="py-3.5 px-4 text-right tabular-nums text-xs text-slate-600 whitespace-nowrap">
                    {totalFees > 0 ? `-${formatVnd(totalFees)}` : formatVnd(0)}
                  </td>
                  <td className="py-3.5 px-4 text-right tabular-nums text-xs text-amber-700 whitespace-nowrap">
                    {p.debtDeductedAmount > 0 ? `-${formatVnd(p.debtDeductedAmount)}` : formatVnd(0)}
                  </td>
                  <td className="py-3.5 px-4 text-right tabular-nums text-xs font-bold text-emerald-700 whitespace-nowrap">
                    {formatVnd(p.netPayoutAmount)}
                  </td>
                  <td className="py-3.5 px-4">
                    <PayoutStatusBadge status={p.status} />
                  </td>
                  {showPaymentRef && (
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {p.paymentReference || '—'}
                    </td>
                  )}
                  <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                    {formatDateTime(p.createdAt)}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <Link
                      href={`${detailBasePath}/${p.id}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                    >
                      <Eye size={13} /> Chi tiết
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {onPageChange && totalPages > 1 && (
        <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 bg-slate-50/50 text-xs text-slate-600">
          <span>
            Tổng <strong className="text-slate-900">{total}</strong> phiếu chi · Trang{' '}
            <strong className="text-slate-900">{page}</strong> / {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft size={14} /> Trước
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Sau <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
