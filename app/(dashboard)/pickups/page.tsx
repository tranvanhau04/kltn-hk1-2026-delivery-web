'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CheckSquare,
  Clock,
  Eye,
  MapPin,
  PackageCheck,
  Phone,
  RefreshCw,
  Search,
  Sparkles,
  Truck,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { StatusBadge } from '@/components/common/StatusBadge';
import { AutoAssignPreviewModal } from '@/components/pickups/AutoAssignPreviewModal';
import { useToast } from '@/context/ToastContext';
import { useUrlSearchListener } from '@/hooks/useSyncedUrlSearch';
import { ApiDepot, fetchDepots, fetchDrivers } from '@/lib/api';
import {
  ApiError,
  assignPickupDriver,
  AutoAssignPreviewResponse,
  AvailablePickupDriverItem,
  cancelPickupTask,
  commitAutoAssignPickups,
  confirmOrderForPickup,
  fetchAvailablePickupDrivers,
  fetchPendingPickupOrders,
  fetchPickupTaskDetail,
  fetchPickupTasks,
  PendingPickupOrderItem,
  PickupTaskDetailResponse,
  PickupTaskRecord,
  previewAutoAssignPickups,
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

function PickupsPageContent() {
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

  const handleUrlSearch = useCallback(
    (q: string) => {
      if (activeTab === 'tasks') {
        setTaskSearch(q);
      } else {
        setPendingSearch(q);
      }
    },
    [activeTab],
  );
  useUrlSearchListener(handleUrlSearch);
  const [taskPage, setTaskPage] = useState(1);
  const [loadingTasks, setLoadingTasks] = useState(true);

  const [loadError, setLoadError] = useState<string | null>(null);

  // Modals
  const [confirmModalOrder, setConfirmModalOrder] = useState<PendingPickupOrderItem | null>(null);
  const [confirmHubId, setConfirmHubId] = useState('');
  const [confirmNote, setConfirmNote] = useState('');
  const [isConfirming, setIsConfirming] = useState(false);

  // Bulk confirm selection & modal state
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);
  const [bulkHubMode, setBulkHubMode] = useState<'per_order' | 'override'>('per_order');
  const [bulkHubId, setBulkHubId] = useState('');
  const [bulkNote, setBulkNote] = useState('');
  const [isBulkConfirming, setIsBulkConfirming] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number } | null>(null);
  const selectAllCheckboxRef = useRef<HTMLInputElement | null>(null);

  const [assignModalOrder, setAssignModalOrder] = useState<PendingPickupOrderItem | null>(null);
  const [assignHubId, setAssignHubId] = useState('');
  const [assignDriverId, setAssignDriverId] = useState('');
  const [assignNote, setAssignNote] = useState('');
  const [assignError, setAssignError] = useState<string | null>(null);
  const [isAssigning, setIsAssigning] = useState(false);
  const [availableDrivers, setAvailableDrivers] = useState<AvailablePickupDriverItem[]>([]);
  const [assignDetectedZone, setAssignDetectedZone] = useState<{ id: string; name: string } | null>(null);
  const [loadingAvailableDrivers, setLoadingAvailableDrivers] = useState(false);

  // Auto-Assign (VRP First-Mile) selection & modal state
  const [selectedDispatchOrderIds, setSelectedDispatchOrderIds] = useState<string[]>([]);
  const [autoAssignOpen, setAutoAssignOpen] = useState(false);
  const [autoAssignLoading, setAutoAssignLoading] = useState(false);
  const [autoAssignCommitting, setAutoAssignCommitting] = useState(false);
  const [autoAssignPreview, setAutoAssignPreview] = useState<AutoAssignPreviewResponse | null>(null);
  const [autoAssignError, setAutoAssignError] = useState<string | null>(null);
  const [autoAssignPayload, setAutoAssignPayload] = useState<{ depotId?: string; orderIds?: string[] }>({});
  const [autoAssignScopeLabel, setAutoAssignScopeLabel] = useState('');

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

  // Only CREATED orders can be approved (CONFIRMED)
  const approvableOrders = useMemo(
    () => pendingOrders.filter((o) => o.status === 'CREATED'),
    [pendingOrders],
  );

  // CONFIRMED + DOOR_PICKUP orders can be auto-dispatched via VRP
  const dispatchableOrders = useMemo(
    () => pendingOrders.filter((o) => o.status === 'CONFIRMED' && o.pickupMethod === 'DOOR_PICKUP'),
    [pendingOrders],
  );

  // Keep selections synced with currently visible rows
  useEffect(() => {
    const validApproveIds = new Set(approvableOrders.map((o) => o.id));
    setSelectedOrderIds((prev) => {
      const next = prev.filter((id) => validApproveIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [approvableOrders]);

  useEffect(() => {
    const validDispatchIds = new Set(dispatchableOrders.map((o) => o.id));
    setSelectedDispatchOrderIds((prev) => {
      const next = prev.filter((id) => validDispatchIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [dispatchableOrders]);

  const selectedOrders = useMemo(() => {
    const idSet = new Set(selectedOrderIds);
    return approvableOrders.filter((o) => idSet.has(o.id));
  }, [approvableOrders, selectedOrderIds]);

  const allApprovableSelected =
    approvableOrders.length > 0 && selectedOrderIds.length === approvableOrders.length;
  const allDispatchableSelected =
    dispatchableOrders.length > 0 && selectedDispatchOrderIds.length === dispatchableOrders.length;

  const selectableOrdersCount = approvableOrders.length + dispatchableOrders.length;
  const totalSelectedCount = selectedOrderIds.length + selectedDispatchOrderIds.length;
  const allSelectableSelected =
    selectableOrdersCount > 0 && totalSelectedCount === selectableOrdersCount;
  const someSelectableSelected =
    totalSelectedCount > 0 && totalSelectedCount < selectableOrdersCount;

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = someSelectableSelected;
    }
  }, [someSelectableSelected]);

  const toggleSelectOrder = (order: PendingPickupOrderItem) => {
    if (order.status === 'CREATED') {
      setSelectedOrderIds((prev) =>
        prev.includes(order.id) ? prev.filter((id) => id !== order.id) : [...prev, order.id],
      );
    } else if (order.status === 'CONFIRMED' && order.pickupMethod === 'DOOR_PICKUP') {
      setSelectedDispatchOrderIds((prev) =>
        prev.includes(order.id) ? prev.filter((id) => id !== order.id) : [...prev, order.id],
      );
    }
  };

  const toggleSelectAllApprovable = () => {
    if (allApprovableSelected) {
      setSelectedOrderIds([]);
    } else {
      setSelectedOrderIds(approvableOrders.map((o) => o.id));
    }
  };

  const toggleSelectAllDispatchable = () => {
    if (allDispatchableSelected) {
      setSelectedDispatchOrderIds([]);
    } else {
      setSelectedDispatchOrderIds(dispatchableOrders.map((o) => o.id));
    }
  };

  const toggleSelectAllRows = () => {
    if (allSelectableSelected) {
      setSelectedOrderIds([]);
      setSelectedDispatchOrderIds([]);
    } else {
      setSelectedOrderIds(approvableOrders.map((o) => o.id));
      setSelectedDispatchOrderIds(dispatchableOrders.map((o) => o.id));
    }
  };

  const openBulkConfirmModal = () => {
    if (selectedOrders.length === 0) return;
    const defaultHub = pendingHubFilter || selectedOrders[0]?.pickupDepotId || selectedOrders[0]?.depotId || depots[0]?.id || '';
    const hasOrderWithoutHub = selectedOrders.some((o) => !o.pickupDepotId && !o.depotId);
    setBulkHubMode(pendingHubFilter || hasOrderWithoutHub ? 'override' : 'per_order');
    setBulkHubId(defaultHub);
    setBulkNote('');
    setBulkProgress(null);
    setBulkConfirmOpen(true);
  };

  const handleBulkConfirmOrders = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedOrders.length === 0 || isBulkConfirming) return;

    if (bulkHubMode === 'override' && !bulkHubId) {
      toast.warning('Thiếu thông tin', 'Vui lòng chọn Hub tiếp nhận chung cho các đơn đã chọn.');
      return;
    }

    setIsBulkConfirming(true);
    setBulkProgress({ done: 0, total: selectedOrders.length });

    let successCount = 0;
    const failedItems: Array<{ code: string; reason: string }> = [];
    const fallbackHubId = bulkHubId || pendingHubFilter || depots[0]?.id || '';

    try {
      for (let i = 0; i < selectedOrders.length; i++) {
        const order = selectedOrders[i];
        const resolvedHubId =
          bulkHubMode === 'override'
            ? bulkHubId
            : order.pickupDepotId || order.depotId || fallbackHubId;

        if (!resolvedHubId) {
          failedItems.push({ code: order.code, reason: 'Thiếu Hub tiếp nhận' });
          setBulkProgress({ done: i + 1, total: selectedOrders.length });
          continue;
        }

        try {
          await confirmOrderForPickup(order.id, {
            pickupDepotId: resolvedHubId,
            note: bulkNote.trim() || undefined,
          });
          successCount += 1;
        } catch (err) {
          const reason = err instanceof ApiError ? err.message : 'Lỗi không xác định';
          failedItems.push({ code: order.code, reason });
        }
        setBulkProgress({ done: i + 1, total: selectedOrders.length });
      }

      if (successCount > 0 && failedItems.length === 0) {
        toast.success(
          `Đã duyệt thành công ${successCount} đơn hàng`,
          'Tất cả đơn đã chọn đã chuyển sang trạng thái CONFIRMED.',
        );
      } else if (successCount > 0 && failedItems.length > 0) {
        toast.warning(
          `Đã duyệt ${successCount}/${selectedOrders.length} đơn`,
          `Lỗi ${failedItems.length} đơn: ${failedItems
            .slice(0, 3)
            .map((f) => `${f.code} (${f.reason})`)
            .join(', ')}`,
        );
      } else {
        toast.error(
          'Duyệt hàng loạt thất bại',
          failedItems[0] ? `${failedItems[0].code}: ${failedItems[0].reason}` : 'Không thể duyệt các đơn đã chọn.',
        );
      }

      setBulkConfirmOpen(false);
      setSelectedOrderIds([]);
      handleRefreshAll();
    } finally {
      setIsBulkConfirming(false);
      setBulkProgress(null);
    }
  };

  // Load real-time driver capacity & zone match whenever Assign Modal opens or Hub changes
  useEffect(() => {
    if (!assignModalOrder) {
      setAvailableDrivers([]);
      setAssignDetectedZone(null);
      return;
    }
    let cancelled = false;
    setLoadingAvailableDrivers(true);
    fetchAvailablePickupDrivers({
      depotId: assignHubId || undefined,
      pickupLat: assignModalOrder.pickupLatitude,
      pickupLng: assignModalOrder.pickupLongitude,
      weightKg: assignModalOrder.weightKg,
      volumeM3: assignModalOrder.volumeM3,
    })
      .then((res) => {
        if (cancelled) return;
        setAvailableDrivers(res.data);
        setAssignDetectedZone(res.detectedZone);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Failed to fetch available pickup drivers:', err);
        setAvailableDrivers([]);
        setAssignDetectedZone(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingAvailableDrivers(false);
      });

    return () => {
      cancelled = true;
    };
  }, [assignModalOrder, assignHubId]);

  const selectedAssignDriver = useMemo(
    () => availableDrivers.find((d) => d.userId === assignDriverId) ?? null,
    [availableDrivers, assignDriverId],
  );

  const runAutoAssignPreview = useCallback(
    async (payload: { depotId?: string; orderIds?: string[] }) => {
      setAutoAssignLoading(true);
      setAutoAssignError(null);
      try {
        const res = await previewAutoAssignPickups(payload);
        setAutoAssignPreview(res);
      } catch (err) {
        const msg =
          err instanceof ApiError
            ? err.message
            : 'Không thể tính toán phương án tự động phân công';
        setAutoAssignError(msg);
        setAutoAssignPreview(null);
      } finally {
        setAutoAssignLoading(false);
      }
    },
    [],
  );

  const openAutoAssignModal = () => {
    const selectedHub = depots.find((d) => d.id === pendingHubFilter);
    const payload: { depotId?: string; orderIds?: string[] } = {};
    let scopeLabel = '';

    if (selectedDispatchOrderIds.length > 0) {
      payload.orderIds = [...selectedDispatchOrderIds];
      if (pendingHubFilter) payload.depotId = pendingHubFilter;
      scopeLabel = `${selectedDispatchOrderIds.length} đơn CONFIRMED (Lấy tận nơi) đã chọn`;
    } else {
      if (pendingHubFilter) payload.depotId = pendingHubFilter;
      scopeLabel = selectedHub
        ? `Tất cả đơn chờ lấy thuộc ${selectedHub.name}`
        : 'Tất cả đơn CONFIRMED (Lấy tận nơi) trên toàn hệ thống';
    }

    setAutoAssignPayload(payload);
    setAutoAssignScopeLabel(scopeLabel);
    setAutoAssignPreview(null);
    setAutoAssignError(null);
    setAutoAssignOpen(true);
    void runAutoAssignPreview(payload);
  };

  const handleConfirmAutoAssign = async (note: string) => {
    if (!autoAssignPreview || autoAssignPreview.plans.length === 0 || autoAssignCommitting) return;
    setAutoAssignCommitting(true);
    setAutoAssignError(null);
    try {
      const res = await commitAutoAssignPickups({
        depotId: autoAssignPayload.depotId,
        assignments: autoAssignPreview.plans.map((p) => ({
          driverId: p.driverId,
          orderIds: p.orderIds,
          targetHubId: p.depotId,
          note: note.trim() || undefined,
        })),
      });
      toast.success(
        `Đã tự động phân công ${res.totalAssignedOrders} đơn hàng`,
        `Giao cho ${res.driversUsedCount} tài xế lấy hàng theo lộ trình VRP tối ưu.`,
      );
      setAutoAssignOpen(false);
      setAutoAssignPreview(null);
      setSelectedDispatchOrderIds([]);
      setActiveTab('tasks');
      handleRefreshAll();
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Không thể xác nhận phân công tự động. Vui lòng tính toán lại.';
      setAutoAssignError(msg);
      toast.error('Xác nhận phân công thất bại', msg);
    } finally {
      setAutoAssignCommitting(false);
    }
  };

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
        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            type="button"
            onClick={openAutoAssignModal}
            disabled={pendingSummary.confirmedDoorCount === 0 && selectedDispatchOrderIds.length === 0}
            id="btn-open-auto-assign-vrp"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#D92D20] hover:bg-[#B42318] text-white text-sm font-semibold transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer shadow-xs"
          >
            <Sparkles size={15} />
            {selectedDispatchOrderIds.length > 0
              ? `Tự động phân công VRP (${selectedDispatchOrderIds.length} đơn)`
              : `Tự động phân công (VRP)`}
          </button>
          <button
            onClick={handleRefreshAll}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <RefreshCw size={15} className={loadingPending || loadingTasks ? 'animate-spin' : ''} />
            Làm mới
          </button>
        </div>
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

            {/* Bulk Approve & Auto-Dispatch Toolbars */}
            {!loadingPending && (approvableOrders.length > 0 || dispatchableOrders.length > 0 || pendingSummary.confirmedDoorCount > 0) && (
              <div className="space-y-2">
                {approvableOrders.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-sky-50/80 border border-sky-200/80">
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={toggleSelectAllApprovable}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-800 hover:text-sky-950 cursor-pointer"
                        id="btn-toggle-select-all-pickups"
                      >
                        <CheckSquare size={15} className="text-sky-600" />
                        {allApprovableSelected
                          ? `Bỏ chọn tất cả (${approvableOrders.length})`
                          : `Chọn tất cả đơn chờ duyệt (${approvableOrders.length})`}
                      </button>
                      <span className="text-xs text-slate-600">
                        Đã chọn{' '}
                        <strong className="text-slate-900">{selectedOrderIds.length}</strong> /{' '}
                        {approvableOrders.length} đơn chờ duyệt
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {selectedOrderIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedOrderIds([])}
                          className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 text-xs font-medium cursor-pointer"
                        >
                          Bỏ chọn
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={openBulkConfirmModal}
                        disabled={selectedOrderIds.length === 0}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                        id="btn-bulk-confirm-pickups"
                      >
                        <CheckCircle2 size={14} />
                        Duyệt {selectedOrderIds.length > 0 ? `${selectedOrderIds.length} đơn đã chọn` : 'đơn đã chọn'}
                      </button>
                    </div>
                  </div>
                )}

                {(dispatchableOrders.length > 0 || pendingSummary.confirmedDoorCount > 0) && (
                  <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-rose-50/70 border border-rose-200/80">
                    <div className="flex flex-wrap items-center gap-3">
                      {dispatchableOrders.length > 0 && (
                        <button
                          type="button"
                          onClick={toggleSelectAllDispatchable}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-800 hover:text-rose-950 cursor-pointer"
                          id="btn-toggle-select-all-dispatchable"
                        >
                          <CheckSquare size={15} className="text-[#D92D20]" />
                          {allDispatchableSelected
                            ? `Bỏ chọn tất cả đơn chờ lấy (${dispatchableOrders.length})`
                            : `Chọn tất cả đơn chờ lấy (${dispatchableOrders.length})`}
                        </button>
                      )}
                      <span className="text-xs text-slate-600">
                        {selectedDispatchOrderIds.length > 0 ? (
                          <>
                            Đã chọn{' '}
                            <strong className="text-slate-900">{selectedDispatchOrderIds.length}</strong> đơn lấy tận nơi để chạy VRP
                          </>
                        ) : (
                          <>
                            Có <strong className="text-slate-900">{pendingSummary.confirmedDoorCount}</strong> đơn CONFIRMED (Lấy tận nơi) sẵn sàng điều phối tự động
                          </>
                        )}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {selectedDispatchOrderIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedDispatchOrderIds([])}
                          className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 text-xs font-medium cursor-pointer"
                        >
                          Bỏ chọn
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={openAutoAssignModal}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#D92D20] hover:bg-[#B42318] text-white text-xs font-semibold transition-colors cursor-pointer"
                        id="btn-toolbar-auto-assign-vrp"
                      >
                        <Sparkles size={14} />
                        {selectedDispatchOrderIds.length > 0
                          ? `Tự động phân công VRP (${selectedDispatchOrderIds.length} đơn)`
                          : 'Tự động phân công tất cả (VRP)'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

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
                      <th className="w-10 px-3 py-2.5 text-center">
                        <input
                          ref={selectAllCheckboxRef}
                          type="checkbox"
                          checked={allSelectableSelected}
                          disabled={selectableOrdersCount === 0}
                          onChange={toggleSelectAllRows}
                          aria-label="Chọn tất cả đơn có thể duyệt hoặc điều phối"
                          title={
                            selectableOrdersCount > 0
                              ? `Chọn tất cả ${selectableOrdersCount} đơn trên trang này`
                              : 'Không có đơn khả dụng trên trang này'
                          }
                          className="w-4 h-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer disabled:opacity-40"
                        />
                      </th>
                      <th className="px-3 py-2.5">Mã vận đơn</th>
                      <th className="px-3 py-2.5">Shop / Điểm lấy hàng</th>
                      <th className="px-3 py-2.5">Hình thức &amp; Hub</th>
                      <th className="px-3 py-2.5">Hàng hóa &amp; COD</th>
                      <th className="px-3 py-2.5">Trạng thái</th>
                      <th className="px-3 py-2.5 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pendingOrders.map((order) => {
                      const isApprovable = order.status === 'CREATED';
                      const isDispatchable =
                        order.status === 'CONFIRMED' && order.pickupMethod === 'DOOR_PICKUP';
                      const isSelected = isApprovable
                        ? selectedOrderIds.includes(order.id)
                        : isDispatchable
                          ? selectedDispatchOrderIds.includes(order.id)
                          : false;
                      return (
                      <tr
                        key={order.id}
                        className={
                          isSelected
                            ? isApprovable
                              ? 'bg-sky-50/50 hover:bg-sky-50/80'
                              : 'bg-rose-50/50 hover:bg-rose-50/80'
                            : 'hover:bg-slate-50/70'
                        }
                      >
                        <td className="w-10 px-3 py-3 align-top text-center">
                          {isApprovable || isDispatchable ? (
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectOrder(order)}
                              aria-label={
                                isApprovable
                                  ? `Chọn duyệt đơn ${order.code}`
                                  : `Chọn điều phối tự động đơn ${order.code}`
                              }
                              className={`w-4 h-4 mt-0.5 rounded border-slate-300 cursor-pointer ${
                                isApprovable
                                  ? 'text-sky-600 focus:ring-sky-500'
                                  : 'text-[#D92D20] focus:ring-[#D92D20]'
                              }`}
                            />
                          ) : (
                            <span className="text-slate-300 text-xs select-none">—</span>
                          )}
                        </td>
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
                      );
                    })}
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

      {/* Bulk Confirm Orders Modal */}
      {bulkConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Duyệt hàng loạt ({selectedOrders.length} đơn hàng)
              </h2>
              <button
                type="button"
                disabled={isBulkConfirming}
                onClick={() => setBulkConfirmOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer disabled:opacity-40"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleBulkConfirmOrders} className="p-5 space-y-4">
              <div className="bg-slate-50 rounded-lg p-3 space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  Danh sách đơn sẽ chuyển sang CONFIRMED ({selectedOrders.length}):
                </p>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {selectedOrders.map((o) => (
                    <span
                      key={o.id}
                      className="inline-flex items-center px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-[11px] font-medium text-slate-800"
                    >
                      {o.code}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Cách chọn Hub tiếp nhận lấy hàng
                </label>
                <div className="space-y-2 text-xs text-slate-700">
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="bulkHubMode"
                      value="per_order"
                      checked={bulkHubMode === 'per_order'}
                      onChange={() => setBulkHubMode('per_order')}
                      className="mt-0.5 text-sky-600 focus:ring-sky-500"
                    />
                    <span>
                      <strong className="text-slate-900">Giữ nguyên Hub đề xuất của từng đơn</strong>{' '}
                      (nếu đơn chưa có Hub sẽ dùng Hub dự phòng bên dưới)
                    </span>
                  </label>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="bulkHubMode"
                      value="override"
                      checked={bulkHubMode === 'override'}
                      onChange={() => setBulkHubMode('override')}
                      className="mt-0.5 text-sky-600 focus:ring-sky-500"
                    />
                    <span>
                      <strong className="text-slate-900">Áp dụng chung 1 Hub tiếp nhận</strong> cho toàn bộ{' '}
                      {selectedOrders.length} đơn đã chọn
                    </span>
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {bulkHubMode === 'override'
                      ? 'Hub tiếp nhận chung *'
                      : 'Hub dự phòng (cho đơn chưa có Hub)'}
                  </label>
                  <select
                    value={bulkHubId}
                    onChange={(e) => setBulkHubId(e.target.value)}
                    required={bulkHubMode === 'override'}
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
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Ghi chú duyệt đơn (áp dụng cho tất cả)
                </label>
                <textarea
                  rows={2}
                  value={bulkNote}
                  onChange={(e) => setBulkNote(e.target.value)}
                  placeholder="Tùy chọn..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBulkConfirmOpen(false)}
                  disabled={isBulkConfirming}
                  className="px-4 py-2 text-sm border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-40"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={isBulkConfirming}
                  className="px-4 py-2 text-sm rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-medium disabled:opacity-50 cursor-pointer"
                  id="btn-submit-bulk-confirm"
                >
                  {isBulkConfirming && bulkProgress
                    ? `Đang duyệt ${bulkProgress.done}/${bulkProgress.total}...`
                    : `Xác nhận duyệt ${selectedOrders.length} đơn`}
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

              <div className="bg-slate-50 rounded-lg p-3 text-xs space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-slate-900">
                    {assignModalOrder.senderName} · {assignModalOrder.senderPhone}
                  </p>
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-semibold text-slate-800">
                    {assignModalOrder.weightKg} kg
                  </span>
                </div>
                <p className="text-slate-600 flex items-start gap-1">
                  <MapPin size={13} className="shrink-0 mt-0.5 text-[#D92D20]" />
                  <span>{assignModalOrder.pickupAddress}</span>
                </p>
                {assignDetectedZone && (
                  <div className="pt-0.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold text-[11px]">
                      Khu vực lấy hàng: {assignDetectedZone.name}
                    </span>
                  </div>
                )}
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
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Tài xế lấy hàng (tải trọng trống thực tế) <span className="text-red-500">*</span>
                  </label>
                  {loadingAvailableDrivers && (
                    <span className="text-[11px] text-slate-500">Đang kiểm tra tải trọng...</span>
                  )}
                </div>
                <select
                  value={assignDriverId}
                  onChange={(e) => setAssignDriverId(e.target.value)}
                  required
                  disabled={loadingAvailableDrivers}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-50"
                >
                  <option value="">
                    -- Chọn tài xế ({availableDrivers.filter((d) => d.canAccept).length}/{availableDrivers.length} đủ điều kiện) --
                  </option>
                  {availableDrivers.map((drv) => {
                    const zoneText =
                      drv.zoneNames.length > 0 ? `[${drv.zoneNames.join(', ')}]` : '[Chưa gán Zone]';
                    const preferredTag = drv.isPreferredZone ? '★ Cùng Zone · ' : '';
                    const reasonSuffix =
                      !drv.canAccept && drv.unavailableReason ? ` — ${drv.unavailableReason}` : '';
                    return (
                      <option key={drv.userId} value={drv.userId} disabled={!drv.canAccept}>
                        {preferredTag}
                        {drv.fullName} · {zoneText} · Trống {drv.remainingWeightKg}/{drv.maxWeightKg} kg ({drv.activePickupCount} đơn)
                        {reasonSuffix}
                      </option>
                    );
                  })}
                </select>

                {selectedAssignDriver && (
                  <div className="mt-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-900">
                          {selectedAssignDriver.fullName} ({selectedAssignDriver.licensePlate})
                        </span>
                        {selectedAssignDriver.isPreferredZone && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold text-[10px]">
                            ★ Cùng Zone
                          </span>
                        )}
                      </div>
                      <span className="text-slate-600">
                        Đang giữ {selectedAssignDriver.currentPickupWeightKg} kg ({selectedAssignDriver.activePickupCount} đơn) · Trống{' '}
                        <strong className="text-emerald-700">
                          {selectedAssignDriver.remainingWeightKg}/{selectedAssignDriver.maxWeightKg} kg
                        </strong>
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden flex">
                      <div
                        style={{
                          width: `${
                            selectedAssignDriver.maxWeightKg > 0
                              ? Math.min(
                                  100,
                                  (selectedAssignDriver.currentPickupWeightKg /
                                    selectedAssignDriver.maxWeightKg) *
                                    100,
                                )
                              : 0
                          }%`,
                        }}
                        className="h-full bg-slate-500"
                      />
                      <div
                        style={{
                          width: `${
                            selectedAssignDriver.maxWeightKg > 0
                              ? Math.min(
                                  100,
                                  (assignModalOrder.weightKg / selectedAssignDriver.maxWeightKg) *
                                    100,
                                )
                              : 0
                          }%`,
                        }}
                        className="h-full bg-emerald-500"
                      />
                    </div>
                  </div>
                )}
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
                    Hành trình trạng thái đơn hàng ({(detailTask.timeline ?? []).length})
                  </p>
                  <div className="space-y-2 border-l-2 border-slate-200 pl-3.5 ml-1">
                    {(detailTask.timeline ?? []).map((ev) => (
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
      {/* Auto-Assign VRP Preview Modal */}
      <AutoAssignPreviewModal
        isOpen={autoAssignOpen}
        loading={autoAssignLoading}
        isCommitting={autoAssignCommitting}
        preview={autoAssignPreview}
        error={autoAssignError}
        scopeLabel={autoAssignScopeLabel}
        onClose={() => {
          if (!autoAssignCommitting) setAutoAssignOpen(false);
        }}
        onRecalculate={() => void runAutoAssignPreview(autoAssignPayload)}
        onConfirm={(note) => void handleConfirmAutoAssign(note)}
      />
    </div>
  );
}

export default function PickupsPage() {
  return (
    <Suspense fallback={null}>
      <PickupsPageContent />
    </Suspense>
  );
}
