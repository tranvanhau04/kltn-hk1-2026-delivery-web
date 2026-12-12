'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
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

const TERMINAL_STATUSES: CodPayoutStatus[] = [
  'PAID',
  'SETTLED_DEBT_OFFSET',
  'DEBT_CARRIED_FORWARD',
  'CANCELLED',
];

function AdminSettlementHistoryPage() {
  const [shops, setShops] = useState<FinanceShopUser[]>([]);
  const [items, setItems] = useState<PayoutRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedShopId, setSelectedShopId] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<CodPayoutStatus | 'ALL_FINALIZED'>(
    'ALL_FINALIZED',
  );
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

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchAllPayouts({
        page,
        limit: selectedStatus === 'ALL_FINALIZED' ? 50 : 15,
        customerId: selectedShopId || undefined,
        status: selectedStatus === 'ALL_FINALIZED' ? undefined : selectedStatus,
        search: appliedSearch || undefined,
      });

      if (selectedStatus === 'ALL_FINALIZED') {
        const finalized = (res.items ?? []).filter((p) =>
          TERMINAL_STATUSES.includes(p.status),
        );
        setItems(finalized);
        setTotal(finalized.length);
        setTotalPages(1);
      } else {
        setItems(res.items ?? []);
        setTotal(res.total ?? 0);
        setTotalPages(res.totalPages ?? 1);
      }
    } catch (err) {
      setErrorMsg(extractFinanceError(err).message);
    } finally {
      setLoading(false);
    }
  }, [page, selectedShopId, selectedStatus, appliedSearch]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const statusTabs = useMemo(
    () => [
      { key: 'ALL_FINALIZED' as const, label: 'Tất cả đã kết thúc' },
      ...TERMINAL_STATUSES.map((st) => ({
        key: st,
        label: PAYOUT_STATUS_META[st].label,
      })),
    ],
    [],
  );

  return (
    <div className="max-w-7xl mx-auto">
      <FinanceSubNav
        mode="ADMIN"
        title="Lịch sử đối soát COD"
        subtitle="Tra cứu các kỳ đối soát đã hoàn tất thanh toán, cấn trừ công nợ, chuyển nợ kỳ sau hoặc đã hủy."
        breadcrumbs={[
          { label: 'Bảng điều khiển', href: '/dashboard' },
          { label: 'Tài chính COD', href: '/dashboard/finance' },
          { label: 'Lịch sử đối soát' },
        ]}
        actions={
          <button
            type="button"
            onClick={() => void loadHistory()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới
          </button>
        }
      />

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-4 mb-5 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {statusTabs.map((tab) => {
            const active = selectedStatus === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setSelectedStatus(tab.key);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setAppliedSearch(searchInput.trim());
            }}
            className="md:col-span-7 relative"
          >
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm mã phiếu chi, mã giao dịch chuyển khoản, tên Shop..."
              className="input-base pl-9 pr-20 h-9 text-xs w-full"
            />
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded bg-slate-900 text-white text-[11px] font-medium hover:bg-slate-800"
            >
              Tìm
            </button>
          </form>

          <div className="md:col-span-5">
            <select
              aria-label="Lọc lịch sử đối soát theo Shop"
              value={selectedShopId}
              onChange={(e) => {
                setSelectedShopId(e.target.value);
                setPage(1);
              }}
              className="input-base h-9 text-xs w-full"
            >
              <option value="">Tất cả Shop</option>
              {shops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.phone})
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
        detailBasePath="/dashboard/finance/payouts"
        showShopColumn={true}
        showPaymentRef={true}
        page={page}
        totalPages={totalPages}
        total={total}
        onPageChange={setPage}
        emptyMessage="Chưa có lịch sử đối soát hoàn tất nào."
      />
    </div>
  );
}

export default withRoleGuard(AdminSettlementHistoryPage, ['ADMIN'], '/dashboard');
