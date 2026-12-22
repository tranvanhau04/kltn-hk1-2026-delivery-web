'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  CreditCard,
  RefreshCw,
  Scale,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import {
  cancelCodPayout,
  confirmCodPayout,
  fetchPayoutDetail,
  finalizeOffsetCodPayout,
  markCodPayoutPaid,
  type PayoutDetailResponse,
} from '@/lib/financeApi';
import {
  extractFinanceError,
  formatSignedVnd,
  formatVnd,
  getAvailablePayoutActions,
  PAYOUT_STATUS_META,
} from '@/lib/financeUtils';
import { formatDateTime } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';
import { DebtEntryTypeBadge, PayoutStatusBadge } from './PayoutStatusBadge';
import { PayoutVietQrCard } from './PayoutVietQrCard';
import {
  CancelPayoutDialog,
  FinalizeOffsetDialog,
  MarkPaidDialog,
  PayoutConfirmDialog,
} from './PayoutActionDialogs';

export function PayoutDetailView({
  payoutId,
  mode,
  backHref,
}: {
  payoutId: string;
  mode: 'ADMIN' | 'CUSTOMER';
  backHref: string;
}) {
  const toast = useToast();
  const [data, setData] = useState<PayoutDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isForbidden, setIsForbidden] = useState(false);
  const [conflictBanner, setConflictBanner] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [openDialog, setOpenDialog] = useState<
    null | 'confirm' | 'markPaid' | 'finalizeOffset' | 'cancel'
  >(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    setIsForbidden(false);
    try {
      const res = await fetchPayoutDetail(payoutId);
      setData(res);
    } catch (err) {
      const parsed = extractFinanceError(err);
      setIsForbidden(parsed.isForbidden);
      setErrorMsg(parsed.message);
    } finally {
      setLoading(false);
    }
  }, [payoutId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleMutationError = (err: unknown, fallbackTitle: string) => {
    const parsed = extractFinanceError(err);
    if (parsed.isConflict) {
      setConflictBanner(parsed.message);
      toast.warning('Xung đột dữ liệu tài chính (409)', parsed.message);
      void loadDetail();
      return;
    }
    toast.error(fallbackTitle, parsed.message);
  };

  const handleConfirm = async () => {
    if (!data || submitting) return;
    setSubmitting(true);
    setConflictBanner(null);
    try {
      const res = await confirmCodPayout(data.payout.id);
      toast.success('Đã xác nhận phiếu chi', res.message);
      setOpenDialog(null);
      await loadDetail();
    } catch (err) {
      handleMutationError(err, 'Không thể xác nhận phiếu chi');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkPaid = async (payload: { paymentReference: string; note?: string }) => {
    if (!data || submitting) return;
    setSubmitting(true);
    setConflictBanner(null);
    try {
      const res = await markCodPayoutPaid(data.payout.id, payload);
      toast.success('Đã thanh toán thành công', res.message);
      setOpenDialog(null);
      await loadDetail();
    } catch (err) {
      handleMutationError(err, 'Không thể ghi nhận thanh toán');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinalizeOffset = async (payload: { note?: string }) => {
    if (!data || submitting) return;
    setSubmitting(true);
    setConflictBanner(null);
    try {
      const res = await finalizeOffsetCodPayout(data.payout.id, payload);
      toast.success('Đã tất toán cấn trừ công nợ', res.message);
      setOpenDialog(null);
      await loadDetail();
    } catch (err) {
      handleMutationError(err, 'Không thể tất toán cấn trừ công nợ');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (payload: { reason: string }) => {
    if (!data || submitting) return;
    setSubmitting(true);
    setConflictBanner(null);
    try {
      const res = await cancelCodPayout(data.payout.id, payload);
      toast.success('Đã hủy phiếu chi', res.message);
      setOpenDialog(null);
      await loadDetail();
    } catch (err) {
      handleMutationError(err, 'Không thể hủy phiếu chi');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-24 bg-white rounded-xl border border-slate-200" />
        <div className="h-64 bg-white rounded-xl border border-slate-200" />
      </div>
    );
  }

  if (isForbidden) {
    return (
      <div
        data-testid="payout-forbidden-state"
        className="bg-white rounded-xl border border-rose-200 p-10 text-center max-w-lg mx-auto"
      >
        <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-3">
          <ShieldAlert size={28} />
        </div>
        <h2 className="text-lg font-bold text-slate-900">Không có quyền xem phiếu chi này</h2>
        <p className="text-sm text-slate-600 mt-1.5">
          {errorMsg || 'Bạn chỉ được phép xem chi tiết phiếu chi thuộc tài khoản Shop của chính mình.'}
        </p>
        <Link
          href={backHref}
          className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
        >
          <ArrowLeft size={14} /> Quay lại danh sách phiếu chi
        </Link>
      </div>
    );
  }

  if (errorMsg || !data) {
    return (
      <div className="bg-white rounded-xl border border-rose-200 p-8 text-center">
        <AlertCircle size={28} className="text-rose-500 mx-auto mb-2" />
        <p className="text-sm font-semibold text-slate-900">
          {errorMsg || 'Không tìm thấy phiếu chi COD'}
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <Link
            href={backHref}
            className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Quay lại
          </Link>
          <button
            type="button"
            onClick={() => void loadDetail()}
            className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
          >
            Thử lại
          </button>
        </div>
      </div>
    );
  }

  const { payout, items, ledgerEntries } = data;
  const actions = getAvailablePayoutActions(payout.status, payout.netPayoutAmount);
  const statusMeta = PAYOUT_STATUS_META[payout.status];

  return (
    <div className="space-y-6">
      {/* Top Action & Status Bar */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center flex-wrap gap-2.5">
              <Link
                href={backHref}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
              >
                <ArrowLeft size={14} /> Danh sách
              </Link>
              <span className="text-slate-300">/</span>
              <span className="font-mono text-base font-bold text-slate-900" data-testid="payout-code">
                {payout.code}
              </span>
              <PayoutStatusBadge status={payout.status} />
            </div>
            <p className="text-xs text-slate-500">{statusMeta?.description}</p>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void loadDetail()}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={13} /> Làm mới
            </button>

            {mode === 'ADMIN' && actions.canConfirm && (
              <button
                type="button"
                id="btn-open-confirm-payout"
                disabled={submitting}
                onClick={() => setOpenDialog('confirm')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                <CheckCircle2 size={14} /> Xác nhận phiếu
              </button>
            )}

            {mode === 'ADMIN' && actions.canMarkPaid && (
              <button
                type="button"
                id="btn-open-mark-paid"
                disabled={submitting}
                onClick={() => setOpenDialog('markPaid')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                <CreditCard size={14} /> Ghi nhận đã chuyển khoản
              </button>
            )}

            {mode === 'ADMIN' && actions.canFinalizeOffset && (
              <button
                type="button"
                id="btn-open-finalize-offset"
                disabled={submitting}
                onClick={() => setOpenDialog('finalizeOffset')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                <Scale size={14} /> Tất toán cấn trừ công nợ
              </button>
            )}

            {mode === 'ADMIN' && actions.canCancel && (
              <button
                type="button"
                id="btn-open-cancel-payout"
                disabled={submitting}
                onClick={() => setOpenDialog('cancel')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold disabled:opacity-50"
              >
                <XCircle size={14} /> Hủy phiếu
              </button>
            )}
          </div>
        </div>

        {/* Conflict Warning Banner (HTTP 409) */}
        {conflictBanner && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5"
          >
            <AlertCircle size={16} className="text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Dữ liệu tài chính có xung đột (HTTP 409)</p>
              <p className="mt-0.5">{conflictBanner}</p>
            </div>
          </div>
        )}

        {/* Phase 4: VietQR + SePay Auto-Reconciliation Card */}
        {mode === 'ADMIN' && payout.status === 'CONFIRMED' && Number(payout.netPayoutAmount) > 0 && (
          <PayoutVietQrCard payoutId={payout.id} onConfirmed={() => void loadDetail()} />
        )}

        {/* Terminal Status Banners */}
        {payout.status === 'PAID' && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Đã thanh toán chuyển khoản</strong> · Mã giao dịch:{' '}
              <span className="font-mono font-bold" data-testid="payout-payment-ref">
                {payout.paymentReference || '—'}
              </span>
            </span>
            {payout.paidAt && <span>Hoàn tất lúc: {formatDateTime(payout.paidAt)}</span>}
          </div>
        )}

        {payout.status === 'SETTLED_DEBT_OFFSET' && (
          <div className="mt-4 rounded-lg border border-teal-200 bg-teal-50/70 px-4 py-3 text-xs text-teal-900">
            <strong>Đã cấn trừ công nợ hoàn tất</strong> — Khấu trừ{' '}
            <strong className="tabular-nums">{formatVnd(payout.debtDeductedAmount)}</strong>, dư nợ mới:{' '}
            <strong className="tabular-nums">{formatVnd(0)}</strong>.
          </div>
        )}

        {payout.status === 'DEBT_CARRIED_FORWARD' && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
            <strong>Chuyển nợ sang kỳ tiếp theo</strong> — Số dư nợ chuyển kỳ:{' '}
            <strong className="tabular-nums">{formatVnd(payout.newDebtCarriedForward)}</strong>.
          </div>
        )}

        {payout.status === 'CANCELLED' && (
          <div
            data-testid="payout-cancelled-banner"
            className="mt-4 rounded-lg border border-rose-200 bg-rose-50/70 px-4 py-3 text-xs text-rose-900"
          >
            <strong>Phiếu chi đã bị hủy</strong> — Lý do: {payout.cancelledReason || 'Không ghi nhận'}.
          </div>
        )}
      </div>

      {/* Financial Breakdown + Shop/Bank Metadata */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200/80 shadow-xs p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-4">Bảng tổng hợp kế toán kỳ đối soát</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/70 flex justify-between">
              <span className="text-slate-600">Tổng COD quyết toán ({payout.totalOrders} đơn)</span>
              <span className="font-bold text-slate-900 tabular-nums">
                {formatVnd(payout.totalCodCollected)}
              </span>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/70 flex justify-between">
              <span className="text-slate-600">Tổng phí vận chuyển + bảo hiểm</span>
              <span className="font-semibold text-slate-800 tabular-nums">
                -{formatVnd(payout.totalShippingFee)}
              </span>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/70 flex justify-between">
              <span className="text-slate-600">Tổng phí hoàn hàng (50% cước)</span>
              <span className="font-semibold text-amber-700 tabular-nums">
                -{formatVnd(payout.totalReturnFee)}
              </span>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/70 flex justify-between">
              <span className="text-slate-600">Chênh lệch ròng trong kỳ</span>
              <span
                className={`font-bold tabular-nums ${
                  payout.grossPeriodNet < 0 ? 'text-rose-600' : 'text-slate-900'
                }`}
              >
                {formatSignedVnd(payout.grossPeriodNet)}
              </span>
            </div>
            <div className="p-3.5 rounded-lg bg-amber-50/50 border border-amber-200/70 flex justify-between">
              <span className="text-amber-900">Công nợ kỳ trước mang sang</span>
              <span className="font-semibold text-amber-900 tabular-nums">
                {formatVnd(payout.previousDebtBroughtForward)}
              </span>
            </div>
            <div className="p-3.5 rounded-lg bg-amber-50/50 border border-amber-200/70 flex justify-between">
              <span className="text-amber-900">Công nợ khấu trừ kỳ này</span>
              <span className="font-semibold text-amber-900 tabular-nums">
                -{formatVnd(payout.debtDeductedAmount)}
              </span>
            </div>
            <div className="p-3.5 rounded-lg bg-rose-50/50 border border-rose-200/70 flex justify-between">
              <span className="text-rose-900">Công nợ chuyển sang kỳ sau</span>
              <span className="font-bold text-rose-700 tabular-nums">
                {formatVnd(payout.newDebtCarriedForward)}
              </span>
            </div>
            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 flex justify-between items-center">
              <span className="text-emerald-900 font-semibold">Số tiền thực nhận (Net Payout)</span>
              <span
                className="text-base font-bold text-emerald-700 tabular-nums"
                data-testid="payout-net-amount"
              >
                {formatVnd(payout.netPayoutAmount)}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Building2 size={16} className="text-slate-500" /> Thông tin Shop & Thanh toán
          </div>
          <dl className="space-y-2.5 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Shop / Khách hàng</dt>
              <dd className="font-semibold text-slate-900 text-right">
                {payout.customer?.fullName || payout.customerId}
              </dd>
            </div>
            {payout.customer?.phone && (
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Số điện thoại</dt>
                <dd className="text-slate-800">{payout.customer.phone}</dd>
              </div>
            )}
            <div className="flex justify-between gap-2 pt-2 border-t border-slate-100">
              <dt className="text-slate-500">Ngân hàng</dt>
              <dd className="text-slate-800 font-medium">{payout.bankName || '—'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Số tài khoản</dt>
              <dd className="font-mono text-slate-800">{payout.bankAccountNo || '—'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Chủ tài khoản</dt>
              <dd className="text-slate-800">{payout.bankAccountHolder || '—'}</dd>
            </div>
            <div className="flex justify-between gap-2 pt-2 border-t border-slate-100">
              <dt className="text-slate-500">Ngày tạo</dt>
              <dd className="text-slate-700">{formatDateTime(payout.createdAt)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Xác nhận lúc</dt>
              <dd className="text-slate-700">
                {payout.confirmedAt ? formatDateTime(payout.confirmedAt) : '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Hoàn tất lúc</dt>
              <dd className="text-slate-700">
                {payout.paidAt ? formatDateTime(payout.paidAt) : '—'}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Payout Items Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-bold text-slate-900">
            Danh sách đơn hàng trong phiếu chi ({items.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">Mã đơn</th>
                <th className="py-3 px-4">Người nhận</th>
                <th className="py-3 px-4">Trạng thái đơn</th>
                <th className="py-3 px-4 text-right">COD gốc</th>
                <th className="py-3 px-4 text-right">COD quyết toán</th>
                <th className="py-3 px-4 text-right">Khấu trừ phí ship</th>
                <th className="py-3 px-4 text-right">Phí hoàn hàng</th>
                <th className="py-3 px-4 text-right">Ròng từng đơn</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {items.map((it) => (
                <tr key={it.id} className="hover:bg-slate-50/60">
                  <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {it.orderCode || it.orderId.slice(0, 8)}
                  </td>
                  <td className="py-3 px-4 text-slate-700">{it.receiverName || '—'}</td>
                  <td className="py-3 px-4">
                    <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700">
                      {it.orderStatusSnapshot}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums text-slate-600">
                    {formatVnd(it.codAmountSnapshot)}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums font-medium text-slate-900">
                    {formatVnd(it.settledShopCodAmount)}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums text-slate-600">
                    {it.shippingFeeDeducted > 0 ? `-${formatVnd(it.shippingFeeDeducted)}` : formatVnd(0)}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums text-amber-700">
                    {it.returnFeeDeducted > 0 ? `-${formatVnd(it.returnFeeDeducted)}` : formatVnd(0)}
                  </td>
                  <td
                    className={`py-3 px-4 text-right tabular-nums font-bold ${
                      it.netItemAmount < 0 ? 'text-rose-600' : 'text-emerald-700'
                    }`}
                  >
                    {formatSignedVnd(it.netItemAmount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Linked Shop Debt Ledger Entries */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-bold text-slate-900">
            Bút toán Sổ công nợ Shop liên kết ({ledgerEntries.length})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Chỉ phát sinh bút toán khi phiếu chi được tất toán hoàn tất và có khấu trừ hoặc phát sinh nợ.
          </p>
        </div>
        {ledgerEntries.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            Phiếu chi này chưa phát sinh bút toán nào trên Sổ công nợ Shop.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Thời điểm</th>
                  <th className="py-3 px-4">Loại bút toán</th>
                  <th className="py-3 px-4 text-right">Biến động</th>
                  <th className="py-3 px-4 text-right">Số dư sau giao dịch</th>
                  <th className="py-3 px-4">Mã tham chiếu</th>
                  <th className="py-3 px-4">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {ledgerEntries.map((l) => (
                  <tr key={l.id}>
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                      {formatDateTime(l.createdAt)}
                    </td>
                    <td className="py-3 px-4">
                      <DebtEntryTypeBadge entryType={l.entryType} />
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-semibold tabular-nums ${
                        l.amount > 0 ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      {formatSignedVnd(l.amount)}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums">
                      {formatVnd(l.balanceAfter)}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700">{l.referenceCode || '—'}</td>
                    <td className="py-3 px-4 text-slate-600">{l.note || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ADMIN Action Dialogs */}
      {mode === 'ADMIN' && (
        <>
          <PayoutConfirmDialog
            isOpen={openDialog === 'confirm'}
            onClose={() => setOpenDialog(null)}
            payout={payout}
            submitting={submitting}
            onConfirm={handleConfirm}
          />
          <MarkPaidDialog
            isOpen={openDialog === 'markPaid'}
            onClose={() => setOpenDialog(null)}
            payout={payout}
            submitting={submitting}
            onSubmit={handleMarkPaid}
          />
          <FinalizeOffsetDialog
            isOpen={openDialog === 'finalizeOffset'}
            onClose={() => setOpenDialog(null)}
            payout={payout}
            submitting={submitting}
            onSubmit={handleFinalizeOffset}
          />
          <CancelPayoutDialog
            isOpen={openDialog === 'cancel'}
            onClose={() => setOpenDialog(null)}
            payout={payout}
            submitting={submitting}
            onSubmit={handleCancel}
          />
        </>
      )}
    </div>
  );
}
