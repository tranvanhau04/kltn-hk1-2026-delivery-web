'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Store,
  Truck,
} from 'lucide-react';
import { Modal } from '@/components/common/Modal';
import {
  fetchShortfallDetail,
  resolveShortfallOrder,
  type ShortfallDetailResponse,
} from '@/lib/financeApi';
import {
  extractFinanceError,
  formatVnd,
  getShortfallResolveEligibility,
  SHORTFALL_RESOLUTION_META,
  SHORTFALL_STATUS_META,
  SHORTFALL_TYPE_META,
  validateResolveShortfallForm,
  type ShortfallResolution,
} from '@/lib/financeUtils';
import { formatDateTime } from '@/lib/utils';

function resolvePodPhotoUrl(photoUrl?: string | null): string | null {
  if (!photoUrl) return null;
  if (photoUrl.startsWith('http://') || photoUrl.startsWith('https://')) {
    return photoUrl;
  }
  const apiHost = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api').replace(
    /\/api\/?$/,
    '',
  );
  const normalizedPath = photoUrl.startsWith('/') ? photoUrl : `/${photoUrl}`;
  return `${apiHost}${normalizedPath}`;
}

export function ShortfallDetailModal({
  orderId,
  onClose,
  onResolved,
}: {
  orderId: string | null;
  onClose: () => void;
  onResolved: (message: string) => Promise<void> | void;
}) {
  const [detail, setDetail] = useState<ShortfallDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [resolution, setResolution] = useState<ShortfallResolution | ''>('');
  const [note, setNote] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [confirmStep, setConfirmStep] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const loadDetail = useCallback(async (targetOrderId: string) => {
    setLoading(true);
    setLoadError(null);
    setFormError(null);
    setConfirmStep(false);
    try {
      const res = await fetchShortfallDetail(targetOrderId);
      setDetail(res);
      const allowed = res.classification.allowedResolutions ?? [];
      setResolution(allowed[0] ?? '');
    } catch (err) {
      setDetail(null);
      setLoadError(extractFinanceError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (orderId) {
      setDetail(null);
      setNote('');
      setEvidenceUrl('');
      setFormError(null);
      setConflictError(null);
      setConfirmStep(false);
      void loadDetail(orderId);
    }
  }, [orderId, loadDetail]);

  if (!orderId) return null;

  const eligibility = detail
    ? getShortfallResolveEligibility({
        resolutionStatus: detail.classification.resolutionStatus,
        codSettlementStatus: detail.order.codSettlementStatus,
        shortfallType: detail.classification.shortfallType,
        shiftStatus: detail.shift?.status,
        allowedResolutions: detail.classification.allowedResolutions,
      })
    : null;

  const selectedPreview =
    detail && resolution
      ? detail.accountingPreview[resolution] ?? null
      : null;

  const handlePrepareConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !eligibility?.canResolve) return;
    setConflictError(null);
    const err = validateResolveShortfallForm({
      resolution,
      allowedResolutions: detail.classification.allowedResolutions,
      note,
      evidenceUrl,
    });
    if (err) {
      setFormError(err);
      return;
    }
    setFormError(null);
    setConfirmStep(true);
  };

  const handleConfirmResolve = async () => {
    if (!detail || !resolution || !eligibility?.canResolve) return;
    if (submittingRef.current) return;

    const err = validateResolveShortfallForm({
      resolution,
      allowedResolutions: detail.classification.allowedResolutions,
      note,
      evidenceUrl,
    });
    if (err) {
      setFormError(err);
      setConfirmStep(false);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setFormError(null);
    setConflictError(null);

    try {
      const payload = {
        resolution,
        note: note.trim(),
        ...(evidenceUrl.trim() ? { evidenceUrl: evidenceUrl.trim() } : {}),
      };
      const res = await resolveShortfallOrder(detail.order.id, payload);
      setConfirmStep(false);
      await loadDetail(detail.order.id);
      await onResolved(res.message);
    } catch (apiErr) {
      const parsed = extractFinanceError(apiErr);
      setConfirmStep(false);
      if (parsed.isConflict) {
        setConflictError(parsed.message);
        // Reload latest authoritative state from Backend after 409 Conflict
        await loadDetail(detail.order.id);
        await onResolved('');
      } else {
        setFormError(parsed.message);
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const podPhotoUrl = resolvePodPhotoUrl(detail?.pod?.photoUrl);

  return (
    <Modal
      isOpen={Boolean(orderId)}
      onClose={submitting ? () => {} : onClose}
      title={detail ? `Chi tiết thiếu COD — ${detail.order.code}` : 'Chi tiết đơn hàng thiếu COD'}
      subtitle={
        detail
          ? `${SHORTFALL_TYPE_META[detail.classification.shortfallType].label} · ${detail.order.codSettlementStatus}`
          : `Mã đơn nội bộ: ${orderId}`
      }
      size="xl"
      footer={
        <button
          type="button"
          disabled={submitting}
          onClick={onClose}
          className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          Đóng
        </button>
      }
    >
      {loading && (
        <div
          data-testid="shortfall-detail-loading"
          className="flex flex-col items-center justify-center py-14 gap-2.5 text-slate-500"
        >
          <Loader2 size={26} className="animate-spin text-[#D92D20]" />
          <p className="text-xs">Đang tải thông tin đối chiếu từ Backend...</p>
        </div>
      )}

      {loadError && !loading && (
        <div
          role="alert"
          data-testid="shortfall-detail-error"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 flex items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={16} className="text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Không thể tải chi tiết đơn thiếu COD</p>
              <p className="mt-0.5">{loadError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadDetail(orderId)}
            className="inline-flex items-center gap-1 font-semibold underline shrink-0"
          >
            <RefreshCw size={12} /> Thử lại
          </button>
        </div>
      )}

      {detail && !loading && (
        <div className="space-y-5" data-testid="shortfall-detail-content">
          {conflictError && (
            <div
              role="alert"
              data-testid="shortfall-conflict-alert"
              className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 flex items-start gap-2.5"
            >
              <ShieldAlert size={16} className="text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Xung đột trạng thái (HTTP 409 Conflict)</p>
                <p className="mt-0.5">{conflictError}</p>
                <p className="mt-1 text-[11px] text-amber-800">
                  Dữ liệu đã được làm mới theo trạng thái mới nhất từ hệ thống.
                </p>
              </div>
            </div>
          )}

          {/* Header badges & reason */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
            <div className="flex items-center flex-wrap gap-2">
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${SHORTFALL_TYPE_META[detail.classification.shortfallType].badgeClass}`}
              >
                {SHORTFALL_TYPE_META[detail.classification.shortfallType].label}
              </span>
              <span
                data-testid="shortfall-detail-resolution-status"
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${SHORTFALL_STATUS_META[detail.classification.resolutionStatus].badgeClass}`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${SHORTFALL_STATUS_META[detail.classification.resolutionStatus].dotClass}`}
                />
                {SHORTFALL_STATUS_META[detail.classification.resolutionStatus].label}
              </span>
              <span className="text-[11px] font-mono text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded">
                {detail.order.codSettlementStatus}
              </span>
              <span className="text-[11px] text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded">
                Người trả cước:{' '}
                <strong>{detail.order.feePayer === 'RECEIVER' ? 'Người nhận' : 'Shop / Người gửi'}</strong>
              </span>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">{detail.classification.reason}</p>
          </div>

          {/* Authoritative Financial Numbers from Backend */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <p className="text-[11px] text-slate-500">Tiền hàng COD gốc</p>
              <p className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
                {formatVnd(detail.order.codAmount)}
              </p>
              <p className="text-[10px] text-slate-400 mt-0.5">
                Phí ship: {formatVnd(detail.order.deliveryFee)} · BH: {formatVnd(detail.order.insuranceFee)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <p className="text-[11px] text-slate-500">Tài xế phải thu (Dự kiến)</p>
              <p
                data-testid="shortfall-detail-expected"
                className="text-sm font-bold text-slate-900 tabular-nums mt-0.5"
              >
                {formatVnd(detail.order.driverCollectAmount)}
              </p>
              <p className="text-[10px] text-slate-400 mt-0.5">driverCollectAmount</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <p className="text-[11px] text-slate-500">Thực thu tại POD</p>
              <p
                data-testid="shortfall-detail-collected"
                className="text-sm font-bold text-indigo-700 tabular-nums mt-0.5"
              >
                {detail.pod ? formatVnd(detail.pod.codCollected) : '—'}
              </p>
              <p className="text-[10px] text-slate-400 mt-0.5">
                {detail.pod?.confirmedAt ? formatDateTime(detail.pod.confirmedAt) : 'Chưa có POD'}
              </p>
            </div>
            <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-3">
              <p className="text-[11px] text-rose-700 font-medium">Số tiền thiếu (Shortfall)</p>
              <p
                data-testid="shortfall-detail-amount"
                className="text-sm font-bold text-rose-700 tabular-nums mt-0.5"
              >
                {formatVnd(detail.classification.effectiveShortfallAmount)}
              </p>
              <p className="text-[10px] text-rose-600 mt-0.5">
                POD thiếu: {formatVnd(detail.classification.podShortfallAmount)} · Ca lệch:{' '}
                {formatVnd(detail.classification.shiftDiscrepancy)}
              </p>
            </div>
          </div>

          {/* Shop, Driver, Shift & POD Context */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-1">
              <p className="font-semibold text-slate-700 flex items-center gap-1.5">
                <Store size={13} className="text-slate-500" /> Shop / Người gửi
              </p>
              {detail.shop ? (
                <>
                  <p className="font-semibold text-slate-900">{detail.shop.fullName || '—'}</p>
                  <p className="text-slate-500 tabular-nums">{detail.shop.phone || '—'}</p>
                  {detail.shop.email && <p className="text-slate-500 truncate">{detail.shop.email}</p>}
                </>
              ) : (
                <p className="text-slate-400">Đơn nội bộ / Không gắn tài khoản Shop</p>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-1">
              <p className="font-semibold text-slate-700 flex items-center gap-1.5">
                <Truck size={13} className="text-slate-500" /> Tài xế giao hàng
              </p>
              {detail.driver ? (
                <>
                  <p className="font-semibold text-slate-900">{detail.driver.fullName || '—'}</p>
                  <p className="text-slate-500 tabular-nums">
                    {detail.driver.phone || '—'} · {detail.driver.licensePlate || 'N/A'}
                  </p>
                  {detail.driver.vehicleType && (
                    <p className="text-slate-400">{detail.driver.vehicleType}</p>
                  )}
                </>
              ) : (
                <p className="text-slate-400">Không có thông tin tài xế</p>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-1">
              <p className="font-semibold text-slate-700">Thông tin Ca &amp; Chứng từ POD</p>
              {detail.shift ? (
                <>
                  <p className="text-slate-600">
                    Trạng thái ca: <strong className="font-mono text-slate-900">{detail.shift.status}</strong>
                  </p>
                  <p className="text-slate-600 tabular-nums">
                    Thu ca: <strong>{formatVnd(detail.shift.codCollected)}</strong> · Nộp ca:{' '}
                    <strong>{formatVnd(detail.shift.codSubmitted)}</strong>
                  </p>
                  <p className="text-slate-500">
                    Bắt đầu: {detail.shift.startTime ? formatDateTime(detail.shift.startTime) : '—'}
                  </p>
                </>
              ) : (
                <p className="text-slate-400">Không liên kết ca làm việc</p>
              )}
              {podPhotoUrl && (
                <a
                  href={podPhotoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-indigo-600 hover:underline font-medium pt-1"
                >
                  <Camera size={12} /> Xem ảnh POD gốc <ExternalLink size={11} />
                </a>
              )}
            </div>
          </div>

          {/* Resolved Audit Trail (Read-only) */}
          {detail.classification.resolutionStatus === 'RESOLVED' ? (
            <div
              data-testid="shortfall-resolved-audit"
              className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2.5 text-xs"
            >
              <div className="flex items-center gap-2 text-emerald-800 font-bold">
                <CheckCircle2 size={16} /> Đã hoàn tất xử lý thiếu COD (Read-Only)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-emerald-900">
                <p>
                  Phương án:{' '}
                  <strong>
                    {detail.order.shortfallResolution
                      ? SHORTFALL_RESOLUTION_META[detail.order.shortfallResolution].label
                      : '—'}
                  </strong>
                </p>
                <p>
                  Người xử lý:{' '}
                  <strong>
                    {detail.order.shortfallResolvedByName || detail.order.shortfallResolvedBy || '—'}
                  </strong>
                </p>
                <p>
                  Thời điểm:{' '}
                  <strong>
                    {detail.order.shortfallResolvedAt
                      ? formatDateTime(detail.order.shortfallResolvedAt)
                      : '—'}
                  </strong>
                </p>
                <p>
                  Ghi chú: <strong>{detail.order.shortfallResolutionNote || '—'}</strong>
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-emerald-200">
                <div className="bg-white/80 rounded-lg p-2.5">
                  <p className="text-[10px] text-slate-500">Nợ tài xế ghi nhận</p>
                  <p className="font-bold text-rose-700 tabular-nums">
                    {formatVnd(detail.order.driverDebtAmount)}
                  </p>
                </div>
                <div className="bg-white/80 rounded-lg p-2.5">
                  <p className="text-[10px] text-slate-500">COD quyết toán trả Shop</p>
                  <p className="font-bold text-emerald-700 tabular-nums">
                    {detail.order.settledShopCodAmount !== null
                      ? formatVnd(detail.order.settledShopCodAmount)
                      : '—'}
                  </p>
                </div>
                <div className="bg-white/80 rounded-lg p-2.5">
                  <p className="text-[10px] text-slate-500">Phí thu về nền tảng</p>
                  <p className="font-bold text-slate-900 tabular-nums">
                    {detail.order.platformFeeCollected !== null
                      ? formatVnd(detail.order.platformFeeCollected)
                      : '—'}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            /* Pending Resolution Form */
            <form onSubmit={handlePrepareConfirm} className="space-y-4">
              {eligibility && !eligibility.canResolve && eligibility.blockingReason && (
                <div
                  data-testid="shortfall-blocking-notice"
                  className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 flex items-start gap-2.5"
                >
                  <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Chưa đủ điều kiện xử lý shortfall</p>
                    <p className="mt-0.5">{eligibility.blockingReason}</p>
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
                <div>
                  <p className="text-xs font-bold text-slate-900 mb-2">
                    Chọn phương án xử lý theo quy tắc kế toán Backend <span className="text-rose-600">*</span>
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(['DRIVER_DEBT_CONFIRMED', 'ADJUST_SHOP_COD'] as ShortfallResolution[]).map(
                      (opt) => {
                        const allowed = detail.classification.allowedResolutions.includes(opt);
                        const selected = resolution === opt;
                        const meta = SHORTFALL_RESOLUTION_META[opt];
                        return (
                          <button
                            key={opt}
                            type="button"
                            data-testid={`resolution-option-${opt}`}
                            disabled={!allowed || !eligibility?.canResolve || submitting}
                            onClick={() => {
                              setResolution(opt);
                              setConfirmStep(false);
                              setFormError(null);
                            }}
                            className={`text-left p-3 rounded-lg border transition-all ${
                              selected
                                ? 'border-[#D92D20] bg-rose-50/40 ring-1 ring-[#D92D20]'
                                : 'border-slate-200 bg-white hover:border-slate-300'
                            } disabled:opacity-45 disabled:cursor-not-allowed`}
                          >
                            <p className="text-xs font-bold text-slate-900">{meta.label}</p>
                            <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                              {meta.description}
                            </p>
                            {!allowed && (
                              <p className="text-[11px] text-rose-600 font-medium mt-1.5">
                                Không khả dụng theo quy tắc Backend (SF-06 / ca còn lệch tiền).
                              </p>
                            )}
                          </button>
                        );
                      },
                    )}
                  </div>
                </div>

                {/* Authoritative Accounting Preview from Backend */}
                {selectedPreview && (
                  <div
                    data-testid="shortfall-accounting-preview"
                    className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-3.5 space-y-2 text-xs"
                  >
                    <p className="font-semibold text-indigo-950">
                      Dự toán phân bổ kế toán từ Backend (Authoritative Preview)
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div className="bg-white rounded p-2 border border-indigo-100">
                        <p className="text-[10px] text-slate-500">Nợ tài xế</p>
                        <p className="font-bold text-rose-700 tabular-nums">
                          {formatVnd(selectedPreview.driverDebtAmount)}
                        </p>
                      </div>
                      <div className="bg-white rounded p-2 border border-indigo-100">
                        <p className="text-[10px] text-slate-500">COD quyết toán Shop</p>
                        <p className="font-bold text-emerald-700 tabular-nums">
                          {formatVnd(selectedPreview.settledShopCodAmount)}
                        </p>
                      </div>
                      <div className="bg-white rounded p-2 border border-indigo-100">
                        <p className="text-[10px] text-slate-500">Phí nền tảng thu</p>
                        <p className="font-bold text-slate-900 tabular-nums">
                          {formatVnd(selectedPreview.platformFeeCollected)}
                        </p>
                      </div>
                      <div className="bg-white rounded p-2 border border-indigo-100">
                        <p className="text-[10px] text-slate-500">Ròng dự kiến đơn</p>
                        <p className="font-bold text-indigo-700 tabular-nums">
                          {formatVnd(selectedPreview.expectedNetItemAmount)}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="input-shortfall-note"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Ghi chú / Lý do xử lý shortfall <span className="text-rose-600">*</span>
                  </label>
                  <textarea
                    id="input-shortfall-note"
                    value={note}
                    disabled={!eligibility?.canResolve || submitting}
                    onChange={(e) => {
                      setNote(e.target.value);
                      setConfirmStep(false);
                    }}
                    rows={3}
                    placeholder="Nhập căn cứ biên bản đối chiếu hoặc lý do xử lý (tối thiểu 5 ký tự)..."
                    className="input-base w-full text-sm py-2"
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="input-shortfall-evidence"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Đường dẫn chứng từ / biên bản (tùy chọn)
                  </label>
                  <input
                    id="input-shortfall-evidence"
                    type="text"
                    value={evidenceUrl}
                    disabled={!eligibility?.canResolve || submitting}
                    onChange={(e) => setEvidenceUrl(e.target.value)}
                    placeholder="https://... (tối đa 500 ký tự)"
                    className="input-base w-full h-9 text-xs"
                  />
                </div>

                {formError && (
                  <div
                    role="alert"
                    data-testid="shortfall-form-error"
                    className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
                  >
                    {formError}
                  </div>
                )}

                {confirmStep ? (
                  <div
                    data-testid="shortfall-confirm-box"
                    className="rounded-lg border border-amber-300 bg-amber-50 p-3.5 space-y-3"
                  >
                    <p className="text-xs text-amber-950 font-semibold">
                      Xác nhận chốt xử lý thiếu COD cho đơn {detail.order.code}?
                    </p>
                    <p className="text-xs text-amber-900 leading-relaxed">
                      Thao tác sẽ chuyển đơn sang <span className="font-mono font-semibold">RECONCILED_AT_HUB</span> bằng phương án{' '}
                      <strong className="font-mono">{resolution}</strong> và không thể hoàn tác hoặc xử lý lại lần 2.
                    </p>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => setConfirmStep(false)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Quay lại sửa
                      </button>
                      <button
                        type="button"
                        id="btn-confirm-resolve-shortfall"
                        disabled={submitting}
                        onClick={() => void handleConfirmResolve()}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#D92D20] hover:bg-[#B42318] text-white text-xs font-semibold disabled:opacity-50"
                      >
                        {submitting ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <CheckCircle2 size={13} />
                        )}
                        Xác nhận xử lý ngay
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      id="btn-prepare-resolve-shortfall"
                      disabled={!eligibility?.canResolve || submitting}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D92D20] hover:bg-[#B42318] text-white text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      Tiếp tục xác nhận xử lý
                    </button>
                  </div>
                )}
              </div>
            </form>
          )}
        </div>
      )}
    </Modal>
  );
}
