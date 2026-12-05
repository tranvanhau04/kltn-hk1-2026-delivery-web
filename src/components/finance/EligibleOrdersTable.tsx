'use client';

import React from 'react';
import { PackageCheck, Search } from 'lucide-react';
import type { EligibleOrderPreviewItem } from '@/lib/financeApi';
import { formatSignedVnd, formatVnd } from '@/lib/financeUtils';
import { formatDateTime } from '@/lib/utils';

export function EligibleOrdersTable({
  orders,
  selectable = false,
  selectedOrderIds = [],
  onToggleOrder,
  onToggleAll,
  searchTerm = '',
  onSearchChange,
  disabled = false,
}: {
  orders: EligibleOrderPreviewItem[];
  selectable?: boolean;
  selectedOrderIds?: string[];
  onToggleOrder?: (orderId: string) => void;
  onToggleAll?: (checked: boolean) => void;
  searchTerm?: string;
  onSearchChange?: (val: string) => void;
  disabled?: boolean;
}) {
  const filtered = searchTerm.trim()
    ? orders.filter((o) =>
        o.orderCode.toLowerCase().includes(searchTerm.trim().toLowerCase()),
      )
    : orders;

  const selectedSet = new Set(selectedOrderIds);
  const allFilteredSelected =
    filtered.length > 0 && filtered.every((o) => selectedSet.has(o.orderId));

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
      {onSearchChange && (
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Đơn hàng đủ điều kiện đối soát ({filtered.length})
            </h3>
            <p className="text-xs text-slate-500">
              Chỉ hiển thị đơn đã đối soát tại Hub (RECONCILED_AT_HUB) hoặc đơn hoàn chờ khấu trừ phí (RETURN_FEE_PENDING).
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Tìm theo mã vận đơn..."
              className="input-base pl-9 h-9 text-xs w-full"
            />
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="p-10 text-center">
          <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-2.5">
            <PackageCheck size={20} />
          </div>
          <p className="text-sm font-semibold text-slate-800">
            Không có đơn hàng đủ điều kiện đối soát
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Đơn hàng đang thu thiếu COD (SHORTFALL_PENDING_REVIEW) hoặc chưa đối soát ca sẽ không hiển thị ở đây.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                {selectable && (
                  <th className="py-3 px-4 w-10">
                    <input
                      type="checkbox"
                      aria-label="Chọn tất cả đơn đủ điều kiện"
                      checked={allFilteredSelected}
                      disabled={disabled}
                      onChange={(e) => onToggleAll?.(e.target.checked)}
                      className="rounded border-slate-300 text-[#D92D20] focus:ring-[#D92D20]"
                    />
                  </th>
                )}
                <th className="py-3 px-4">Mã đơn</th>
                <th className="py-3 px-4">Trạng thái</th>
                <th className="py-3 px-4">Bên trả phí</th>
                <th className="py-3 px-4 text-right">COD gốc</th>
                <th className="py-3 px-4 text-right">COD quyết toán</th>
                <th className="py-3 px-4 text-right">Phí vận chuyển + BH</th>
                <th className="py-3 px-4 text-right">Phí hoàn</th>
                <th className="py-3 px-4 text-right">Thực nhận dự kiến</th>
                <th className="py-3 px-4">Cập nhật</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.map((order) => {
                const checked = selectedSet.has(order.orderId);
                return (
                  <tr
                    key={order.orderId}
                    data-testid={`eligible-order-${order.orderId}`}
                    className={
                      checked
                        ? 'bg-rose-50/40 hover:bg-rose-50/70 transition-colors'
                        : 'hover:bg-slate-50/70 transition-colors'
                    }
                  >
                    {selectable && (
                      <td className="py-3 px-4">
                        <input
                          type="checkbox"
                          aria-label={`Chọn đơn ${order.orderCode}`}
                          checked={checked}
                          disabled={disabled}
                          onChange={() => onToggleOrder?.(order.orderId)}
                          className="rounded border-slate-300 text-[#D92D20] focus:ring-[#D92D20]"
                        />
                      </td>
                    )}
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {order.orderCode}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={
                          order.status === 'RETURNED'
                            ? 'inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200'
                            : 'inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }
                      >
                        {order.status === 'RETURNED' ? 'Hoàn hàng' : 'Đã giao · Đã đối soát'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      {order.feePayer === 'RECEIVER' ? 'Người nhận' : 'Shop (Người gửi)'}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-700 whitespace-nowrap">
                      {formatVnd(order.codAmount)}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums font-medium text-slate-900 whitespace-nowrap">
                      {formatVnd(order.settledShopCodAmount)}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-600 whitespace-nowrap">
                      {order.shippingFeeDeducted > 0
                        ? `-${formatVnd(order.shippingFeeDeducted)}`
                        : formatVnd(0)}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-amber-700 whitespace-nowrap">
                      {order.returnFeeDeducted > 0
                        ? `-${formatVnd(order.returnFeeDeducted)}`
                        : formatVnd(0)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right tabular-nums font-semibold whitespace-nowrap ${
                        order.netItemAmount < 0 ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      {formatSignedVnd(order.netItemAmount)}
                    </td>
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                      {formatDateTime(order.updatedAt)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
