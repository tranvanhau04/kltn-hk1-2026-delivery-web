'use client';

import React, { useState, useMemo, useCallback, useEffect } from 'react';
import {
  Plus, Download, Eye, Pencil,
  MapPin, Phone, User, Clock,
  CheckCircle, Truck, AlertCircle,
  Image as ImageIcon, Weight, Box,
  FileText, DollarSign, Navigation,
  FileDown, Loader2, Printer,
  RotateCcw, PackageCheck,
} from 'lucide-react';
import { DataTable, type ColumnDef, type FilterTab } from '@/components/common/DataTable';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Modal } from '@/components/common/Modal';
import { CascadingRegionHubSelect } from '@/components/common/CascadingRegionHubSelect';
import { useApp } from '@/context/AppContext';
import { formatDateTime, formatCurrency, cn } from '@/lib/utils';
import {
  fetchOrders,
  fetchOrderStatusCounts,
  createOrder,
  updateOrder,
  fetchOrderPod,
  exportOrdersExcel,
  startOrderReturnApi,
  completeOrderReturnApi,
  type ApiPodData,
} from '@/lib/api';
import type { Order, OrderStatus } from '@/types/domain';
import { useToast } from '@/context/ToastContext';
import { useDebounce } from '@/hooks/useDebounce';
import dynamic from 'next/dynamic';

// Lazy-load modals to avoid SSR issues
const MapPickerModal = dynamic(() => import('@/components/map/MapPickerModal'), { ssr: false });
const ImportExcelModal = dynamic(() => import('@/components/orders/ImportExcelModal'), { ssr: false });
const WaybillModal = dynamic(() => import('@/components/orders/WaybillModal').then((m) => m.WaybillModal), { ssr: false });
const EditOrderModal = dynamic(() => import('@/components/orders/EditOrderModal').then((m) => m.EditOrderModal), { ssr: false });

// ─── Delivery Progress Stepper ───────────────────────────────────
const STEPS: { key: OrderStatus[]; label: string; icon: React.ReactNode }[] = [
  { key: ['NEW'],         label: 'Đã tạo',     icon: <FileText size={14} /> },
  { key: ['ASSIGNED'],    label: 'Đã giao TX', icon: <User size={14} /> },
  { key: ['IN_TRANSIT'],  label: 'Đang giao',  icon: <Truck size={14} /> },
  { key: ['DELIVERED'],   label: 'Hoàn thành', icon: <CheckCircle size={14} /> },
];
const FAILED_STEPS: { key: OrderStatus[]; label: string; icon: React.ReactNode }[] = [
  { key: ['NEW'],         label: 'Đã tạo',     icon: <FileText size={14} /> },
  { key: ['ASSIGNED'],    label: 'Đã giao TX', icon: <User size={14} /> },
  { key: ['IN_TRANSIT'],  label: 'Đang giao',  icon: <Truck size={14} /> },
  { key: ['FAILED', 'RESCHEDULED'], label: 'Thất bại / Dời lịch', icon: <AlertCircle size={14} /> },
];

const RETURN_STEPS: { key: OrderStatus[]; label: string; icon: React.ReactNode }[] = [
  { key: ['IN_TRANSIT'], label: 'Giao hàng', icon: <Truck size={14} /> },
  { key: ['FAILED'], label: 'Giao thất bại', icon: <AlertCircle size={14} /> },
  { key: ['RETURNING'], label: 'Đang hoàn', icon: <RotateCcw size={14} /> },
  { key: ['RETURNED'], label: 'Đã hoàn Shop', icon: <PackageCheck size={14} /> },
];

const STATUS_STEP_INDEX: Record<string, number> = {
  NEW: 0,
  ASSIGNED: 1,
  IN_TRANSIT: 2,
  DELIVERED: 3,
  FAILED: 3,
  RESCHEDULED: 3,
  RETURNING: 2,
  RETURNED: 3,
};

function DeliveryProgressStepper({ status }: { status: OrderStatus }) {
  const isReturn = status === 'RETURNING' || status === 'RETURNED';
  const steps = isReturn
    ? RETURN_STEPS
    : ['FAILED', 'RESCHEDULED'].includes(status)
    ? FAILED_STEPS
    : STEPS;
  const currentStep = STATUS_STEP_INDEX[status] ?? 0;
  const isFailed = ['FAILED', 'RESCHEDULED'].includes(status);

  return (
    <div className="flex items-center gap-0">
      {steps.map((step, i) => {
        const done = i < currentStep;
        const active = i === currentStep;
        const isLast = i === steps.length - 1;
        return (
          <React.Fragment key={i}>
            <div className="flex flex-col items-center gap-1.5 min-w-0">
              <div className={cn(
                'w-7 h-7 rounded-md flex items-center justify-center border transition-colors',
                done  ? 'bg-slate-900 border-slate-900 text-white' :
                active && isFailed ? 'bg-red-50 border-red-200 text-[#D92D20]' :
                active ? 'bg-slate-100 border-slate-900 text-slate-900' :
                'bg-white border-slate-200 text-slate-300'
              )}>
                {step.icon}
              </div>
              <span className={cn(
                'text-[10px] text-center leading-tight px-1',
                done ? 'text-slate-900 font-medium' :
                active ? (isFailed ? 'text-[#D92D20] font-semibold' : 'text-slate-900 font-semibold') :
                'text-slate-400'
              )}>
                {step.label}
              </span>
            </div>
            {!isLast && (
              <div className={cn(
                'flex-1 h-[1.5px] mx-1.5 mb-5',
                done ? 'bg-slate-900' : 'bg-slate-200'
              )} />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

// ─── Order Detail Modal (Frame 06) ───────────────────────────────
function OrderDetailModal({
  order,
  onClose,
  onOpenMap,
  onRelocate,
  onPrint,
  onStartReturn,
  onCompleteReturn,
}: {
  order: Order;
  onClose: () => void;
  onOpenMap: () => void;
  onRelocate: () => void;
  onPrint?: () => void;
  onStartReturn?: () => void;
  onCompleteReturn?: () => void;
}) {
  const isDelivered = order.status === 'DELIVERED';
  const isTerminal =
    order.status === 'DELIVERED' ||
    order.status === 'RETURNED' ||
    order.status === 'CANCELLED';
  const needsGeoReview = order.isGeocoded === false;
  const isEligibleForPod = order.status === 'DELIVERED' || order.status === 'FAILED';

  const [podData, setPodData] = useState<ApiPodData | null>(null);
  const [podLoading, setPodLoading] = useState(isEligibleForPod);
  const [imgError, setImgError] = useState(false);

  // Fetch POD khi mở modal
  useEffect(() => {
    let isCancelled = false;

    if (isEligibleForPod) {
      fetchOrderPod(order.id)
        .then((data) => {
          if (!isCancelled) {
            setPodData(data);
            setPodLoading(false);
          }
        })
        .catch(() => {
          if (!isCancelled) {
            setPodData(null);
            setPodLoading(false);
          }
        });
    }

    return () => {
      isCancelled = true;
    };
  }, [order.id, isEligibleForPod]);

  // Construct full photo URL: Nếu đã là URL tuyệt đối (S3 Presigned URL) thì dùng trực tiếp
  const apiHost = process.env.NEXT_PUBLIC_API_URL
    ? process.env.NEXT_PUBLIC_API_URL.replace(/\/api\/?$/, '')
    : 'http://localhost:3001';
  const fullPhotoUrl = podData?.photoUrl
    ? (podData.photoUrl.startsWith('http://') || podData.photoUrl.startsWith('https://')
        ? podData.photoUrl
        : `${apiHost}${podData.photoUrl}`)
    : null;
  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Chi tiết đơn hàng – ${order.code}`}
      subtitle={`Tạo lúc ${formatDateTime(order.createdAt)}`}
      size="xl"
      footer={
        <>
          <button onClick={onClose} className="btn-secondary">Đóng</button>
          {onPrint && (
            <button
              onClick={onPrint}
              className="btn-secondary text-sm flex items-center gap-1.5"
              id="btn-print-detail-order"
            >
              <Printer size={15} className="text-gray-600" /> In phiếu gửi
            </button>
          )}
          {!isTerminal && (
            <button onClick={onRelocate} className="btn-secondary text-sm" id="btn-relocate-order">
              <Navigation size={15} /> Định vị lại
            </button>
          )}
          {order.status === 'FAILED' && onStartReturn && (
            <button
              onClick={onStartReturn}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-medium transition-colors"
              id="btn-detail-start-return"
            >
              <RotateCcw size={15} /> Bắt đầu hoàn hàng
            </button>
          )}
          {order.status === 'RETURNING' && onCompleteReturn && (
            <button
              onClick={onCompleteReturn}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium transition-colors"
              id="btn-detail-complete-return"
            >
              <PackageCheck size={15} /> Xác nhận đã hoàn về Shop
            </button>
          )}
          <button onClick={onOpenMap} className="btn-primary">
            <MapPin size={15} /> Xem bản đồ
          </button>
        </>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Left Column */}
        <div className="space-y-5">
          {/* Customer Info */}
          <div>
            <h3 className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2.5">Thông tin khách hàng</h3>
            <div className="space-y-2.5">
              <div className="flex items-center gap-3 p-3 bg-slate-50/70 border border-slate-200/70 rounded-lg">
                <div className="w-8 h-8 rounded-md bg-white border border-slate-200 flex items-center justify-center shrink-0">
                  <User size={14} className="text-slate-600" />
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Người nhận</p>
                  <p className="text-sm font-medium text-slate-900">{order.receiverName}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 p-3 bg-slate-50/70 border border-slate-200/70 rounded-lg">
                <div className="w-8 h-8 rounded-md bg-white border border-slate-200 flex items-center justify-center shrink-0">
                  <Phone size={14} className="text-slate-600" />
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Số điện thoại</p>
                  <p className="text-sm font-medium text-slate-900 tabular-nums">{order.receiverPhone}</p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3 bg-slate-50/70 border border-slate-200/70 rounded-lg">
                <div className="w-8 h-8 rounded-md bg-white border border-slate-200 flex items-center justify-center shrink-0 mt-0.5">
                  <MapPin size={14} className="text-slate-600" />
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Địa chỉ giao hàng</p>
                  <p className="text-sm font-medium text-slate-900">{order.deliveryAddress}</p>
                  <p className="text-xs font-mono text-slate-400 mt-0.5 tabular-nums">
                    {Number(order.latitude || 0).toFixed(4)}, {Number(order.longitude || 0).toFixed(4)}
                  </p>
                  {needsGeoReview && (
                    <p className="text-[11px] text-amber-700 font-medium mt-1 flex items-center gap-1">
                      <AlertCircle size={11} /> Tọa độ chưa geocode – cần xác nhận lại
                    </p>
                  )}
                </div>
              </div>
              {order.driverName && (
                <div className="flex items-center gap-3 p-3 bg-slate-50/70 border border-slate-200/70 rounded-lg">
                  <div className="w-8 h-8 rounded-md bg-indigo-50 border border-indigo-200/80 flex items-center justify-center shrink-0">
                    <Truck size={14} className="text-indigo-600" />
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">Tài xế phụ trách</p>
                    <p className="text-sm font-medium text-slate-900">{order.driverName}</p>
                  </div>
                </div>
              )}
              {order.notes && (
                <div className="p-3 bg-amber-50/70 rounded-lg border border-amber-200">
                  <p className="text-[11px] text-amber-800 font-semibold mb-0.5">Ghi chú</p>
                  <p className="text-xs text-amber-700">{order.notes}</p>
                </div>
              )}
            </div>
          </div>

          {/* Delivery Progress */}
          <div>
            <h3 className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2.5">Tiến độ giao hàng</h3>
            <div className="p-4 bg-slate-50/70 border border-slate-200/70 rounded-lg">
              <div className="mb-3.5 flex items-center justify-between">
                <StatusBadge status={order.status} />
                {order.estimatedDelivery && (
                  <div className="flex items-center gap-1 text-xs text-slate-500 tabular-nums">
                    <Clock size={12} /> {formatDateTime(order.estimatedDelivery)}
                  </div>
                )}
              </div>
              <DeliveryProgressStepper status={order.status} />
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div className="space-y-5">
          {/* Package Specs */}
          <div>
            <h3 className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2.5">Thông số kiện hàng</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 bg-slate-50/70 border border-slate-200/70 rounded-lg text-center">
                <Weight size={18} className="text-slate-600 mx-auto mb-1" />
                <p className="text-lg font-semibold text-slate-900 tabular-nums">{order.weightKg}</p>
                <p className="text-xs text-slate-500">kg</p>
              </div>
              <div className="p-3 bg-slate-50/70 border border-slate-200/70 rounded-lg text-center">
                <Box size={18} className="text-indigo-600 mx-auto mb-1" />
                <p className="text-lg font-semibold text-slate-900 tabular-nums">{order.volumeM3}</p>
                <p className="text-xs text-slate-500">m³</p>
              </div>
              <div className="col-span-2 p-3 bg-slate-50/70 border border-slate-200/70 rounded-lg">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <DollarSign size={15} className="text-emerald-600" />
                    <span className="text-xs font-medium text-slate-600">COD thu hộ</span>
                  </div>
                  <span className="text-base font-semibold text-slate-900 tabular-nums">
                    {order.codAmount > 0 ? formatCurrency(order.codAmount) : '–'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Proof of Delivery */}
          <div>
            <h3 className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2.5">Bằng chứng giao hàng (POD)</h3>
            {podLoading ? (
              /* Skeleton shimmer khi đang load */
              <div className="h-32 bg-slate-100 rounded-lg animate-pulse" />
            ) : isDelivered && fullPhotoUrl && !imgError ? (
              /* Ảnh POD thực tế */
              <div className="rounded-lg overflow-hidden border border-slate-200">
                <div className="relative h-48 bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={fullPhotoUrl}
                    alt="Proof of delivery"
                    className="w-full h-full object-contain"
                    loading="lazy"
                    onError={() => setImgError(true)}
                  />
                </div>
                <div className="p-3 bg-emerald-50/70 border-t border-emerald-200/80">
                  <div className="flex items-center gap-2 text-emerald-700">
                    <CheckCircle size={14} />
                    <span className="text-xs font-medium tabular-nums">
                      Xác nhận lúc {podData?.confirmedAt ? formatDateTime(podData.confirmedAt) : '—'}
                    </span>
                  </div>
                  {podData?.codCollected !== undefined && podData.codCollected > 0 && (
                    <p className="text-xs text-emerald-700 mt-1 tabular-nums">
                      COD đã thu: {formatCurrency(podData.codCollected)}
                    </p>
                  )}
                </div>
              </div>
            ) : isDelivered && imgError ? (
              /* Ảnh lỗi / không tải được */
              <div className="flex flex-col items-center justify-center h-28 bg-red-50/70 rounded-lg border border-red-200 gap-1.5">
                <AlertCircle size={20} className="text-red-400" />
                <p className="text-xs text-red-600">Ảnh POD không tải được</p>
              </div>
            ) : order.status === 'RETURNING' || order.status === 'RETURNED' ? (
              /* Đơn đang hoàn / đã hoàn */
              <div
                className={cn(
                  'p-3.5 rounded-lg border',
                  order.status === 'RETURNED'
                    ? 'bg-stone-50 border-stone-200'
                    : 'bg-orange-50/80 border-orange-200',
                )}
              >
                <div
                  className={cn(
                    'flex items-center gap-2 mb-1.5',
                    order.status === 'RETURNED' ? 'text-stone-700' : 'text-orange-700',
                  )}
                >
                  {order.status === 'RETURNED' ? <PackageCheck size={15} /> : <RotateCcw size={15} />}
                  <span className="text-xs font-semibold">
                    {order.status === 'RETURNED'
                      ? 'Đã hoàn hàng về Shop (Chờ quyết toán phí hoàn)'
                      : 'Đang vận chuyển hoàn hàng về Shop'}
                  </span>
                </div>
                <p className="text-xs text-slate-700">
                  <span className="font-medium">Lý do hoàn:</span>{' '}
                  {order.returnReason || 'Chưa ghi nhận lý do'}
                </p>
              </div>
            ) : order.status === 'FAILED' ? (
              /* Đơn thất bại */
              <div className="p-3.5 bg-red-50/70 rounded-lg border border-red-200">
                <div className="flex items-center gap-2 text-[#D92D20] mb-1.5">
                  <AlertCircle size={15} />
                  <span className="text-xs font-semibold">Giao hàng thất bại</span>
                </div>
                <p className="text-xs text-red-600">
                  {podData?.failureReason ?? order.notes ?? 'Không liên lạc được khách hàng'}
                </p>
              </div>
            ) : (
              /* Chưa giao */
              <div className="flex flex-col items-center justify-center h-28 bg-slate-50/70 rounded-lg border border-dashed border-slate-200 gap-1.5">
                <ImageIcon size={20} className="text-slate-300" />
                <p className="text-xs text-slate-400">Chưa có ảnh POD</p>
              </div>
            )}
          </div>

          {/* Order meta */}
          <div className="p-3.5 bg-slate-50/70 border border-slate-200/70 rounded-lg space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-slate-500">Mã đơn</span>
              <span className="font-semibold text-slate-900 font-mono tabular-nums">{order.code}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-500">Khu vực</span>
              <span className="font-medium text-slate-700">{order.zoneId ?? '–'}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-500">Ngày tạo</span>
              <span className="font-medium text-slate-700 tabular-nums">{formatDateTime(order.createdAt)}</span>
            </div>
            {order.estimatedDelivery && (
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">Dự kiến giao</span>
                <span className="font-medium text-slate-700 tabular-nums">{formatDateTime(order.estimatedDelivery)}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ─── New / Edit Order Modal ───────────────────────────────────────
function NewOrderModal({ onClose, onSubmit }: { onClose: () => void; onSubmit: (data: Partial<Order>) => void }) {
  const [form, setForm] = useState({
    receiverName: '',
    receiverPhone: '',
    deliveryAddress: '',
    weightKg: '',
    volumeM3: '',
    codAmount: '',
    notes: '',
  });
  const [showMap, setShowMap] = useState(false);
  const [coords, setCoords] = useState({ lat: 10.8012, lng: 106.7138 });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      receiverName: form.receiverName,
      receiverPhone: form.receiverPhone,
      deliveryAddress: form.deliveryAddress,
      latitude: coords.lat,
      longitude: coords.lng,
      weightKg: parseFloat(form.weightKg) || 0,
      volumeM3: parseFloat(form.volumeM3) || 0,
      codAmount: parseFloat(form.codAmount) || 0,
      notes: form.notes || undefined,
    });
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Thêm đơn hàng mới"
      subtitle="Điền đầy đủ thông tin giao hàng"
      size="lg"
      footer={
        <>
          <button onClick={onClose} className="btn-secondary">Hủy</button>
          <button form="new-order-form" type="submit" className="btn-primary">
            <Plus size={15} /> Tạo đơn hàng
          </button>
        </>
      }
    >
      <form id="new-order-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-500 text-gray-700 mb-1.5">Tên người nhận *</label>
            <input
              required
              value={form.receiverName}
              onChange={(e) => setForm((f) => ({ ...f, receiverName: e.target.value }))}
              placeholder="Nguyễn Văn A"
              className="input-base"
              id="order-receiver-name"
            />
          </div>
          <div>
            <label className="block text-sm font-500 text-gray-700 mb-1.5">Số điện thoại *</label>
            <input
              required
              value={form.receiverPhone}
              onChange={(e) => setForm((f) => ({ ...f, receiverPhone: e.target.value }))}
              placeholder="0901234567"
              className="input-base"
              id="order-receiver-phone"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-500 text-gray-700 mb-1.5">Địa chỉ giao hàng *</label>
          <div className="flex gap-2">
            <input
              required
              value={form.deliveryAddress}
              onChange={(e) => setForm((f) => ({ ...f, deliveryAddress: e.target.value }))}
              placeholder="123 Đường ABC, Phường XYZ, Quận 1, TP.HCM"
              className="input-base flex-1"
              id="order-delivery-address"
            />
            <button
              type="button"
              onClick={() => setShowMap(true)}
              className="btn-secondary shrink-0 px-3 text-xs"
              id="btn-pick-map"
            >
              <MapPin size={14} />
            </button>
          </div>
          <p className="text-[11px] text-gray-400 mt-1">
            Tọa độ: {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-500 text-gray-700 mb-1.5">Trọng lượng (kg)</label>
            <input
              type="number"
              min="0"
              step="0.1"
              value={form.weightKg}
              onChange={(e) => setForm((f) => ({ ...f, weightKg: e.target.value }))}
              placeholder="0.0"
              className="input-base"
              id="order-weight"
            />
          </div>
          <div>
            <label className="block text-sm font-500 text-gray-700 mb-1.5">Thể tích (m³)</label>
            <input
              type="number"
              min="0"
              step="0.001"
              value={form.volumeM3}
              onChange={(e) => setForm((f) => ({ ...f, volumeM3: e.target.value }))}
              placeholder="0.000"
              className="input-base"
              id="order-volume"
            />
          </div>
          <div>
            <label className="block text-sm font-500 text-gray-700 mb-1.5">COD (VND)</label>
            <input
              type="number"
              min="0"
              step="1000"
              value={form.codAmount}
              onChange={(e) => setForm((f) => ({ ...f, codAmount: e.target.value }))}
              placeholder="0"
              className="input-base"
              id="order-cod"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-500 text-gray-700 mb-1.5">Ghi chú</label>
          <textarea
            rows={3}
            value={form.notes}
            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            placeholder="Hướng dẫn giao hàng đặc biệt..."
            className="input-base h-auto py-3 resize-none"
            id="order-notes"
          />
        </div>
      </form>

      {showMap && (
        <MapPickerModal
          initialLat={coords.lat}
          initialLng={coords.lng}
          onConfirm={(lat, lng, address) => { 
            setCoords({ lat, lng }); 
            if (address) setForm(f => ({ ...f, deliveryAddress: address }));
            setShowMap(false); 
          }}
          onClose={() => setShowMap(false)}
        />
      )}
    </Modal>
  );
}

// ─── Main Orders Page ─────────────────────────────────────────────
const STATUS_FILTER_TABS: FilterTab[] = [
  { label: 'Tất cả',       value: 'ALL' },
  { label: 'Mới',          value: 'NEW' },
  { label: 'Đã giao tài xế', value: 'ASSIGNED' },
  { label: 'Đang giao',    value: 'IN_TRANSIT' },
  { label: 'Hoàn thành',   value: 'DELIVERED' },
  { label: 'Ngoại lệ',     value: 'EXCEPTION' },
  { label: 'Hoàn hàng',    value: 'RETURN_FLOW' },
];

const EXCEPTION_STATUSES: OrderStatus[] = ['FAILED', 'RESCHEDULED'];
const RETURN_FLOW_STATUSES: OrderStatus[] = ['RETURNING', 'RETURNED'];

export default function OrdersPage() {
  useApp(); // kept for backward-compat (layout etc.)
  const toast = useToast();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [activeFilter, setActiveFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pageSize] = useState(15);
  const [totalOrders, setTotalOrders] = useState(0);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [printingOrder, setPrintingOrder] = useState<Order | null>(null);
  const [showNewOrder, setShowNewOrder] = useState(false);
  const [showMapForOrder, setShowMapForOrder] = useState<Order | null>(null);
  const [relocateOrder, setRelocateOrder] = useState<Order | null>(null);
  const [localOrders, setLocalOrders] = useState<Order[]>([]);
  const [showImportExcel, setShowImportExcel] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [startReturnTarget, setStartReturnTarget] = useState<Order | null>(null);
  const [returnReasonInput, setReturnReasonInput] = useState('');
  const [completeReturnTarget, setCompleteReturnTarget] = useState<Order | null>(null);
  const [completeReturnNote, setCompleteReturnNote] = useState('');
  const [submittingReturn, setSubmittingReturn] = useState(false);

  const handleUpdateOrder = async (data: Partial<Order>) => {
    if (!editingOrder) return;
    try {
      const updated = await updateOrder(editingOrder.id, data);
      setLocalOrders((prev) =>
        prev.map((o) => (o.id === editingOrder.id ? { ...o, ...updated } : o))
      );
      toast.success('Cập nhật đơn hàng thành công!', `Mã đơn ${updated.code} đã được lưu.`);
      setEditingOrder(null);
    } catch (err: unknown) {
      toast.error('Lỗi cập nhật đơn hàng', (err as Error).message);
      throw err;
    }
  };

  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      const blob = await exportOrdersExcel({
        status: activeFilter !== 'ALL' && activeFilter !== 'EXCEPTION' ? activeFilter : undefined,
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `orders_export_${new Date().toISOString().split('T')[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Xuất file Excel thành công!');
    } catch (err) {
      console.error('Export Excel failed:', err);
      toast.error('Có lỗi xảy ra khi xuất file Excel');
    } finally {
      setIsExporting(false);
    }
  };

  // Cascading Region -> Hub filter state
  const [selectedRegionId, setSelectedRegionId] = useState<string>('');
  const [selectedHubId, setSelectedHubId] = useState<string>('');
  
  const loadOrders = useCallback(async () => {
    try {
      setLoading(true);
      const filterParams: { hubId?: string; regionId?: string } = selectedHubId
        ? { hubId: selectedHubId }
        : selectedRegionId
        ? { regionId: selectedRegionId }
        : {};

      const [res, counts] = await Promise.all([
        fetchOrders({
          status:
            activeFilter === 'EXCEPTION'
              ? EXCEPTION_STATUSES
              : activeFilter === 'RETURN_FLOW'
              ? RETURN_FLOW_STATUSES
              : activeFilter !== 'ALL'
              ? activeFilter
              : undefined,
          search: debouncedSearch || undefined,
          ...filterParams,
          page,
          limit: pageSize,
        }),
        fetchOrderStatusCounts(filterParams).catch(() => ({})),
      ]);

      setLocalOrders(res.data);
      setTotalOrders(res.total);
      if (counts && Object.keys(counts).length > 0) {
        setStatusCounts(counts);
      }
    } catch (err) {
      console.error(err instanceof Error ? err.message : 'Lỗi tải đơn hàng');
    } finally {
      setLoading(false);
    }
  }, [activeFilter, debouncedSearch, selectedHubId, selectedRegionId, page, pageSize]);

  // Reset to page 1 whenever filters change
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, activeFilter, selectedRegionId, selectedHubId]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  /** Update a single order's coordinates in local state after server save */
  const handleCoordinatesSaved = useCallback((orderId: string, lat: number, lng: number) => {
    setLocalOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, latitude: lat, longitude: lng, isGeocoded: true } : o))
    );
    setRelocateOrder(null);
    toast.success('Đã cập nhật tọa độ', 'Vị trí đơn hàng đã được cập nhật thành công.');
  }, [toast]);

  // Build tabs with counts from real API database counts
  const tabsWithCounts = useMemo(() => {
    return STATUS_FILTER_TABS.map((tab) => {
      let count: number | undefined;
      if (tab.value === 'ALL') {
        count = statusCounts['ALL'] ?? totalOrders;
      } else if (tab.value === 'EXCEPTION') {
        count = (statusCounts['FAILED'] ?? 0) + (statusCounts['RESCHEDULED'] ?? 0);
      } else if (tab.value === 'RETURN_FLOW') {
        count = (statusCounts['RETURNING'] ?? 0) + (statusCounts['RETURNED'] ?? 0);
      } else {
        count = statusCounts[tab.value];
      }
      return {
        ...tab,
        count,
      };
    });
  }, [statusCounts, totalOrders]);

  const columns: ColumnDef<Order>[] = [
    {
      key: 'code',
      header: 'Mã đơn',
      sortable: true,
      render: (v) => (
        <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">{String(v)}</span>
      ),
    },
    {
      key: 'receiverName',
      header: 'Người nhận',
      sortable: true,
      render: (v, row) => (
        <div>
          <p className="font-medium text-slate-900 text-sm">{String(v)}</p>
          <p className="text-xs text-slate-500 tabular-nums">{(row as Order).receiverPhone}</p>
        </div>
      ),
    },
    {
      key: 'deliveryAddress',
      header: 'Địa chỉ giao',
      render: (v) => (
        <span className="text-xs text-slate-600 max-w-[200px] block truncate">{String(v)}</span>
      ),
    },
    {
      key: 'weightKg',
      header: 'Trọng lượng',
      sortable: true,
      align: 'center',
      render: (v) => <span className="text-sm text-slate-700 tabular-nums">{String(v)} kg</span>,
    },
    {
      key: 'codAmount',
      header: 'COD',
      sortable: true,
      align: 'right',
      render: (v) => (
        <span className={cn('text-sm font-medium tabular-nums', Number(v) > 0 ? 'text-emerald-700' : 'text-slate-400')}>
          {Number(v) > 0 ? formatCurrency(Number(v)) : '–'}
        </span>
      ),
    },
    {
      key: 'driverName',
      header: 'Tài xế',
      render: (v) =>
        v ? (
          <span className="text-sm text-slate-700">{String(v)}</span>
        ) : (
          <span className="text-xs text-slate-400 italic">Chưa gán</span>
        ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      sortable: true,
      render: (v) => <StatusBadge status={v as OrderStatus} />,
    },
    {
      key: 'depotId',
      header: 'Kho / Hub',
      render: (_v, row) => (
        <span className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded inline-block max-w-[130px] truncate">
          {row.depot?.name || 'Hub 01 - Gò Vấp'}
        </span>
      ),
    },
    {
      key: 'createdAt',
      header: 'Ngày tạo',
      sortable: true,
      render: (v) => <span className="text-xs text-slate-500 tabular-nums">{formatDateTime(String(v))}</span>,
    },
  ];

  const handleStartReturnSubmit = async () => {
    if (!startReturnTarget) return;
    const reason = returnReasonInput.trim();
    if (reason.length < 3) {
      toast.error('Thiếu lý do hoàn hàng', 'Vui lòng nhập lý do hoàn hàng (tối thiểu 3 ký tự).');
      return;
    }
    setSubmittingReturn(true);
    try {
      const updated = await startOrderReturnApi(startReturnTarget.id, reason);
      toast.success(
        'Đã chuyển sang Đang hoàn hàng',
        `Đơn ${updated.code} đã bắt đầu quy trình hoàn về Shop.`,
      );
      setStartReturnTarget(null);
      setReturnReasonInput('');
      await loadOrders();
    } catch (err: unknown) {
      toast.error('Không thể bắt đầu hoàn hàng', (err as Error).message);
    } finally {
      setSubmittingReturn(false);
    }
  };

  const handleCompleteReturnSubmit = async () => {
    if (!completeReturnTarget) return;
    setSubmittingReturn(true);
    try {
      const updated = await completeOrderReturnApi(
        completeReturnTarget.id,
        completeReturnNote.trim() || undefined,
      );
      toast.success(
        'Đã xác nhận hoàn hàng về Shop',
        `Đơn ${updated.code} đã chuyển sang RETURNED (chờ hạch toán phí hoàn).`,
      );
      setCompleteReturnTarget(null);
      setCompleteReturnNote('');
      await loadOrders();
    } catch (err: unknown) {
      toast.error('Không thể xác nhận hoàn hàng', (err as Error).message);
    } finally {
      setSubmittingReturn(false);
    }
  };

  const handleNewOrder = async (data: Partial<Order>) => {
    try {
      const createdOrder = await createOrder(data);
      setLocalOrders((prev) => [createdOrder, ...prev]);
      setShowNewOrder(false);
      toast.success('Tạo đơn hàng thành công!', `Mã đơn: ${createdOrder.code}`);
    } catch (err: unknown) {
      toast.error('Lỗi tạo đơn hàng', (err as Error).message);
    }
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Page header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 tracking-tight">Đơn hàng</h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {totalOrders > 0
              ? `Hiển thị ${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, totalOrders)} trong tổng số ${totalOrders} đơn hàng`
              : '0 đơn hàng'}
          </p>
        </div>
        <div className="flex items-center flex-wrap gap-2">
          {/* Cascading Region -> Hub Selector */}
          <CascadingRegionHubSelect
            selectedRegionId={selectedRegionId}
            selectedHubId={selectedHubId}
            onRegionChange={(regionId) => {
              setSelectedRegionId(regionId);
              setSelectedHubId('');
            }}
            onHubChange={(hubId) => {
              setSelectedHubId(hubId);
            }}
            allowAllHubs
            size="sm"
          />

          <button
            onClick={() => setShowImportExcel(true)}
            className="btn-secondary text-xs h-8 px-3"
            id="btn-import-excel"
          >
            <Download size={14} /> Nhập Excel
          </button>
          <button
            onClick={handleExportExcel}
            disabled={isExporting}
            className="btn-secondary text-xs h-8 px-3 flex items-center gap-1.5"
            id="btn-export-excel"
          >
            {isExporting ? (
              <Loader2 size={14} className="animate-spin text-slate-500" />
            ) : (
              <FileDown size={14} className="text-slate-600" />
            )}
            <span>{isExporting ? 'Đang xuất...' : 'Xuất Excel'}</span>
          </button>
          <button
            onClick={() => setShowNewOrder(true)}
            className="btn-primary text-xs h-8 px-3"
            id="btn-new-order"
          >
            <Plus size={14} /> Thêm đơn hàng
          </button>
        </div>
      </div>

      {/* Data Table */}
      <DataTable
        data={localOrders}
        columns={columns}
        filterTabs={tabsWithCounts}
        activeFilter={activeFilter}
        onFilterChange={setActiveFilter}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Tìm mã đơn, tên khách, SĐT..."
        pageSize={pageSize}
        serverPagination
        currentPage={page}
        totalItems={totalOrders}
        onPageChange={(p) => setPage(p)}
        loading={loading}
        getRowKey={(row) => row.id}
        onRowClick={(row) => setSelectedOrder(row)}
        rowActions={(row) => (
          <>
            <button
              onClick={(e) => { e.stopPropagation(); setSelectedOrder(row); }}
              className="flex items-center justify-center w-7 h-7 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              title="Xem chi tiết"
            >
              <Eye size={14} />
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); setShowMapForOrder(row); }}
              className="flex items-center justify-center w-7 h-7 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              title="Xem bản đồ"
            >
              <MapPin size={14} />
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); setPrintingOrder(row); }}
              className="flex items-center justify-center w-7 h-7 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              title="In phiếu gửi vận đơn (AWB)"
            >
              <Printer size={14} />
            </button>
            {row.status === 'FAILED' && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setStartReturnTarget(row);
                  setReturnReasonInput(row.returnReason || '');
                }}
                className="flex items-center justify-center w-7 h-7 rounded-md text-orange-600 hover:bg-orange-50 transition-colors"
                title="Bắt đầu hoàn hàng (RETURNING)"
              >
                <RotateCcw size={14} />
              </button>
            )}
            {row.status === 'RETURNING' && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setCompleteReturnTarget(row);
                  setCompleteReturnNote('');
                }}
                className="flex items-center justify-center w-7 h-7 rounded-md text-emerald-600 hover:bg-emerald-50 transition-colors"
                title="Xác nhận đã hoàn về Shop (RETURNED)"
              >
                <PackageCheck size={14} />
              </button>
            )}
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (
                  row.status === 'DELIVERED' ||
                  row.status === 'RETURNED' ||
                  row.status === 'RETURNING' ||
                  row.status === 'CANCELLED'
                ) {
                  toast.error('Không thể sửa', `Đơn hàng đang ở trạng thái ${row.status}.`);
                  return;
                }
                setEditingOrder(row);
              }}
              className="flex items-center justify-center w-7 h-7 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              title="Chỉnh sửa đơn hàng"
            >
              <Pencil size={14} />
            </button>
          </>
        )}
        emptyMessage="Không tìm thấy đơn hàng phù hợp"
      />

      {/* Order Detail Modal */}
      {selectedOrder && (
        <OrderDetailModal
          key={selectedOrder.id}
          order={selectedOrder}
          onClose={() => setSelectedOrder(null)}
          onOpenMap={() => { setShowMapForOrder(selectedOrder); setSelectedOrder(null); }}
          onRelocate={() => { setRelocateOrder(selectedOrder); setSelectedOrder(null); }}
          onPrint={() => { setPrintingOrder(selectedOrder); setSelectedOrder(null); }}
          onStartReturn={
            selectedOrder.status === 'FAILED'
              ? () => {
                  setStartReturnTarget(selectedOrder);
                  setReturnReasonInput(selectedOrder.returnReason || '');
                  setSelectedOrder(null);
                }
              : undefined
          }
          onCompleteReturn={
            selectedOrder.status === 'RETURNING'
              ? () => {
                  setCompleteReturnTarget(selectedOrder);
                  setCompleteReturnNote('');
                  setSelectedOrder(null);
                }
              : undefined
          }
        />
      )}

      {/* Start Return Dialog (FAILED -> RETURNING) */}
      {startReturnTarget && (
        <Modal
          isOpen
          onClose={() => !submittingReturn && setStartReturnTarget(null)}
          title={`Bắt đầu hoàn hàng – ${startReturnTarget.code}`}
          subtitle="Chuyển đơn hàng giao thất bại sang trạng thái Đang hoàn về Shop (RETURNING)"
          size="md"
          footer={
            <>
              <button
                onClick={() => setStartReturnTarget(null)}
                disabled={submittingReturn}
                className="btn-secondary"
              >
                Hủy
              </button>
              <button
                onClick={() => void handleStartReturnSubmit()}
                disabled={submittingReturn || returnReasonInput.trim().length < 3}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-medium disabled:opacity-50"
                id="btn-confirm-start-return"
              >
                {submittingReturn ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />}
                Xác nhận bắt đầu hoàn
              </button>
            </>
          }
        >
          <div className="space-y-3">
            <p className="text-xs text-slate-600">
              Người nhận: <strong className="text-slate-900">{startReturnTarget.receiverName}</strong> ({startReturnTarget.receiverPhone})
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Lý do hoàn hàng <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={3}
                value={returnReasonInput}
                onChange={(e) => setReturnReasonInput(e.target.value)}
                placeholder="VD: Gọi khách 3 lần không nghe máy, khách từ chối nhận hàng..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                id="input-return-reason"
              />
            </div>
          </div>
        </Modal>
      )}

      {/* Complete Return Dialog (RETURNING -> RETURNED) */}
      {completeReturnTarget && (
        <Modal
          isOpen
          onClose={() => !submittingReturn && setCompleteReturnTarget(null)}
          title={`Xác nhận đã hoàn về Shop – ${completeReturnTarget.code}`}
          subtitle="Chuyển trạng thái sang RETURNED và tự động ghi nhận RETURN_FEE_PENDING để đối soát phí hoàn"
          size="md"
          footer={
            <>
              <button
                onClick={() => setCompleteReturnTarget(null)}
                disabled={submittingReturn}
                className="btn-secondary"
              >
                Hủy
              </button>
              <button
                onClick={() => void handleCompleteReturnSubmit()}
                disabled={submittingReturn}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium disabled:opacity-50"
                id="btn-confirm-complete-return"
              >
                {submittingReturn ? <Loader2 size={14} className="animate-spin" /> : <PackageCheck size={14} />}
                Xác nhận đã hoàn hàng
              </button>
            </>
          }
        >
          <div className="space-y-3">
            {completeReturnTarget.returnReason && (
              <div className="p-3 rounded-lg bg-orange-50 border border-orange-200 text-xs text-orange-900">
                <span className="font-semibold">Lý do hoàn đã ghi nhận:</span>{' '}
                {completeReturnTarget.returnReason}
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Ghi chú bàn giao hoàn (tùy chọn)
              </label>
              <textarea
                rows={2}
                value={completeReturnNote}
                onChange={(e) => setCompleteReturnNote(e.target.value)}
                placeholder="VD: Chủ Shop đã ký nhận nguyên vẹn kiện hàng..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                id="input-complete-return-note"
              />
            </div>
          </div>
        </Modal>
      )}

      {/* Edit Order Modal */}
      {editingOrder && (
        <EditOrderModal
          order={editingOrder}
          onClose={() => setEditingOrder(null)}
          onSubmit={handleUpdateOrder}
        />
      )}

      {/* Printable Waybill Modal */}
      {printingOrder && (
        <WaybillModal
          order={printingOrder}
          onClose={() => setPrintingOrder(null)}
        />
      )}

      {/* Map Picker for viewing (read-only) */}
      {showMapForOrder && (
        <MapPickerModal
          initialLat={showMapForOrder.latitude}
          initialLng={showMapForOrder.longitude}
          readOnly
          title={`Vị trí giao hàng – ${showMapForOrder.code}`}
          onConfirm={() => setShowMapForOrder(null)}
          onClose={() => setShowMapForOrder(null)}
        />
      )}

      {/* Map Picker for re-locating (server-save mode) */}
      {relocateOrder && (
        <MapPickerModal
          initialLat={relocateOrder.latitude}
          initialLng={relocateOrder.longitude}
          title={`Định vị lại – ${relocateOrder.code}`}
          orderId={relocateOrder.id}
          onConfirm={(lat, lng) => handleCoordinatesSaved(relocateOrder.id, lat, lng)}
          onCoordinatesSaved={(lat, lng) => handleCoordinatesSaved(relocateOrder.id, lat, lng)}
          onClose={() => setRelocateOrder(null)}
        />
      )}

      {/* New Order Modal */}
      {showNewOrder && (
        <NewOrderModal
          onClose={() => setShowNewOrder(false)}
          onSubmit={handleNewOrder}
        />
      )}

      {/* Import Excel Modal */}
      {showImportExcel && (
        <ImportExcelModal
          onClose={() => setShowImportExcel(false)}
          onSuccess={() => {
            void loadOrders();
          }}
        />
      )}
    </div>
  );
}
