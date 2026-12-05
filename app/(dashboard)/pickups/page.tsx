'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  MapPin,
  PackageCheck,
  Phone,
  RefreshCw,
  Search,
  Truck,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useToast } from '@/context/ToastContext';
import { ApiDepot, fetchDepots, fetchDrivers } from '@/lib/api';
import {
  ApiError,
  assignPickupDriver,
  cancelPickupTask,
  confirmOrderForPickup,
  fetchPendingPickupOrders,
  fetchPickupTaskDetail,
  fetchPickupTasks,
  PendingPickupOrderItem,
  PickupTaskDetailResponse,
  PickupTaskRecord,
} from '@/lib/operationsApi';
import type { Driver, PickupMethod, PickupTaskStatus } from '@/types/domain';
import { formatCurrency } from '@/lib/utils';

type ActiveTab = 'pending' | 'tasks';

const PICKUP_TASK_STATUSES: Array<{ value: '' | PickupTaskStatus; label: string }> = [
  { value: '', label: 'Tất cả trạng thái' },
  { value: 'ASSIGNED', label: 'Đã phân công (ASSIGNED)' },
  { value: 'PICKING_UP', label: 'Đang đi lấy (PICKING_UP)' },
  { value: 'PICKED_UP', label: 'Đã lấy hàng (PICKED_UP)' },
  { value: 'HANDOVER_PENDING', label: 'Chờ Hub xác nhận' },
  { value: 'COMPLETED', label: 'Đã nhập Hub (COMPLETED)' },
  { value: 'FAILED', label: 'Lấy thất bại (FAILED)' },
  { value: 'CANCELLED', label: 'Đã hủy (CANCELLED)' },
];

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function PickupsPage() {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<ActiveTab>('pending');

  // Reference datasets
  const [depots, setDepots] = useState<ApiDepot[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);

  // Pending Orders tab state
  const [pendingOrders, setPendingOrders] = useState<PendingPickupOrderItem[]>([]);
  const [pendingTotal, setPendingTotal] = useState(0);
  const [pendingSummary, setPendingSummary] = useState({
    createdCount: 0,
    confirmedDoorCount: 0,
    confirmedDropOffCount: 0,
  });
  const [pendingStatusFilter, setPendingStatusFilter] = useState<'' | 'CREATED' | 'CONFIRMED'>('');
  const [pendingMethodFilter, setPendingMethodFilter] = useState<'' | PickupMethod>('');
  const [pendingHubFilter, setPendingHubFilter] = useState('');
  const [pendingSearch, setPendingSearch] = useState('');
  const [pendingPage, setPendingPage] = useState(1);
  const [loadingPending, setLoadingPending] = useState(true);

  // Pickup Tasks tab state
  const [tasks, setTasks] = useState<PickupTaskRecord[]>([]);
  const [tasksTotal, setTasksTotal] = useState(0);
  const [taskStatusCounts, setTaskStatusCounts] = useState<Record<string, number>>({});
  const [taskStatusFilter, setTaskStatusFilter] = useState<'' | PickupTaskStatus>('');
  const [taskHubFilter, setTaskHubFilter] = useState('');
  const [taskDriverFilter, setTaskDriverFilter] = useState('');
  const [taskSearch, setTaskSearch] = useState('');
  const [taskPage, setTaskPage] = useState(1);
  const [loadingTasks, setLoadingTasks] = useState(true);

  const [loadError, setLoadError] = useState<string | null>(null);

  // Modals
  const [confirmModalOrder, setConfirmModalOrder] = useState<PendingPickupOrderItem | null>(null);
  const [confirmHubId, setConfirmHubId] = useState('');
  const [confirmNote, setConfirmNote] = useState('');
  const [isConfirming, setIsConfirming] = useState(false);

  const [assignModalOrder, setAssignModalOrder] = useState<PendingPickupOrderItem | null>(null);
  const [assignHubId, setAssignHubId] = useState('');
  const [assignDriverId, setAssignDriverId] = useState('');
  const [assignNote, setAssignNote] = useState('');
  const [assignError, setAssignError] = useState<string | null>(null);
  const [isAssigning, setIsAssigning] = useState(false);

  const [detailTask, setDetailTask] = useState<PickupTaskDetailResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [cancelModalTask, setCancelModalTask] = useState<PickupTaskRecord | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);

  // Load depots & drivers once
  useEffect(() => {
    Promise.all([fetchDepots(), fetchDrivers()])
      .then(([depotList, driverList]) => {
        setDepots(depotList);
        setDrivers(driverList);
      })
      .catch((err) => {
        console.error('Failed to load reference depots/drivers:', err);
      });
  }, []);

  const loadPendingOrders = useCallback(async () => {
    setLoadingPending(true);
    setLoadError(null);
    try {
      const res = await fetchPendingPickupOrders({
        status: pendingStatusFilter || undefined,
        pickupMethod: pendingMethodFilter || undefined,
        hubId: pendingHubFilter || undefined,
        search: pendingSearch || undefined,
        page: pendingPage,
        limit: 15,
      });
      setPendingOrders(res.data);
      setPendingTotal(res.total);
      setPendingSummary(res.summary);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể tải danh sách đơn chờ lấy hàng';
      setLoadError(msg);
    } finally {
      setLoadingPending(false);
    }
  }, [pendingStatusFilter, pendingMethodFilter, pendingHubFilter, pendingSearch, pendingPage]);

  const loadPickupTasks = useCallback(async () => {
    setLoadingTasks(true);
    setLoadError(null);
    try {
      const res = await fetchPickupTasks({
        status: taskStatusFilter || undefined,
        hubId: taskHubFilter || undefined,
        driverId: taskDriverFilter || undefined,
        search: taskSearch || undefined,
        page: taskPage,
        limit: 15,
      });
      setTasks(res.data);
      setTasksTotal(res.total);
      setTaskStatusCounts(res.statusCounts ?? {});
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể tải danh sách nhiệm vụ lấy hàng';
      setLoadError(msg);
    } finally {
      setLoadingTasks(false);
    }
  }, [taskStatusFilter, taskHubFilter, taskDriverFilter, taskSearch, taskPage]);

  useEffect(() => {
    loadPendingOrders();
  }, [loadPendingOrders]);

  useEffect(() => {
    loadPickupTasks();
  }, [loadPickupTasks]);

  const handleRefreshAll = () => {
    loadPendingOrders();
    loadPickupTasks();
  };

  // Compatible drivers for Assign modal based on selected target Hub's region
  const eligibleDrivers = useMemo(() => {
    const selectedHub = depots.find((d) => d.id === assignHubId);
    const depotRegionMap = new Map(depots.map((d) => [d.id, d.regionId]));
    return drivers.filter((drv) => {
      if (!selectedHub?.regionId) return true;
      const drvRegion = drv.depotId ? depotRegionMap.get(drv.depotId) : undefined;
      return !drvRegion || drvRegion === selectedHub.regionId;
    });
  }, [drivers, depots, assignHubId]);

  const openConfirmModal = (order: PendingPickupOrderItem) => {
    setConfirmModalOrder(order);
    setConfirmHubId(order.pickupDepotId || order.depotId || depots[0]?.id || '');
    setConfirmNote('');
  };

  const handleConfirmOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmModalOrder || isConfirming) return;
    if (!confirmHubId) {
      toast.warning('Thiếu thông tin', 'Vui lòng chọn Hub tiếp nhận lấy hàng.');
      return;
    }
    setIsConfirming(true);
    try {
      const res = await confirmOrderForPickup(confirmModalOrder.id, {
        pickupDepotId: confirmHubId,
        note: confirmNote.trim() || undefined,
      });
      toast.success(
        'Đã duyệt đơn hàng',
        `Đơn ${res.order.code} đã chuyển sang CONFIRMED (${res.order.pickupHubName}).`,
      );
      setConfirmModalOrder(null);
      handleRefreshAll();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể duyệt đơn hàng';
      toast.error('Duyệt đơn thất bại', msg);
    } finally {
      setIsConfirming(false);
    }
  };

  const openAssignModal = (order: PendingPickupOrderItem) => {
    const defaultHubId = order.pickupDepotId || order.depotId || depots[0]?.id || '';
    setAssignModalOrder(order);
    setAssignHubId(defaultHubId);
    setAssignDriverId('');
    setAssignNote('');
    setAssignError(null);
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModalOrder || isAssigning) return;
    if (!assignHubId || !assignDriverId) {
      setAssignError('Vui lòng chọn đầy đủ Hub đích và Tài xế lấy hàng.');
      return;
    }
    setIsAssigning(true);
    setAssignError(null);
    try {
      await assignPickupDriver({
        orderId: assignModalOrder.id,
        driverId: assignDriverId,
        targetHubId: assignHubId,
        note: assignNote.trim() || undefined,
      });
      toast.success(
        'Phân công lấy hàng thành công',
        `Đã tạo nhiệm vụ lấy hàng cho đơn ${assignModalOrder.code}.`,
      );
      setAssignModalOrder(null);
      setActiveTab('tasks');
      handleRefreshAll();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể phân công tài xế lấy hàng';
      setAssignError(msg);
      toast.error('Phân công thất bại', msg);
    } finally {
      setIsAssigning(false);
    }
  };

  const openTaskDetail = async (taskId: string) => {
    setLoadingDetail(true);
    try {
      const data = await fetchPickupTaskDetail(taskId);
      setDetailTask(data);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể tải chi tiết nhiệm vụ';
      toast.error('Lỗi tải chi tiết', msg);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleCancelTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelModalTask || isCancelling) return;
    setIsCancelling(true);
    try {
      await cancelPickupTask(cancelModalTask.id, cancelReason);
      toast.success(
        'Đã hủy phân công',
        `Đơn ${cancelModalTask.order?.code ?? ''} đã quay về CONFIRMED để phân công tài xế khác.`,
      );
      setCancelModalTask(null);
      setCancelReason('');
      handleRefreshAll();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể hủy nhiệm vụ lấy hàng';
      toast.error('Hủy phân công thất bại', msg);
    } finally {
      setIsCancelling(false);
    }
  };

  const activePickupCount =
    (taskStatusCounts.ASSIGNED ?? 0) +
    (taskStatusCounts.PICKING_UP ?? 0) +
    (taskStatusCounts.PICKED_UP ?? 0) +
    (taskStatusCounts.HANDOVER_PENDING ?? 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <PackageCheck className="text-[#D92D20]" size={22} />
            Điều phối lấy hàng First-Mile
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Duyệt đơn khách hàng tạo online, phân công tài xế đến lấy hàng và theo dõi bàn giao về Hub.
          </p>
        </div>
        <button
          onClick={handleRefreshAll}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors cursor-pointer self-start"
        >
          <RefreshCw size={15} className={loadingPending || loadingTasks ? 'animate-spin' : ''} />
          Làm mới
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">Chờ duyệt đơn</span>
            <Clock size={16} className="text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">{pendingSummary.createdCount}</p>
          <p className="text-xs text-slate-500 mt-1">Đơn ở trạng thái CREATED</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">Chờ gán tài xế lấy</span>
            <UserCheck size={16} className="text-sky-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">{pendingSummary.confirmedDoorCount}</p>
          <p className="text-xs text-slate-500 mt-1">
            CONFIRMED (Lấy tận nơi) · +{pendingSummary.confirmedDropOffCount} tự gửi Hub
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">Đang lấy / Bàn giao Hub</span>
            <Truck size={16} className="text-indigo-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">{activePickupCount}</p>
          <p className="text-xs text-slate-500 mt-1">
            {taskStatusCounts.HANDOVER_PENDING ?? 0} nhiệm vụ chờ Hub xác nhận
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">Đã nhập kho Hub</span>
            <CheckCircle2 size={16} className="text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">{taskStatusCounts.COMPLETED ?? 0}</p>
          <p className="text-xs text-slate-500 mt-1">
            {taskStatusCounts.FAILED ?? 0} thất bại · {taskStatusCounts.CANCELLED ?? 0} đã hủy
          </p>
        </div>
      </div>

      {loadError && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <AlertCircle size={16} className="shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Main Card with Tabs */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="border-b border-slate-200 px-4 pt-3 flex items-center gap-6 overflow-x-auto">
          <button
            onClick={() => setActiveTab('pending')}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'pending'
                ? 'border-[#D92D20] text-[#D92D20]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Đơn chờ duyệt &amp; phân công ({pendingTotal})
          </button>
          <button
            onClick={() => setActiveTab('tasks')}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'tasks'
                ? 'border-[#D92D20] text-[#D92D20]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Nhiệm vụ lấy hàng ({tasksTotal})
          </button>
        </div>

        {activeTab === 'pending' ? (
          <div className="p-4 space-y-4">
            {/* Filters */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={pendingSearch}
                  onChange={(e) => {
                    setPendingSearch(e.target.value);
                    setPendingPage(1);
                  }}
                  placeholder="Tìm mã đơn, tên/SĐT Shop..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#D92D20]/20 focus:border-[#D92D20]"
                />
              </div>
              <select
                value={pendingStatusFilter}
                onChange={(e) => {
                  setPendingStatusFilter(e.target.value as '' | 'CREATED' | 'CONFIRMED');
                  setPendingPage(1);
                }}
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Tất cả trạng thái (CREATED / CONFIRMED)</option>
                <option value="CREATED">Chờ xác nhận (CREATED)</option>
                <option value="CONFIRMED">Đã xác nhận (CONFIRMED)</option>
              </select>
              <select
                value={pendingMethodFilter}
                onChange={(e) => {
                  setPendingMethodFilter(e.target.value as '' | PickupMethod);
                  setPendingPage(1);
                }}
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Mọi hình thức gửi</option>
                <option value="DOOR_PICKUP">Tài xế đến lấy tận nơi</option>
                <option value="DROP_OFF_AT_HUB">Khách tự mang ra Hub</option>
              </select>
              <select
                value={pendingHubFilter}
                onChange={(e) => {
                  setPendingHubFilter(e.target.value);
                  setPendingPage(1);
                }}
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Tất cả Hub tiếp nhận</option>
                {depots.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Table */}
            {loadingPending ? (
              <div className="py-12 text-center text-sm text-slate-500">Đang tải danh sách đơn hàng...</div>
            ) : pendingOrders.length === 0 ? (
              <div className="py-12 text-center">
                <PackageCheck size={36} className="mx-auto text-slate-300" />
                <p className="text-sm font-medium text-slate-700 mt-2">
                  Không có đơn hàng nào đang chờ duyệt hoặc phân công lấy hàng
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Đơn khách hàng tạo từ Customer Portal sẽ hiển thị tại đây.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                    <tr>
                      <th className="px-3 py-2.5">Mã vận đơn</th>
                      <th className="px-3 py-2.5">Shop / Điểm lấy hàng</th>
                      <th className="px-3 py-2.5">Hình thức &amp; Hub</th>
                      <th className="px-3 py-2.5">Hàng hóa &amp; COD</th>
                      <th className="px-3 py-2.5">Trạng thái</th>
                      <th className="px-3 py-2.5 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pendingOrders.map((order) => (
                      <tr key={order.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-3 align-top">
                          <div className="font-mono font-semibold text-slate-900">{order.code}</div>
                          <div className="text-xs text-slate-500 mt-0.5">{formatDateTime(order.createdAt)}</div>
                          {order.lastFailureReason && (
                            <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-red-700 bg-red-50 px-2 py-0.5 rounded">
                              <AlertCircle size={11} />
                              Lấy thất bại trước đó: {order.lastFailureReason}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 align-top max-w-xs">
                          <div className="font-medium text-slate-900">{order.senderName || 'Shop online'}</div>
                          {order.senderPhone && (
                            <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                              <Phone size={11} /> {order.senderPhone}
                            </div>
                          )}
                          <div className="text-xs text-slate-600 mt-1 line-clamp-2">
                            {order.pickupAddress || '—'}
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <span
                            className={`inline-block text-[11px] font-medium px-2 py-0.5 rounded ${
                              order.pickupMethod === 'DOOR_PICKUP'
                                ? 'bg-indigo-50 text-indigo-700'
                                : 'bg-teal-50 text-teal-700'
                            }`}
                          >
                            {order.pickupMethod === 'DOOR_PICKUP' ? 'Lấy tận nơi' : 'Tự gửi tại Hub'}
                          </span>
                          <div className="text-xs text-slate-600 mt-1">
                            {order.pickupDepot?.name || order.depot?.name || 'Chưa chọn Hub'}
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <div className="text-slate-900 font-medium">
                            {order.itemName || 'Kiện hàng'} ({order.weightKg} kg)
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            COD: <span className="font-medium text-slate-800">{formatCurrency(order.codAmount)}</span>
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <StatusBadge status={order.status} />
                        </td>
                        <td className="px-3 py-3 align-top text-right whitespace-nowrap">
                          {order.status === 'CREATED' ? (
                            <button
                              onClick={() => openConfirmModal(order)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium transition-colors cursor-pointer"
                            >
                              <CheckCircle2 size={13} />
                              Duyệt đơn
                            </button>
                          ) : order.pickupMethod === 'DOOR_PICKUP' ? (
                            <button
                              onClick={() => openAssignModal(order)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#D92D20] hover:bg-[#B42318] text-white text-xs font-medium transition-colors cursor-pointer"
                            >
                              <UserCheck size={13} />
                              {order.previousAttemptCount > 0 ? 'Phân công lại' : 'Phân công lấy'}
                            </button>
                          ) : (
                            <span className="text-xs text-teal-700 font-medium">
                              Chờ quét tại /hub-intake
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination */}
            {pendingTotal > 15 && (
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-600">
                <span>
                  Trang {pendingPage} / {Math.ceil(pendingTotal / 15)} (Tổng {pendingTotal} đơn)
                </span>
                <div className="flex gap-2">
                  <button
                    disabled={pendingPage <= 1}
                    onClick={() => setPendingPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 border border-slate-200 rounded disabled:opacity-40 cursor-pointer"
                  >
                    Trước
                  </button>
                  <button
                    disabled={pendingPage >= Math.ceil(pendingTotal / 15)}
                    onClick={() => setPendingPage((p) => p + 1)}
                    className="px-3 py-1.5 border border-slate-200 rounded disabled:opacity-40 cursor-pointer"
                  >
                    Sau
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="p-4 space-y-4">
            {/* Pickup Tasks Filters */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={taskSearch}
                  onChange={(e) => {
                    setTaskSearch(e.target.value);
                    setTaskPage(1);
                  }}
                  placeholder="Tìm mã đơn, Shop, tài xế..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#D92D20]/20 focus:border-[#D92D20]"
                />
              </div>
              <select
                value={taskStatusFilter}
                onChange={(e) => {
                  setTaskStatusFilter(e.target.value as '' | PickupTaskStatus);
                  setTaskPage(1);
                }}
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {PICKUP_TASK_STATUSES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <select
                value={taskHubFilter}
                onChange={(e) => {
                  setTaskHubFilter(e.target.value);
                  setTaskPage(1);
                }}
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Tất cả Hub đích</option>
                {depots.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <select
                value={taskDriverFilter}
                onChange={(e) => {
                  setTaskDriverFilter(e.target.value);
                  setTaskPage(1);
                }}
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Tất cả tài xế</option>
                {drivers.map((drv) => (
                  <option key={drv.userId} value={drv.userId}>
                    {drv.fullName} ({drv.licensePlate})
                  </option>
                ))}
              </select>
            </div>

            {loadingTasks ? (
              <div className="py-12 text-center text-sm text-slate-500">Đang tải danh sách nhiệm vụ...</div>
            ) : tasks.length === 0 ? (
              <div className="py-12 text-center">
                <Truck size={36} className="mx-auto text-slate-300" />
                <p className="text-sm font-medium text-slate-700 mt-2">Chưa có nhiệm vụ lấy hàng nào</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                    <tr>
                      <th className="px-3 py-2.5">Mã đơn</th>
                      <th className="px-3 py-2.5">Shop lấy hàng</th>
                      <th className="px-3 py-2.5">Tài xế lấy</th>
                      <th className="px-3 py-2.5">Hub đích</th>
                      <th className="px-3 py-2.5">Trạng thái Nhiệm vụ</th>
                      <th className="px-3 py-2.5">Trạng thái Đơn</th>
                      <th className="px-3 py-2.5 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tasks.map((task) => (
                      <tr key={task.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-3 align-top">
                          <div className="font-mono font-semibold text-slate-900">
                            {task.order?.code ?? '—'}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            Gán lúc: {formatDateTime(task.assignedAt)}
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top max-w-xs">
                          <div className="font-medium text-slate-900">
                            {task.order?.senderName || 'Shop online'}
                          </div>
                          <div className="text-xs text-slate-500">{task.order?.senderPhone || '—'}</div>
                          <div className="text-xs text-slate-600 mt-0.5 line-clamp-1">
                            {task.order?.pickupAddress || '—'}
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <div className="font-medium text-slate-900">{task.driver?.fullName ?? '—'}</div>
                          <div className="text-xs text-slate-500">
                            {task.driver?.licensePlate} · {task.driver?.phone}
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top text-xs text-slate-700">
                          {task.targetHub?.name ?? '—'}
                        </td>
                        <td className="px-3 py-3 align-top">
                          <StatusBadge status={task.status} context="pickup" />
                          {task.failureReason && (
                            <p className="text-[11px] text-red-600 mt-1 max-w-[180px] line-clamp-2">
                              {task.failureReason}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3 align-top">
                          {task.order ? <StatusBadge status={task.order.status} /> : '—'}
                        </td>
                        <td className="px-3 py-3 align-top text-right whitespace-nowrap space-x-2">
                          <button
                            onClick={() => openTaskDetail(task.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
                          >
                            <Eye size={13} />
                            Chi tiết
                          </button>
                          {task.status === 'ASSIGNED' && (
                            <button
                              onClick={() => {
                                setCancelModalTask(task);
                                setCancelReason('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 text-red-700 hover:bg-red-50 text-xs font-medium cursor-pointer"
                            >
                              <XCircle size={13} />
                              Hủy gán
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tasksTotal > 15 && (
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-600">
                <span>
                  Trang {taskPage} / {Math.ceil(tasksTotal / 15)} (Tổng {tasksTotal} nhiệm vụ)
                </span>
                <div className="flex gap-2">
                  <button
                    disabled={taskPage <= 1}
                    onClick={() => setTaskPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 border border-slate-200 rounded disabled:opacity-40 cursor-pointer"
                  >
                    Trước
                  </button>
                  <button
                    disabled={taskPage >= Math.ceil(tasksTotal / 15)}
                    onClick={() => setTaskPage((p) => p + 1)}
                    className="px-3 py-1.5 border border-slate-200 rounded disabled:opacity-40 cursor-pointer"
                  >
                    Sau
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Confirm Order Modal */}
      {confirmModalOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Duyệt đơn hàng ({confirmModalOrder.code})</h2>
              <button
                onClick={() => setConfirmModalOrder(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleConfirmOrder} className="p-5 space-y-4">
              <div className="bg-slate-50 rounded-lg p-3 text-xs space-y-1">
                <p>
                  <span className="text-slate-500">Người gửi:</span>{' '}
                  <span className="font-medium text-slate-900">
                    {confirmModalOrder.senderName} ({confirmModalOrder.senderPhone})
                  </span>
                </p>
                <p>
                  <span className="text-slate-500">Địa chỉ lấy:</span>{' '}
                  <span className="text-slate-800">{confirmModalOrder.pickupAddress}</span>
                </p>
                <p>
                  <span className="text-slate-500">Hình thức:</span>{' '}
                  <span className="font-medium text-indigo-700">
                    {confirmModalOrder.pickupMethod === 'DOOR_PICKUP'
                      ? 'Tài xế đến lấy tận nơi'
                      : 'Khách tự gửi tại Hub'}
                  </span>
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Hub tiếp nhận lấy hàng <span className="text-red-500">*</span>
                </label>
                <select
                  value={confirmHubId}
                  onChange={(e) => setConfirmHubId(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Chọn Hub --</option>
                  {depots.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Ghi chú duyệt đơn</label>
                <textarea
                  rows={2}
                  value={confirmNote}
                  onChange={(e) => setConfirmNote(e.target.value)}
                  placeholder="Tùy chọn..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmModalOrder(null)}
                  disabled={isConfirming}
                  className="px-4 py-2 text-sm border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={isConfirming}
                  className="px-4 py-2 text-sm rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-medium disabled:opacity-50 cursor-pointer"
                >
                  {isConfirming ? 'Đang xử lý...' : 'Xác nhận duyệt (CONFIRMED)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Pickup Driver Modal */}
      {assignModalOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Phân công tài xế lấy hàng ({assignModalOrder.code})
              </h2>
              <button
                onClick={() => setAssignModalOrder(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleAssignSubmit} className="p-5 space-y-4">
              {assignError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2"
                >
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{assignError}</span>
                </div>
              )}

              <div className="bg-slate-50 rounded-lg p-3 text-xs space-y-1">
                <p className="font-semibold text-slate-900">
                  {assignModalOrder.senderName} · {assignModalOrder.senderPhone}
                </p>
                <p className="text-slate-600 flex items-start gap-1">
                  <MapPin size={13} className="shrink-0 mt-0.5 text-[#D92D20]" />
                  <span>{assignModalOrder.pickupAddress}</span>
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Hub đích bàn giao sau khi lấy <span className="text-red-500">*</span>
                </label>
                <select
                  value={assignHubId}
                  onChange={(e) => {
                    setAssignHubId(e.target.value);
                    setAssignDriverId('');
                  }}
                  required
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Chọn Hub đích --</option>
                  {depots.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Tài xế lấy hàng (cùng khu vực Hub) <span className="text-red-500">*</span>
                </label>
                <select
                  value={assignDriverId}
                  onChange={(e) => setAssignDriverId(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Chọn tài xế ({eligibleDrivers.length} khả dụng) --</option>
                  {eligibleDrivers.map((drv) => (
                    <option key={drv.userId} value={drv.userId}>
                      {drv.fullName} · {drv.licensePlate} ({drv.vehicleType}) [{drv.currentShiftStatus}]
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Ghi chú cho tài xế</label>
                <textarea
                  rows={2}
                  value={assignNote}
                  onChange={(e) => setAssignNote(e.target.value)}
                  placeholder="VD: Gọi Shop trước 15 phút..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAssignModalOrder(null)}
                  disabled={isAssigning}
                  className="px-4 py-2 text-sm border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isAssigning}
                  className="px-4 py-2 text-sm rounded-lg bg-[#D92D20] hover:bg-[#B42318] text-white font-medium disabled:opacity-50 cursor-pointer"
                >
                  {isAssigning ? 'Đang phân công...' : 'Xác nhận phân công'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Pickup Task Modal */}
      {cancelModalTask && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Hủy phân công lấy hàng ({cancelModalTask.order?.code})
              </h2>
              <button
                onClick={() => setCancelModalTask(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCancelTask} className="p-5 space-y-4">
              <p className="text-sm text-slate-600">
                Nhiệm vụ của tài xế <span className="font-semibold">{cancelModalTask.driver?.fullName}</span> sẽ
                chuyển sang <span className="font-semibold">CANCELLED</span> và đơn hàng quay về{' '}
                <span className="font-semibold">CONFIRMED</span> để bạn phân công tài xế khác.
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Lý do hủy phân công</label>
                <input
                  type="text"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="VD: Đổi tài xế gần Shop hơn"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCancelModalTask(null)}
                  disabled={isCancelling}
                  className="px-4 py-2 text-sm border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={isCancelling}
                  className="px-4 py-2 text-sm rounded-lg bg-red-600 hover:bg-red-700 text-white font-medium disabled:opacity-50 cursor-pointer"
                >
                  {isCancelling ? 'Đang hủy...' : 'Xác nhận hủy'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Pickup Task Detail Drawer / Modal */}
      {(detailTask || loadingDetail) && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex justify-end">
          <div className="bg-white w-full max-w-xl h-full overflow-y-auto shadow-2xl flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Chi tiết nhiệm vụ lấy hàng {detailTask?.order?.code ? `· ${detailTask.order.code}` : ''}
                </h2>
                <p className="text-xs text-slate-500">ID: {detailTask?.id}</p>
              </div>
              <button
                onClick={() => setDetailTask(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {loadingDetail || !detailTask ? (
              <div className="p-8 text-center text-sm text-slate-500">Đang tải chi tiết...</div>
            ) : (
              <div className="p-5 space-y-5 text-sm">
                <div className="flex flex-wrap items-center gap-3">
                  <div>
                    <span className="text-xs text-slate-500 block mb-1">Trạng thái Nhiệm vụ</span>
                    <StatusBadge status={detailTask.status} context="pickup" />
                  </div>
                  {detailTask.order && (
                    <div>
                      <span className="text-xs text-slate-500 block mb-1">Trạng thái Đơn hàng</span>
                      <StatusBadge status={detailTask.order.status} />
                    </div>
                  )}
                </div>

                {detailTask.failureReason && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
                    <span className="font-semibold">Lý do thất bại / hủy:</span> {detailTask.failureReason}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/70 space-y-1">
                    <p className="text-xs font-semibold text-slate-500 uppercase">Người gửi / Shop</p>
                    <p className="font-semibold text-slate-900">{detailTask.order?.senderName || '—'}</p>
                    <p className="text-xs text-slate-600">{detailTask.order?.senderPhone || '—'}</p>
                    <p className="text-xs text-slate-600">{detailTask.order?.pickupAddress || '—'}</p>
                  </div>
                  <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/70 space-y-1">
                    <p className="text-xs font-semibold text-slate-500 uppercase">Tài xế &amp; Hub đích</p>
                    <p className="font-semibold text-slate-900">{detailTask.driver?.fullName || '—'}</p>
                    <p className="text-xs text-slate-600">
                      {detailTask.driver?.licensePlate} · {detailTask.driver?.phone}
                    </p>
                    <p className="text-xs font-medium text-indigo-700 mt-1">
                      Hub đích: {detailTask.targetHub?.name || '—'}
                    </p>
                  </div>
                </div>

                <div className="p-3.5 rounded-lg border border-slate-200 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-slate-500">Phân công:</span>{' '}
                    <span className="font-medium">{formatDateTime(detailTask.assignedAt)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Bắt đầu đi lấy:</span>{' '}
                    <span className="font-medium">{formatDateTime(detailTask.startedAt)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Đã lấy hàng:</span>{' '}
                    <span className="font-medium">{formatDateTime(detailTask.pickedUpAt)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Bàn giao Hub:</span>{' '}
                    <span className="font-medium">{formatDateTime(detailTask.handedOverAt)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Hub nhập kho:</span>{' '}
                    <span className="font-medium">{formatDateTime(detailTask.completedAt)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Tổng thu người nhận:</span>{' '}
                    <span className="font-semibold text-[#D92D20]">
                      {formatCurrency(detailTask.order?.driverCollectAmount ?? 0)}
                    </span>
                  </div>
                </div>

                {detailTask.pickupPhotoUrl && (
                  <div>
                    <p className="text-xs font-semibold text-slate-500 uppercase mb-2">Ảnh chụp lúc lấy hàng</p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={detailTask.pickupPhotoUrl}
                      alt="Ảnh lấy hàng"
                      className="w-full max-h-56 object-cover rounded-lg border border-slate-200"
                    />
                  </div>
                )}

                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase mb-2">
                    Hành trình trạng thái đơn hàng ({detailTask.timeline.length})
                  </p>
                  <div className="space-y-2 border-l-2 border-slate-200 pl-3.5 ml-1">
                    {detailTask.timeline.map((ev) => (
                      <div key={ev.id} className="text-xs">
                        <div className="flex items-center gap-2">
                          <StatusBadge status={ev.status} />
                          <span className="text-slate-400">{formatDateTime(ev.createdAt)}</span>
                        </div>
                        {ev.note && <p className="text-slate-600 mt-0.5">{ev.note}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
