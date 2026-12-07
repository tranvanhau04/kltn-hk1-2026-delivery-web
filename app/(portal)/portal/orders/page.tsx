'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Package,
  PlusCircle,
  Search,
  Loader2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  MapPin,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { listCustomerOrders } from '@/lib/customerApi';
import { useDebounce } from '@/hooks/useDebounce';
import { StatusBadge } from '@/components/common/StatusBadge';
import { formatDateTimeVi, formatVnd } from '@/lib/validators';
import type { CustomerOrder, OrderStatus } from '@/types/domain';

const STATUS_OPTIONS: Array<{ value: OrderStatus | ''; label: string }> = [
  { value: '', label: 'Tất cả trạng thái' },
  { value: 'CREATED', label: 'Chờ xác nhận (CREATED)' },
  { value: 'CONFIRMED', label: 'Đã xác nhận (CONFIRMED)' },
  { value: 'PICKUP_ASSIGNED', label: 'Chờ lấy hàng (PICKUP_ASSIGNED)' },
  { value: 'PICKING_UP', label: 'Đang đến lấy (PICKING_UP)' },
  { value: 'PICKED_UP', label: 'Đã lấy hàng (PICKED_UP)' },
  { value: 'AT_HUB', label: 'Đã nhập bưu cục (AT_HUB)' },
  { value: 'READY_FOR_TRANSFER', label: 'Chờ trung chuyển (READY_FOR_TRANSFER)' },
  { value: 'IN_TRANSFER', label: 'Đang trung chuyển (IN_TRANSFER)' },
  { value: 'NEW', label: 'Sẵn sàng giao (NEW)' },
  { value: 'ASSIGNED', label: 'Đã phân công (ASSIGNED)' },
  { value: 'IN_TRANSIT', label: 'Đang giao hàng (IN_TRANSIT)' },
  { value: 'DELIVERED', label: 'Giao thành công (DELIVERED)' },
  { value: 'RESCHEDULED', label: 'Hẹn giao lại (RESCHEDULED)' },
  { value: 'FAILED', label: 'Giao thất bại (FAILED)' },
  { value: 'RETURNING', label: 'Đang hoàn hàng (RETURNING)' },
  { value: 'RETURNED', label: 'Đã hoàn hàng (RETURNED)' },
  { value: 'CANCELLED', label: 'Đã hủy (CANCELLED)' },
];

export default function CustomerOrdersPage() {
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [status, setStatus] = useState<OrderStatus | ''>('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);

  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listCustomerOrders({
        status,
        search: debouncedSearch,
        page,
        limit: 10,
      });
      setOrders(res.data);
      setTotal(res.meta.total);
      setTotalPages(Math.max(1, res.meta.totalPages));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách đơn hàng.');
    } finally {
      setLoading(false);
    }
  }, [status, debouncedSearch, page]);

  useEffect(() => {
    void fetchOrders();
  }, [fetchOrders]);

  useEffect(() => {
    setPage(1);
  }, [status, debouncedSearch]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Đơn hàng của tôi</h1>
          <p className="text-sm text-slate-500 mt-1">
            Quản lý toàn bộ vận đơn bạn đã tạo và theo dõi tiến trình giao nhận.
          </p>
        </div>
        <Link
          href="/portal/create-order"
          className="btn-primary h-10 px-4 text-sm shrink-0"
          id="btn-orders-create"
        >
          <PlusCircle size={16} /> Tạo đơn mới
        </Link>
      </div>

      {/* Filters */}
      <div className="card p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search
            size={16}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo mã vận đơn, tên hoặc SĐT người nhận, tên hàng..."
            className="input-base pl-10 text-sm"
            id="orders-search-input"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as OrderStatus | '')}
          className="input-base text-sm sm:w-64"
          id="orders-status-filter"
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value || 'ALL'} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => void fetchOrders()}
          className="btn-secondary h-11 px-3.5 text-sm shrink-0 justify-center"
          title="Làm mới"
        >
          <RefreshCw size={15} />
        </button>
      </div>

      {/* Content */}
      {loading ? (
        <div className="card p-12 flex items-center justify-center gap-2 text-slate-500 text-sm">
          <Loader2 size={18} className="animate-spin text-[#FA7070]" />
          Đang tải danh sách vận đơn...
        </div>
      ) : error ? (
        <div className="card p-6 bg-red-50 border-red-200 text-red-700 text-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchOrders()}
            className="btn-secondary h-9 px-3 text-xs"
          >
            Thử lại
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div className="card p-12 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-[#FFF0F0] text-[#FA7070] flex items-center justify-center mx-auto">
            <Package size={24} />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            {search || status ? 'Không tìm thấy đơn hàng phù hợp' : 'Bạn chưa có vận đơn nào'}
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            {search || status
              ? 'Thử thay đổi bộ lọc trạng thái hoặc từ khóa tìm kiếm.'
              : 'Bắt đầu tạo đơn gửi hàng đầu tiên với công cụ tính cước tự động và theo dõi trực tuyến.'}
          </p>
          {!search && !status && (
            <Link href="/portal/create-order" className="btn-primary h-10 px-5 text-sm mx-auto">
              <PlusCircle size={15} /> Tạo đơn hàng đầu tiên
            </Link>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-3.5 px-4 font-semibold">Mã vận đơn & Ngày tạo</th>
                    <th className="py-3.5 px-4 font-semibold">Hành trình lấy → giao</th>
                    <th className="py-3.5 px-4 font-semibold">Trạng thái</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Cước phí</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Thu hộ COD</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orders.map((ord) => (
                    <tr key={ord.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 align-top">
                        <Link
                          href={`/portal/orders/${ord.id}`}
                          className="font-bold font-mono text-slate-900 hover:text-[#FA7070]"
                        >
                          {ord.code}
                        </Link>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {formatDateTimeVi(ord.createdAt)}
                        </p>
                        {ord.itemName && (
                          <p className="text-xs text-slate-600 mt-1 truncate max-w-[190px]">
                            {ord.itemName} ({ord.weightKg} kg)
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 align-top max-w-xs space-y-1.5">
                        <div className="text-xs text-slate-600 flex items-start gap-1.5">
                          <span className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-700 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                            A
                          </span>
                          <span className="line-clamp-1">{ord.pickupAddress || '—'}</span>
                        </div>
                        <div className="text-xs text-slate-700 flex items-start gap-1.5">
                          <span className="w-4 h-4 rounded-full bg-rose-100 text-rose-700 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                            B
                          </span>
                          <div>
                            <p className="font-medium text-slate-900">
                              {ord.receiverName} · {ord.receiverPhone}
                            </p>
                            <p className="line-clamp-1 text-slate-500">{ord.deliveryAddress}</p>
                          </div>
                        </div>
                        {(ord.pickupDepot || ord.currentDepot || ord.deliveryDepot) && (
                          <p className="text-[11px] text-indigo-700 font-medium pt-0.5">
                            {ord.pickupDepot?.name || '—'}
                            {ord.deliveryDepot && ord.deliveryDepot.id !== ord.pickupDepot?.id
                              ? ` → ${ord.deliveryDepot.name}`
                              : ''}
                            {ord.currentDepot &&
                            (ord.status === 'AT_HUB' ||
                              ord.status === 'READY_FOR_TRANSFER' ||
                              ord.status === 'IN_TRANSFER')
                              ? ` · Đang ở: ${ord.currentDepot.name}`
                              : ''}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <StatusBadge status={ord.status} />
                        <p className="text-[11px] text-slate-400 mt-1">
                          {ord.serviceType === 'EXPRESS' ? 'Hỏa tốc' : 'Tiêu chuẩn'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 align-top text-right font-semibold text-slate-900">
                        {formatVnd(ord.deliveryFee + ord.insuranceFee)}
                        <p className="text-[11px] font-normal text-slate-400">
                          {ord.feePayer === 'RECEIVER' ? 'Người nhận trả' : 'Shop trả'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 align-top text-right font-semibold text-slate-900">
                        {formatVnd(ord.codAmount)}
                      </td>
                      <td className="py-3.5 px-4 align-top text-right">
                        <Link
                          href={`/portal/orders/${ord.id}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#D94A4A] bg-[#FFF0F0] hover:bg-rose-100 transition-colors"
                        >
                          Xem <ArrowRight size={13} />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {orders.map((ord) => (
              <Link
                key={ord.id}
                href={`/portal/orders/${ord.id}`}
                className="card p-4 block space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold font-mono text-sm text-slate-900">{ord.code}</p>
                    <p className="text-[11px] text-slate-500">{formatDateTimeVi(ord.createdAt)}</p>
                  </div>
                  <StatusBadge status={ord.status} />
                </div>
                <div className="space-y-1 text-xs text-slate-600">
                  <p className="flex items-start gap-1.5">
                    <MapPin size={13} className="text-emerald-600 shrink-0 mt-0.5" />
                    <span className="line-clamp-1">{ord.pickupAddress || '—'}</span>
                  </p>
                  <p className="flex items-start gap-1.5">
                    <MapPin size={13} className="text-[#FA7070] shrink-0 mt-0.5" />
                    <span className="line-clamp-1">
                      {ord.receiverName} — {ord.deliveryAddress}
                    </span>
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-slate-500">
                    Cước: <strong className="text-slate-900">{formatVnd(ord.deliveryFee + ord.insuranceFee)}</strong>
                  </span>
                  <span className="text-slate-500">
                    COD: <strong className="text-slate-900">{formatVnd(ord.codAmount)}</strong>
                  </span>
                </div>
              </Link>
            ))}
          </div>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <p>
              Hiển thị <strong>{orders.length}</strong> / <strong>{total}</strong> đơn hàng (Trang{' '}
              {page}/{totalPages})
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="btn-secondary h-9 px-3 text-xs disabled:opacity-40"
              >
                <ChevronLeft size={14} /> Trước
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="btn-secondary h-9 px-3 text-xs disabled:opacity-40"
              >
                Sau <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
