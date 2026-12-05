'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { FinanceSubNav } from '@/components/finance/FinanceSubNav';
import { PayoutTable } from '@/components/finance/PayoutTable';
import { fetchShopPayouts, type PayoutRecord } from '@/lib/financeApi';
import {
  extractFinanceError,
  PAYOUT_STATUS_META,
  type CodPayoutStatus,
} from '@/lib/financeUtils';

const ALL_STATUSES: CodPayoutStatus[] = [
  'DRAFT',
  'CONFIRMED',
  'PAID',
  'SETTLED_DEBT_OFFSET',
  'DEBT_CARRIED_FORWARD',
  'CANCELLED',
];

export default function CustomerPayoutHistoryPage() {
  const { currentUser } = useApp();
  const customerId = currentUser?.id ?? '';

  const [items, setItems] = useState<PayoutRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<CodPayoutStatus | ''>('');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const loadPayouts = useCallback(async () => {
    if (!customerId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchShopPayouts(customerId, {
        page,
        limit: 15,
        status: statusFilter || undefined,
        search: appliedSearch || undefined,
      });
      setItems(res.items ?? []);
      setTotal(res.total ?? 0);
      setTotalPages(res.totalPages ?? 1);
    } catch (err) {
      setErrorMsg(extractFinanceError(err).message);
    } finally {
      setLoading(false);
    }
  }, [customerId, page, statusFilter, appliedSearch]);

  useEffect(() => {
    if (customerId) {
      void loadPayouts();
    }
  }, [customerId, loadPayouts]);

  return (
    <div>
      <FinanceSubNav
        mode="CUSTOMER"
        title="Lịch sử thanh toán COD"
        subtitle="Danh sách các phiếu chi đối soát COD và mã giao dịch chuyển khoản thuộc tài khoản của bạn."
        breadcrumbs={[
          { label: 'Cổng Khách hàng', href: '/portal/orders' },
          { label: 'Tài chính & COD', href: '/portal/finance' },
          { label: 'Lịch sử thanh toán' },
        ]}
        actions={
          <button
            type="button"
            onClick={() => void loadPayouts()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới
          </button>
        }
      />

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-4 mb-5">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setAppliedSearch(searchInput.trim());
            }}
            className="sm:col-span-7 relative"
          >
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm mã phiếu chi hoặc mã giao dịch chuyển khoản..."
              className="input-base pl-9 pr-20 h-9 text-xs w-full"
            />
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded bg-slate-900 text-white text-[11px] font-medium hover:bg-slate-800"
            >
              Tìm
            </button>
          </form>

          <div className="sm:col-span-5">
            <select
              aria-label="Lọc trạng thái phiếu chi"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as CodPayoutStatus | '');
                setPage(1);
              }}
              className="input-base h-9 text-xs w-full"
            >
              <option value="">Tất cả trạng thái</option>
              {ALL_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {PAYOUT_STATUS_META[st].label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
        >
          {errorMsg}
        </div>
      )}

      <PayoutTable
        items={items}
        loading={loading}
        detailBasePath="/portal/finance/payouts"
        showShopColumn={false}
        showPaymentRef={true}
        page={page}
        totalPages={totalPages}
        total={total}
        onPageChange={setPage}
        emptyMessage="Chưa có phiếu chi thanh toán COD nào."
      />
    </div>
  );
}
