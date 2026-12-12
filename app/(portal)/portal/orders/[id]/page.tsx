'use client';

import React, { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Copy,
  ExternalLink,
  Loader2,
  AlertCircle,
  MapPin,
  Package,
  Clock,
  XCircle,
  RotateCcw,
  Image as ImageIcon,
  Info,
  Printer,
} from 'lucide-react';
import {
  getCustomerOrderDetail,
  cancelCustomerOrder,
  requestOrderRedelivery,
  ApiError,
} from '@/lib/customerApi';
import { useToast } from '@/context/ToastContext';
import { StatusBadge } from '@/components/common/StatusBadge';
import { WaybillModal } from '@/components/orders/WaybillModal';
import { formatDateTimeVi, formatVnd } from '@/lib/validators';
import type { CustomerOrderDetail } from '@/types/domain';

const RoutePreviewMap = dynamic(() => import('@/components/map/RoutePreviewMap'), {
  ssr: false,
});

const CANCELLABLE_STATUSES = new Set(['CREATED', 'CONFIRMED']);

export default function CustomerOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const orderId = params?.id;
  const toast = useToast();

  const [order, setOrder] = useState<CustomerOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [showWaybill, setShowWaybill] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!orderId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getCustomerOrderDetail(orderId);
      setOrder(data);
    } catch (err: unknown) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không tìm thấy đơn hàng hoặc bạn không có quyền truy cập.',
      );
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleCancelOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || actionLoading) return;
    setActionLoading(true);
    try {
      await cancelCustomerOrder(order.id, cancelReason);
      toast.success(`Đã hủy vận đơn ${order.code}`);
      setCancelModalOpen(false);
      setCancelReason('');
      await loadDetail();
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.message : 'Không thể hủy vận đơn này.';
      toast.error(msg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleRedeliver = async () => {
    if (!order || actionLoading) return;
    setActionLoading(true);
    try {
      await requestOrderRedelivery(order.id);
      toast.success(`Đã gửi yêu cầu giao lại cho đơn ${order.code}`);
      await loadDetail();
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.message : 'Không thể gửi yêu cầu giao lại.';
      toast.error(msg);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="card p-12 flex items-center justify-center gap-2 text-slate-500 text-sm">
        <Loader2 size={18} className="animate-spin text-[#FA7070]" />
        Đang tải chi tiết vận đơn...
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-xl mx-auto card p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
          <AlertCircle size={24} />
        </div>
        <h2 className="text-lg font-bold text-slate-900">Không thể hiển thị đơn hàng</h2>
        <p className="text-sm text-slate-600">{error || 'Đơn hàng không tồn tại.'}</p>
        <Link href="/portal/orders" className="btn-secondary h-10 px-4 text-sm mx-auto">
          <ArrowLeft size={15} /> Quay lại danh sách đơn
        </Link>
      </div>
    );
  }

  const canCancel = CANCELLABLE_STATUSES.has(order.status);
  const canRedeliver = order.status === 'FAILED';

  const pickupPt =
    order.pickupLatitude !== null && order.pickupLongitude !== null
      ? {
          lat: Number(order.pickupLatitude),
          lng: Number(order.pickupLongitude),
          label: order.pickupAddress || undefined,
        }
      : null;

  const deliveryPt = {
    lat: Number(order.deliveryLatitude),
    lng: Number(order.deliveryLongitude),
    label: order.deliveryAddress,
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <Link
            href="/portal/orders"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft size={14} /> Quay lại danh sách đơn hàng
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-extrabold font-mono text-slate-900">{order.code}</h1>
            <StatusBadge status={order.status} />
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(order.code);
                toast.success('Đã sao chép mã vận đơn');
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
              title="Sao chép mã vận đơn"
            >
              <Copy size={15} />
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Ngày tạo: {formatDateTimeVi(order.createdAt)} · Dịch vụ:{' '}
            <strong>{order.serviceType === 'EXPRESS' ? 'Hỏa tốc' : 'Tiêu chuẩn'}</strong> · Lấy
            hàng:{' '}
            <strong>
              {order.pickupMethod === 'DOOR_PICKUP' ? 'Tận nơi' : 'Gửi tại bưu cục'}
            </strong>
          </p>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowWaybill(true)}
            className="btn-secondary h-10 px-4 text-xs sm:text-sm"
            id="btn-print-waybill"
          >
            <Printer size={14} /> In phiếu gửi
          </button>

          <Link
            href={`/track?code=${encodeURIComponent(order.code)}`}
            className="btn-secondary h-10 px-4 text-xs sm:text-sm"
          >
            <ExternalLink size={14} /> Link tra cứu công khai
          </Link>

          {canRedeliver && (
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => void handleRedeliver()}
              className="btn-primary h-10 px-4 text-xs sm:text-sm disabled:opacity-60"
              id="btn-order-redeliver"
            >
              {actionLoading ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <RotateCcw size={14} />
              )}
              Yêu cầu giao lại
            </button>
          )}

          {canCancel && (
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => setCancelModalOpen(true)}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs sm:text-sm font-semibold transition-colors disabled:opacity-60"
              id="btn-open-cancel-order"
            >
              <XCircle size={15} /> Hủy vận đơn
            </button>
          )}
        </div>
      </div>

      {/* Hub-and-Spoke Nationwide Route Bar */}
      {(order.pickupDepot || order.currentDepot || order.deliveryDepot) && (
        <div className="card p-4 bg-indigo-50/70 border-indigo-200/80 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          <span className="font-bold text-indigo-900 uppercase tracking-wide">
            Tuyến Hub vận chuyển:
          </span>
          {order.pickupDepot && (
            <span className="text-slate-700">
              Hub lấy: <strong className="text-slate-900">{order.pickupDepot.name}</strong>
            </span>
          )}
          {order.currentDepot && (
            <span className="px-2.5 py-0.5 rounded-full bg-white border border-indigo-200 text-indigo-800 font-semibold">
              Kho hiện tại: {order.currentDepot.name}
            </span>
          )}
          {order.deliveryDepot && (
            <span className="text-slate-700">
              Hub giao đích:{' '}
              <strong className="text-indigo-800">{order.deliveryDepot.name}</strong>
            </span>
          )}
          {order.routeScope && (
            <span className="ml-auto px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-semibold">
              {order.routeScope === 'INTER_REGION'
                ? 'Liên miền Toàn quốc'
                : order.routeScope === 'INTRA_REGION'
                  ? 'Nội miền / Liên Hub'
                  : 'Nội Hub'}
            </span>
          )}
        </div>
      )}

      {/* Return Status Banner */}
      {(order.status === 'RETURNING' || order.status === 'RETURNED') && (
        <div
          className={`rounded-2xl border p-4 flex items-start gap-3 ${
            order.status === 'RETURNED'
              ? 'bg-stone-50 border-stone-200 text-stone-800'
              : 'bg-orange-50 border-orange-200 text-orange-900'
          }`}
        >
          <RotateCcw
            size={18}
            className={`shrink-0 mt-0.5 ${
              order.status === 'RETURNED' ? 'text-stone-600' : 'text-orange-600'
            }`}
          />
          <div className="space-y-1 text-sm">
            <p className="font-bold">
              {order.status === 'RETURNED'
                ? 'Đơn hàng đã hoàn thành công về Shop'
                : 'Đơn hàng đang trên đường hoàn về Shop'}
            </p>
            {order.returnReason && (
              <p className="text-xs leading-relaxed">
                <span className="font-semibold">Lý do hoàn hàng:</span> {order.returnReason}
              </p>
            )}
            {order.status === 'RETURNED' && (
              <p className="text-xs text-stone-600">
                Phí hoàn hàng sẽ được hạch toán trong kỳ đối soát COD tiếp theo của Shop.
              </p>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column */}
        <div className="lg:col-span-7 space-y-6">
          {/* Addresses */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="card p-5 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                <MapPin size={14} /> Điểm lấy hàng (A)
              </p>
              <p className="text-sm font-bold text-slate-900">{order.senderName || '—'}</p>
              <p className="text-xs text-slate-600">{order.senderPhone || '—'}</p>
              <p className="text-xs text-slate-600 leading-relaxed">
                {order.pickupAddress || '—'}
              </p>
            </div>
            <div className="card p-5 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#D94A4A] flex items-center gap-1.5">
                <MapPin size={14} /> Điểm giao hàng (B)
              </p>
              <p className="text-sm font-bold text-slate-900">{order.receiverName}</p>
              <p className="text-xs text-slate-600">{order.receiverPhone}</p>
              <p className="text-xs text-slate-600 leading-relaxed">{order.deliveryAddress}</p>
            </div>
          </div>

          {/* Map */}
          <div className="card p-4 space-y-2">
            <p className="text-xs font-semibold text-slate-700">Bản đồ vị trí lấy & giao hàng</p>
            <RoutePreviewMap pickup={pickupPt} delivery={deliveryPt} height="250px" />
          </div>

          {/* Package & Pricing Breakdown */}
          <div className="card p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Package size={17} className="text-[#FA7070]" /> Kiện hàng & Chi tiết cước phí
            </h2>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50">
                <p className="text-slate-500">Hàng hóa</p>
                <p className="font-semibold text-slate-900 mt-0.5">{order.itemName || '—'}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50">
                <p className="text-slate-500">Khối lượng</p>
                <p className="font-semibold text-slate-900 mt-0.5">{order.weightKg} kg</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50">
                <p className="text-slate-500">Giá trị khai báo</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {formatVnd(order.declaredValue)}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50">
                <p className="text-slate-500">Người trả cước</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {order.feePayer === 'RECEIVER' ? 'Người nhận' : 'Người gửi'}
                </p>
              </div>
            </div>

            {order.notes && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-700">
                <strong>Ghi chú:</strong> {order.notes}
              </div>
            )}

            {order.pricingSnapshot?.isFallbackDistance && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
                <Info size={14} className="shrink-0 mt-0.5 text-amber-600" />
                <span>
                  Khoảng cách ({order.pricingSnapshot.distanceKm} km) được ước tính bằng phương pháp dự phòng ({order.pricingSnapshot.fallbackReason}) tại thời điểm tạo đơn.
                </span>
              </div>
            )}

            <div className="space-y-2 text-sm pt-2 border-t border-slate-100">
              <div className="flex justify-between text-slate-600">
                <span>Cước vận chuyển</span>
                <span className="font-medium text-slate-900">{formatVnd(order.deliveryFee)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Phí bảo hiểm</span>
                <span className="font-medium text-slate-900">{formatVnd(order.insuranceFee)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Tiền hàng thu hộ (COD)</span>
                <span className="font-medium text-slate-900">{formatVnd(order.codAmount)}</span>
              </div>
              <div className="flex justify-between font-bold text-slate-900 pt-2 border-t border-slate-200">
                <span>Tổng tiền tài xế thu người nhận</span>
                <span className="text-[#D94A4A]">{formatVnd(order.driverCollectAmount)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Timeline & POD */}
        <div className="lg:col-span-5 space-y-6">
          <div className="card p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Clock size={17} className="text-[#FA7070]" /> Lịch sử hành trình
            </h2>

            {order.timeline.length === 0 ? (
              <p className="text-sm text-slate-500">Chưa có mốc hành trình nào.</p>
            ) : (
              <ol className="space-y-4">
                {order.timeline.map((item, idx) => {
                  const isLatest = idx === order.timeline.length - 1;
                  return (
                    <li key={item.id} className="relative pl-6">
                      {idx < order.timeline.length - 1 && (
                        <span className="absolute left-[7px] top-5 bottom-[-18px] w-0.5 bg-slate-200" />
                      )}
                      <span
                        className={`absolute left-0 top-1.5 w-4 h-4 rounded-full border-2 border-white shadow-xs ${
                          isLatest ? 'bg-[#FA7070]' : 'bg-slate-300'
                        }`}
                      />
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge status={item.status} showDot={false} />
                          <span className="text-[11px] text-slate-400">
                            {formatDateTimeVi(item.timestamp)}
                          </span>
                        </div>
                        {item.note && <p className="text-xs text-slate-600">{item.note}</p>}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>

          {/* POD Photo if available */}
          {order.podPhotoUrl && (
            <div className="card p-5 sm:p-6 space-y-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ImageIcon size={17} className="text-emerald-600" /> Ảnh xác nhận giao hàng (POD)
              </h2>
              <a
                href={order.podPhotoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block rounded-xl overflow-hidden border border-slate-200 hover:opacity-95 transition-opacity"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={order.podPhotoUrl}
                  alt={`Ảnh POD đơn hàng ${order.code}`}
                  className="w-full h-60 object-cover"
                />
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Cancel Modal */}
      {cancelModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(15,23,42,0.45)', backdropFilter: 'blur(6px)' }}
        >
          <form
            onSubmit={handleCancelOrder}
            className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-scale-in"
          >
            <h3 className="text-lg font-bold text-slate-900">Xác nhận hủy vận đơn</h3>
            <p className="text-sm text-slate-600">
              Bạn có chắc chắn muốn hủy đơn <strong className="font-mono">{order.code}</strong> không? Thao tác này không thể hoàn tác.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Lý do hủy (không bắt buộc)
              </label>
              <textarea
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="VD: Khách đổi địa chỉ nhận, đặt nhầm đơn..."
                maxLength={500}
                className="w-full p-3 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#FA7070]"
                id="cancel-order-reason"
              />
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setCancelModalOpen(false)}
                className="btn-secondary h-10 text-sm"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={actionLoading}
                className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold disabled:opacity-60"
                id="btn-confirm-cancel-order"
              >
                {actionLoading ? <Loader2 size={15} className="animate-spin" /> : <XCircle size={15} />}
                Xác nhận hủy
              </button>
            </div>
          </form>
        </div>
      )}
      {showWaybill && (
        <WaybillModal order={order} onClose={() => setShowWaybill(false)} />
      )}
    </div>
  );
}
