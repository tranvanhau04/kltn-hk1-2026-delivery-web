'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { PlusCircle, RefreshCw, Search } from 'lucide-react';
import { withRoleGuard } from '@/components/auth/withRoleGuard';
import { FinanceSubNav } from '@/components/finance/FinanceSubNav';
import { PayoutTable } from '@/components/finance/PayoutTable';
import {
  fetchAllPayouts,
  fetchFinanceShops,
  type FinanceShopUser,
  type PayoutRecord,
} from '@/lib/financeApi';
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

function AdminPayoutsListPage() {
  const [shops, setShops] = useState<FinanceShopUser[]>([]);
  const [items, setItems] = useState<PayoutRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedShopId, setSelectedShopId] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<CodPayoutStatus | ''>('');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    fetchFinanceShops()
      .then(setShops)
      .catch(() => setShops([]));
  }, []);

  const loadPayouts = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchAllPayouts({
        page,
        limit: 15,
        customerId: selectedShopId || undefined,
        status: selectedStatus || undefined,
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
  }, [page, selectedShopId, selectedStatus, appliedSearch]);

  useEffect(() => {
    void loadPayouts();
  }, [loadPayouts]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
  };

  return (
    <div className="max-w-7xl mx-auto">
      <FinanceSubNav
        mode="ADMIN"
        title="Quản lý phiếu chi COD"
        subtitle="Danh sách toàn bộ phiếu chi đối soát COD theo Shop, trạng thái xử lý và mã giao dịch."
        breadcrumbs={[
          { label: 'Bảng điều khiển', href: '/dashboard' },
          { label: 'Tài chính COD', href: '/dashboard/finance' },
          { label: 'Phiếu chi COD' },
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() => void loadPayouts()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới
            </button>
            <Link
              href="/dashboard/finance/payouts/create"
              id="btn-payouts-create-new"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#D92D20] hover:bg-[#B42318] text-white text-xs font-semibold shadow-xs transition-colors"
            >
              <PlusCircle size={14} /> Tạo phiếu chi COD
            </Link>
          </>
        }
      />

      {/* Filter Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-4 mb-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <form onSubmit={handleSearchSubmit} className="md:col-span-5 relative">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              id="input-payout-search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm mã phiếu chi, mã giao dịch, tên Shop (Enter)..."
              className="input-base pl-9 pr-20 h-9 text-xs w-full"
            />
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded bg-slate-900 text-white text-[11px] font-medium hover:bg-slate-800"
            >
              Tìm
            </button>
          </form>

          <div className="md:col-span-4">
            <select
              id="select-payout-shop"
              aria-label="Lọc theo Shop"
              value={selectedShopId}
              onChange={(e) => {
                setSelectedShopId(e.target.value);
                setPage(1);
              }}
              className="input-base h-9 text-xs w-full"
            >
              <option value="">Tất cả Shop / Khách hàng</option>
              {shops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.phone})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              id="select-payout-status"
              aria-label="Lọc theo trạng thái"
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value as CodPayoutStatus | '');
                setPage(1);
              }}
              className="input-base h-9 text-xs w-full"
            >
              <option value="">Tất cả trạng thái</option>
              {ALL_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {PAYOUT_STATUS_META[st].label} ({st})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-center justify-between"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => void loadPayouts()}
            className="font-semibold underline"
          >
            Thử lại
          </button>
        </div>
      )}

      <PayoutTable
        items={items}
        loading={loading}
        detailBasePath="/dashboard/finance/payouts"
        showShopColumn={true}
        showPaymentRef={true}
        page={page}
        totalPages={totalPages}
        total={total}
        onPageChange={setPage}
        emptyMessage="Không tìm thấy phiếu chi COD nào khớp bộ lọc."
      />
    </div>
  );
}

export default withRoleGuard(AdminPayoutsListPage, ['ADMIN'], '/dashboard');
