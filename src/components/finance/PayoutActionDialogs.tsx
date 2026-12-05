'use client';

import React, { useState, useEffect } from 'react';
import { AlertTriangle, CheckCircle2, CreditCard, Loader2, Scale, XCircle } from 'lucide-react';
import { Modal } from '@/components/common/Modal';
import type { PayoutRecord } from '@/lib/financeApi';
import {
  formatVnd,
  validateCancelPayoutForm,
  validateManualDebtPaymentForm,
  validateMarkPaidForm,
} from '@/lib/financeUtils';

// ─── Confirm Payout Dialog (DRAFT -> CONFIRMED) ───────────────────────────────

export function PayoutConfirmDialog({
  isOpen,
  onClose,
  payout,
  submitting,
  onConfirm,
}: {
  isOpen: boolean;
  onClose: () => void;
  payout: PayoutRecord;
  submitting: boolean;
  onConfirm: () => Promise<void>;
}) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={submitting ? () => {} : onClose}
      title="Xác nhận phiếu chi COD"
      subtitle={`Phiếu chi ${payout.code} — Chuyển trạng thái DRAFT → CONFIRMED`}
      size="md"
      footer={
        <>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Đóng
          </button>
          <button
            type="button"
            id="btn-confirm-payout-submit"
            disabled={submitting}
            onClick={() => void onConfirm()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50"
          >
            {submitting ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
            Xác nhận duyệt phiếu
          </button>
        </>
      }
    >
      <div className="space-y-4 text-sm text-slate-600">
        <p>
          Bạn đang xác nhận phiếu chi <strong className="text-slate-900">{payout.code}</strong>.
          Thao tác này <strong>chưa thực hiện chuyển khoản</strong> và chưa ghi bút toán công nợ cho đến bước tất toán cuối cùng.
        </p>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
          <div className="flex justify-between">
            <span>Tổng COD quyết toán ({payout.totalOrders} đơn)</span>
            <span className="font-semibold text-slate-900 tabular-nums">
              {formatVnd(payout.totalCodCollected)}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Tổng phí vận chuyển + hoàn hàng</span>
            <span className="font-medium text-slate-700 tabular-nums">
              -{formatVnd(payout.totalShippingFee + payout.totalReturnFee)}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Công nợ cũ khấu trừ</span>
            <span className="font-medium text-amber-700 tabular-nums">
              -{formatVnd(payout.debtDeductedAmount)}
            </span>
          </div>
          <div className="pt-2 border-t border-slate-200 flex justify-between text-sm font-bold">
            <span className="text-slate-900">Số tiền thực chuyển khoản</span>
            <span className="text-emerald-700 tabular-nums">{formatVnd(payout.netPayoutAmount)}</span>
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ─── Mark Paid Dialog (CONFIRMED -> PAID, netPayoutAmount > 0) ────────────────

export function MarkPaidDialog({
  isOpen,
  onClose,
  payout,
  submitting,
  onSubmit,
}: {
  isOpen: boolean;
  onClose: () => void;
  payout: PayoutRecord;
  submitting: boolean;
  onSubmit: (payload: { paymentReference: string; note?: string }) => Promise<void>;
}) {
  const [paymentReference, setPaymentReference] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setPaymentReference('');
      setNote('');
      setError(null);
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateMarkPaidForm(paymentReference);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setError(null);
    await onSubmit({
      paymentReference: paymentReference.trim(),
      note: note.trim() || undefined,
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={submitting ? () => {} : onClose}
      title="Ghi nhận thanh toán chuyển khoản (Mark Paid)"
      subtitle={`Phiếu chi ${payout.code} — Chuyển trạng thái CONFIRMED → PAID`}
      size="md"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 space-y-1.5 text-xs">
          <div className="flex justify-between">
            <span className="text-emerald-900 font-medium">Số tiền thực chuyển cho Shop</span>
            <span className="text-base font-bold text-emerald-700 tabular-nums">
              {formatVnd(payout.netPayoutAmount)}
            </span>
          </div>
          {payout.debtDeductedAmount > 0 && (
            <div className="flex justify-between text-emerald-800">
              <span>Bút toán DEBT_DEDUCTED sẽ ghi tự động vào Sổ công nợ</span>
              <span className="font-semibold tabular-nums">-{formatVnd(payout.debtDeductedAmount)}</span>
            </div>
          )}
          {payout.bankAccountNo && (
            <p className="text-emerald-800 pt-1">
              Tài khoản nhận: <strong>{payout.bankName || 'Ngân hàng'}</strong> ·{' '}
              <span className="font-mono">{payout.bankAccountNo}</span> ({payout.bankAccountHolder})
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="input-payment-reference"
            className="block text-xs font-semibold text-slate-700 mb-1"
          >
            Mã giao dịch chuyển khoản (Payment Reference) <span className="text-rose-600">*</span>
          </label>
          <input
            id="input-payment-reference"
            type="text"
            value={paymentReference}
            disabled={submitting}
            onChange={(e) => setPaymentReference(e.target.value)}
            placeholder="Ví dụ: VCB-FT26120500123"
            className="input-base w-full h-10 text-sm font-mono"
            required
          />
          <p className="text-[11px] text-slate-500 mt-1">
            Nhập đúng mã giao dịch thực tế từ ngân hàng (tối thiểu 3 ký tự). Không sử dụng mã giả.
          </p>
        </div>

        <div>
          <label htmlFor="input-mark-paid-note" className="block text-xs font-semibold text-slate-700 mb-1">
            Ghi chú kiểm toán (tùy chọn)
          </label>
          <textarea
            id="input-mark-paid-note"
            value={note}
            disabled={submitting}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="Ghi chú nội bộ kế toán..."
            className="input-base w-full text-sm py-2"
          />
        </div>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="submit"
            id="btn-mark-paid-submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
          >
            {submitting ? <Loader2 size={14} className="animate-spin" /> : <CreditCard size={14} />}
            Xác nhận đã chuyển khoản
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ─── Finalize Offset Dialog (CONFIRMED -> SETTLED_DEBT_OFFSET | DEBT_CARRIED_FORWARD)

export function FinalizeOffsetDialog({
  isOpen,
  onClose,
  payout,
  submitting,
  onSubmit,
}: {
  isOpen: boolean;
  onClose: () => void;
  payout: PayoutRecord;
  submitting: boolean;
  onSubmit: (payload: { note?: string }) => Promise<void>;
}) {
  const [note, setNote] = useState('');

  useEffect(() => {
    if (isOpen) setNote('');
  }, [isOpen]);

  const willCarryForward = Number(payout.newDebtCarriedForward) > 0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={submitting ? () => {} : onClose}
      title="Tất toán cấn trừ công nợ (Finalize Offset)"
      subtitle={`Phiếu chi ${payout.code} — Không phát sinh chuyển khoản ngân hàng`}
      size="md"
    >
      <div className="space-y-4">
        <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4 space-y-2 text-xs">
          <p className="font-semibold text-amber-900">
            Trạng thái kết thúc dự kiến:{' '}
            <span className="font-mono">
              {willCarryForward ? 'DEBT_CARRIED_FORWARD (Chuyển nợ kỳ sau)' : 'SETTLED_DEBT_OFFSET (Đã cấn trừ công nợ)'}
            </span>
          </p>
          <div className="flex justify-between text-amber-900">
            <span>Chênh lệch ròng trong kỳ (grossPeriodNet)</span>
            <span className="font-semibold tabular-nums">{formatVnd(payout.grossPeriodNet)}</span>
          </div>
          <div className="flex justify-between text-amber-900">
            <span>Công nợ cũ mang sang</span>
            <span className="font-semibold tabular-nums">
              {formatVnd(payout.previousDebtBroughtForward)}
            </span>
          </div>
          <div className="flex justify-between text-amber-900">
            <span>Công nợ được khấu trừ kỳ này</span>
            <span className="font-semibold tabular-nums">{formatVnd(payout.debtDeductedAmount)}</span>
          </div>
          <div className="flex justify-between text-amber-900 pt-1.5 border-t border-amber-200 font-bold">
            <span>Dư nợ chuyển sang kỳ tiếp theo</span>
            <span className="tabular-nums">{formatVnd(payout.newDebtCarriedForward)}</span>
          </div>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          Khi xác nhận, Backend sẽ ghi bút toán công nợ tương ứng vào <strong>Shop Debt Ledger</strong> và chuyển toàn bộ đơn hàng trong phiếu sang trạng thái <span className="font-mono">SETTLED_BY_OFFSET</span>.
        </p>

        <div>
          <label htmlFor="input-offset-note" className="block text-xs font-semibold text-slate-700 mb-1">
            Ghi chú quyết toán (tùy chọn)
          </label>
          <textarea
            id="input-offset-note"
            value={note}
            disabled={submitting}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="Ví dụ: Chốt cấn trừ công nợ kỳ đối soát..."
            className="input-base w-full text-sm py-2"
          />
        </div>

        <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="button"
            id="btn-finalize-offset-submit"
            disabled={submitting}
            onClick={() => void onSubmit({ note: note.trim() || undefined })}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50"
          >
            {submitting ? <Loader2 size={14} className="animate-spin" /> : <Scale size={14} />}
            Xác nhận tất toán cấn trừ
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Cancel Payout Dialog (DRAFT | CONFIRMED -> CANCELLED) ────────────────────

export function CancelPayoutDialog({
  isOpen,
  onClose,
  payout,
  submitting,
  onSubmit,
}: {
  isOpen: boolean;
  onClose: () => void;
  payout: PayoutRecord;
  submitting: boolean;
  onSubmit: (payload: { reason: string }) => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setError(null);
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateCancelPayoutForm(reason);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setError(null);
    await onSubmit({ reason: reason.trim() });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={submitting ? () => {} : onClose}
      title="Hủy phiếu chi COD"
      subtitle={`Phiếu chi ${payout.code} — Chuyển trạng thái ${payout.status} → CANCELLED`}
      size="md"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-3.5 flex items-start gap-2.5 text-xs text-rose-800">
          <AlertTriangle size={16} className="text-rose-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">Cảnh báo thao tác hủy phiếu chi</p>
            <p>
              Toàn bộ <strong>{payout.totalOrders} đơn hàng</strong> trong phiếu sẽ được giải phóng và phục hồi về trạng thái chờ đối soát (<span className="font-mono">RECONCILED_AT_HUB</span> / <span className="font-mono">RETURN_FEE_PENDING</span>). Lịch sử phiếu chi vẫn được bảo toàn vĩnh viễn và không ảnh hưởng Sổ công nợ Shop.
            </p>
          </div>
        </div>

        <div>
          <label htmlFor="input-cancel-reason" className="block text-xs font-semibold text-slate-700 mb-1">
            Lý do hủy phiếu chi <span className="text-rose-600">*</span>
          </label>
          <textarea
            id="input-cancel-reason"
            value={reason}
            disabled={submitting}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            placeholder="Nhập lý do hủy (tối thiểu 5 ký tự)..."
            className="input-base w-full text-sm py-2"
            required
          />
        </div>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Giữ phiếu
          </button>
          <button
            type="submit"
            id="btn-cancel-payout-submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D92D20] hover:bg-[#B42318] text-white text-xs font-semibold disabled:opacity-50"
          >
            {submitting ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />}
            Xác nhận hủy phiếu
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ─── Record Manual Shop Debt Payment Dialog (ADMIN only) ──────────────────────

export function RecordDebtPaymentDialog({
  isOpen,
  onClose,
  shopName,
  currentBalance,
  submitting,
  onSubmit,
}: {
  isOpen: boolean;
  onClose: () => void;
  shopName: string;
  currentBalance: number;
  submitting: boolean;
  onSubmit: (payload: { amount: number; referenceCode: string; note: string }) => Promise<void>;
}) {
  const [amountStr, setAmountStr] = useState('');
  const [referenceCode, setReferenceCode] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setAmountStr(currentBalance > 0 ? String(currentBalance) : '');
      setReferenceCode('');
      setNote('');
      setError(null);
    }
  }, [isOpen, currentBalance]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(amountStr);
    const validationErr = validateManualDebtPaymentForm({
      amount,
      currentBalance,
      referenceCode,
      note,
    });
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setError(null);
    await onSubmit({
      amount,
      referenceCode: referenceCode.trim(),
      note: note.trim(),
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={submitting ? () => {} : onClose}
      title="Ghi nhận Shop thanh toán công nợ"
      subtitle={`Shop: ${shopName} · Dư nợ hiện tại: ${formatVnd(currentBalance)}`}
      size="md"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs text-indigo-900 flex justify-between items-center">
          <span>Dư nợ công nợ hiện tại của Shop</span>
          <strong className="text-base tabular-nums">{formatVnd(currentBalance)}</strong>
        </div>

        <div>
          <label htmlFor="input-debt-amount" className="block text-xs font-semibold text-slate-700 mb-1">
            Số tiền Shop đã thanh toán (VNĐ) <span className="text-rose-600">*</span>
          </label>
          <input
            id="input-debt-amount"
            type="number"
            min={1}
            max={currentBalance}
            step={1}
            value={amountStr}
            disabled={submitting}
            onChange={(e) => setAmountStr(e.target.value)}
            className="input-base w-full h-10 text-sm tabular-nums"
            required
          />
        </div>

        <div>
          <label htmlFor="input-debt-ref" className="block text-xs font-semibold text-slate-700 mb-1">
            Mã tham chiếu giao dịch (Reference Code) <span className="text-rose-600">*</span>
          </label>
          <input
            id="input-debt-ref"
            type="text"
            value={referenceCode}
            disabled={submitting}
            onChange={(e) => setReferenceCode(e.target.value)}
            placeholder="Ví dụ: FT261205-SHOP-001"
            className="input-base w-full h-10 text-sm font-mono"
            required
          />
        </div>

        <div>
          <label htmlFor="input-debt-note" className="block text-xs font-semibold text-slate-700 mb-1">
            Ghi chú chứng từ <span className="text-rose-600">*</span>
          </label>
          <textarea
            id="input-debt-note"
            value={note}
            disabled={submitting}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="Ví dụ: Shop chuyển khoản thanh toán công nợ phí hoàn hàng..."
            className="input-base w-full text-sm py-2"
            required
          />
        </div>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Đóng
          </button>
          <button
            type="submit"
            id="btn-debt-payment-submit"
            disabled={submitting || currentBalance <= 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50"
          >
            {submitting ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
            Ghi nhận thanh toán
          </button>
        </div>
      </form>
    </Modal>
  );
}
