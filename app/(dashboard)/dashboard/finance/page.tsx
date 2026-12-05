'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  BookOpen,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  History,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  Truck,
  Wallet,
} from 'lucide-react';
import { withRoleGuard } from '@/components/auth/withRoleGuard';
import { FinanceSubNav } from '@/components/finance/FinanceSubNav';
import { FinanceSummaryCards, type FinanceKpiCardItem } from '@/components/finance/FinanceSummaryCards';
import { PayoutTable } from '@/components/finance/PayoutTable';
import {
  fetchAllPayouts,
  fetchFinanceShops,
  fetchShopDebtLedger,
  fetchShortfallsSummary,
  type PayoutRecord,
} from '@/lib/financeApi';
import { extractFinanceError, formatVnd } from '@/lib/financeUtils';

interface DashboardStats {
  totalCodSettled: number;
  totalShippingFee: number;
  totalReturnFee: number;
  totalShopDebt: number;
  totalPaidOut: number;
  pendingPayoutCount: number;
  completedPayoutCount: number;
  shopsWithDebtCount: number;
  totalShopsCount: number;
  pendingShortfallCount: number;
}

const INITIAL_STATS: DashboardStats = {
  totalCodSettled: 0,
  totalShippingFee: 0,
  totalReturnFee: 0,
  totalShopDebt: 0,
  totalPaidOut: 0,
  pendingPayoutCount: 0,
  completedPayoutCount: 0,
  shopsWithDebtCount: 0,
  totalShopsCount: 0,
  pendingShortfallCount: 0,
};

function AdminFinanceDashboardPage() {
  const [stats, setStats] = useState<DashboardStats>(INITIAL_STATS);
  const [recentPayouts, setRecentPayouts] = useState<PayoutRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [payoutsRes, shops, shortfallsRes] = await Promise.all([
        fetchAllPayouts({ page: 1, limit: 100 }),
        fetchFinanceShops(),
        fetchShortfallsSummary().catch(() => ({
          success: true,
          total: 0,
          summary: { pendingCount: 0, resolvedCount: 0 },
        })),
      ]);

      const allPayouts = payoutsRes.items ?? [];
      setRecentPayouts(allPayouts.slice(0, 8));

      // Fetch live Shop Debt Ledger balances across Shops (capped cleanly)
      const debtSnapshots = await Promise.all(
        shops.map((shop) =>
          fetchShopDebtLedger(shop.id, { page: 1, limit: 1 })
            .then((res) => Number(res.currentBalance || 0))
            .catch(() => 0),
        ),
      );

      let totalCodSettled = 0;
      let totalShippingFee = 0;
      let totalReturnFee = 0;
      let totalPaidOut = 0;
      let pendingPayoutCount = 0;
      let completedPayoutCount = 0;

      for (const p of allPayouts) {
        if (p.status !== 'CANCELLED') {
          totalCodSettled += Number(p.totalCodCollected || 0);
          totalShippingFee += Number(p.totalShippingFee || 0);
          totalReturnFee += Number(p.totalReturnFee || 0);
        }
        if (p.status === 'DRAFT' || p.status === 'CONFIRMED') {
          pendingPayoutCount += 1;
        }
        if (
          p.status === 'PAID' ||
          p.status === 'SETTLED_DEBT_OFFSET' ||
          p.status === 'DEBT_CARRIED_FORWARD'
        ) {
          completedPayoutCount += 1;
        }
        if (p.status === 'PAID') {
          totalPaidOut += Number(p.netPayoutAmount || 0);
        }
      }

      const totalShopDebt = debtSnapshots.reduce((acc, bal) => acc + bal, 0);
      const shopsWithDebtCount = debtSnapshots.filter((bal) => bal > 0).length;

      setStats({
        totalCodSettled,
        totalShippingFee,
        totalReturnFee,
        totalShopDebt,
        totalPaidOut,
        pendingPayoutCount,
        completedPayoutCount,
        shopsWithDebtCount,
        totalShopsCount: shops.length,
        pendingShortfallCount: shortfallsRes.summary?.pendingCount ?? 0,
      });
    } catch (err) {
      setErrorMsg(extractFinanceError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const kpiItems: FinanceKpiCardItem[] = [
    {
      id: 'total-cod',
      label: 'Tổng COD đã quyết toán',
      value: formatVnd(stats.totalCodSettled),
      hint: 'Tổng COD các phiếu chi đang hiệu lực',
      icon: <Wallet size={16} />,
      iconBg: 'bg-slate-100 text-slate-800',
    },
    {
      id: 'total-shipping-fee',
      label: 'Tổng phí vận chuyển',
      value: formatVnd(stats.totalShippingFee),
      hint: 'Phí giao hàng + bảo hiểm khấu trừ',
      icon: <Truck size={16} />,
      iconBg: 'bg-blue-50 text-blue-700',
    },
    {
      id: 'total-return-fee',
      label: 'Tổng phí hoàn hàng',
      value: formatVnd(stats.totalReturnFee),
      hint: '50% cước phí các đơn hoàn',
      icon: <RotateCcw size={16} />,
      iconBg: 'bg-amber-50 text-amber-700',
    },
    {
      id: 'total-shop-debt',
      label: 'Tổng công nợ Shop',
      value: formatVnd(stats.totalShopDebt),
      hint: `${stats.shopsWithDebtCount} / ${stats.totalShopsCount} Shop đang có công nợ`,
      icon: <BookOpen size={16} />,
      iconBg: 'bg-rose-50 text-rose-700',
      valueClass: stats.totalShopDebt > 0 ? 'text-rose-600' : 'text-slate-900',
    },
    {
      id: 'total-paid-out',
      label: 'Tổng tiền đã thanh toán',
      value: formatVnd(stats.totalPaidOut),
      hint: 'Tổng chuyển khoản thực tế (PAID)',
      icon: <Banknote size={16} />,
      iconBg: 'bg-emerald-50 text-emerald-700',
      valueClass: 'text-emerald-700',
    },
    {
      id: 'pending-payouts',
      label: 'Phiếu chi đang chờ xử lý',
      value: String(stats.pendingPayoutCount),
      hint: 'Trạng thái Nháp & Đã xác nhận',
      icon: <Clock size={16} />,
      iconBg: 'bg-indigo-50 text-indigo-700',
    },
    {
      id: 'completed-payouts',
      label: 'Phiếu chi đã tất toán',
      value: String(stats.completedPayoutCount),
      hint: 'Đã thanh toán / Cấn trừ / Chuyển nợ',
      icon: <CheckCircle2 size={16} />,
      iconBg: 'bg-teal-50 text-teal-700',
    },
    {
      id: 'shops-with-debt',
      label: 'Shop đang có công nợ',
      value: String(stats.shopsWithDebtCount),
      hint:
        stats.pendingShortfallCount > 0
          ? `${stats.pendingShortfallCount} ca thu thiếu COD chờ duyệt`
          : 'Không có ca thu thiếu COD tồn đọng',
      icon: <AlertTriangle size={16} />,
      iconBg:
        stats.pendingShortfallCount > 0
          ? 'bg-amber-50 text-amber-700'
          : 'bg-slate-50 text-slate-700',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto">
      <FinanceSubNav
        mode="ADMIN"
        title="Tổng quan Tài chính COD"
        subtitle="Theo dõi dòng tiền COD, phiếu chi đối soát Shop và sổ công nợ kế toán theo thời gian thực."
        breadcrumbs={[
          { label: 'Bảng điều khiển', href: '/dashboard' },
          { label: 'Tài chính COD' },
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() => void loadDashboard()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới
            </button>
            <Link
              href="/dashboard/finance/payouts/create"
              id="btn-dashboard-create-payout"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#D92D20] hover:bg-[#B42318] text-white text-xs font-semibold shadow-xs transition-colors"
            >
              <PlusCircle size={14} /> Tạo phiếu chi COD
            </Link>
          </>
        }
      />

      {errorMsg && (
        <div
          role="alert"
          className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-center justify-between gap-3"
        >
          <span>Không thể tải dữ liệu tổng quan tài chính: {errorMsg}</span>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="font-semibold underline shrink-0"
          >
            Thử lại
          </button>
        </div>
      )}

      <FinanceSummaryCards items={kpiItems} loading={loading} />

      {/* Quick Navigation Cards */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mt-6">
        <Link
          href="/dashboard/finance/shortfalls"
          id="btn-dashboard-shortfalls"
          className="group bg-white rounded-xl border border-slate-200/80 p-4 hover:border-amber-400 hover:shadow-sm transition-all flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <AlertTriangle size={18} />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900">Xử lý thiếu COD</p>
              <p className="text-[11px] text-slate-500">
                {stats.pendingShortfallCount > 0
                  ? `${stats.pendingShortfallCount} đơn chờ duyệt`
                  : 'Kiểm tra & phân bổ'}
              </p>
            </div>
          </div>
          <ArrowRight size={15} className="text-slate-400 group-hover:text-amber-700" />
        </Link>

        <Link
          href="/dashboard/finance/payouts/create"
          className="group bg-white rounded-xl border border-slate-200/80 p-4 hover:border-[#D92D20]/40 hover:shadow-sm transition-all flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-rose-50 text-[#D92D20] flex items-center justify-center shrink-0">
              <PlusCircle size={18} />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900">Tạo phiếu chi COD</p>
              <p className="text-[11px] text-slate-500">Chọn đơn đủ điều kiện</p>
            </div>
          </div>
          <ArrowRight size={15} className="text-slate-400 group-hover:text-[#D92D20]" />
        </Link>

        <Link
          href="/dashboard/finance/payouts"
          className="group bg-white rounded-xl border border-slate-200/80 p-4 hover:border-slate-300 hover:shadow-sm transition-all flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
              <FileSpreadsheet size={18} />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900">Quản lý phiếu chi</p>
              <p className="text-[11px] text-slate-500">Duyệt, chuyển khoản, hủy</p>
            </div>
          </div>
          <ArrowRight size={15} className="text-slate-400 group-hover:text-slate-900" />
        </Link>

        <Link
          href="/dashboard/finance/debts"
          className="group bg-white rounded-xl border border-slate-200/80 p-4 hover:border-slate-300 hover:shadow-sm transition-all flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <BookOpen size={18} />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900">Công nợ Shop</p>
              <p className="text-[11px] text-slate-500">Sổ cái & ghi nhận thu nợ</p>
            </div>
          </div>
          <ArrowRight size={15} className="text-slate-400 group-hover:text-slate-900" />
        </Link>

        <Link
          href="/dashboard/finance/settlements"
          className="group bg-white rounded-xl border border-slate-200/80 p-4 hover:border-slate-300 hover:shadow-sm transition-all flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <History size={18} />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900">Lịch sử đối soát</p>
              <p className="text-[11px] text-slate-500">Các kỳ đã tất toán</p>
            </div>
          </div>
          <ArrowRight size={15} className="text-slate-400 group-hover:text-slate-900" />
        </Link>
      </div>

      {/* Recent Payouts */}
      <div className="mt-6 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Phiếu chi COD gần đây</h2>
            <p className="text-xs text-slate-500">
              Hiển thị 8 phiếu chi mới nhất từ hệ thống đối soát Backend.
            </p>
          </div>
          <Link
            href="/dashboard/finance/payouts"
            className="text-xs font-semibold text-[#D92D20] hover:underline"
          >
            Xem tất cả →
          </Link>
        </div>

        <PayoutTable
          items={recentPayouts}
          loading={loading}
          detailBasePath="/dashboard/finance/payouts"
          showShopColumn={true}
          showPaymentRef={true}
          emptyMessage="Chưa có phiếu chi COD nào được khởi tạo."
        />
      </div>
    </div>
  );
}

export default withRoleGuard(AdminFinanceDashboardPage, ['ADMIN'], '/dashboard');
