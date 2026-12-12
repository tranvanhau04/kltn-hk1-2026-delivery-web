import { cn } from '@/lib/utils';
import type {
  OrderStatus,
  PickupTaskStatus,
  StopStatus,
  RouteStatus,
  ShiftStatus,
  DriverShiftStatus,
} from '@/types/domain';

type StatusValue =
  | OrderStatus
  | PickupTaskStatus
  | StopStatus
  | RouteStatus
  | ShiftStatus
  | DriverShiftStatus
  | 'ACTIVE'
  | 'INACTIVE'
  | 'LOCKED'
  | string;

const STATUS_CONFIG: Record<string, { label: string; className: string; dot: string }> = {
  // GHTK First-Mile & Return Order statuses
  CREATED:          { label: 'Chờ xác nhận',      className: 'badge bg-slate-100 text-slate-700',      dot: 'bg-slate-400' },
  CONFIRMED:        { label: 'Đã xác nhận',       className: 'badge bg-sky-100 text-sky-700',          dot: 'bg-sky-500' },
  PICKUP_ASSIGNED:  { label: 'Chờ lấy hàng',      className: 'badge bg-indigo-100 text-indigo-700',    dot: 'bg-indigo-500' },
  PICKING_UP:       { label: 'Đang đến lấy',      className: 'badge bg-blue-100 text-blue-700',        dot: 'bg-blue-500' },
  PICKED_UP:        { label: 'Đã lấy hàng',       className: 'badge bg-cyan-100 text-cyan-800',        dot: 'bg-cyan-500' },
  HANDOVER_PENDING: { label: 'Chờ Hub xác nhận',  className: 'badge bg-amber-100 text-amber-800',      dot: 'bg-amber-500' },
  AT_HUB:              { label: 'Đã nhập bưu cục',     className: 'badge bg-teal-100 text-teal-800',        dot: 'bg-teal-500' },
  READY_FOR_TRANSFER:  { label: 'Chờ trung chuyển',    className: 'badge bg-purple-100 text-purple-800',    dot: 'bg-purple-500' },
  IN_TRANSFER:         { label: 'Đang trung chuyển',   className: 'badge bg-blue-100 text-blue-800',        dot: 'bg-blue-600' },
  RETURNING:           { label: 'Đang hoàn hàng',      className: 'badge bg-orange-100 text-orange-800',    dot: 'bg-orange-500' },
  RETURNED:         { label: 'Đã hoàn hàng',      className: 'badge bg-stone-200 text-stone-700',      dot: 'bg-stone-500' },

  // Legacy 7 Order statuses
  NEW:              { label: 'Sẵn sàng giao',     className: 'badge badge-new',        dot: 'bg-zinc-400' },
  ASSIGNED:         { label: 'Đã phân công',      className: 'badge badge-assigned',   dot: 'bg-violet-500' },
  IN_TRANSIT:       { label: 'Đang giao',         className: 'badge badge-transit',    dot: 'bg-blue-500' },
  DELIVERED:        { label: 'Giao thành công',   className: 'badge badge-delivered',  dot: 'bg-green-500' },
  FAILED:           { label: 'Giao thất bại',     className: 'badge badge-failed',     dot: 'bg-red-500' },
  RESCHEDULED:      { label: 'Hẹn giao lại',      className: 'badge badge-rescheduled',dot: 'bg-yellow-500' },
  CANCELLED:        { label: 'Đã hủy',            className: 'badge badge-failed',     dot: 'bg-red-500' },

  // Stop statuses
  PENDING:          { label: 'Chờ',               className: 'badge badge-new',        dot: 'bg-zinc-400' },
  ARRIVED:          { label: 'Đã đến',            className: 'badge badge-transit',    dot: 'bg-blue-500' },
  COMPLETED:        { label: 'Hoàn tất',          className: 'badge badge-delivered',  dot: 'bg-green-500' },
  SKIPPED:          { label: 'Bỏ qua',            className: 'badge badge-rescheduled',dot: 'bg-yellow-500' },

  // Route statuses
  PLANNED:          { label: 'Kế hoạch',          className: 'badge badge-assigned',   dot: 'bg-violet-500' },
  IN_PROGRESS:      { label: 'Đang chạy',         className: 'badge badge-transit',    dot: 'bg-blue-500' },

  // User account statuses
  ACTIVE:           { label: 'Hoạt động',         className: 'badge badge-delivered',  dot: 'bg-green-500' },
  INACTIVE:         { label: 'Không HĐ',          className: 'badge badge-failed',     dot: 'bg-red-500' },
  LOCKED:           { label: 'Đã khóa',           className: 'badge badge-failed',     dot: 'bg-red-700' },

  // Driver shift statuses
  OFFLINE:          { label: 'Offline',           className: 'badge badge-new',        dot: 'bg-zinc-400' },
  ONLINE_READY:     { label: 'Sẵn sàng',          className: 'badge badge-delivered',  dot: 'bg-green-500' },
  BUSY:             { label: 'Đang giao',         className: 'badge badge-transit',    dot: 'bg-blue-500' },
};

interface StatusBadgeProps {
  status: StatusValue;
  context?: 'order' | 'pickup' | 'transfer';
  showDot?: boolean;
  className?: string;
}

const PICKUP_STATUS_OVERRIDES: Record<string, { label: string; className: string; dot: string }> = {
  FAILED: { label: 'Lấy thất bại', className: 'badge badge-failed', dot: 'bg-red-500' },
};

const TRANSFER_STATUS_OVERRIDES: Record<string, { label: string; className: string; dot: string }> = {
  CREATED:    { label: 'Mới tạo',           className: 'badge bg-amber-100 text-amber-800',     dot: 'bg-amber-500' },
  IN_TRANSIT: { label: 'Đang trung chuyển', className: 'badge bg-blue-100 text-blue-800',       dot: 'bg-blue-600' },
  ARRIVED:    { label: 'Đã nhập kho đích',  className: 'badge bg-emerald-100 text-emerald-800', dot: 'bg-emerald-600' },
  CANCELLED:  { label: 'Đã hủy',            className: 'badge badge-failed',                    dot: 'bg-red-500' },
};

export function StatusBadge({
  status,
  context = 'order',
  showDot = true,
  className,
}: StatusBadgeProps) {
  const config =
    (context === 'pickup'
      ? PICKUP_STATUS_OVERRIDES[status]
      : context === 'transfer'
        ? TRANSFER_STATUS_OVERRIDES[status]
        : undefined) ??
    STATUS_CONFIG[status] ?? {
      label: status,
      className: 'badge badge-new',
      dot: 'bg-zinc-400',
    };

  return (
    <span className={cn(config.className, className)}>
      {showDot && (
        <span className={cn('inline-block w-1.5 h-1.5 rounded-full', config.dot)} />
      )}
      {config.label}
    </span>
  );
}
