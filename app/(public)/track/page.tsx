'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Search,
  Package,
  MapPin,
  Clock,
  Loader2,
  AlertCircle,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { fetchPublicTracking, ApiError } from '@/lib/customerApi';
import { StatusBadge } from '@/components/common/StatusBadge';
import { formatDateTimeVi } from '@/lib/validators';
import type { PublicTrackingData } from '@/types/domain';

function PublicTrackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialCode = searchParams.get('code') || '';

  const [codeInput, setCodeInput] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tracking, setTracking] = useState<PublicTrackingData | null>(null);

  const performLookup = useCallback(async (rawCode: string) => {
    const cleaned = rawCode.trim();
    if (!cleaned) {
      setError('Vui lòng nhập mã vận đơn cần tra cứu.');
      setTracking(null);
      return;
    }

    setLoading(true);
    setError(null);
    setTracking(null);
    try {
      const data = await fetchPublicTracking(cleaned);
      setTracking(data);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 404) {
        setError(`Không tìm thấy vận đơn với mã "${cleaned}". Vui lòng kiểm tra lại mã vận đơn.`);
      } else if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Không thể tra cứu vận đơn lúc này. Vui lòng thử lại sau.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialCode.trim()) {
      setCodeInput(initialCode);
      void performLookup(initialCode);
    }
  }, [initialCode, performLookup]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = codeInput.trim();
    if (!cleaned) {
      setError('Vui lòng nhập mã vận đơn.');
      return;
    }
    router.replace(`/track?code=${encodeURIComponent(cleaned)}`);
    void performLookup(cleaned);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header & Search */}
      <div className="card p-6 sm:p-8 space-y-5">
        <div className="text-center max-w-xl mx-auto space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF0F0] text-[#FA7070] flex items-center justify-center mx-auto">
            <Truck size={24} />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Tra cứu hành trình vận đơn</h1>
          <p className="text-sm text-slate-500">
            Nhập mã vận đơn SmartExpress để kiểm tra trạng thái giao nhận mà không cần đăng nhập.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="max-w-xl mx-auto flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search
              size={17}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="Nhập mã vận đơn (VD: ORD-20261204-XXXXXX)"
              className="input-base pl-10 text-sm"
              id="public-track-input"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="btn-primary h-11 px-6 justify-center disabled:opacity-60"
            id="btn-public-track-submit"
          >
            {loading ? (
              <>
                <Loader2 size={16} className="animate-spin" /> Đang tra cứu...
              </>
            ) : (
              <>
                <Search size={16} /> Tra cứu
              </>
            )}
          </button>
        </form>

        <p className="text-center text-xs text-slate-400 flex items-center justify-center gap-1.5">
          <ShieldCheck size={14} className="text-emerald-600" />
          Thông tin cá nhân người gửi/người nhận và số liệu tài chính được bảo mật ẩn danh.
        </p>
      </div>

      {/* Error */}
      {error && (
        <div
          className="card p-5 bg-red-50 border-red-200 text-red-700 text-sm flex items-start gap-2.5 animate-fade-in"
          role="alert"
          id="public-track-error"
        >
          <AlertCircle size={18} className="shrink-0 mt-0.5 text-red-600" />
          <p>{error}</p>
        </div>
      )}

      {/* Tracking Result */}
      {tracking && (
        <div className="space-y-6 animate-fade-in" id="public-track-result">
          {/* Summary Card */}
          <div className="card p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <p className="text-xs text-slate-500">Mã vận đơn</p>
                <h2 className="text-xl font-extrabold font-mono text-slate-900">{tracking.code}</h2>
              </div>
              <div className="text-right">
                <StatusBadge status={tracking.status} />
                <p className="text-xs text-slate-500 mt-1">{tracking.statusLabel}</p>
              </div>
            </div>

            {/* Predicted ETA Banner */}
            {tracking.status === 'DELIVERED' ? (
              <div
                className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-3 text-sm"
                id="public-track-eta-delivered"
              >
                <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <Clock size={18} />
                </div>
                <div>
                  <p className="font-semibold text-emerald-900">Đơn hàng đã giao thành công</p>
                  <p className="text-xs text-emerald-700">
                    Cập nhật hoàn tất lúc {formatDateTimeVi(tracking.updatedAt)}
                  </p>
                </div>
              </div>
            ) : tracking.estimatedDeliveryAt ? (
              <div
                className="p-4 rounded-xl bg-sky-50 border border-sky-200 flex flex-wrap items-center justify-between gap-3 text-sm"
                id="public-track-eta-card"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                    <Clock size={18} />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-sky-700">
                      Thời gian giao hàng dự kiến (ETA)
                    </p>
                    <p className="text-base font-bold text-slate-900">
                      {formatDateTimeVi(tracking.estimatedDeliveryAt)}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-white border border-sky-200 text-sky-700">
                  Ước lượng tự động theo tuyến VRP
                </span>
              </div>
            ) : (
              <div
                className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2.5 text-xs text-slate-600"
                id="public-track-eta-pending"
              >
                <Clock size={15} className="text-slate-400 shrink-0" />
                <span>
                  Thời gian giao dự kiến (ETA) sẽ tự động hiển thị ngay khi đơn hàng được điều phối
                  vào tuyến giao.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                  <MapPin size={13} /> Khu vực gửi hàng
                </p>
                <p className="font-semibold text-slate-900">{tracking.sender?.name || 'Người gửi'}</p>
                <p className="text-xs text-slate-600">{tracking.sender?.area || 'Khu vực nội vùng'}</p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                <p className="text-xs font-semibold text-[#D94A4A] flex items-center gap-1">
                  <MapPin size={13} /> Khu vực nhận hàng
                </p>
                <p className="font-semibold text-slate-900">
                  {tracking.receiver?.name || 'Người nhận'} · <span className="font-mono">{tracking.receiver?.phone || '—'}</span>
                </p>
                <p className="text-xs text-slate-600">{tracking.receiver?.area || '—'}</p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                <p className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                  <Package size={13} /> Kiện hàng & Dịch vụ
                </p>
                <p className="font-semibold text-slate-900">
                  {tracking.itemName || 'Bưu kiện'} ({tracking.weightKg} kg)
                </p>
                <p className="text-xs text-slate-600">
                  {tracking.serviceType === 'EXPRESS' ? 'Giao Hỏa tốc' : 'Giao Tiêu chuẩn'} · Tạo lúc{' '}
                  {formatDateTimeVi(tracking.createdAt)}
                </p>
              </div>
            </div>

            {(tracking.pickupDepotName || tracking.currentDepotName || tracking.deliveryDepotName) && (
              <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200/70 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                <span className="font-semibold text-indigo-900">Tuyến Hub vận chuyển:</span>
                {tracking.pickupDepotName && (
                  <span className="text-slate-700">
                    Hub lấy: <strong className="text-slate-900">{tracking.pickupDepotName}</strong>
                  </span>
                )}
                {tracking.currentDepotName && (
                  <span className="px-2 py-0.5 rounded-full bg-white border border-indigo-200 text-indigo-800 font-semibold">
                    Đang tại: {tracking.currentDepotName}
                  </span>
                )}
                {tracking.deliveryDepotName && (
                  <span className="text-slate-700">
                    Hub giao đích:{' '}
                    <strong className="text-indigo-800">{tracking.deliveryDepotName}</strong>
                  </span>
                )}
              </div>
            )}

            {(tracking.status === 'RETURNING' || tracking.status === 'RETURNED') && (
              <div
                className={`rounded-xl border p-3.5 text-sm ${
                  tracking.status === 'RETURNED'
                    ? 'bg-stone-50 border-stone-200 text-stone-800'
                    : 'bg-orange-50 border-orange-200 text-orange-900'
                }`}
              >
                <p className="font-semibold">
                  {tracking.status === 'RETURNED'
                    ? 'Đơn hàng đã được hoàn trả về người gửi'
                    : 'Đơn hàng đang được hoàn trả về người gửi'}
                </p>
                {tracking.returnReason && (
                  <p className="text-xs mt-1">
                    <span className="font-medium">Lý do hoàn hàng:</span> {tracking.returnReason}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Public Timeline */}
          <div className="card p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Clock size={17} className="text-[#FA7070]" /> Hành trình vận chuyển
            </h3>

            {(tracking.timeline ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">Chưa có cập nhật hành trình.</p>
            ) : (
              <ol className="space-y-5">
                {(tracking.timeline ?? []).map((stepItem, idx) => {
                  const isLatest = idx === (tracking.timeline ?? []).length - 1;
                  return (
                    <li key={`${stepItem.status}-${idx}`} className="relative pl-7">
                      {idx < (tracking.timeline ?? []).length - 1 && (
                        <span className="absolute left-[7px] top-5 bottom-[-22px] w-0.5 bg-slate-200" />
                      )}
                      <span
                        className={`absolute left-0 top-1.5 w-4 h-4 rounded-full border-2 border-white shadow-xs ${
                          isLatest ? 'bg-[#FA7070]' : 'bg-slate-300'
                        }`}
                      />
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            {stepItem.statusLabel}
                          </span>
                          <span className="text-xs text-slate-400">
                            {formatDateTimeVi(stepItem.timestamp)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">{stepItem.description}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function PublicTrackingPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-4xl mx-auto px-4 py-16 flex items-center justify-center">
          <Loader2 size={24} className="animate-spin text-[#FA7070]" />
        </div>
      }
    >
      <PublicTrackContent />
    </Suspense>
  );
}
