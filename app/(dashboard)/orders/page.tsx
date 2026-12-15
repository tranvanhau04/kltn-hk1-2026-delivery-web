'use client';

import React, { Suspense, useState, useMemo, useCallback, useEffect } from 'react';
import {
  Plus, Download, Eye, Pencil,
  MapPin, Phone, User, Clock,
  CheckCircle, Truck, AlertCircle,
  Image as ImageIcon, Weight, Box,
  FileText, DollarSign, Navigation,
  FileDown, Loader2, Printer,
  RotateCcw, PackageCheck, Store,
  Warehouse, Package, Route as RouteIcon,
  ShieldCheck, XCircle,
} from 'lucide-react';
import { DataTable, type ColumnDef, type FilterTab } from '@/components/common/DataTable';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Modal } from '@/components/common/Modal';
import { CascadingRegionHubSelect } from '@/components/common/CascadingRegionHubSelect';
import { useApp } from '@/context/AppContext';
import { formatDateTime, formatCurrency, cn } from '@/lib/utils';
import {
  fetchOrders,
  fetchOrderDetail,
  fetchOrderStatusCounts,
  createOrder,
  updateOrder,
  fetchOrderPod,
  exportOrdersExcel,
  startOrderReturnApi,
  completeOrderReturnApi,
  type ApiOrderDetail,
  type ApiPodData,
} from '@/lib/api';
import type { Order, OrderStatus } from '@/types/domain';
import { useToast } from '@/context/ToastContext';
import { useDebounce } from '@/hooks/useDebounce';
import { useSyncedUrlSearch } from '@/hooks/useSyncedUrlSearch';
import dynamic from 'next/dynamic';

// Lazy-load modals to avoid SSR issues
const MapPickerModal = dynamic(() => import('@/components/map/MapPickerModal'), { ssr: false });
const ImportExcelModal = dynamic(() => import('@/components/orders/ImportExcelModal'), { ssr: false });
const WaybillModal = dynamic(() => import('@/components/orders/WaybillModal').then((m) => m.WaybillModal), { ssr: false });
const EditOrderModal = dynamic(() => import('@/components/orders/EditOrderModal').then((m) => m.EditOrderModal), { ssr: false });

// ─── Full 3PL Delivery Progress Stepper ──────────────────────────
const COD_SETTLEMENT_LABELS: Record<string, { label: string; color: string }> = {
  NONE: { label: 'Không có COD', color: 'bg-slate-100 text-slate-600' },
  PENDING_COLLECTION: { label: 'Chờ thu COD', color: 'bg-amber-50 text-amber-700 border border-amber-200' },
  COLLECTED_BY_DRIVER: { label: 'Tài xế đã thu COD', color: 'bg-sky-50 text-sky-700 border border-sky-200' },
  SHORTFALL_PENDING_REVIEW: { label: 'Thiếu COD – Chờ xử lý', color: 'bg-red-50 text-red-700 border border-red-200' },
  RECONCILED_AT_HUB: { label: 'Đã đối soát Hub (Sẵn sàng chi)', color: 'bg-indigo-50 text-indigo-700 border border-indigo-200' },
  RETURN_FEE_PENDING: { label: 'Chờ đối soát phí hoàn', color: 'bg-orange-50 text-orange-700 border border-orange-200' },
  PAYOUT_PROCESSING: { label: 'Đang lập phiếu chi COD', color: 'bg-purple-50 text-purple-700 border border-purple-200' },
  PAID_TO_SENDER: { label: 'Đã chuyển COD cho Shop', color: 'bg-emerald-50 text-emerald-700 border border-emerald-200' },
  SETTLED_BY_OFFSET: { label: 'Đã quyết toán cấn trừ nợ', color: 'bg-teal-50 text-teal-700 border border-teal-200' },
};

const SOURCE_LABELS: Record<string, string> = {
  ONLINE: 'Shop tạo Online',
  ADMIN: 'Tạo thủ công (Nội bộ)',
  EXCEL: 'Nhập từ Excel',
};

interface ProgressStep {
  key: string;
  label: string;
  subLabel?: string;
  icon: React.ReactNode;
}

const FULL_3PL_STEPS: ProgressStep[] = [
  { key: 'CREATED', label: 'Tạo đơn', icon: <FileText size={14} /> },
  { key: 'CONFIRMED', label: 'Xác nhận', icon: <CheckCircle size={14} /> },
  { key: 'PICKUP', label: 'Lấy hàng', icon: <Package size={14} /> },
  { key: 'AT_HUB', label: 'Nhập kho Hub', icon: <Warehouse size={14} /> },
  { key: 'NEW', label: 'Chờ VRP', icon: <RouteIcon size={14} /> },
  { key: 'DELIVERING', label: 'Giao hàng', icon: <Truck size={14} /> },
  { key: 'DELIVERED', label: 'Hoàn thành', icon: <PackageCheck size={14} /> },
];

const DIRECT_LAST_MILE_STEPS: ProgressStep[] = [
  { key: 'NEW', label: 'Chờ VRP', icon: <RouteIcon size={14} /> },
  { key: 'ASSIGNED', label: 'Đã gán TX', icon: <User size={14} /> },
  { key: 'IN_TRANSIT', label: 'Đang giao', icon: <Truck size={14} /> },
  { key: 'DELIVERED', label: 'Hoàn thành', icon: <PackageCheck size={14} /> },
];

const FIRST_MILE_STATUSES = new Set<string>([
  'CREATED',
  'CONFIRMED',
  'PICKUP_ASSIGNED',
  'PICKING_UP',
  'PICKED_UP',
  'AT_HUB',
  'READY_FOR_TRANSFER',
  'IN_TRANSFER',
]);

function get3plStepIndex(status: OrderStatus): number {
  switch (status) {
    case 'CREATED':
      return 0;
    case 'CONFIRMED':
      return 1;
    case 'PICKUP_ASSIGNED':
    case 'PICKING_UP':
    case 'PICKED_UP':
      return 2;
    case 'AT_HUB':
    case 'READY_FOR_TRANSFER':
    case 'IN_TRANSFER':
      return 3;
    case 'NEW':
      return 4;
    case 'ASSIGNED':
    case 'IN_TRANSIT':
      return 5;
    case 'DELIVERED':
    case 'FAILED':
    case 'RESCHEDULED':
    case 'RETURNING':
    case 'RETURNED':
      return 6;
    default:
      return 0;
  }
}

function getPickupSubLabel(status: OrderStatus, pickupMethod?: string): string | undefined {
  if (pickupMethod === 'DROP_OFF_AT_HUB') return 'Tự gửi Hub';
  if (status === 'PICKUP_ASSIGNED') return 'Chờ lấy';
  if (status === 'PICKING_UP') return 'Đang lấy';
  if (status === 'PICKED_UP') return 'Đã lấy hàng';
  return undefined;
}

function getDeliveringSubLabel(status: OrderStatus): string | undefined {
  if (status === 'ASSIGNED') return 'Đã gán TX';
  if (status === 'IN_TRANSIT') return 'Đang giao';
  return undefined;
}

function DeliveryProgressStepper({
  status,
  source,
  pickupMethod,
  hasFirstMileHistory,
}: {
  status: OrderStatus;
  source?: string;
  pickupMethod?: string;
  hasFirstMileHistory?: boolean;
}) {
  if (status === 'CANCELLED') {
    return (
      <div className="flex items-center gap-2.5 p-3 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 text-xs">
        <XCircle size={16} className="text-slate-500 shrink-0" />
        <span className="font-medium">Đơn hàng đã bị hủy và dừng xử lý trên hệ thống.</span>
      </div>
    );
  }

  const isReturnFlow = status === 'RETURNING' || status === 'RETURNED';
  const isFailed = status === 'FAILED' || status === 'RESCHEDULED';
  const isFull3pl =
    source === 'ONLINE' ||
    hasFirstMileHistory ||
    FIRST_MILE_STATUSES.has(status) ||
    isReturnFlow;

  let steps: ProgressStep[];
  let currentStep: number;

  if (isReturnFlow) {
    steps = [
      { key: 'FIRST_MILE', label: 'Lấy & Nhập Hub', icon: <Warehouse size={14} /> },
      { key: 'DELIVERING', label: 'Đi giao', icon: <Truck size={14} /> },
      { key: 'FAILED', label: 'Giao thất bại', icon: <AlertCircle size={14} /> },
      { key: 'RETURNING', label: 'Đang hoàn', icon: <RotateCcw size={14} /> },
      { key: 'RETURNED', label: 'Đã hoàn Shop', icon: <PackageCheck size={14} /> },
    ];
    currentStep = status === 'RETURNING' ? 3 : 4;
  } else if (isFull3pl) {
    steps = FULL_3PL_STEPS.map((st) => {
      if (st.key === 'PICKUP') {
        return { ...st, subLabel: getPickupSubLabel(status, pickupMethod) };
      }
      if (st.key === 'AT_HUB') {
        const sub =
          status === 'READY_FOR_TRANSFER'
            ? 'Chờ trung chuyển'
            : status === 'IN_TRANSFER'
              ? 'Đang trung chuyển'
              : undefined;
        return { ...st, subLabel: sub };
      }
      if (st.key === 'DELIVERING') {
        return { ...st, subLabel: getDeliveringSubLabel(status) };
      }
      if (st.key === 'DELIVERED' && isFailed) {
        return {
          key: 'FAILED',
          label: status === 'RESCHEDULED' ? 'Hẹn giao lại' : 'Giao thất bại',
          icon: <AlertCircle size={14} />,
        };
      }
      return st;
    });
    currentStep = get3plStepIndex(status);
  } else {
    steps = DIRECT_LAST_MILE_STEPS.map((st) => {
      if (st.key === 'DELIVERED' && isFailed) {
        return {
          key: 'FAILED',
          label: status === 'RESCHEDULED' ? 'Hẹn giao lại' : 'Giao thất bại',
          icon: <AlertCircle size={14} />,
        };
      }
      return st;
    });
    currentStep =
      status === 'NEW' ? 0 : status === 'ASSIGNED' ? 1 : status === 'IN_TRANSIT' ? 2 : 3;
  }

  return (
    <div className="overflow-x-auto pb-1">
      <div className="flex items-start min-w-[520px]">
        {steps.map((step, i) => {
          const done = i < currentStep;
          const active = i === currentStep;
          const isLast = i === steps.length - 1;
          const isErrorStep = active && isFailed;
          const isReturnActive = active && isReturnFlow;
          const isSuccessComplete =
            active && (status === 'DELIVERED' || status === 'RETURNED');

          return (
            <React.Fragment key={step.key}>
              <div className="flex flex-col items-center gap-1 min-w-[68px]">
                <div
                  className={cn(
                    'w-8 h-8 rounded-lg flex items-center justify-center border transition-colors',
                    done
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : isErrorStep
                      ? 'bg-red-50 border-red-300 text-[#D92D20]'
                      : isSuccessComplete
                      ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                      : isReturnActive
                      ? 'bg-orange-50 border-orange-400 text-orange-700'
                      : active
                      ? 'bg-[#D92D20]/10 border-[#D92D20] text-[#D92D20] shadow-xs'
                      : 'bg-white border-slate-200 text-slate-300',
                  )}
                >
                  {done ? <CheckCircle size={14} /> : step.icon}
                </div>
                <span
                  className={cn(
                    'text-[11px] text-center leading-tight px-0.5',
                    done
                      ? 'text-emerald-800 font-medium'
                      : isErrorStep
                      ? 'text-[#D92D20] font-semibold'
                      : isReturnActive
                      ? 'text-orange-700 font-semibold'
                      : active
                      ? 'text-slate-900 font-semibold'
                      : 'text-slate-400',
                  )}
                >
                  {step.label}
                </span>
                {step.subLabel && (
                  <span className="text-[10px] text-slate-500 font-medium leading-none">
                    {step.subLabel}
                  </span>
                )}
              </div>
              {!isLast && (
                <div
                  className={cn(
                    'flex-1 h-[2px] mt-4 mx-1 rounded-full',
                    done ? 'bg-emerald-500' : 'bg-slate-200',
                  )}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

// ─── Order Detail Modal (Full 3PL Info & Timeline) ───────────────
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
  const [detail, setDetail] = useState<ApiOrderDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(true);

  const activeOrder: ApiOrderDetail = detail ?? order;
  const isDelivered = activeOrder.status === 'DELIVERED';
  const isTerminal =
    activeOrder.status === 'DELIVERED' ||
    activeOrder.status === 'RETURNED' ||
    activeOrder.status === 'CANCELLED';
  const needsGeoReview = activeOrder.isGeocoded === false;
  const isEligibleForPod = activeOrder.status === 'DELIVERED' || activeOrder.status === 'FAILED';

  const [podData, setPodData] = useState<ApiPodData | null>(null);
  const [podLoading, setPodLoading] = useState(isEligibleForPod);
  const [imgError, setImgError] = useState(false);

  // Fetch full order detail (3PL sender/hub/drivers/timeline/pickupTasks) + POD
  useEffect(() => {
    let isCancelled = false;
    setDetailLoading(true);
    fetchOrderDetail(order.id)
      .then((data) => {
        if (!isCancelled) {
          setDetail(data);
          setDetailLoading(false);
        }
      })
      .catch(() => {
        if (!isCancelled) {
          setDetailLoading(false);
        }
      });

    if (isEligibleForPod) {
      setPodLoading(true);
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
    } else {
      setPodLoading(false);
    }

    return () => {
      isCancelled = true;
    };
  }, [order.id, isEligibleForPod]);

  const apiHost = process.env.NEXT_PUBLIC_API_URL
    ? process.env.NEXT_PUBLIC_API_URL.replace(/\/api\/?$/, '')
    : 'http://localhost:3001';
  const fullPhotoUrl = podData?.photoUrl
    ? podData.photoUrl.startsWith('http://') || podData.photoUrl.startsWith('https://')
      ? podData.photoUrl
      : `${apiHost}${podData.photoUrl}`
    : null;

  const latestPickupPhotoUrl =
    detail?.pickupTasks?.find((t) => t.pickupPhotoUrl)?.pickupPhotoUrl ?? null;

  const timeline = detail?.timeline ?? [];
  const hasFirstMileHistory = timeline.some((ev) => FIRST_MILE_STATUSES.has(ev.status));
  const codBadge =
    COD_SETTLEMENT_LABELS[activeOrder.codSettlementStatus ?? 'NONE'] ??
    COD_SETTLEMENT_LABELS.NONE;

  const senderName = activeOrder.senderName || detail?.customer?.fullName || null;
  const senderPhone = activeOrder.senderPhone || detail?.customer?.phone || null;
  const senderEmail = detail?.customer?.email || null;
  const deliveryFee = Number(activeOrder.deliveryFee ?? 0);
  const insuranceFee = Number(activeOrder.insuranceFee ?? 0);
  const codAmount = Number(activeOrder.codAmount ?? 0);
  const driverCollectAmount =
    activeOrder.driverCollectAmount !== undefined && activeOrder.driverCollectAmount !== null
      ? Number(activeOrder.driverCollectAmount)
      : activeOrder.feePayer === 'RECEIVER'
      ? codAmount + deliveryFee + insuranceFee
      : codAmount;

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Chi tiết đơn hàng – ${activeOrder.code}`}
      subtitle={`Tạo lúc ${formatDateTime(activeOrder.createdAt)}`}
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
          {(activeOrder.status === 'FAILED' || activeOrder.status === 'RESCHEDULED') &&
            onStartReturn && (
            <button
              onClick={onStartReturn}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-medium transition-colors"
              id="btn-detail-start-return"
            >
              <RotateCcw size={15} /> Bắt đầu hoàn hàng
            </button>
          )}
          {activeOrder.status === 'RETURNING' && onCompleteReturn && (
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
      <div className="space-y-5">
        {/* Top Bar: Badges + Full 3PL Progress Stepper */}
        <div className="p-4 bg-slate-50/80 border border-slate-200/80 rounded-xl space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={activeOrder.status} />
              <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                {SOURCE_LABELS[activeOrder.source ?? 'ADMIN'] ?? activeOrder.source}
              </span>
              {activeOrder.pickupMethod && (
                <span
                  className={cn(
                    'text-[11px] font-medium px-2 py-0.5 rounded',
                    activeOrder.pickupMethod === 'DOOR_PICKUP'
                      ? 'bg-indigo-50 text-indigo-700 border border-indigo-200/70'
                      : 'bg-teal-50 text-teal-700 border border-teal-200/70',
                  )}
                >
                  {activeOrder.pickupMethod === 'DOOR_PICKUP' ? 'Lấy tận nơi' : 'Tự gửi tại Hub'}
                </span>
              )}
              {activeOrder.serviceType && (
                <span
                  className={cn(
                    'text-[11px] font-medium px-2 py-0.5 rounded',
                    activeOrder.serviceType === 'EXPRESS'
                      ? 'bg-rose-50 text-rose-700 border border-rose-200/70'
                      : 'bg-slate-100 text-slate-700',
                  )}
                >
                  {activeOrder.serviceType === 'EXPRESS' ? 'Hỏa tốc (EXPRESS)' : 'Tiêu chuẩn (STANDARD)'}
                </span>
              )}
              <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                {activeOrder.feePayer === 'RECEIVER' ? 'Người nhận trả cước' : 'Shop trả cước'}
              </span>
            </div>
            <span className={cn('text-[11px] font-semibold px-2.5 py-0.5 rounded-full', codBadge.color)}>
              {codBadge.label}
            </span>
          </div>

          <DeliveryProgressStepper
            status={activeOrder.status}
            source={activeOrder.source}
            pickupMethod={activeOrder.pickupMethod}
            hasFirstMileHistory={hasFirstMileHistory}
          />
        </div>

        {/* Main 2-Column Details */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Left Column: Sender / Receiver / Hubs & Drivers */}
          <div className="space-y-4">
            {/* Sender / Shop Info */}
            {(senderName || activeOrder.pickupAddress || detail?.pickupDepot) && (
              <div className="p-3.5 bg-slate-50/70 border border-slate-200/70 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                    <Store size={13} className="text-indigo-600" />
                    Người gửi / Shop &amp; Điểm lấy hàng
                  </h3>
                  {detail?.pickupDepot?.name && (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                      {detail.pickupDepot.name}
                    </span>
                  )}
                </div>
                <div className="text-sm font-semibold text-slate-900">
                  {senderName || 'Đơn nội bộ / Không gắn Shop'}
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                  {senderPhone && (
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Phone size={12} className="text-slate-400" /> {senderPhone}
                    </span>
                  )}
                  {senderEmail && (
                    <span className="text-slate-500">· {senderEmail}</span>
                  )}
                </div>
                {activeOrder.pickupAddress && (
                  <p className="text-xs text-slate-700 flex items-start gap-1.5 pt-0.5">
                    <MapPin size={12} className="text-indigo-500 shrink-0 mt-0.5" />
                    <span>{activeOrder.pickupAddress}</span>
                  </p>
                )}
                {activeOrder.pickupLatitude && activeOrder.pickupLongitude && (
                  <p className="text-[11px] font-mono text-slate-400 pl-4 tabular-nums">
                    GPS lấy: {Number(activeOrder.pickupLatitude).toFixed(4)}, {Number(activeOrder.pickupLongitude).toFixed(4)}
                  </p>
                )}
                {detail?.pickupDriverName && (
                  <div className="mt-2 pt-2 border-t border-slate-200/70 flex items-center justify-between text-xs">
                    <span className="text-slate-500">Tài xế lấy hàng:</span>
                    <span className="font-medium text-slate-900">
                      {detail.pickupDriverName}
                      {detail.pickupDriverLicensePlate ? ` (${detail.pickupDriverLicensePlate})` : ''}
                      {detail.pickupDriverPhone ? ` · ${detail.pickupDriverPhone}` : ''}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Receiver & Delivery Info */}
            <div className="p-3.5 bg-slate-50/70 border border-slate-200/70 rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                  <User size={13} className="text-[#D92D20]" />
                  Người nhận &amp; Điểm giao hàng
                </h3>
                {activeOrder.depot?.name && (
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-teal-50 text-teal-700">
                    {activeOrder.depot.name}
                  </span>
                )}
              </div>
              <div className="text-sm font-semibold text-slate-900">{activeOrder.receiverName}</div>
              <div className="text-xs text-slate-600 inline-flex items-center gap-1 tabular-nums">
                <Phone size={12} className="text-slate-400" /> {activeOrder.receiverPhone}
              </div>
              <p className="text-xs text-slate-700 flex items-start gap-1.5 pt-0.5">
                <MapPin size={12} className="text-[#D92D20] shrink-0 mt-0.5" />
                <span>{activeOrder.deliveryAddress}</span>
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 pl-4 text-[11px]">
                <span className="font-mono text-slate-400 tabular-nums">
                  GPS giao: {Number(activeOrder.latitude || 0).toFixed(4)}, {Number(activeOrder.longitude || 0).toFixed(4)}
                </span>
                {detail?.zoneName && (
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-medium">
                    {detail.zoneName}
                  </span>
                )}
              </div>
              {needsGeoReview && (
                <p className="text-[11px] text-amber-700 font-medium flex items-center gap-1 pl-4">
                  <AlertCircle size={11} /> Tọa độ chưa geocode – cần xác nhận lại
                </p>
              )}
              {activeOrder.driverName && (
                <div className="mt-2 pt-2 border-t border-slate-200/70 flex items-center justify-between text-xs">
                  <span className="text-slate-500">Tài xế giao hàng:</span>
                  <span className="font-medium text-slate-900">
                    {activeOrder.driverName}
                    {detail?.driverLicensePlate ? ` (${detail.driverLicensePlate})` : ''}
                    {detail?.driverPhone ? ` · ${detail.driverPhone}` : ''}
                  </span>
                </div>
              )}
            </div>

            {/* Notes & Return Reason */}
            {activeOrder.returnReason && (
              <div className="p-3 bg-orange-50/80 rounded-xl border border-orange-200 text-xs">
                <p className="text-orange-800 font-semibold mb-0.5">Lý do hoàn hàng</p>
                <p className="text-orange-700">{activeOrder.returnReason}</p>
              </div>
            )}
            {activeOrder.notes && (
              <div className="p-3 bg-amber-50/70 rounded-xl border border-amber-200 text-xs">
                <p className="text-amber-800 font-semibold mb-0.5">Ghi chú đơn hàng</p>
                <p className="text-amber-700">{activeOrder.notes}</p>
              </div>
            )}

            {/* Status History Timeline */}
            <div className="p-3.5 bg-slate-50/70 border border-slate-200/70 rounded-xl space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                  <Clock size={13} className="text-slate-500" />
                  Hành trình trạng thái ({timeline.length})
                </h3>
                {detailLoading && <Loader2 size={13} className="animate-spin text-slate-400" />}
              </div>

              {detailLoading && timeline.length === 0 ? (
                <div className="h-16 bg-slate-100 rounded-lg animate-pulse" />
              ) : timeline.length === 0 ? (
                <p className="text-xs text-slate-400 italic">Chưa có lịch sử chuyển trạng thái.</p>
              ) : (
                <div className="space-y-2.5 border-l-2 border-slate-200 pl-3.5 ml-1 max-h-56 overflow-y-auto pr-1">
                  {[...timeline].reverse().map((ev, idx) => (
                    <div key={ev.id} className="relative text-xs">
                      <span
                        className={cn(
                          'w-2.5 h-2.5 rounded-full absolute -left-[20px] top-1 border-2 border-white',
                          idx === 0 ? 'bg-[#D92D20]' : 'bg-slate-400',
                        )}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={ev.status} />
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          {formatDateTime(ev.createdAt)}
                        </span>
                      </div>
                      {ev.note && <p className="text-slate-600 mt-0.5 leading-snug">{ev.note}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Package Specs, Financial Breakdown & Photos/POD */}
          <div className="space-y-4">
            {/* Package & Financials */}
            <div className="p-3.5 bg-slate-50/70 border border-slate-200/70 rounded-xl space-y-3">
              <h3 className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <Package size={13} className="text-slate-600" />
                Thông số kiện hàng &amp; Cước phí
              </h3>

              <div className="p-2.5 bg-white border border-slate-200/80 rounded-lg text-xs">
                <span className="text-slate-500">Tên hàng hóa:</span>{' '}
                <span className="font-semibold text-slate-900">
                  {activeOrder.itemName || 'Kiện hàng tiêu chuẩn'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="p-2.5 bg-white border border-slate-200/80 rounded-lg text-center">
                  <Weight size={15} className="text-slate-600 mx-auto mb-0.5" />
                  <p className="text-sm font-bold text-slate-900 tabular-nums">{activeOrder.weightKg}</p>
                  <p className="text-[11px] text-slate-500">kg</p>
                </div>
                <div className="p-2.5 bg-white border border-slate-200/80 rounded-lg text-center">
                  <Box size={15} className="text-indigo-600 mx-auto mb-0.5" />
                  <p className="text-sm font-bold text-slate-900 tabular-nums">{activeOrder.volumeM3}</p>
                  <p className="text-[11px] text-slate-500">m³</p>
                </div>
                <div className="p-2.5 bg-white border border-slate-200/80 rounded-lg text-center">
                  <ShieldCheck size={15} className="text-teal-600 mx-auto mb-0.5" />
                  <p className="text-sm font-bold text-slate-900 tabular-nums">
                    {Number(activeOrder.declaredValue ?? 0) > 0
                      ? formatCurrency(Number(activeOrder.declaredValue))
                      : '–'}
                  </p>
                  <p className="text-[11px] text-slate-500">Khai giá</p>
                </div>
              </div>

              <div className="p-3 bg-white border border-slate-200/80 rounded-lg space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Tiền thu hộ (COD)</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {codAmount > 0 ? formatCurrency(codAmount) : '0 ₫'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Cước vận chuyển</span>
                  <span className="font-medium text-slate-700 tabular-nums">
                    {formatCurrency(deliveryFee)}
                  </span>
                </div>
                {insuranceFee > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Phí bảo hiểm hàng hóa</span>
                    <span className="font-medium text-slate-700 tabular-nums">
                      {formatCurrency(insuranceFee)}
                    </span>
                  </div>
                )}
                <div className="pt-1.5 mt-1 border-t border-slate-100 flex justify-between items-center">
                  <span className="font-semibold text-slate-700 flex items-center gap-1">
                    <DollarSign size={13} className="text-emerald-600" />
                    Tổng tài xế thu người nhận
                  </span>
                  <span className="text-sm font-bold text-[#D92D20] tabular-nums">
                    {formatCurrency(driverCollectAmount)}
                  </span>
                </div>
              </div>
            </div>

            {/* Pickup Photo (if available) */}
            {latestPickupPhotoUrl && (
              <div className="space-y-1.5">
                <h3 className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Ảnh chụp lúc lấy hàng
                </h3>
                <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 h-36">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={latestPickupPhotoUrl}
                    alt="Ảnh chụp lúc lấy hàng"
                    className="w-full h-full object-contain"
                    loading="lazy"
                  />
                </div>
              </div>
            )}

            {/* Proof of Delivery */}
            <div className="space-y-1.5">
              <h3 className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Bằng chứng giao hàng (POD)
              </h3>
              {podLoading ? (
                <div className="h-28 bg-slate-100 rounded-xl animate-pulse" />
              ) : isDelivered && fullPhotoUrl && !imgError ? (
                <div className="rounded-xl overflow-hidden border border-slate-200">
                  <div className="relative h-44 bg-slate-100">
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
              ) : isDelivered && podData ? (
                <div className="p-3.5 bg-emerald-50/70 border border-emerald-200/80 rounded-xl space-y-1">
                  <div className="flex items-center gap-2 text-emerald-700">
                    <CheckCircle size={14} />
                    <span className="text-xs font-semibold tabular-nums">
                      Đã giao thành công lúc {podData.confirmedAt ? formatDateTime(podData.confirmedAt) : '—'}
                    </span>
                  </div>
                  <p className="text-xs text-emerald-700 tabular-nums">
                    COD thực thu tại POD: <strong>{formatCurrency(podData.codCollected ?? 0)}</strong>
                  </p>
                </div>
              ) : isDelivered && imgError ? (
                <div className="flex flex-col items-center justify-center h-24 bg-red-50/70 rounded-xl border border-red-200 gap-1.5">
                  <AlertCircle size={18} className="text-red-400" />
                  <p className="text-xs text-red-600">Ảnh POD không tải được</p>
                </div>
              ) : activeOrder.status === 'RETURNING' || activeOrder.status === 'RETURNED' ? (
                <div
                  className={cn(
                    'p-3.5 rounded-xl border',
                    activeOrder.status === 'RETURNED'
                      ? 'bg-stone-50 border-stone-200'
                      : 'bg-orange-50/80 border-orange-200',
                  )}
                >
                  <div
                    className={cn(
                      'flex items-center gap-2 mb-1',
                      activeOrder.status === 'RETURNED' ? 'text-stone-700' : 'text-orange-700',
                    )}
                  >
                    {activeOrder.status === 'RETURNED' ? <PackageCheck size={15} /> : <RotateCcw size={15} />}
                    <span className="text-xs font-semibold">
                      {activeOrder.status === 'RETURNED'
                        ? 'Đã hoàn hàng về Shop'
                        : 'Đang vận chuyển hoàn hàng về Shop'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700">
                    <span className="font-medium">Lý do hoàn:</span>{' '}
                    {activeOrder.returnReason || 'Chưa ghi nhận lý do'}
                  </p>
                </div>
              ) : activeOrder.status === 'FAILED' ? (
                <div className="p-3.5 bg-red-50/70 rounded-xl border border-red-200">
                  <div className="flex items-center gap-2 text-[#D92D20] mb-1">
                    <AlertCircle size={15} />
                    <span className="text-xs font-semibold">Giao hàng thất bại</span>
                  </div>
                  <p className="text-xs text-red-600">
                    {podData?.failureReason ?? activeOrder.notes ?? 'Không liên lạc được khách hàng'}
                  </p>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-24 bg-slate-50/70 rounded-xl border border-dashed border-slate-200 gap-1">
                  <ImageIcon size={18} className="text-slate-300" />
                  <p className="text-xs text-slate-400">Chưa có ảnh POD</p>
                </div>
              )}
            </div>

            {/* Milestones / Metadata */}
            <div className="p-3.5 bg-slate-50/70 border border-slate-200/70 rounded-xl space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Mã vận đơn</span>
                <span className="font-semibold text-slate-900 font-mono tabular-nums">{activeOrder.code}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Hub lấy hàng</span>
                <span className="font-medium text-slate-700">{detail?.pickupDepot?.name || '–'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Vị trí kho hiện tại</span>
                <span className="font-medium text-indigo-700">
                  {detail?.currentDepot?.name || activeOrder.currentDepot?.name || '–'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Hub giao hàng đích</span>
                <span className="font-medium text-slate-700">{activeOrder.depot?.name || '–'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Khu vực (Zone)</span>
                <span className="font-medium text-slate-700">{detail?.zoneName || activeOrder.zoneId || '–'}</span>
              </div>
              {activeOrder.pickedUpAt && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Lấy hàng lúc</span>
                  <span className="font-medium text-slate-700 tabular-nums">{formatDateTime(activeOrder.pickedUpAt)}</span>
                </div>
              )}
              {activeOrder.hubArrivedAt && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Nhập kho Hub lúc</span>
                  <span className="font-medium text-slate-700 tabular-nums">{formatDateTime(activeOrder.hubArrivedAt)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Cập nhật lần cuối</span>
                <span className="font-medium text-slate-700 tabular-nums">{formatDateTime(activeOrder.updatedAt || activeOrder.createdAt)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ─── New / Edit Order Modal ───────────────────────────────────────
function NewOrderModal({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: (data: Partial<Order>) => Promise<void>;
}) {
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
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      await onSubmit({
        receiverName: form.receiverName,
        receiverPhone: form.receiverPhone,
        deliveryAddress: form.deliveryAddress,
        ...(coords ? { latitude: coords.lat, longitude: coords.lng } : {}),
        weightKg: parseFloat(form.weightKg) || 0,
        volumeM3: parseFloat(form.volumeM3) || 0,
        codAmount: parseFloat(form.codAmount) || 0,
        notes: form.notes || undefined,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={submitting ? () => {} : onClose}
      title="Thêm đơn hàng mới"
      subtitle="Điền đầy đủ thông tin giao hàng"
      size="lg"
      footer={
        <>
          <button onClick={onClose} disabled={submitting} className="btn-secondary disabled:opacity-50">
            Hủy
          </button>
          <button
            form="new-order-form"
            type="submit"
            disabled={submitting}
            className="btn-primary disabled:opacity-50"
          >
            <Plus size={15} /> {submitting ? 'Đang tạo...' : 'Tạo đơn hàng'}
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
            {coords
              ? `Tọa độ đã ghim: ${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`
              : 'Hệ thống sẽ tự động định vị toàn quốc & chọn Hub giao gần nhất theo địa chỉ (hoặc bấm biểu tượng bản đồ để ghim tọa độ).'}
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
          initialLat={coords?.lat ?? 10.8012}
          initialLng={coords?.lng ?? 106.7138}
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
  { label: 'Tất cả',         value: 'ALL' },
  { label: 'Trung chuyển',   value: 'TRANSFER_FLOW' },
  { label: 'Mới',            value: 'NEW' },
  { label: 'Đã giao tài xế', value: 'ASSIGNED' },
  { label: 'Đang giao',      value: 'IN_TRANSIT' },
  { label: 'Hoàn thành',     value: 'DELIVERED' },
  { label: 'Ngoại lệ',       value: 'EXCEPTION' },
  { label: 'Hoàn hàng',      value: 'RETURN_FLOW' },
];

const TRANSFER_FLOW_STATUSES: OrderStatus[] = ['READY_FOR_TRANSFER', 'IN_TRANSFER'];
const EXCEPTION_STATUSES: OrderStatus[] = ['FAILED', 'RESCHEDULED'];
const RETURN_FLOW_STATUSES: OrderStatus[] = ['RETURNING', 'RETURNED'];

function OrdersPageContent() {
  useApp(); // kept for backward-compat (layout etc.)
  const toast = useToast();
  const [search, setSearch] = useSyncedUrlSearch();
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
        status:
          activeFilter !== 'ALL' &&
          activeFilter !== 'TRANSFER_FLOW' &&
          activeFilter !== 'EXCEPTION' &&
          activeFilter !== 'RETURN_FLOW'
            ? activeFilter
            : undefined,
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
            activeFilter === 'TRANSFER_FLOW'
              ? TRANSFER_FLOW_STATUSES
              : activeFilter === 'EXCEPTION'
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
      } else if (tab.value === 'TRANSFER_FLOW') {
        count = (statusCounts['READY_FOR_TRANSFER'] ?? 0) + (statusCounts['IN_TRANSFER'] ?? 0);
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
          {row.depot?.name || row.pickupDepot?.name || 'Chưa phân kho'}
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
    if (!startReturnTarget || submittingReturn) return;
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
    if (!completeReturnTarget || submittingReturn) return;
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
            {(row.status === 'FAILED' || row.status === 'RESCHEDULED') && (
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
            selectedOrder.status === 'FAILED' || selectedOrder.status === 'RESCHEDULED'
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
          initialLat={Number.isFinite(Number(showMapForOrder.latitude)) && Number(showMapForOrder.latitude) !== 0 ? Number(showMapForOrder.latitude) : 10.822205}
          initialLng={Number.isFinite(Number(showMapForOrder.longitude)) && Number(showMapForOrder.longitude) !== 0 ? Number(showMapForOrder.longitude) : 106.687498}
          readOnly
          title={`Vị trí giao hàng – ${showMapForOrder.code}`}
          onConfirm={() => setShowMapForOrder(null)}
          onClose={() => setShowMapForOrder(null)}
        />
      )}

      {/* Map Picker for re-locating (server-save mode) */}
      {relocateOrder && (
        <MapPickerModal
          initialLat={Number.isFinite(Number(relocateOrder.latitude)) && Number(relocateOrder.latitude) !== 0 ? Number(relocateOrder.latitude) : 10.822205}
          initialLng={Number.isFinite(Number(relocateOrder.longitude)) && Number(relocateOrder.longitude) !== 0 ? Number(relocateOrder.longitude) : 106.687498}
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

export default function OrdersPage() {
  return (
    <Suspense fallback={null}>
      <OrdersPageContent />
    </Suspense>
  );
}
