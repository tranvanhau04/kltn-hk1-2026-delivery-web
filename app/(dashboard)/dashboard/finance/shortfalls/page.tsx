'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  Inbox,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { withRoleGuard } from '@/components/auth/withRoleGuard';
import { FinanceSubNav } from '@/components/finance/FinanceSubNav';
import { FinanceSummaryCards, type FinanceKpiCardItem } from '@/components/finance/FinanceSummaryCards';
import { ShortfallDetailModal } from '@/components/finance/ShortfallDetailModal';
import {
  fetchShortfalls,
  type ShortfallListItem,
  type ShortfallListResponse,
} from '@/lib/financeApi';
import {
  extractFinanceError,
  formatVnd,
  SHORTFALL_RESOLUTION_META,
  SHORTFALL_STATUS_META,
  SHORTFALL_TYPE_META,
  type ShortfallType,
} from '@/lib/financeUtils';
import { formatDateTime } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';

function AdminShortfallsPage() {
  const toast = useToast();

  const [data, setData] = useState<ShortfallListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'RESOLVED'>('ALL');
  const [typeFilter, setTypeFilter] = useState<ShortfallType | ''>('');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const loadShortfalls = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchShortfalls({
        page,
        limit: 20,
        status: statusFilter,
        shortfallType: typeFilter || undefined,
        search: searchQuery || undefined,
      });
      setData(res);
    } catch (err) {
      setData(null);
      setErrorMsg(extractFinanceError(err).message);
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, typeFilter, searchQuery]);

  useEffect(() => {
    void loadShortfalls();
  }, [loadShortfalls]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSearchQuery(searchInput.trim());
  };

  const items: ShortfallListItem[] = data?.items ?? [];
  const pendingCount = data?.summary?.pendingCount ?? 0;
  const resolvedCount = data?.summary?.resolvedCount ?? 0;

  const kpiItems: FinanceKpiCardItem[] = [
    {
      id: 'shortfall-total',
      label: 'Tổng đơn thiếu COD',
      value: String(data?.total ?? 0),
      hint: 'Theo bộ lọc hiện tại từ Backend',
      icon: <ShieldAlert size={16} />,
      iconBg: 'bg-slate-100 text-slate-800',
    },
    {
      id: 'shortfall-pending',
      label: 'Đang chờ ADMIN xử lý',
      value: String(pendingCount),
      hint: 'Trạng thái SHORTFALL_PENDING_REVIEW',
      icon: <Clock size={16} />,
      iconBg: 'bg-amber-50 text-amber-700',
      valueClass: pendingCount > 0 ? 'text-rose-600' : 'text-slate-900',
    },
    {
      id: 'shortfall-resolved',
      label: 'Đã hoàn tất xử lý',
      value: String(resolvedCount),
      hint: 'Đã mở khóa sang RECONCILED_AT_HUB',
      icon: <CheckCircle2 size={16} />,
      iconBg: 'bg-emerald-50 text-emerald-700',
      valueClass: 'text-emerald-700',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto">
      <FinanceSubNav
        mode="ADMIN"
        title="Quản lý Thiếu hụt COD (Shortfall)"
        subtitle="Kiểm tra chứng từ POD/Ca làm việc và quyết định phân bổ công nợ cho các đơn hàng thu thiếu COD."
        breadcrumbs={[
          { label: 'Bảng điều khiển', href: '/dashboard' },
          { label: 'Tài chính COD', href: '/dashboard/finance' },
          { label: 'Xử lý thiếu COD' },
        ]}
        actions={
          <button
            type="button"
            id="btn-refresh-shortfalls"
            onClick={() => void loadShortfalls()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới
          </button>
        }
      />

      {errorMsg && (
        <div
          role="alert"
          data-testid="shortfalls-error-banner"
          className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle size={15} className="text-rose-600 shrink-0" />
            <span>Không thể tải danh sách thiếu COD: {errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadShortfalls()}
            className="font-semibold underline shrink-0"
          >
            Thử lại
          </button>
        </div>
      )}

      <FinanceSummaryCards items={kpiItems} loading={loading} />

      {/* Filters */}
      <div className="mt-6 bg-white rounded-xl border border-slate-200/80 shadow-xs p-4 flex flex-col md:flex-row md:items-center gap-3 justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <select
            id="filter-shortfall-status"
            aria-label="Lọc trạng thái xử lý"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'ALL' | 'PENDING' | 'RESOLVED');
              setPage(1);
            }}
            className="input-base h-9 text-xs px-3 bg-white"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="PENDING">Chờ xử lý (PENDING)</option>
            <option value="RESOLVED">Đã xử lý (RESOLVED)</option>
          </select>

          <select
            id="filter-shortfall-type"
            aria-label="Lọc phân loại thiếu COD"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value as ShortfallType | '');
              setPage(1);
            }}
            className="input-base h-9 text-xs px-3 bg-white"
          >
            <option value="">Tất cả loại thiếu COD</option>
            <option value="POD_SHORTFALL">Thiếu COD tại POD</option>
            <option value="SHIFT_SHORTFALL">Thiếu tiền nộp ca</option>
          </select>
        </div>

        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-72">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              id="input-shortfall-search"
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm mã đơn, tên tài xế, tên/SĐT Shop..."
              className="input-base pl-9 h-9 text-xs w-full"
            />
          </div>
          <button
            type="submit"
            className="px-3.5 h-9 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0"
          >
            Tìm
          </button>
        </form>
      </div>

      {/* Shortfalls Table */}
      <div className="mt-4 bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3 animate-pulse" data-testid="shortfalls-loading">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-12 bg-slate-100 rounded-lg" />
            ))}
          </div>
        ) : errorMsg ? (
          <div className="p-12 text-center text-xs text-slate-500">
            Dữ liệu chưa sẵn sàng do lỗi kết nối API. Vui lòng bấm &ldquo;Thử lại&rdquo;.
          </div>
        ) : items.length === 0 ? (
          <div
            data-testid="shortfalls-empty-state"
            className="flex flex-col items-center justify-center py-14 text-slate-400"
          >
            <Inbox size={34} className="mb-2.5 text-slate-300" />
            <p className="text-sm font-semibold text-slate-600">
              Không có đơn hàng thiếu COD nào khớp bộ lọc
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Mọi đơn hàng thu thiếu tại POD hoặc chốt ca lệch tiền sẽ xuất hiện tại đây để ADMIN xử lý.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse" data-testid="shortfalls-table">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                    <th className="px-4 py-3 text-left font-semibold">Mã đơn / Phân loại</th>
                    <th className="px-4 py-3 text-left font-semibold">Shop / Người gửi</th>
                    <th className="px-4 py-3 text-left font-semibold">Tài xế</th>
                    <th className="px-4 py-3 text-right font-semibold">Phải thu (DK)</th>
                    <th className="px-4 py-3 text-right font-semibold">Thực thu POD</th>
                    <th className="px-4 py-3 text-right font-semibold">Số tiền thiếu</th>
                    <th className="px-4 py-3 text-center font-semibold">Trạng thái</th>
                    <th className="px-4 py-3 text-left font-semibold">Cập nhật</th>
                    <th className="px-4 py-3 text-center font-semibold">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item) => {
                    const typeMeta = SHORTFALL_TYPE_META[item.shortfallType] ?? {
                      label: item.shortfallType || 'Khác',
                      badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
                    };
                    const statusMeta = SHORTFALL_STATUS_META[item.resolutionStatus] ?? {
                      label: item.resolutionStatus || 'Chưa rõ',
                      badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
                    };
                    return (
                      <tr
                        key={item.orderId}
                        data-testid={`shortfall-row-${item.orderId}`}
                        className="hover:bg-slate-50/70 transition-colors"
                      >
                        <td className="px-4 py-3">
                          <div className="font-mono font-bold text-slate-900">{item.orderCode}</div>
                          <span
                            className={`mt-1 inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold ${typeMeta.badgeClass}`}
                          >
                            {typeMeta.label}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {item.shop ? (
                            <>
                              <div className="font-medium text-slate-900">{item.shop.fullName || '—'}</div>
                              <div className="text-[11px] text-slate-500 tabular-nums">
                                {item.shop.phone || '—'}
                              </div>
                            </>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {item.driver ? (
                            <>
                              <div className="font-medium text-slate-900">{item.driver.fullName || '—'}</div>
                              <div className="text-[11px] text-slate-500 tabular-nums">
                                {item.driver.licensePlate || item.driver.phone || '—'}
                              </div>
                            </>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums">
                          {formatVnd(item.driverCollectAmount)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-indigo-700 tabular-nums">
                          {item.podCodCollected !== null ? formatVnd(item.podCodCollected) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-rose-600 tabular-nums">
                          {formatVnd(item.shortfallAmount)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${statusMeta.badgeClass}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                            {statusMeta.label}
                          </span>
                          {item.shortfallResolution && (
                            <div className="text-[10px] text-slate-500 mt-1 font-mono">
                              {SHORTFALL_RESOLUTION_META[item.shortfallResolution]
                                ? item.shortfallResolution
                                : item.shortfallResolution}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[11px] text-slate-500 tabular-nums">
                          {item.shortfallResolvedAt
                            ? formatDateTime(item.shortfallResolvedAt)
                            : formatDateTime(item.updatedAt)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button
                            type="button"
                            data-testid={`btn-open-shortfall-${item.orderId}`}
                            onClick={() => setSelectedOrderId(item.orderId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold transition-colors"
                          >
                            <Eye size={13} />
                            {item.resolutionStatus === 'PENDING' ? 'Xem & Xử lý' : 'Chi tiết'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {data && data.totalPages > 1 && (
              <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                <span>
                  Trang {data.page} / {data.totalPages} · Tổng {data.total} đơn
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1 rounded border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
                  >
                    Trước
                  </button>
                  <button
                    type="button"
                    disabled={page >= data.totalPages}
                    onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                    className="px-3 py-1 rounded border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
                  >
                    Sau
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <ShortfallDetailModal
        orderId={selectedOrderId}
        onClose={() => setSelectedOrderId(null)}
        onResolved={async (msg) => {
          if (msg) {
            toast.success('Đã xử lý thiếu COD thành công', msg);
          }
          await loadShortfalls();
        }}
      />
    </div>
  );
}

export default withRoleGuard(AdminShortfallsPage, ['ADMIN'], '/dashboard');
