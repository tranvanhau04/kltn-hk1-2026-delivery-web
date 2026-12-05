'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, BookOpen, CheckCircle2, CreditCard, RefreshCw } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { FinanceSubNav } from '@/components/finance/FinanceSubNav';
import { FinanceSummaryCards, type FinanceKpiCardItem } from '@/components/finance/FinanceSummaryCards';
import { DebtLedgerTable } from '@/components/finance/DebtLedgerTable';
import { fetchShopDebtLedger, type ShopDebtLedgerResponse } from '@/lib/financeApi';
import {
  DEBT_ENTRY_TYPE_META,
  extractFinanceError,
  formatVnd,
  type ShopDebtEntryType,
} from '@/lib/financeUtils';

const ENTRY_TYPES: ShopDebtEntryType[] = [
  'DEBT_ACCRUED',
  'DEBT_DEDUCTED',
  'DEBT_REVERSED',
  'MANUAL_PAYMENT',
];

export default function CustomerDebtLedgerPage() {
  const { currentUser } = useApp();
  const customerId = currentUser?.id ?? '';

  const [data, setData] = useState<ShopDebtLedgerResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [entryType, setEntryType] = useState<ShopDebtEntryType | ''>('');
  const [page, setPage] = useState(1);

  const loadLedger = useCallback(async () => {
    if (!customerId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchShopDebtLedger(customerId, {
        page,
        limit: 15,
        entryType: entryType || undefined,
      });
      setData(res);
    } catch (err) {
      setErrorMsg(extractFinanceError(err).message);
    } finally {
      setLoading(false);
    }
  }, [customerId, page, entryType]);

  useEffect(() => {
    if (customerId) {
      void loadLedger();
    }
  }, [customerId, loadLedger]);

  const kpiItems: FinanceKpiCardItem[] = [
    {
      id: 'cust-debt-balance',
      label: 'Số dư công nợ hiện tại',
      value: formatVnd(data?.currentBalance ?? 0),
      hint: 'Số tiền cần cấn trừ hoặc thanh toán',
      icon: <BookOpen size={16} />,
      iconBg: 'bg-rose-50 text-rose-700',
      valueClass: (data?.currentBalance ?? 0) > 0 ? 'text-rose-600' : 'text-emerald-700',
    },
    {
      id: 'cust-debt-accrued',
      label: 'Tổng phát sinh nợ',
      value: formatVnd(data?.summary.totalAccrued ?? 0),
      hint: 'Phát sinh khi kỳ đối soát có số dư âm',
      icon: <AlertTriangle size={16} />,
      iconBg: 'bg-amber-50 text-amber-700',
    },
    {
      id: 'cust-debt-deducted',
      label: 'Đã khấu trừ qua COD',
      value: formatVnd(data?.summary.totalDeducted ?? 0),
      hint: 'Khấu trừ tự động từ các phiếu chi',
      icon: <CheckCircle2 size={16} />,
      iconBg: 'bg-emerald-50 text-emerald-700',
      valueClass: 'text-emerald-700',
    },
    {
      id: 'cust-debt-manual',
      label: 'Đã thanh toán thủ công',
      value: formatVnd(data?.summary.totalManualPaid ?? 0),
      hint: 'Thanh toán trực tiếp được Admin xác nhận',
      icon: <CreditCard size={16} />,
      iconBg: 'bg-indigo-50 text-indigo-700',
    },
  ];

  return (
    <div className="space-y-6">
      <FinanceSubNav
        mode="CUSTOMER"
        title="Sổ công nợ Shop"
        subtitle="Lịch sử biến động công nợ bất biến (append-only) liên kết với từng kỳ đối soát COD."
        breadcrumbs={[
          { label: 'Cổng Khách hàng', href: '/portal/orders' },
          { label: 'Tài chính & COD', href: '/portal/finance' },
          { label: 'Sổ công nợ' },
        ]}
        actions={
          <button
            type="button"
            onClick={() => void loadLedger()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới
          </button>
        }
      />

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
        >
          {errorMsg}
        </div>
      )}

      <FinanceSummaryCards items={kpiItems} loading={loading} />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Chi tiết bút toán ({data?.total ?? 0})
          </h2>
          <p className="text-xs text-slate-500">
            Chế độ chỉ đọc — mọi biến động công nợ đều có mã tham chiếu và thời điểm kiểm toán.
          </p>
        </div>
        <select
          aria-label="Lọc loại bút toán sổ công nợ"
          value={entryType}
          onChange={(e) => {
            setEntryType(e.target.value as ShopDebtEntryType | '');
            setPage(1);
          }}
          className="input-base h-9 text-xs sm:w-64"
        >
          <option value="">Tất cả loại bút toán</option>
          {ENTRY_TYPES.map((t) => (
            <option key={t} value={t}>
              {DEBT_ENTRY_TYPE_META[t].label}
            </option>
          ))}
        </select>
      </div>

      <DebtLedgerTable
        items={data?.items ?? []}
        loading={loading}
        payoutDetailBasePath="/portal/finance/payouts"
        page={data?.page ?? 1}
        totalPages={data?.totalPages ?? 1}
        total={data?.total ?? 0}
        onPageChange={setPage}
        emptyMessage="Tài khoản của bạn chưa có phát sinh công nợ nào."
      />
    </div>
  );
}
