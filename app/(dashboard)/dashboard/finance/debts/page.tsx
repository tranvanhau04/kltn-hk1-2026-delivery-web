'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  CreditCard,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import { withRoleGuard } from '@/components/auth/withRoleGuard';
import { FinanceSubNav } from '@/components/finance/FinanceSubNav';
import { FinanceSummaryCards, type FinanceKpiCardItem } from '@/components/finance/FinanceSummaryCards';
import { DebtLedgerTable } from '@/components/finance/DebtLedgerTable';
import { RecordDebtPaymentDialog } from '@/components/finance/PayoutActionDialogs';
import {
  fetchFinanceShops,
  fetchShopDebtLedger,
  recordManualShopDebtPayment,
  type FinanceShopUser,
  type ShopDebtLedgerResponse,
} from '@/lib/financeApi';
import {
  DEBT_ENTRY_TYPE_META,
  extractFinanceError,
  formatVnd,
  type ShopDebtEntryType,
} from '@/lib/financeUtils';
import { useToast } from '@/context/ToastContext';

interface ShopDebtSummaryRow {
  shop: FinanceShopUser;
  currentBalance: number;
  totalAccrued: number;
  totalDeducted: number;
  totalManualPaid: number;
  entryCount: number;
}

const ENTRY_TYPES: ShopDebtEntryType[] = [
  'DEBT_ACCRUED',
  'DEBT_DEDUCTED',
  'DEBT_REVERSED',
  'MANUAL_PAYMENT',
];

function AdminShopDebtsPage() {
  const toast = useToast();

  const [shopRows, setShopRows] = useState<ShopDebtSummaryRow[]>([]);
  const [loadingShops, setLoadingShops] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [onlyWithDebt, setOnlyWithDebt] = useState(false);
  const [selectedShopId, setSelectedShopId] = useState<string>('');

  const [ledgerData, setLedgerData] = useState<ShopDebtLedgerResponse | null>(null);
  const [loadingLedger, setLoadingLedger] = useState(false);
  const [entryTypeFilter, setEntryTypeFilter] = useState<ShopDebtEntryType | ''>('');
  const [ledgerPage, setLedgerPage] = useState(1);

  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [submittingPayment, setSubmittingPayment] = useState(false);

  const loadShopsDirectory = useCallback(async () => {
    setLoadingShops(true);
    setErrorMsg(null);
    try {
      const shops = await fetchFinanceShops();
      const rows = await Promise.all(
        shops.map(async (shop): Promise<ShopDebtSummaryRow> => {
          try {
            const res = await fetchShopDebtLedger(shop.id, { page: 1, limit: 1 });
            return {
              shop,
              currentBalance: Number(res.currentBalance || 0),
              totalAccrued: Number(res.summary?.totalAccrued || 0),
              totalDeducted: Number(res.summary?.totalDeducted || 0),
              totalManualPaid: Number(res.summary?.totalManualPaid || 0),
              entryCount: Number(res.summary?.entryCount || 0),
            };
          } catch {
            return {
              shop,
              currentBalance: 0,
              totalAccrued: 0,
              totalDeducted: 0,
              totalManualPaid: 0,
              entryCount: 0,
            };
          }
        }),
      );
      rows.sort((a, b) => b.currentBalance - a.currentBalance || b.entryCount - a.entryCount);
      setShopRows(rows);
      setSelectedShopId((prev) => prev || rows[0]?.shop.id || '');
    } catch (err) {
      setErrorMsg(extractFinanceError(err).message);
    } finally {
      setLoadingShops(false);
    }
  }, []);

  useEffect(() => {
    void loadShopsDirectory();
  }, [loadShopsDirectory]);

  const loadSelectedLedger = useCallback(async () => {
    if (!selectedShopId) {
      setLedgerData(null);
      return;
    }
    setLoadingLedger(true);
    try {
      const res = await fetchShopDebtLedger(selectedShopId, {
        page: ledgerPage,
        limit: 15,
        entryType: entryTypeFilter || undefined,
      });
      setLedgerData(res);
    } catch (err) {
      toast.error('Không thể tải sổ công nợ Shop', extractFinanceError(err).message);
    } finally {
      setLoadingLedger(false);
    }
  }, [selectedShopId, ledgerPage, entryTypeFilter, toast]);

  useEffect(() => {
    void loadSelectedLedger();
  }, [loadSelectedLedger]);

  const filteredShops = useMemo(() => {
    return shopRows.filter((row) => {
      if (onlyWithDebt && row.currentBalance <= 0) return false;
      if (!searchTerm.trim()) return true;
      const q = searchTerm.trim().toLowerCase();
      return (
        row.shop.fullName.toLowerCase().includes(q) ||
        row.shop.phone.toLowerCase().includes(q) ||
        (row.shop.email || '').toLowerCase().includes(q)
      );
    });
  }, [shopRows, onlyWithDebt, searchTerm]);

  const totals = useMemo(() => {
    return shopRows.reduce(
      (acc, r) => ({
        totalBalance: acc.totalBalance + r.currentBalance,
        shopsWithDebt: acc.shopsWithDebt + (r.currentBalance > 0 ? 1 : 0),
        totalAccrued: acc.totalAccrued + r.totalAccrued,
        totalSettled: acc.totalSettled + r.totalDeducted + r.totalManualPaid,
      }),
      { totalBalance: 0, shopsWithDebt: 0, totalAccrued: 0, totalSettled: 0 },
    );
  }, [shopRows]);

  const kpiItems: FinanceKpiCardItem[] = [
    {
      id: 'debt-total-balance',
      label: 'Tổng dư nợ Shop hiện tại',
      value: formatVnd(totals.totalBalance),
      hint: 'Tổng số dư dương trên Sổ công nợ',
      icon: <BookOpen size={16} />,
      iconBg: 'bg-rose-50 text-rose-700',
      valueClass: totals.totalBalance > 0 ? 'text-rose-600' : 'text-slate-900',
    },
    {
      id: 'debt-shop-count',
      label: 'Shop đang có công nợ',
      value: `${totals.shopsWithDebt} / ${shopRows.length}`,
      hint: 'Shop có số dư công nợ > 0 ₫',
      icon: <Users size={16} />,
      iconBg: 'bg-amber-50 text-amber-700',
    },
    {
      id: 'debt-total-accrued',
      label: 'Tổng nợ đã phát sinh',
      value: formatVnd(totals.totalAccrued),
      hint: 'Cộng dồn bút toán DEBT_ACCRUED',
      icon: <AlertTriangle size={16} />,
      iconBg: 'bg-slate-100 text-slate-700',
    },
    {
      id: 'debt-total-settled',
      label: 'Tổng đã thu & khấu trừ',
      value: formatVnd(totals.totalSettled),
      hint: 'Khấu trừ COD + thanh toán thủ công',
      icon: <CheckCircle2 size={16} />,
      iconBg: 'bg-emerald-50 text-emerald-700',
      valueClass: 'text-emerald-700',
    },
  ];

  const handleRecordPayment = async (payload: {
    amount: number;
    referenceCode: string;
    note: string;
  }) => {
    if (!selectedShopId) return;
    setSubmittingPayment(true);
    try {
      const res = await recordManualShopDebtPayment(selectedShopId, payload);
      toast.success('Đã ghi nhận thanh toán công nợ', res.message);
      setPaymentDialogOpen(false);
      await Promise.all([loadSelectedLedger(), loadShopsDirectory()]);
    } catch (err) {
      toast.error('Không thể ghi nhận thanh toán công nợ', extractFinanceError(err).message);
    } finally {
      setSubmittingPayment(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto">
      <FinanceSubNav
        mode="ADMIN"
        title="Quản lý Công nợ Shop"
        subtitle="Theo dõi số dư công nợ, lịch sử bút toán append-only và ghi nhận Shop thanh toán công nợ."
        breadcrumbs={[
          { label: 'Bảng điều khiển', href: '/dashboard' },
          { label: 'Tài chính COD', href: '/dashboard/finance' },
          { label: 'Công nợ Shop' },
        ]}
        actions={
          <button
            type="button"
            onClick={() => {
              void loadShopsDirectory();
              void loadSelectedLedger();
            }}
            disabled={loadingShops}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw size={14} className={loadingShops ? 'animate-spin' : ''} /> Làm mới
          </button>
        }
      />

      {errorMsg && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
        >
          {errorMsg}
        </div>
      )}

      <FinanceSummaryCards items={kpiItems} loading={loadingShops} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6">
        {/* Left Shop Selector List */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col">
          <div className="p-4 border-b border-slate-200 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Danh sách Shop ({filteredShops.length})</h2>
            <div className="relative">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm tên Shop hoặc SĐT..."
                className="input-base pl-9 h-9 text-xs w-full"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyWithDebt}
                onChange={(e) => setOnlyWithDebt(e.target.checked)}
                className="rounded border-slate-300 text-[#D92D20] focus:ring-[#D92D20]"
              />
              Chỉ hiển thị Shop đang có công nợ (&gt; 0 ₫)
            </label>
          </div>

          <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
            {loadingShops ? (
              <div className="p-4 space-y-2.5 animate-pulse">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-14 bg-slate-100 rounded-lg" />
                ))}
              </div>
            ) : filteredShops.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Không có Shop nào khớp điều kiện lọc.
              </div>
            ) : (
              filteredShops.map((row) => {
                const active = row.shop.id === selectedShopId;
                return (
                  <button
                    key={row.shop.id}
                    type="button"
                    data-testid={`shop-debt-item-${row.shop.id}`}
                    onClick={() => {
                      setSelectedShopId(row.shop.id);
                      setLedgerPage(1);
                    }}
                    className={`w-full text-left px-4 py-3.5 transition-colors flex items-center justify-between gap-2 ${
                      active ? 'bg-rose-50/70 border-l-2 border-[#D92D20]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{row.shop.fullName}</p>
                      <p className="text-[11px] text-slate-500 truncate">{row.shop.phone}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">{row.entryCount} bút toán</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`text-xs font-bold tabular-nums ${
                          row.currentBalance > 0 ? 'text-rose-600' : 'text-emerald-700'
                        }`}
                      >
                        {formatVnd(row.currentBalance)}
                      </p>
                      <p className="text-[10px] text-slate-400">Dư nợ</p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Selected Shop Debt Ledger */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {ledgerData?.customer.fullName || 'Chọn Shop để xem Sổ công nợ'}
                </h2>
                {ledgerData && (
                  <p className="text-xs text-slate-500 mt-0.5">
                    {ledgerData.customer.phone}
                    {ledgerData.customer.email ? ` · ${ledgerData.customer.email}` : ''}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-3">
                {ledgerData && (
                  <div className="text-right">
                    <p className="text-[11px] text-slate-500 uppercase font-semibold">Số dư hiện tại</p>
                    <p
                      data-testid="selected-shop-debt-balance"
                      className={`text-lg font-bold tabular-nums ${
                        ledgerData.currentBalance > 0 ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      {formatVnd(ledgerData.currentBalance)}
                    </p>
                  </div>
                )}
                <button
                  type="button"
                  id="btn-open-record-debt-payment"
                  disabled={!ledgerData || ledgerData.currentBalance <= 0}
                  onClick={() => setPaymentDialogOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                >
                  <CreditCard size={14} /> Ghi nhận thanh toán công nợ
                </button>
              </div>
            </div>

            {ledgerData && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-4 border-t border-slate-100 text-xs">
                <div className="p-2.5 rounded-lg bg-slate-50">
                  <p className="text-slate-500 text-[11px]">Phát sinh nợ</p>
                  <p className="font-bold text-rose-600 tabular-nums mt-0.5">
                    {formatVnd(ledgerData.summary.totalAccrued)}
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50">
                  <p className="text-slate-500 text-[11px]">Khấu trừ COD</p>
                  <p className="font-bold text-emerald-700 tabular-nums mt-0.5">
                    {formatVnd(ledgerData.summary.totalDeducted)}
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50">
                  <p className="text-slate-500 text-[11px]">Shop trả thủ công</p>
                  <p className="font-bold text-indigo-700 tabular-nums mt-0.5">
                    {formatVnd(ledgerData.summary.totalManualPaid)}
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50">
                  <p className="text-slate-500 text-[11px]">Lọc loại bút toán</p>
                  <select
                    aria-label="Lọc loại bút toán công nợ"
                    value={entryTypeFilter}
                    onChange={(e) => {
                      setEntryTypeFilter(e.target.value as ShopDebtEntryType | '');
                      setLedgerPage(1);
                    }}
                    className="mt-1 w-full bg-white border border-slate-200 rounded px-2 py-1 text-[11px]"
                  >
                    <option value="">Tất cả loại</option>
                    {ENTRY_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {DEBT_ENTRY_TYPE_META[t].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          <DebtLedgerTable
            items={ledgerData?.items ?? []}
            loading={loadingLedger}
            payoutDetailBasePath="/dashboard/finance/payouts"
            page={ledgerData?.page ?? 1}
            totalPages={ledgerData?.totalPages ?? 1}
            total={ledgerData?.total ?? 0}
            onPageChange={setLedgerPage}
            emptyMessage="Shop này chưa có bút toán công nợ nào."
          />
        </div>
      </div>

      {ledgerData && (
        <RecordDebtPaymentDialog
          isOpen={paymentDialogOpen}
          onClose={() => setPaymentDialogOpen(false)}
          shopName={ledgerData.customer.fullName}
          currentBalance={ledgerData.currentBalance}
          submitting={submittingPayment}
          onSubmit={handleRecordPayment}
        />
      )}
    </div>
  );
}

export default withRoleGuard(AdminShopDebtsPage, ['ADMIN'], '/dashboard');
