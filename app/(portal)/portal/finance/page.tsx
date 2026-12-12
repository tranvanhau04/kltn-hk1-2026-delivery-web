'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Banknote,
  BookOpen,
  Clock,
  RefreshCw,
  Scale,
  Wallet,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { FinanceSubNav } from '@/components/finance/FinanceSubNav';
import { FinanceSummaryCards, type FinanceKpiCardItem } from '@/components/finance/FinanceSummaryCards';
import { PayoutTable } from '@/components/finance/PayoutTable';
import { EligibleOrdersTable } from '@/components/finance/EligibleOrdersTable';
import { PayoutStatusBadge } from '@/components/finance/PayoutStatusBadge';
import {
  fetchEligibleOrdersPreview,
  fetchShopDebtLedger,
  fetchShopPayouts,
  type EligibleOrdersPreviewResponse,
  type PayoutRecord,
  type ShopDebtLedgerResponse,
} from '@/lib/financeApi';
import { extractFinanceError, formatVnd } from '@/lib/financeUtils';
import { formatDateTime } from '@/lib/utils';

export default function CustomerFinanceDashboardPage() {
  const { currentUser } = useApp();
  const customerId = currentUser?.id ?? '';

  const [eligible, setEligible] = useState<EligibleOrdersPreviewResponse | null>(null);
  const [debtLedger, setDebtLedger] = useState<ShopDebtLedgerResponse | null>(null);
  const [payouts, setPayouts] = useState<PayoutRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadFinance = useCallback(async () => {
    if (!customerId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [eligibleRes, debtRes, payoutsRes] = await Promise.all([
        fetchEligibleOrdersPreview(customerId),
        fetchShopDebtLedger(customerId, { page: 1, limit: 5 }),
        fetchShopPayouts(customerId, { page: 1, limit: 50 }),
      ]);
      setEligible(eligibleRes);
      setDebtLedger(debtRes);
      setPayouts(payoutsRes.items ?? []);
    } catch (err) {
      setErrorMsg(extractFinanceError(err).message);
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  useEffect(() => {
    if (customerId) {
      void loadFinance();
    }
  }, [customerId, loadFinance]);

  const totalPaidOut = payouts
    .filter((p) => p.status === 'PAID')
    .reduce((acc, p) => acc + Number(p.netPayoutAmount || 0), 0);

  const latestPayout = payouts[0] ?? null;

  const kpiItems: FinanceKpiCardItem[] = [
    {
      id: 'customer-expected-cod',
      label: 'COD dự kiến nhận kỳ tới',
      value: formatVnd(eligible?.summary.netPayoutAmount ?? 0),
      hint: `${eligible?.orders.length ?? 0} đơn hàng đủ điều kiện đối soát`,
      icon: <Wallet size={16} />,
      iconBg: 'bg-rose-50 text-[#D92D20]',
      valueClass: 'text-slate-900',
    },
    {
      id: 'customer-paid-cod',
      label: 'COD đã thanh toán',
      value: formatVnd(totalPaidOut),
      hint: `${payouts.filter((p) => p.status === 'PAID').length} kỳ đã chuyển khoản thành công`,
      icon: <Banknote size={16} />,
      iconBg: 'bg-emerald-50 text-emerald-700',
      valueClass: 'text-emerald-700',
    },
    {
      id: 'customer-current-debt',
      label: 'Công nợ hiện tại',
      value: formatVnd(debtLedger?.currentBalance ?? 0),
      hint: 'Số dư từ Sổ công nợ Shop (append-only)',
      icon: <BookOpen size={16} />,
      iconBg: 'bg-amber-50 text-amber-700',
      valueClass: (debtLedger?.currentBalance ?? 0) > 0 ? 'text-rose-600' : 'text-slate-900',
    },
    {
      id: 'customer-debt-deducted',
      label: 'Số tiền đã khấu trừ công nợ',
      value: formatVnd(debtLedger?.summary.totalDeducted ?? 0),
      hint: 'Khấu trừ tự động từ COD các kỳ đối soát',
      icon: <Scale size={16} />,
      iconBg: 'bg-indigo-50 text-indigo-700',
    },
  ];

  return (
    <div className="space-y-6">
      <FinanceSubNav
        mode="CUSTOMER"
        title="Tài chính & Đối soát COD"
        subtitle="Theo dõi tiền thu hộ COD dự kiến nhận, lịch sử thanh toán và sổ công nợ minh bạch theo từng đơn hàng."
        breadcrumbs={[
          { label: 'Cổng Khách hàng', href: '/portal/orders' },
          { label: 'Tài chính & COD' },
        ]}
        actions={
          <button
            type="button"
            onClick={() => void loadFinance()}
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
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-center justify-between"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => void loadFinance()}
            className="font-semibold underline"
          >
            Thử lại
          </button>
        </div>
      )}

      <FinanceSummaryCards items={kpiItems} loading={loading} />

      {/* Latest Payout Highlight */}
      {!loading && latestPayout && (
        <div
          data-testid="customer-latest-payout-card"
          className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                <Clock size={13} /> Kỳ đối soát gần nhất
              </span>
              <span className="font-mono text-sm font-bold text-slate-900">{latestPayout.code}</span>
              <PayoutStatusBadge status={latestPayout.status} />
            </div>
            <p className="text-xs text-slate-500">
              {latestPayout.totalOrders} đơn hàng · Thực nhận:{' '}
              <strong className="text-emerald-700 tabular-nums">
                {formatVnd(latestPayout.netPayoutAmount)}
              </strong>
              {latestPayout.paymentReference ? (
                <>
                  {' '}
                  · Mã GD: <span className="font-mono text-slate-800">{latestPayout.paymentReference}</span>
                </>
              ) : null}{' '}
              · Tạo lúc {formatDateTime(latestPayout.createdAt)}
            </p>
          </div>
          <Link
            href={`/portal/finance/payouts/${latestPayout.id}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0"
          >
            Xem chi tiết phiếu <ArrowRight size={13} />
          </Link>
        </div>
      )}

      {/* Recent Payouts */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Lịch sử phiếu chi COD gần đây</h2>
            <p className="text-xs text-slate-500">Hiển thị tối đa 5 phiếu chi gần nhất của Shop.</p>
          </div>
          <Link
            href="/portal/finance/payouts"
            className="text-xs font-semibold text-[#D92D20] hover:underline"
          >
            Xem toàn bộ →
          </Link>
        </div>
        <PayoutTable
          items={payouts.slice(0, 5)}
          loading={loading}
          detailBasePath="/portal/finance/payouts"
          showShopColumn={false}
          showPaymentRef={true}
          emptyMessage="Bạn chưa có phiếu chi đối soát COD nào."
        />
      </div>

      {/* Eligible COD Orders waiting for next payout */}
      {!loading && eligible && eligible.orders.length > 0 && (
        <div className="space-y-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Đơn hàng chờ thanh toán kỳ tới ({eligible.orders.length})
            </h2>
            <p className="text-xs text-slate-500">
              Các đơn hàng đã đối soát xong tại Hub và sẵn sàng đưa vào kỳ đối soát kế tiếp.
            </p>
          </div>
          <EligibleOrdersTable orders={eligible.orders} selectable={false} />
        </div>
      )}
    </div>
  );
}
