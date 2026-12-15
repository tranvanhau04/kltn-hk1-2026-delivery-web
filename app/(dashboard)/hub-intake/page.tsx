'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  Barcode,
  CheckCircle2,
  CheckSquare,
  Package,
  RefreshCw,
  Route,
  ScanLine,
  Search,
  Truck,
  Warehouse,
  X,
} from 'lucide-react';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useToast } from '@/context/ToastContext';
import { useSyncedUrlSearch } from '@/hooks/useSyncedUrlSearch';
import { ApiDepot, ApiZone, fetchDepots, fetchZones } from '@/lib/api';
import {
  ApiError,
  fetchHubPendingInbound,
  HubDropOffOrderItem,
  HubInboundTaskItem,
  HubLookupResponse,
  HubSortingOrderItem,
  lookupHubOrder,
  scanHubInbound,
  sortHubOrderReady,
} from '@/lib/operationsApi';
import { formatCurrency } from '@/lib/utils';

type ActiveTab = 'inbound' | 'sorting';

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

function HubIntakePageContent() {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<ActiveTab>('inbound');

  // Reference datasets
  const [depots, setDepots] = useState<ApiDepot[]>([]);
  const [zones, setZones] = useState<ApiZone[]>([]);

  // Active Hub workspace filter
  const [selectedHubId, setSelectedHubId] = useState('');
  const [searchFilter, setSearchFilter] = useSyncedUrlSearch();

  // Lists
  const [inboundTasks, setInboundTasks] = useState<HubInboundTaskItem[]>([]);
  const [dropOffOrders, setDropOffOrders] = useState<HubDropOffOrderItem[]>([]);
  const [sortingOrders, setSortingOrders] = useState<HubSortingOrderItem[]>([]);
  const [summary, setSummary] = useState({
    pendingInboundCount: 0,
    pendingDropOffCount: 0,
    atHubSortingCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Quick waybill scan/lookup bar
  const [scanCode, setScanCode] = useState('');
  const [lookupResult, setLookupResult] = useState<HubLookupResponse | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);

  // Confirm Inbound Modal
  const [inboundModalTarget, setInboundModalTarget] = useState<{
    orderCode: string;
    defaultHubId: string;
    senderName?: string | null;
    driverName?: string | null;
    pickupMethod?: string;
  } | null>(null);
  const [inboundHubId, setInboundHubId] = useState('');
  const [inboundNote, setInboundNote] = useState('');
  const [inboundError, setInboundError] = useState<string | null>(null);
  const [isScanningInbound, setIsScanningInbound] = useState(false);

  // Sort Ready for VRP / Transfer Modal
  const [sortModalOrder, setSortModalOrder] = useState<{
    id: string;
    code: string;
    pickupDepotId: string | null;
    currentDepotId: string | null;
    currentDepotName?: string | null;
    suggestedDeliveryDepotId: string | null;
    deliveryAddress: string;
    receiverName: string;
    weightKg: number;
    codAmount: number;
    zoneId: string | null;
  } | null>(null);
  const [sortDeliveryDepotId, setSortDeliveryDepotId] = useState('');
  const [sortZoneId, setSortZoneId] = useState('');
  const [sortNote, setSortNote] = useState('');
  const [sortError, setSortError] = useState<string | null>(null);
  const [isSorting, setIsSorting] = useState(false);

  // Bulk selection state for all 3 tables
  const [selectedInboundTaskIds, setSelectedInboundTaskIds] = useState<string[]>([]);
  const [selectedDropOffIds, setSelectedDropOffIds] = useState<string[]>([]);
  const [selectedSortingIds, setSelectedSortingIds] = useState<string[]>([]);

  const inboundSelectAllRef = useRef<HTMLInputElement | null>(null);
  const dropOffSelectAllRef = useRef<HTMLInputElement | null>(null);
  const sortingSelectAllRef = useRef<HTMLInputElement | null>(null);

  // Bulk Inbound Modal (shared by Driver Handover & Customer Drop-Off)
  const [bulkInboundTargets, setBulkInboundTargets] = useState<Array<{
    id: string;
    orderCode: string;
    defaultHubId: string | null;
    label: string;
  }> | null>(null);
  const [bulkInboundKind, setBulkInboundKind] = useState<'driver' | 'dropoff'>('driver');
  const [bulkInboundHubMode, setBulkInboundHubMode] = useState<'per_order' | 'override'>('per_order');
  const [bulkInboundHubId, setBulkInboundHubId] = useState('');
  const [bulkInboundNote, setBulkInboundNote] = useState('');
  const [isBulkScanningInbound, setIsBulkScanningInbound] = useState(false);
  const [bulkInboundProgress, setBulkInboundProgress] = useState<{ done: number; total: number } | null>(null);

  // Bulk Sort Ready Modal
  const [bulkSortOpen, setBulkSortOpen] = useState(false);
  const [bulkSortHubMode, setBulkSortHubMode] = useState<'per_order' | 'override'>('per_order');
  const [bulkSortDepotId, setBulkSortDepotId] = useState('');
  const [bulkSortZoneId, setBulkSortZoneId] = useState('');
  const [bulkSortNote, setBulkSortNote] = useState('');
  const [isBulkSorting, setIsBulkSorting] = useState(false);
  const [bulkSortProgress, setBulkSortProgress] = useState<{ done: number; total: number } | null>(null);

  useEffect(() => {
    Promise.all([fetchDepots(), fetchZones()])
      .then(([depotList, zoneList]) => {
        setDepots(depotList);
        setZones(zoneList);
      })
      .catch((err) => {
        console.error('Failed to load depots/zones:', err);
      });
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetchHubPendingInbound({
        hubId: selectedHubId || undefined,
        search: searchFilter || undefined,
      });
      setInboundTasks(res.inboundTasks ?? []);
      setDropOffOrders(res.dropOffOrders ?? []);
      setSortingOrders(res.sortingOrders ?? []);
      setSummary(res.summary ?? { pendingInboundCount: 0, pendingDropOffCount: 0, atHubSortingCount: 0 });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể tải dữ liệu nhập kho Hub';
      setLoadError(msg);
    } finally {
      setLoading(false);
    }
  }, [selectedHubId, searchFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Nationwide depots available for Sort modal (allows same-Hub -> NEW or inter-Hub -> READY_FOR_TRANSFER)
  const sortModalPhysicalHubId =
    sortModalOrder?.currentDepotId || sortModalOrder?.pickupDepotId || null;
  const sortModalWillTransfer = Boolean(
    sortModalPhysicalHubId &&
      sortDeliveryDepotId &&
      sortDeliveryDepotId !== sortModalPhysicalHubId,
  );

  // Keep selections synced with currently visible items
  useEffect(() => {
    const valid = new Set(inboundTasks.map((t) => t.taskId));
    setSelectedInboundTaskIds((prev) => {
      const next = prev.filter((id) => valid.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [inboundTasks]);

  useEffect(() => {
    const valid = new Set(dropOffOrders.map((o) => o.id));
    setSelectedDropOffIds((prev) => {
      const next = prev.filter((id) => valid.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [dropOffOrders]);

  useEffect(() => {
    const valid = new Set(sortingOrders.map((o) => o.id));
    setSelectedSortingIds((prev) => {
      const next = prev.filter((id) => valid.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [sortingOrders]);

  const allInboundSelected =
    inboundTasks.length > 0 && selectedInboundTaskIds.length === inboundTasks.length;
  const someInboundSelected =
    selectedInboundTaskIds.length > 0 && selectedInboundTaskIds.length < inboundTasks.length;

  const allDropOffSelected =
    dropOffOrders.length > 0 && selectedDropOffIds.length === dropOffOrders.length;
  const someDropOffSelected =
    selectedDropOffIds.length > 0 && selectedDropOffIds.length < dropOffOrders.length;

  const allSortingSelected =
    sortingOrders.length > 0 && selectedSortingIds.length === sortingOrders.length;
  const someSortingSelected =
    selectedSortingIds.length > 0 && selectedSortingIds.length < sortingOrders.length;

  useEffect(() => {
    if (inboundSelectAllRef.current) {
      inboundSelectAllRef.current.indeterminate = someInboundSelected;
    }
  }, [someInboundSelected]);

  useEffect(() => {
    if (dropOffSelectAllRef.current) {
      dropOffSelectAllRef.current.indeterminate = someDropOffSelected;
    }
  }, [someDropOffSelected]);

  useEffect(() => {
    if (sortingSelectAllRef.current) {
      sortingSelectAllRef.current.indeterminate = someSortingSelected;
    }
  }, [someSortingSelected]);

  const selectedSortingOrders = useMemo(() => {
    const idSet = new Set(selectedSortingIds);
    return sortingOrders.filter((o) => idSet.has(o.id));
  }, [sortingOrders, selectedSortingIds]);

  const toggleInboundTask = (taskId: string) => {
    setSelectedInboundTaskIds((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId],
    );
  };

  const toggleAllInboundTasks = () => {
    setSelectedInboundTaskIds(allInboundSelected ? [] : inboundTasks.map((t) => t.taskId));
  };

  const toggleDropOffOrder = (orderId: string) => {
    setSelectedDropOffIds((prev) =>
      prev.includes(orderId) ? prev.filter((id) => id !== orderId) : [...prev, orderId],
    );
  };

  const toggleAllDropOffOrders = () => {
    setSelectedDropOffIds(allDropOffSelected ? [] : dropOffOrders.map((o) => o.id));
  };

  const toggleSortingOrder = (orderId: string) => {
    setSelectedSortingIds((prev) =>
      prev.includes(orderId) ? prev.filter((id) => id !== orderId) : [...prev, orderId],
    );
  };

  const toggleAllSortingOrders = () => {
    setSelectedSortingIds(allSortingSelected ? [] : sortingOrders.map((o) => o.id));
  };

  const openBulkInboundModal = (kind: 'driver' | 'dropoff') => {
    const targets =
      kind === 'driver'
        ? inboundTasks
            .filter((t) => selectedInboundTaskIds.includes(t.taskId) && t.order?.code)
            .map((t) => ({
              id: t.taskId,
              orderCode: t.order!.code,
              defaultHubId: t.targetHubId || t.order?.pickupDepotId || null,
              label: t.driver?.fullName || t.order?.senderName || '',
            }))
        : dropOffOrders
            .filter((o) => selectedDropOffIds.includes(o.id))
            .map((o) => ({
              id: o.id,
              orderCode: o.code,
              defaultHubId: o.pickupDepotId || null,
              label: o.senderName || '',
            }));

    if (targets.length === 0) return;

    const defaultHub = selectedHubId || targets[0]?.defaultHubId || depots[0]?.id || '';
    const hasMissingHub = targets.some((t) => !t.defaultHubId);
    setBulkInboundKind(kind);
    setBulkInboundTargets(targets);
    setBulkInboundHubMode(selectedHubId || hasMissingHub ? 'override' : 'per_order');
    setBulkInboundHubId(defaultHub);
    setBulkInboundNote('');
    setBulkInboundProgress(null);
  };

  const handleBulkConfirmInbound = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkInboundTargets || bulkInboundTargets.length === 0 || isBulkScanningInbound) return;

    if (bulkInboundHubMode === 'override' && !bulkInboundHubId) {
      toast.warning('Thiếu thông tin', 'Vui lòng chọn Hub nhập kho chung.');
      return;
    }

    setIsBulkScanningInbound(true);
    setBulkInboundProgress({ done: 0, total: bulkInboundTargets.length });

    let successCount = 0;
    const failedItems: Array<{ code: string; reason: string }> = [];
    const fallbackHubId = bulkInboundHubId || selectedHubId || depots[0]?.id || '';

    try {
      for (let i = 0; i < bulkInboundTargets.length; i++) {
        const item = bulkInboundTargets[i];
        const resolvedHubId =
          bulkInboundHubMode === 'override'
            ? bulkInboundHubId
            : item.defaultHubId || fallbackHubId;

        if (!resolvedHubId) {
          failedItems.push({ code: item.orderCode, reason: 'Thiếu Hub nhập kho' });
          setBulkInboundProgress({ done: i + 1, total: bulkInboundTargets.length });
          continue;
        }

        try {
          await scanHubInbound({
            orderCode: item.orderCode,
            hubId: resolvedHubId,
            note: bulkInboundNote.trim() || undefined,
          });
          successCount += 1;
        } catch (err) {
          const reason = err instanceof ApiError ? err.message : 'Lỗi không xác định';
          failedItems.push({ code: item.orderCode, reason });
        }
        setBulkInboundProgress({ done: i + 1, total: bulkInboundTargets.length });
      }

      if (successCount > 0 && failedItems.length === 0) {
        toast.success(
          `Đã nhập kho thành công ${successCount} đơn hàng`,
          'Tất cả đơn đã chọn đã chuyển sang AT_HUB để chờ phân loại vào VRP.',
        );
      } else if (successCount > 0 && failedItems.length > 0) {
        toast.warning(
          `Đã nhập kho ${successCount}/${bulkInboundTargets.length} đơn`,
          `Lỗi ${failedItems.length} đơn: ${failedItems
            .slice(0, 3)
            .map((f) => `${f.code} (${f.reason})`)
            .join(', ')}`,
        );
      } else {
        toast.error(
          'Nhập kho hàng loạt thất bại',
          failedItems[0] ? `${failedItems[0].code}: ${failedItems[0].reason}` : 'Không thể nhập kho các đơn đã chọn.',
        );
      }

      setBulkInboundTargets(null);
      if (bulkInboundKind === 'driver') {
        setSelectedInboundTaskIds([]);
      } else {
        setSelectedDropOffIds([]);
      }
      if (successCount > 0) {
        setActiveTab('sorting');
      }
      loadData();
    } finally {
      setIsBulkScanningInbound(false);
      setBulkInboundProgress(null);
    }
  };

  const openBulkSortModal = () => {
    if (selectedSortingOrders.length === 0) return;
    const defaultHub =
      selectedHubId ||
      selectedSortingOrders[0]?.suggestedDeliveryDepotId ||
      selectedSortingOrders[0]?.pickupDepotId ||
      depots[0]?.id ||
      '';
    setBulkSortHubMode('per_order');
    setBulkSortDepotId(defaultHub);
    setBulkSortZoneId('');
    setBulkSortNote('');
    setBulkSortProgress(null);
    setBulkSortOpen(true);
  };

  const handleBulkSortReady = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedSortingOrders.length === 0 || isBulkSorting) return;

    if (bulkSortHubMode === 'override' && !bulkSortDepotId) {
      toast.warning('Thiếu thông tin', 'Vui lòng chọn Hub giao hàng chung.');
      return;
    }

    setIsBulkSorting(true);
    setBulkSortProgress({ done: 0, total: selectedSortingOrders.length });

    let successCount = 0;
    let vrpReadyCount = 0;
    let transferCount = 0;
    const failedItems: Array<{ code: string; reason: string }> = [];
    const fallbackHubId = bulkSortDepotId || selectedHubId || depots[0]?.id || '';

    try {
      for (let i = 0; i < selectedSortingOrders.length; i++) {
        const ord = selectedSortingOrders[i];
        const resolvedDepotId =
          bulkSortHubMode === 'override'
            ? bulkSortDepotId
            : ord.suggestedDeliveryDepotId || ord.depotId || ord.currentDepotId || ord.pickupDepotId || fallbackHubId;

        if (!resolvedDepotId) {
          failedItems.push({ code: ord.code, reason: 'Thiếu Hub giao hàng' });
          setBulkSortProgress({ done: i + 1, total: selectedSortingOrders.length });
          continue;
        }

        try {
          const res = await sortHubOrderReady({
            orderId: ord.id,
            deliveryDepotId: resolvedDepotId,
            zoneId: bulkSortZoneId || ord.zoneId || null,
            note: bulkSortNote.trim() || undefined,
          });
          successCount += 1;
          if (res.requiresTransfer || res.order.status === 'READY_FOR_TRANSFER') {
            transferCount += 1;
          } else {
            vrpReadyCount += 1;
          }
        } catch (err) {
          const reason = err instanceof ApiError ? err.message : 'Lỗi không xác định';
          failedItems.push({ code: ord.code, reason });
        }
        setBulkSortProgress({ done: i + 1, total: selectedSortingOrders.length });
      }

      if (successCount > 0 && failedItems.length === 0) {
        const parts: string[] = [];
        if (vrpReadyCount > 0) parts.push(`${vrpReadyCount} đơn vào VRP Pool (NEW)`);
        if (transferCount > 0) parts.push(`${transferCount} đơn sang Chờ trung chuyển`);
        toast.success(
          `Đã phân loại thành công ${successCount} đơn hàng!`,
          parts.join(' · ') + '.',
        );
      } else if (successCount > 0 && failedItems.length > 0) {
        toast.warning(
          `Đã phân loại ${successCount}/${selectedSortingOrders.length} đơn`,
          `Lỗi ${failedItems.length} đơn: ${failedItems
            .slice(0, 3)
            .map((f) => `${f.code} (${f.reason})`)
            .join(', ')}`,
        );
      } else {
        toast.error(
          'Phân loại hàng loạt thất bại',
          failedItems[0] ? `${failedItems[0].code}: ${failedItems[0].reason}` : 'Không thể phân loại các đơn đã chọn.',
        );
      }

      setBulkSortOpen(false);
      setSelectedSortingIds([]);
      loadData();
    } finally {
      setIsBulkSorting(false);
      setBulkSortProgress(null);
    }
  };

  const handleLookupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = scanCode.trim();
    if (!trimmed || isLookingUp) return;
    setIsLookingUp(true);
    setLookupError(null);
    setLookupResult(null);
    try {
      const res = await lookupHubOrder(trimmed);
      setLookupResult(res);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không tìm thấy mã vận đơn';
      setLookupError(msg);
    } finally {
      setIsLookingUp(false);
    }
  };

  const openInboundModal = (target: {
    orderCode: string;
    defaultHubId?: string | null;
    senderName?: string | null;
    driverName?: string | null;
    pickupMethod?: string;
  }) => {
    const resolvedHub = target.defaultHubId || selectedHubId || depots[0]?.id || '';
    setInboundModalTarget({
      orderCode: target.orderCode,
      defaultHubId: resolvedHub,
      senderName: target.senderName,
      driverName: target.driverName,
      pickupMethod: target.pickupMethod,
    });
    setInboundHubId(resolvedHub);
    setInboundNote('');
    setInboundError(null);
  };

  const handleConfirmInbound = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inboundModalTarget || isScanningInbound) return;
    if (!inboundHubId) {
      setInboundError('Vui lòng chọn Hub nhập kho.');
      return;
    }
    setIsScanningInbound(true);
    setInboundError(null);
    try {
      const res = await scanHubInbound({
        orderCode: inboundModalTarget.orderCode,
        hubId: inboundHubId,
        note: inboundNote.trim() || undefined,
      });
      toast.success(
        'Nhập kho Hub thành công!',
        `Vận đơn ${res.order.code} đã chuyển sang AT_HUB tại ${res.order.hubName}.`,
      );
      setInboundModalTarget(null);
      setLookupResult(null);
      setScanCode('');
      setActiveTab('sorting');
      loadData();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể xác nhận nhập kho';
      setInboundError(msg);
      toast.error('Nhập kho thất bại', msg);
    } finally {
      setIsScanningInbound(false);
    }
  };

  const openSortModal = (order: {
    id: string;
    code: string;
    pickupDepotId: string | null;
    pickupDepot?: { id: string; name: string; regionId: string } | null;
    currentDepotId?: string | null;
    currentDepot?: { id: string; name: string; regionId: string } | null;
    depotId?: string | null;
    suggestedDeliveryDepotId: string | null;
    deliveryAddress: string;
    receiverName: string;
    weightKg: number;
    codAmount: number;
    zoneId: string | null;
  }) => {
    const physicalHubId = order.currentDepotId || order.pickupDepotId || null;
    const physicalHubName = order.currentDepot?.name || order.pickupDepot?.name || null;
    const fallbackHub =
      order.suggestedDeliveryDepotId ||
      order.depotId ||
      physicalHubId ||
      selectedHubId ||
      depots[0]?.id ||
      '';
    setSortModalOrder({
      id: order.id,
      code: order.code,
      pickupDepotId: order.pickupDepotId,
      currentDepotId: physicalHubId,
      currentDepotName: physicalHubName,
      suggestedDeliveryDepotId: order.suggestedDeliveryDepotId || order.depotId || null,
      deliveryAddress: order.deliveryAddress,
      receiverName: order.receiverName,
      weightKg: order.weightKg,
      codAmount: order.codAmount,
      zoneId: order.zoneId,
    });
    setSortDeliveryDepotId(fallbackHub);
    setSortZoneId(order.zoneId || '');
    setSortNote('');
    setSortError(null);
  };

  const handleSortReady = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sortModalOrder || isSorting) return;
    if (!sortDeliveryDepotId) {
      setSortError('Vui lòng chọn Hub giao hàng (Delivery Hub).');
      return;
    }
    setIsSorting(true);
    setSortError(null);
    try {
      const res = await sortHubOrderReady({
        orderId: sortModalOrder.id,
        deliveryDepotId: sortDeliveryDepotId,
        zoneId: sortZoneId || null,
        note: sortNote.trim() || undefined,
      });
      if (res.requiresTransfer || res.order.status === 'READY_FOR_TRANSFER') {
        toast.success(
          'Đã chuyển sang Chờ trung chuyển!',
          `Đơn ${res.order.code} chờ xuất chuyến đến ${res.order.deliveryHubName}. Hãy gom chuyến tại trang Trung chuyển kho.`,
        );
      } else {
        toast.success(
          'Đã đưa đơn vào VRP Pool (NEW)!',
          `Đơn ${res.order.code} đã sẵn sàng tối ưu tuyến tại ${res.order.deliveryHubName}.`,
        );
      }
      setSortModalOrder(null);
      setLookupResult(null);
      loadData();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể phân loại đơn hàng';
      setSortError(msg);
      toast.error('Phân loại thất bại', msg);
    } finally {
      setIsSorting(false);
    }
  };

  const totalPendingInbound = summary.pendingInboundCount + summary.pendingDropOffCount;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Warehouse className="text-[#D92D20]" size={22} />
            Nhập kho Hub &amp; Phân loại vào VRP
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Xác nhận nhận hàng từ tài xế lấy hàng (HANDOVER_PENDING → COMPLETED / AT_HUB) và phân loại đưa đơn vào luồng VRP (AT_HUB → NEW).
          </p>
        </div>
        <div className="flex items-center gap-2 self-start">
          <Link
            href="/vrp"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition-colors"
          >
            <Route size={15} />
            Mở VRP / Tối ưu tuyến
          </Link>
          <button
            onClick={loadData}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            Làm mới
          </button>
        </div>
      </div>

      {/* Quick Waybill Scanner / Lookup Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <ScanLine size={17} className="text-[#D92D20]" />
          Quét / Tra cứu nhanh mã vận đơn tại quầy Hub
        </div>
        <form onSubmit={handleLookupSubmit} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Barcode size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={scanCode}
              onChange={(e) => setScanCode(e.target.value)}
              placeholder="Quét hoặc nhập mã vận đơn (VD: SE-2026...)"
              className="w-full pl-9 pr-3 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#D92D20]/20 focus:border-[#D92D20]"
            />
          </div>
          <select
            value={selectedHubId}
            onChange={(e) => setSelectedHubId(e.target.value)}
            className="px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white sm:w-64"
            aria-label="Chọn Hub làm việc"
          >
            <option value="">Tất cả Hub trong hệ thống</option>
            {depots.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={isLookingUp || !scanCode.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#D92D20] hover:bg-[#B42318] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
          >
            <Search size={15} />
            {isLookingUp ? 'Đang tra cứu...' : 'Tra cứu mã'}
          </button>
        </form>

        {lookupError && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2"
          >
            <AlertCircle size={15} className="shrink-0" />
            <span>{lookupError}</span>
          </div>
        )}

        {lookupResult && (
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-1 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-bold text-slate-900">
                  {lookupResult.order.code}
                </span>
                <StatusBadge status={lookupResult.order.status} />
                {lookupResult.pickupTask && (
                  <span className="text-slate-500">
                    · Nhiệm vụ lấy: <StatusBadge status={lookupResult.pickupTask.status} context="pickup" />
                  </span>
                )}
              </div>
              <p className="text-slate-700 font-medium">{lookupResult.message}</p>
              <p className="text-slate-500">
                Người gửi: {lookupResult.order.senderName || '—'} · Người nhận:{' '}
                {lookupResult.order.receiverName} · Hub đích:{' '}
                {lookupResult.pickupTask?.targetHubName || lookupResult.order.pickupDepot?.name || '—'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {lookupResult.actionHint === 'READY_FOR_INBOUND' && (
                <button
                  onClick={() =>
                    openInboundModal({
                      orderCode: lookupResult.order.code,
                      defaultHubId:
                        lookupResult.pickupTask?.targetHubId || lookupResult.order.pickupDepotId,
                      senderName: lookupResult.order.senderName,
                      driverName: lookupResult.pickupTask?.driverName,
                      pickupMethod: lookupResult.order.pickupMethod,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <CheckCircle2 size={14} />
                  Xác nhận nhập kho
                </button>
              )}
              {lookupResult.actionHint === 'READY_FOR_SORT' && (
                <button
                  onClick={() =>
                    openSortModal({
                      id: lookupResult.order.id,
                      code: lookupResult.order.code,
                      pickupDepotId: lookupResult.order.pickupDepotId,
                      pickupDepot: lookupResult.order.pickupDepot,
                      suggestedDeliveryDepotId: lookupResult.order.suggestedDeliveryDepotId,
                      deliveryAddress: lookupResult.order.deliveryAddress,
                      receiverName: lookupResult.order.receiverName,
                      weightKg: lookupResult.order.weightKg,
                      codAmount: lookupResult.order.codAmount,
                      zoneId: lookupResult.order.zoneId,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <ArrowRight size={14} />
                  Phân loại vào VRP
                </button>
              )}
              <button
                onClick={() => setLookupResult(null)}
                className="p-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                title="Đóng kết quả"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 uppercase">Tài xế chờ bàn giao Hub</span>
            <Truck size={16} className="text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">{summary.pendingInboundCount}</p>
          <p className="text-xs text-slate-500 mt-1">Nhiệm vụ ở trạng thái HANDOVER_PENDING</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 uppercase">Khách tự gửi tại Hub</span>
            <Package size={16} className="text-teal-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">{summary.pendingDropOffCount}</p>
          <p className="text-xs text-slate-500 mt-1">Đơn DROP_OFF_AT_HUB đã xác nhận</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 uppercase">Chờ phân loại vào VRP</span>
            <Route size={16} className="text-indigo-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">{summary.atHubSortingCount}</p>
          <p className="text-xs text-slate-500 mt-1">Đơn đang ở trạng thái AT_HUB</p>
        </div>
      </div>

      {loadError && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <AlertCircle size={16} />
          <span>{loadError}</span>
        </div>
      )}

      {/* Main Card with 2 Tabs */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="border-b border-slate-200 px-4 pt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-6 overflow-x-auto">
            <button
              onClick={() => setActiveTab('inbound')}
              className={`pb-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'inbound'
                  ? 'border-[#D92D20] text-[#D92D20]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Chờ nhập kho Hub ({totalPendingInbound})
            </button>
            <button
              onClick={() => setActiveTab('sorting')}
              className={`pb-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'sorting'
                  ? 'border-[#D92D20] text-[#D92D20]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Chờ phân loại vào VRP ({summary.atHubSortingCount})
            </button>
          </div>
          <div className="relative pb-2 sm:w-64">
            <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Lọc mã đơn, tài xế, người nhận..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        {activeTab === 'inbound' ? (
          <div className="p-4 space-y-6">
            {loading ? (
              <div className="py-12 text-center text-sm text-slate-500">Đang tải danh sách chờ nhập kho...</div>
            ) : totalPendingInbound === 0 ? (
              <div className="py-12 text-center">
                <Warehouse size={36} className="mx-auto text-slate-300" />
                <p className="text-sm font-medium text-slate-700 mt-2">
                  Không có kiện hàng nào đang chờ xác nhận nhập kho
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Khi tài xế xác nhận bàn giao về Hub (HANDOVER_PENDING), đơn sẽ hiển thị tại đây.
                </p>
              </div>
            ) : (
              <>
                {inboundTasks.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                        Bàn giao từ tài xế lấy hàng ({inboundTasks.length})
                      </h2>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2 rounded-lg bg-emerald-50/80 border border-emerald-200/80">
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={toggleAllInboundTasks}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:text-emerald-950 cursor-pointer"
                          id="btn-toggle-select-all-inbound"
                        >
                          <CheckSquare size={15} className="text-emerald-600" />
                          {allInboundSelected
                            ? `Bỏ chọn tất cả (${inboundTasks.length})`
                            : `Chọn tất cả (${inboundTasks.length})`}
                        </button>
                        <span className="text-xs text-slate-600">
                          Đã chọn{' '}
                          <strong className="text-slate-900">{selectedInboundTaskIds.length}</strong> /{' '}
                          {inboundTasks.length} đơn bàn giao
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {selectedInboundTaskIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedInboundTaskIds([])}
                            className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 text-xs font-medium cursor-pointer"
                          >
                            Bỏ chọn
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openBulkInboundModal('driver')}
                          disabled={selectedInboundTaskIds.length === 0}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                          id="btn-bulk-confirm-inbound"
                        >
                          <CheckCircle2 size={14} />
                          Xác nhận nhập kho {selectedInboundTaskIds.length > 0 ? `(${selectedInboundTaskIds.length} đơn)` : 'đã chọn'}
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                          <tr>
                            <th className="w-10 px-3 py-2.5 text-center">
                              <input
                                ref={inboundSelectAllRef}
                                type="checkbox"
                                checked={allInboundSelected}
                                onChange={toggleAllInboundTasks}
                                aria-label="Chọn tất cả đơn tài xế bàn giao"
                                className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                              />
                            </th>
                            <th className="px-3 py-2.5">Mã vận đơn</th>
                            <th className="px-3 py-2.5">Tài xế bàn giao</th>
                            <th className="px-3 py-2.5">Hub đích</th>
                            <th className="px-3 py-2.5">Hàng hóa &amp; Shop</th>
                            <th className="px-3 py-2.5">Trạng thái</th>
                            <th className="px-3 py-2.5 text-right">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {inboundTasks.map((item) => {
                            const isSelected = selectedInboundTaskIds.includes(item.taskId);
                            return (
                            <tr
                              key={item.taskId}
                              className={isSelected ? 'bg-emerald-50/50 hover:bg-emerald-50/80' : 'hover:bg-slate-50/70'}
                            >
                              <td className="w-10 px-3 py-3 align-top text-center">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleInboundTask(item.taskId)}
                                  aria-label={`Chọn đơn ${item.order?.code ?? item.taskId}`}
                                  className="w-4 h-4 mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                                />
                              </td>
                              <td className="px-3 py-3 align-top">
                                <div className="font-mono font-semibold text-slate-900">
                                  {item.order?.code ?? '—'}
                                </div>
                                <div className="text-xs text-slate-500 mt-0.5">
                                  Bàn giao: {formatDateTime(item.handedOverAt)}
                                </div>
                              </td>
                              <td className="px-3 py-3 align-top">
                                <div className="font-medium text-slate-900">
                                  {item.driver?.fullName ?? '—'}
                                </div>
                                <div className="text-xs text-slate-500">
                                  {item.driver?.licensePlate} · {item.driver?.phone}
                                </div>
                              </td>
                              <td className="px-3 py-3 align-top text-xs font-medium text-indigo-700">
                                {item.targetHub?.name ?? '—'}
                              </td>
                              <td className="px-3 py-3 align-top text-xs">
                                <div className="font-medium text-slate-900">
                                  {item.order?.itemName || 'Kiện hàng'} ({item.order?.weightKg ?? 0} kg)
                                </div>
                                <div className="text-slate-500">
                                  Shop: {item.order?.senderName || '—'} · Thu nhận:{' '}
                                  {formatCurrency(item.order?.driverCollectAmount ?? 0)}
                                </div>
                              </td>
                              <td className="px-3 py-3 align-top space-y-1">
                                <StatusBadge status={item.taskStatus} context="pickup" />
                                {item.order && (
                                  <div className="text-[11px] text-slate-500">
                                    Đơn: <span className="font-medium">{item.order.status}</span>
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-3 align-top text-right whitespace-nowrap">
                                <button
                                  onClick={() =>
                                    openInboundModal({
                                      orderCode: item.order?.code ?? '',
                                      defaultHubId: item.targetHubId,
                                      senderName: item.order?.senderName,
                                      driverName: item.driver?.fullName,
                                      pickupMethod: 'DOOR_PICKUP',
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer"
                                >
                                  <CheckCircle2 size={13} />
                                  Xác nhận nhập kho
                                </button>
                              </td>
                            </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {dropOffOrders.length > 0 && (
                  <div className="space-y-2.5">
                    <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                      Đơn khách tự mang ra Hub ({dropOffOrders.length})
                    </h2>

                    <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2 rounded-lg bg-teal-50/80 border border-teal-200/80">
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={toggleAllDropOffOrders}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 hover:text-teal-950 cursor-pointer"
                          id="btn-toggle-select-all-dropoff"
                        >
                          <CheckSquare size={15} className="text-teal-600" />
                          {allDropOffSelected
                            ? `Bỏ chọn tất cả (${dropOffOrders.length})`
                            : `Chọn tất cả (${dropOffOrders.length})`}
                        </button>
                        <span className="text-xs text-slate-600">
                          Đã chọn{' '}
                          <strong className="text-slate-900">{selectedDropOffIds.length}</strong> /{' '}
                          {dropOffOrders.length} đơn gửi tại quầy
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {selectedDropOffIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedDropOffIds([])}
                            className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 text-xs font-medium cursor-pointer"
                          >
                            Bỏ chọn
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openBulkInboundModal('dropoff')}
                          disabled={selectedDropOffIds.length === 0}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                          id="btn-bulk-confirm-dropoff"
                        >
                          <CheckCircle2 size={14} />
                          Nhận hàng tại quầy {selectedDropOffIds.length > 0 ? `(${selectedDropOffIds.length} đơn)` : 'đã chọn'}
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                          <tr>
                            <th className="w-10 px-3 py-2.5 text-center">
                              <input
                                ref={dropOffSelectAllRef}
                                type="checkbox"
                                checked={allDropOffSelected}
                                onChange={toggleAllDropOffOrders}
                                aria-label="Chọn tất cả đơn khách tự mang ra Hub"
                                className="w-4 h-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500 cursor-pointer"
                              />
                            </th>
                            <th className="px-3 py-2.5">Mã vận đơn</th>
                            <th className="px-3 py-2.5">Người gửi</th>
                            <th className="px-3 py-2.5">Hub đăng ký</th>
                            <th className="px-3 py-2.5">Hàng hóa</th>
                            <th className="px-3 py-2.5 text-right">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {dropOffOrders.map((ord) => {
                            const isSelected = selectedDropOffIds.includes(ord.id);
                            return (
                            <tr
                              key={ord.id}
                              className={isSelected ? 'bg-teal-50/50 hover:bg-teal-50/80' : 'hover:bg-slate-50/70'}
                            >
                              <td className="w-10 px-3 py-3 text-center">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleDropOffOrder(ord.id)}
                                  aria-label={`Chọn đơn ${ord.code}`}
                                  className="w-4 h-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500 cursor-pointer"
                                />
                              </td>
                              <td className="px-3 py-3 font-mono font-semibold text-slate-900">
                                {ord.code}
                              </td>
                              <td className="px-3 py-3 text-xs">
                                <div className="font-medium text-slate-900">{ord.senderName || '—'}</div>
                                <div className="text-slate-500">{ord.senderPhone || '—'}</div>
                              </td>
                              <td className="px-3 py-3 text-xs text-slate-700">
                                {ord.pickupDepot?.name || 'Bất kỳ Hub trong khu vực'}
                              </td>
                              <td className="px-3 py-3 text-xs text-slate-700">
                                {ord.itemName || 'Kiện hàng'} ({ord.weightKg} kg)
                              </td>
                              <td className="px-3 py-3 text-right">
                                <button
                                  onClick={() =>
                                    openInboundModal({
                                      orderCode: ord.code,
                                      defaultHubId: ord.pickupDepotId,
                                      senderName: ord.senderName,
                                      pickupMethod: 'DROP_OFF_AT_HUB',
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium cursor-pointer"
                                >
                                  <CheckCircle2 size={13} />
                                  Nhận hàng tại quầy
                                </button>
                              </td>
                            </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="p-4 space-y-3">
            {loading ? (
              <div className="py-12 text-center text-sm text-slate-500">Đang tải danh sách đơn AT_HUB...</div>
            ) : sortingOrders.length === 0 ? (
              <div className="py-12 text-center">
                <Route size={36} className="mx-auto text-slate-300" />
                <p className="text-sm font-medium text-slate-700 mt-2">
                  Không có đơn hàng nào đang chờ phân loại vào VRP
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Các đơn sau khi xác nhận nhập kho (AT_HUB) sẽ xuất hiện tại đây để chuyển sang NEW.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-indigo-50/80 border border-indigo-200/80">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={toggleAllSortingOrders}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-800 hover:text-indigo-950 cursor-pointer"
                      id="btn-toggle-select-all-sorting"
                    >
                      <CheckSquare size={15} className="text-indigo-600" />
                      {allSortingSelected
                        ? `Bỏ chọn tất cả (${sortingOrders.length})`
                        : `Chọn tất cả đơn chờ phân loại (${sortingOrders.length})`}
                    </button>
                    <span className="text-xs text-slate-600">
                      Đã chọn{' '}
                      <strong className="text-slate-900">{selectedSortingIds.length}</strong> /{' '}
                      {sortingOrders.length} đơn AT_HUB
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {selectedSortingIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedSortingIds([])}
                        className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 text-xs font-medium cursor-pointer"
                      >
                        Bỏ chọn
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={openBulkSortModal}
                      disabled={selectedSortingIds.length === 0}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                      id="btn-bulk-sort-vrp"
                    >
                      <ArrowRight size={14} />
                      Phân loại vào VRP {selectedSortingIds.length > 0 ? `(${selectedSortingIds.length} đơn)` : 'đã chọn'}
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                      <tr>
                        <th className="w-10 px-3 py-2.5 text-center">
                          <input
                            ref={sortingSelectAllRef}
                            type="checkbox"
                            checked={allSortingSelected}
                            onChange={toggleAllSortingOrders}
                            aria-label="Chọn tất cả đơn chờ phân loại vào VRP"
                            className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                          />
                        </th>
                        <th className="px-3 py-2.5">Mã vận đơn</th>
                        <th className="px-3 py-2.5">Hub đang lưu kho</th>
                        <th className="px-3 py-2.5">Người nhận &amp; Địa chỉ giao</th>
                        <th className="px-3 py-2.5">Hàng hóa &amp; Thu hộ</th>
                        <th className="px-3 py-2.5">Trạng thái</th>
                        <th className="px-3 py-2.5 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sortingOrders.map((ord) => {
                        const isSelected = selectedSortingIds.includes(ord.id);
                        return (
                        <tr
                          key={ord.id}
                          className={isSelected ? 'bg-indigo-50/50 hover:bg-indigo-50/80' : 'hover:bg-slate-50/70'}
                        >
                          <td className="w-10 px-3 py-3 align-top text-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSortingOrder(ord.id)}
                              aria-label={`Chọn phân loại đơn ${ord.code}`}
                              className="w-4 h-4 mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                            />
                          </td>
                          <td className="px-3 py-3 align-top">
                            <div className="font-mono font-semibold text-slate-900">{ord.code}</div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              Nhập kho: {formatDateTime(ord.hubArrivedAt)}
                            </div>
                          </td>
                          <td className="px-3 py-3 align-top text-xs">
                            <div className="font-medium text-teal-700">
                              {ord.currentDepot?.name || ord.pickupDepot?.name || '—'}
                            </div>
                            {ord.deliveryDepot &&
                              ord.deliveryDepot.id !== (ord.currentDepotId || ord.pickupDepotId) && (
                                <div className="text-[11px] text-purple-700 font-medium mt-0.5">
                                  → Đích: {ord.deliveryDepot.name}
                                </div>
                              )}
                          </td>
                          <td className="px-3 py-3 align-top max-w-xs text-xs">
                            <div className="font-medium text-slate-900">
                              {ord.receiverName} · {ord.receiverPhone}
                            </div>
                            <div className="text-slate-600 mt-0.5 line-clamp-2">{ord.deliveryAddress}</div>
                          </td>
                          <td className="px-3 py-3 align-top text-xs">
                            <div className="font-medium text-slate-900">
                              {ord.itemName || 'Kiện hàng'} ({ord.weightKg} kg)
                            </div>
                            <div className="text-slate-500">
                              Thu người nhận:{' '}
                              <span className="font-semibold text-slate-800">
                                {formatCurrency(ord.driverCollectAmount)}
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-3 align-top">
                            <StatusBadge status={ord.status} />
                          </td>
                          <td className="px-3 py-3 align-top text-right whitespace-nowrap">
                            <button
                              onClick={() => openSortModal(ord)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium cursor-pointer"
                            >
                              <ArrowRight size={13} />
                              Phân loại vào VRP
                            </button>
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Confirm Hub Inbound Modal */}
      {inboundModalTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Xác nhận nhập kho Hub ({inboundModalTarget.orderCode})
              </h2>
              <button
                onClick={() => setInboundModalTarget(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleConfirmInbound} className="p-5 space-y-4">
              {inboundError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2"
                >
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{inboundError}</span>
                </div>
              )}

              <div className="bg-slate-50 rounded-lg p-3 text-xs space-y-1">
                <p>
                  <span className="text-slate-500">Mã vận đơn:</span>{' '}
                  <span className="font-mono font-bold text-slate-900">{inboundModalTarget.orderCode}</span>
                </p>
                {inboundModalTarget.driverName && (
                  <p>
                    <span className="text-slate-500">Tài xế bàn giao:</span>{' '}
                    <span className="font-medium text-slate-900">{inboundModalTarget.driverName}</span>
                  </p>
                )}
                {inboundModalTarget.senderName && (
                  <p>
                    <span className="text-slate-500">Người gửi:</span>{' '}
                    <span className="text-slate-800">{inboundModalTarget.senderName}</span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Hub xác nhận nhận hàng <span className="text-red-500">*</span>
                </label>
                <select
                  value={inboundHubId}
                  onChange={(e) => setInboundHubId(e.target.value)}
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
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Ghi chú tình trạng kiện hàng (tùy chọn)
                </label>
                <textarea
                  rows={2}
                  value={inboundNote}
                  onChange={(e) => setInboundNote(e.target.value)}
                  placeholder="VD: Kiện nguyên niêm phong, đủ cân nặng..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setInboundModalTarget(null)}
                  disabled={isScanningInbound}
                  className="px-4 py-2 text-sm border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isScanningInbound}
                  className="px-4 py-2 text-sm rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {isScanningInbound ? 'Đang xác nhận...' : 'Xác nhận nhập kho (AT_HUB)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Sort & Ready for VRP Modal */}
      {sortModalOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Phân loại &amp; Đưa vào VRP ({sortModalOrder.code})
              </h2>
              <button
                onClick={() => setSortModalOrder(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSortReady} className="p-5 space-y-4">
              {sortError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2"
                >
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{sortError}</span>
                </div>
              )}

              <div className="bg-slate-50 rounded-lg p-3 text-xs space-y-1">
                <p>
                  <span className="text-slate-500">Hub đang lưu kho:</span>{' '}
                  <span className="font-semibold text-teal-700">
                    {sortModalOrder.currentDepotName || '—'}
                  </span>
                </p>
                <p>
                  <span className="text-slate-500">Người nhận:</span>{' '}
                  <span className="font-medium text-slate-900">{sortModalOrder.receiverName}</span>
                </p>
                <p>
                  <span className="text-slate-500">Địa chỉ giao:</span>{' '}
                  <span className="text-slate-800">{sortModalOrder.deliveryAddress}</span>
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Hub giao hàng đích (Toàn quốc) <span className="text-red-500">*</span>
                </label>
                <select
                  value={sortDeliveryDepotId}
                  onChange={(e) => setSortDeliveryDepotId(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Chọn Hub giao hàng --</option>
                  {depots.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                      {d.id === sortModalOrder.suggestedDeliveryDepotId ? ' (Gợi ý gần điểm giao)' : ''}
                    </option>
                  ))}
                </select>
                {sortModalWillTransfer && (
                  <p className="text-[11px] text-purple-700 bg-purple-50 border border-purple-200 rounded-md px-2.5 py-1.5 mt-1.5">
                    Kho giao đích khác kho đang lưu hàng — đơn sẽ chuyển sang trạng thái{' '}
                    <strong>Chờ trung chuyển (READY_FOR_TRANSFER)</strong> để xếp chuyến xe tải tại trang Trung chuyển kho.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Khu vực / Zone giao hàng (tùy chọn)
                </label>
                <select
                  value={sortZoneId}
                  onChange={(e) => setSortZoneId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Không gán Zone cụ thể (VRP tự tối ưu) --</option>
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Ghi chú phân loại</label>
                <input
                  type="text"
                  value={sortNote}
                  onChange={(e) => setSortNote(e.target.value)}
                  placeholder="Tùy chọn..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSortModalOrder(null)}
                  disabled={isSorting}
                  className="px-4 py-2 text-sm border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSorting}
                  className={`px-4 py-2 text-sm rounded-lg text-white font-semibold disabled:opacity-50 cursor-pointer ${
                    sortModalWillTransfer
                      ? 'bg-purple-600 hover:bg-purple-700'
                      : 'bg-indigo-600 hover:bg-indigo-700'
                  }`}
                >
                  {isSorting
                    ? 'Đang phân loại...'
                    : sortModalWillTransfer
                      ? 'Chuyển Chờ trung chuyển'
                      : 'Đưa vào VRP Pool (NEW)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Bulk Inbound Confirmation Modal */}
      {bulkInboundTargets && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                {bulkInboundKind === 'driver'
                  ? `Xác nhận nhập kho hàng loạt (${bulkInboundTargets.length} đơn)`
                  : `Nhận hàng tại quầy hàng loạt (${bulkInboundTargets.length} đơn)`}
              </h2>
              <button
                type="button"
                disabled={isBulkScanningInbound}
                onClick={() => setBulkInboundTargets(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer disabled:opacity-40"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleBulkConfirmInbound} className="p-5 space-y-4">
              <div className="bg-slate-50 rounded-lg p-3 space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  Danh sách vận đơn chuyển sang AT_HUB ({bulkInboundTargets.length}):
                </p>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {bulkInboundTargets.map((t) => (
                    <span
                      key={t.id}
                      className="inline-flex items-center px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-[11px] font-medium text-slate-800"
                    >
                      {t.orderCode}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Cách chọn Hub nhập kho
                </label>
                <div className="space-y-2 text-xs text-slate-700">
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="bulkInboundHubMode"
                      value="per_order"
                      checked={bulkInboundHubMode === 'per_order'}
                      onChange={() => setBulkInboundHubMode('per_order')}
                      className="mt-0.5 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>
                      <strong className="text-slate-900">Giữ nguyên Hub đích của từng đơn</strong>{' '}
                      (dùng Hub dự phòng bên dưới nếu đơn chưa gắn Hub)
                    </span>
                  </label>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="bulkInboundHubMode"
                      value="override"
                      checked={bulkInboundHubMode === 'override'}
                      onChange={() => setBulkInboundHubMode('override')}
                      className="mt-0.5 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>
                      <strong className="text-slate-900">Nhập toàn bộ vào chung 1 Hub</strong>
                    </span>
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {bulkInboundHubMode === 'override'
                      ? 'Hub nhập kho chung *'
                      : 'Hub dự phòng (cho đơn chưa có Hub)'}
                  </label>
                  <select
                    value={bulkInboundHubId}
                    onChange={(e) => setBulkInboundHubId(e.target.value)}
                    required={bulkInboundHubMode === 'override'}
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
                  Ghi chú tình trạng kiện hàng (áp dụng chung)
                </label>
                <textarea
                  rows={2}
                  value={bulkInboundNote}
                  onChange={(e) => setBulkInboundNote(e.target.value)}
                  placeholder="VD: Đã kiểm đếm đủ kiện nguyên niêm phong..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBulkInboundTargets(null)}
                  disabled={isBulkScanningInbound}
                  className="px-4 py-2 text-sm border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-40"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isBulkScanningInbound}
                  className={`px-4 py-2 text-sm rounded-lg text-white font-semibold disabled:opacity-50 cursor-pointer ${
                    bulkInboundKind === 'driver'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-teal-600 hover:bg-teal-700'
                  }`}
                >
                  {isBulkScanningInbound && bulkInboundProgress
                    ? `Đang nhập kho ${bulkInboundProgress.done}/${bulkInboundProgress.total}...`
                    : `Xác nhận nhập kho ${bulkInboundTargets.length} đơn`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Sort & Ready for VRP Modal */}
      {bulkSortOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Phân loại hàng loạt vào VRP ({selectedSortingOrders.length} đơn)
              </h2>
              <button
                type="button"
                disabled={isBulkSorting}
                onClick={() => setBulkSortOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer disabled:opacity-40"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleBulkSortReady} className="p-5 space-y-4">
              <div className="bg-slate-50 rounded-lg p-3 space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  Danh sách đơn sẽ chuyển sang NEW (sẵn sàng chạy VRP):
                </p>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {selectedSortingOrders.map((o) => (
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
                  Cách chọn Hub giao hàng Last-Mile
                </label>
                <div className="space-y-2 text-xs text-slate-700">
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="bulkSortHubMode"
                      value="per_order"
                      checked={bulkSortHubMode === 'per_order'}
                      onChange={() => setBulkSortHubMode('per_order')}
                      className="mt-0.5 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>
                      <strong className="text-slate-900">Dùng Hub giao đề xuất của từng đơn</strong>{' '}
                      (tự động gán Zone theo tọa độ GeoJSON)
                    </span>
                  </label>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="bulkSortHubMode"
                      value="override"
                      checked={bulkSortHubMode === 'override'}
                      onChange={() => setBulkSortHubMode('override')}
                      className="mt-0.5 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>
                      <strong className="text-slate-900">Áp dụng chung 1 Hub giao hàng</strong> cho toàn bộ{' '}
                      {selectedSortingOrders.length} đơn đã chọn
                    </span>
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {bulkSortHubMode === 'override'
                      ? 'Hub giao hàng chung *'
                      : 'Hub dự phòng (cho đơn chưa có Hub đề xuất)'}
                  </label>
                  <select
                    value={bulkSortDepotId}
                    onChange={(e) => setBulkSortDepotId(e.target.value)}
                    required={bulkSortHubMode === 'override'}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">-- Chọn Hub giao hàng --</option>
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
                  Khu vực / Zone giao hàng (tùy chọn)
                </label>
                <select
                  value={bulkSortZoneId}
                  onChange={(e) => setBulkSortZoneId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Tự động khớp Zone theo tọa độ giao của từng đơn --</option>
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Ghi chú phân loại (áp dụng chung)
                </label>
                <input
                  type="text"
                  value={bulkSortNote}
                  onChange={(e) => setBulkSortNote(e.target.value)}
                  placeholder="Tùy chọn..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBulkSortOpen(false)}
                  disabled={isBulkSorting}
                  className="px-4 py-2 text-sm border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-40"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isBulkSorting}
                  className="px-4 py-2 text-sm rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {isBulkSorting && bulkSortProgress
                    ? `Đang phân loại ${bulkSortProgress.done}/${bulkSortProgress.total}...`
                    : `Đưa ${selectedSortingOrders.length} đơn vào VRP Pool (NEW)`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function HubIntakePage() {
  return (
    <Suspense fallback={null}>
      <HubIntakePageContent />
    </Suspense>
  );
}
