'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ExternalLink,
  Loader2,
  PlusCircle,
  RefreshCw,
} from 'lucide-react';
import { withRoleGuard } from '@/components/auth/withRoleGuard';
import { Modal } from '@/components/common/Modal';
import { FinanceSubNav } from '@/components/finance/FinanceSubNav';
import { EligibleOrdersTable } from '@/components/finance/EligibleOrdersTable';
import {
  createCodPayout,
  fetchEligibleOrdersPreview,
  fetchFinanceShops,
  type EligibleOrdersPreviewResponse,
  type FinanceShopUser,
} from '@/lib/financeApi';
import { extractFinanceError, formatSignedVnd, formatVnd } from '@/lib/financeUtils';
import { useToast } from '@/context/ToastContext';

function AdminCreatePayoutPage() {
  const router = useRouter();
  const toast = useToast();

  const [shops, setShops] = useState<FinanceShopUser[]>([]);
  const [loadingShops, setLoadingShops] = useState(true);
  const [selectedShopId, setSelectedShopId] = useState('');

  const [preview, setPreview] = useState<EligibleOrdersPreviewResponse | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [conflictBanner, setConflictBanner] = useState<string | null>(null);

  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState('');

  const [bankName, setBankName] = useState('');
  const [bankAccountNo, setBankAccountNo] = useState('');
  const [bankAccountHolder, setBankAccountHolder] = useState('');

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let mounted = true;
    setLoadingShops(true);
    fetchFinanceShops()
      .then((list) => {
        if (!mounted) return;
        setShops(list);
        const queryShopId =
          typeof window !== 'undefined'
            ? new URLSearchParams(window.location.search).get('customerId')
            : null;
        if (queryShopId && list.some((s) => s.id === queryShopId)) {
          setSelectedShopId(queryShopId);
        }
      })
      .catch((err) => {
        if (!mounted) return;
        setErrorMsg(extractFinanceError(err).message);
      })
      .finally(() => {
        if (mounted) setLoadingShops(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const loadPreview = useCallback(async (shopId: string) => {
    if (!shopId) {
      setPreview(null);
      setSelectedOrderIds([]);
      return;
    }
    setLoadingPreview(true);
    setErrorMsg(null);
    setConflictBanner(null);
    try {
      const res = await fetchEligibleOrdersPreview(shopId);
      setPreview(res);
      setSelectedOrderIds(res.orders.map((o) => o.orderId));
      setSearchTerm('');
    } catch (err) {
      setPreview(null);
      setSelectedOrderIds([]);
      setErrorMsg(extractFinanceError(err).message);
    } finally {
      setLoadingPreview(false);
    }
  }, []);

  useEffect(() => {
    if (selectedShopId) {
      void loadPreview(selectedShopId);
    } else {
      setPreview(null);
      setSelectedOrderIds([]);
    }
  }, [selectedShopId, loadPreview]);

  const handleToggleOrder = (orderId: string) => {
    setSelectedOrderIds((prev) =>
      prev.includes(orderId) ? prev.filter((id) => id !== orderId) : [...prev, orderId],
    );
  };

  const handleToggleAll = (checked: boolean) => {
    if (!preview) return;
    const filteredIds = searchTerm.trim()
      ? preview.orders
          .filter((o) => o.orderCode.toLowerCase().includes(searchTerm.trim().toLowerCase()))
          .map((o) => o.orderId)
      : preview.orders.map((o) => o.orderId);

    if (checked) {
      setSelectedOrderIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    } else {
      const removeSet = new Set(filteredIds);
      setSelectedOrderIds((prev) => prev.filter((id) => !removeSet.has(id)));
    }
  };

  // Display authoritative Backend summary when all eligible orders are selected;
  // when ADMIN filters to a subset, show a clearly labeled preview sum from Backend per-order items.
  const displaySummary = useMemo(() => {
    if (!preview) return null;
    const allSelected =
      selectedOrderIds.length === preview.orders.length && preview.orders.length > 0;
    if (allSelected) {
      return {
        isSubsetPreview: false,
        totalOrders: preview.summary.totalOrders,
        totalCodCollected: preview.summary.totalCodCollected,
        totalShippingFee: preview.summary.totalShippingFee,
        totalReturnFee: preview.summary.totalReturnFee,
        grossPeriodNet: preview.summary.grossPeriodNet,
        previousDebtBroughtForward: preview.summary.previousDebtBroughtForward,
        debtDeductedAmount: preview.summary.debtDeductedAmount,
        newDebtCarriedForward: preview.summary.newDebtCarriedForward,
        netPayoutAmount: preview.summary.netPayoutAmount,
      };
    }

    const selectedSet = new Set(selectedOrderIds);
    const chosen = preview.orders.filter((o) => selectedSet.has(o.orderId));
    const totalCodCollected = chosen.reduce((s, o) => s + Number(o.settledShopCodAmount || 0), 0);
    const totalShippingFee = chosen.reduce((s, o) => s + Number(o.shippingFeeDeducted || 0), 0);
    const totalReturnFee = chosen.reduce((s, o) => s + Number(o.returnFeeDeducted || 0), 0);
    const grossPeriodNet = chosen.reduce((s, o) => s + Number(o.netItemAmount || 0), 0);
    const previousDebtBroughtForward = Number(preview.currentDebtBalance || 0);
    const rawBalance = grossPeriodNet - previousDebtBroughtForward;
    const debtDeductedAmount =
      grossPeriodNet > 0 ? Math.min(grossPeriodNet, previousDebtBroughtForward) : 0;
    const newDebtCarriedForward = rawBalance < 0 ? Math.abs(rawBalance) : 0;
    const netPayoutAmount = rawBalance > 0 ? rawBalance : 0;

    return {
      isSubsetPreview: true,
      totalOrders: chosen.length,
      totalCodCollected,
      totalShippingFee,
      totalReturnFee,
      grossPeriodNet,
      previousDebtBroughtForward,
      debtDeductedAmount,
      newDebtCarriedForward,
      netPayoutAmount,
    };
  }, [preview, selectedOrderIds]);

  const canCreate = Boolean(
    selectedShopId &&
      preview &&
      !preview.hasActivePayout &&
      selectedOrderIds.length > 0 &&
      !submitting,
  );

  const handleCreatePayout = async () => {
    if (!canCreate || !preview) return;
    setSubmitting(true);
    setConflictBanner(null);
    try {
      const res = await createCodPayout({
        customerId: selectedShopId,
        orderIds: selectedOrderIds,
        bankName: bankName.trim() || undefined,
        bankAccountNo: bankAccountNo.trim() || undefined,
        bankAccountHolder: bankAccountHolder.trim() || undefined,
      });
      toast.success('Đã khởi tạo phiếu chi COD', res.message);
      setConfirmOpen(false);
      router.push(`/dashboard/finance/payouts/${res.payout.id}`);
    } catch (err) {
      const parsed = extractFinanceError(err);
      setConfirmOpen(false);
      if (parsed.isConflict) {
        setConflictBanner(parsed.message);
        toast.warning('Xung đột đối soát (409)', parsed.message);
        void loadPreview(selectedShopId);
      } else {
        toast.error('Không thể khởi tạo phiếu chi', parsed.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto">
      <FinanceSubNav
        mode="ADMIN"
        title="Tạo phiếu chi COD"
        subtitle="Chọn Shop, rà soát danh sách đơn đủ điều kiện đối soát và khởi tạo phiếu chi COD mới (DRAFT)."
        breadcrumbs={[
          { label: 'Bảng điều khiển', href: '/dashboard' },
          { label: 'Tài chính COD', href: '/dashboard/finance' },
          { label: 'Phiếu chi COD', href: '/dashboard/finance/payouts' },
          { label: 'Tạo phiếu chi' },
        ]}
        actions={
          selectedShopId ? (
            <button
              type="button"
              onClick={() => void loadPreview(selectedShopId)}
              disabled={loadingPreview}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={14} className={loadingPreview ? 'animate-spin' : ''} /> Tải lại đơn
            </button>
          ) : undefined
        }
      />

      {/* Step 1: Shop Selection */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-5 mb-6">
        <label
          htmlFor="select-create-payout-shop"
          className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2"
        >
          1. Chọn Shop / Khách hàng cần đối soát COD
        </label>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-6">
            <select
              id="select-create-payout-shop"
              value={selectedShopId}
              disabled={loadingShops || submitting}
              onChange={(e) => setSelectedShopId(e.target.value)}
              className="input-base h-10 text-sm w-full"
            >
              <option value="">
                {loadingShops ? 'Đang tải danh sách Shop...' : '-- Chọn Shop cần đối soát --'}
              </option>
              {shops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} · {s.phone} {s.email ? `(${s.email})` : ''}
                </option>
              ))}
            </select>
          </div>
          {preview && (
            <div className="md:col-span-6 flex flex-wrap items-center gap-3 text-xs">
              <span className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-medium">
                Đơn đủ điều kiện: <strong className="text-slate-900">{preview.orders.length}</strong>
              </span>
              <span
                className={`px-3 py-1.5 rounded-lg font-medium ${
                  preview.currentDebtBalance > 0
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}
              >
                Công nợ hiện tại:{' '}
                <strong className="tabular-nums">{formatVnd(preview.currentDebtBalance)}</strong>
              </span>
            </div>
          )}
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
        >
          {errorMsg}
        </div>
      )}

      {conflictBanner && (
        <div
          role="alert"
          className="mb-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5"
        >
          <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Xung đột đối soát (HTTP 409)</p>
            <p className="mt-0.5">{conflictBanner}</p>
          </div>
        </div>
      )}

      {/* Active Payout Blocker Warning */}
      {preview?.hasActivePayout && preview.activePayout && (
        <div
          data-testid="active-payout-warning"
          className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-xs text-amber-900">
            <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-sm">Shop này đang có phiếu chi mở chưa hoàn tất</p>
              <p className="mt-0.5">
                Phiếu chi <strong className="font-mono">{preview.activePayout.code}</strong> đang ở
                trạng thái <strong className="font-mono">{preview.activePayout.status}</strong>. Mỗi
                Shop chỉ được có tối đa 01 phiếu chi mở tại một thời điểm để tránh trùng đơn hoặc lệch
                số dư công nợ.
              </p>
            </div>
          </div>
          <Link
            href={`/dashboard/finance/payouts/${preview.activePayout.id}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shrink-0"
          >
            Mở phiếu {preview.activePayout.code} <ExternalLink size={13} />
          </Link>
        </div>
      )}

      {loadingPreview && (
        <div className="bg-white rounded-xl border border-slate-200 p-8 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 size={18} className="animate-spin text-[#D92D20]" /> Đang tải đơn hàng đủ điều kiện đối soát...
        </div>
      )}

      {!loadingPreview && preview && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Left: Eligible Orders Table + Optional Bank Info */}
          <div className="xl:col-span-2 space-y-6">
            <EligibleOrdersTable
              orders={preview.orders}
              selectable={true}
              selectedOrderIds={selectedOrderIds}
              onToggleOrder={handleToggleOrder}
              onToggleAll={handleToggleAll}
              searchTerm={searchTerm}
              onSearchChange={setSearchTerm}
              disabled={preview.hasActivePayout || submitting}
            />

            <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-5">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 mb-3">
                <Building2 size={16} className="text-slate-500" /> Thông tin tài khoản nhận chuyển khoản (tùy chọn)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="input-bank-name" className="block text-xs font-medium text-slate-600 mb-1">
                    Ngân hàng
                  </label>
                  <input
                    id="input-bank-name"
                    type="text"
                    value={bankName}
                    disabled={preview.hasActivePayout || submitting}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="VD: Vietcombank"
                    className="input-base w-full h-9 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="input-bank-account" className="block text-xs font-medium text-slate-600 mb-1">
                    Số tài khoản
                  </label>
                  <input
                    id="input-bank-account"
                    type="text"
                    value={bankAccountNo}
                    disabled={preview.hasActivePayout || submitting}
                    onChange={(e) => setBankAccountNo(e.target.value)}
                    placeholder="VD: 0123456789"
                    className="input-base w-full h-9 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="input-bank-holder" className="block text-xs font-medium text-slate-600 mb-1">
                    Chủ tài khoản
                  </label>
                  <input
                    id="input-bank-holder"
                    type="text"
                    value={bankAccountHolder}
                    disabled={preview.hasActivePayout || submitting}
                    onChange={(e) => setBankAccountHolder(e.target.value)}
                    placeholder="VD: NGUYEN VAN A"
                    className="input-base w-full h-9 text-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right: Summary & Create CTA */}
          <div className="space-y-4">
            <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-5 sticky top-6">
              <h2 className="text-sm font-bold text-slate-900 mb-1">Tóm tắt kỳ đối soát</h2>
              <p className="text-[11px] text-slate-500 mb-4">
                {displaySummary?.isSubsetPreview
                  ? 'Ước tính cho tập đơn đã chọn — Backend tính toán và khóa số liệu chính thức khi tạo phiếu.'
                  : 'Số liệu trực tiếp từ API đối soát Backend.'}
              </p>

              {displaySummary && (
                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Số đơn được chọn</span>
                    <strong className="text-slate-900 tabular-nums">
                      {displaySummary.totalOrders} / {preview.orders.length}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Tổng COD quyết toán</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatVnd(displaySummary.totalCodCollected)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Tổng phí vận chuyển + BH</span>
                    <span className="text-slate-700 tabular-nums">
                      -{formatVnd(displaySummary.totalShippingFee)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Tổng phí hoàn hàng</span>
                    <span className="text-amber-700 tabular-nums">
                      -{formatVnd(displaySummary.totalReturnFee)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-100">
                    <span className="text-slate-700 font-medium">Chênh lệch ròng trong kỳ</span>
                    <span
                      className={`font-bold tabular-nums ${
                        displaySummary.grossPeriodNet < 0 ? 'text-rose-600' : 'text-slate-900'
                      }`}
                    >
                      {formatSignedVnd(displaySummary.grossPeriodNet)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-amber-800">Công nợ cũ mang sang</span>
                    <span className="font-semibold text-amber-800 tabular-nums">
                      {formatVnd(displaySummary.previousDebtBroughtForward)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-amber-800">Công nợ dự kiến khấu trừ</span>
                    <span className="font-semibold text-amber-800 tabular-nums">
                      -{formatVnd(displaySummary.debtDeductedAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-rose-700">Công nợ chuyển kỳ sau</span>
                    <span className="font-semibold text-rose-700 tabular-nums">
                      {formatVnd(displaySummary.newDebtCarriedForward)}
                    </span>
                  </div>

                  <div className="pt-3 mt-2 border-t border-slate-200 flex justify-between items-center">
                    <span className="text-sm font-bold text-slate-900">Thực nhận (Net Payout)</span>
                    <span
                      data-testid="create-preview-net-payout"
                      className="text-lg font-bold text-emerald-700 tabular-nums"
                    >
                      {formatVnd(displaySummary.netPayoutAmount)}
                    </span>
                  </div>
                </div>
              )}

              <button
                type="button"
                id="btn-open-create-payout-modal"
                disabled={!canCreate}
                onClick={() => setConfirmOpen(true)}
                className="mt-5 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#D92D20] hover:bg-[#B42318] text-white text-xs font-semibold shadow-xs transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <PlusCircle size={15} /> Khởi tạo phiếu chi COD (Nháp)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      <Modal
        isOpen={confirmOpen}
        onClose={submitting ? () => {} : () => setConfirmOpen(false)}
        title="Xác nhận khởi tạo phiếu chi COD"
        subtitle={`Shop: ${preview?.customer.fullName || ''} · ${selectedOrderIds.length} đơn hàng`}
        size="md"
        footer={
          <>
            <button
              type="button"
              disabled={submitting}
              onClick={() => setConfirmOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="button"
              id="btn-confirm-create-payout"
              disabled={submitting}
              onClick={() => void handleCreatePayout()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D92D20] hover:bg-[#B42318] text-white text-xs font-semibold disabled:opacity-50"
            >
              {submitting ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
              Tạo phiếu chi ngay
            </button>
          </>
        }
      >
        <div className="space-y-3 text-xs text-slate-600">
          <p>
            Hệ thống sẽ tạo phiếu chi COD ở trạng thái <strong className="font-mono">DRAFT</strong>{' '}
            và khóa <strong>{selectedOrderIds.length} đơn hàng</strong> vào phiếu này để ngăn quyết
            toán trùng lặp.
          </p>
          {displaySummary && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
              <div className="flex justify-between">
                <span>Tổng COD quyết toán</span>
                <strong className="tabular-nums text-slate-900">
                  {formatVnd(displaySummary.totalCodCollected)}
                </strong>
              </div>
              <div className="flex justify-between">
                <span>Thực nhận dự kiến</span>
                <strong className="tabular-nums text-emerald-700">
                  {formatVnd(displaySummary.netPayoutAmount)}
                </strong>
              </div>
              {displaySummary.newDebtCarriedForward > 0 && (
                <div className="flex justify-between text-rose-700">
                  <span>Nợ chuyển kỳ sau</span>
                  <strong className="tabular-nums">
                    {formatVnd(displaySummary.newDebtCarriedForward)}
                  </strong>
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

export default withRoleGuard(AdminCreatePayoutPage, ['ADMIN'], '/dashboard');
