'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  CheckSquare,
  Eye,
  Package,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Truck,
  Warehouse,
  Weight,
  X,
  XCircle,
} from 'lucide-react';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useToast } from '@/context/ToastContext';
import { useUrlSearchListener } from '@/hooks/useSyncedUrlSearch';
import { ApiDepot, fetchDepots } from '@/lib/api';
import {
  ApiError,
  arriveTransfer,
  cancelTransfer,
  createTransfer,
  dispatchTransfer,
  fetchPendingTransferGroups,
  fetchTransfers,
  HubTransferRecord,
  PendingTransferGroup,
} from '@/lib/transfersApi';
import { formatCurrency } from '@/lib/utils';
import type { HubTransferDirection, HubTransferStatus } from '@/types/domain';

type ActiveTab = 'pending' | 'manifests';
type ActionModalKind = 'dispatch' | 'arrive' | 'cancel';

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

function TransfersPageContent() {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<ActiveTab>('pending');

  // Reference depots
  const [depots, setDepots] = useState<ApiDepot[]>([]);

  // Shared filters
  const [fromDepotId, setFromDepotId] = useState('');
  const [toDepotId, setToDepotId] = useState('');
  const [directionFilter, setDirectionFilter] = useState<HubTransferDirection | ''>('');

  // Tab 1: Pending groups
  const [groups, setGroups] = useState<PendingTransferGroup[]>([]);
  const [pendingSummary, setPendingSummary] = useState({
    totalGroups: 0,
    totalOrders: 0,
    totalWeightKg: 0,
  });
  const [selectedByGroup, setSelectedByGroup] = useState<Record<string, string[]>>({});
  const [loadingPending, setLoadingPending] = useState(true);

  // Tab 2: Transfers list
  const [transfers, setTransfers] = useState<HubTransferRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<HubTransferStatus | ''>('');
  const [searchText, setSearchText] = useState('');

  const handleUrlSearch = useCallback((q: string) => {
    setSearchText(q);
    if (q) {
      setActiveTab('manifests');
    }
  }, []);
  useUrlSearchListener(handleUrlSearch);
  const [statusCounts, setStatusCounts] = useState<Record<HubTransferStatus, number>>({
    CREATED: 0,
    IN_TRANSIT: 0,
    ARRIVED: 0,
    CANCELLED: 0,
  });
  const [loadingTransfers, setLoadingTransfers] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Create transfer modal
  const [createTarget, setCreateTarget] = useState<{
    group: PendingTransferGroup;
    orderIds: string[];
  } | null>(null);
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [createNote, setCreateNote] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  // Action confirm modal (dispatch / arrive / cancel)
  const [actionModal, setActionModal] = useState<{
    kind: ActionModalKind;
    transfer: HubTransferRecord;
  } | null>(null);
  const [actionNote, setActionNote] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);

  // Detail modal
  const [detailTransfer, setDetailTransfer] = useState<HubTransferRecord | null>(null);

  useEffect(() => {
    fetchDepots()
      .then((list) => setDepots(list))
      .catch((err) => console.error('Failed to load depots:', err));
  }, []);

  const loadPending = useCallback(async () => {
    setLoadingPending(true);
    try {
      const res = await fetchPendingTransferGroups({
        fromDepotId: fromDepotId || undefined,
        toDepotId: toDepotId || undefined,
      });
      const nextGroups = res.groups ?? [];
      setGroups(nextGroups);
      setPendingSummary(res.summary ?? { totalGroups: 0, totalOrders: 0, totalWeightKg: 0 });
      setSelectedByGroup((prev) => {
        const next: Record<string, string[]> = {};
        for (const g of nextGroups) {
          const validIds = new Set((g.orders ?? []).map((o) => o.id));
          const kept = (prev[g.groupKey] ?? []).filter((id) => validIds.has(id));
          if (kept.length > 0) {
            next[g.groupKey] = kept;
          }
        }
        return next;
      });
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'Không thể tải danh sách đơn chờ trung chuyển';
      setLoadError(msg);
    } finally {
      setLoadingPending(false);
    }
  }, [fromDepotId, toDepotId]);

  const loadTransfers = useCallback(async () => {
    setLoadingTransfers(true);
    try {
      const res = await fetchTransfers({
        status: statusFilter,
        direction: directionFilter,
        fromDepotId: fromDepotId || undefined,
        toDepotId: toDepotId || undefined,
        search: searchText || undefined,
        limit: 50,
      });
      setTransfers(res.data);
      setStatusCounts(res.statusCounts);
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'Không thể tải danh sách chuyến trung chuyển';
      setLoadError(msg);
    } finally {
      setLoadingTransfers(false);
    }
  }, [statusFilter, directionFilter, fromDepotId, toDepotId, searchText]);

  const loadAll = useCallback(async () => {
    setLoadError(null);
    await Promise.all([loadPending(), loadTransfers()]);
  }, [loadPending, loadTransfers]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Selection helpers for Tab 1
  const toggleOrderInGroup = (groupKey: string, orderId: string) => {
    setSelectedByGroup((prev) => {
      const current = prev[groupKey] ?? [];
      const next = current.includes(orderId)
        ? current.filter((id) => id !== orderId)
        : [...current, orderId];
      return { ...prev, [groupKey]: next };
    });
  };

  const toggleAllInGroup = (group: PendingTransferGroup) => {
    const current = selectedByGroup[group.groupKey] ?? [];
    const allSelected = group.orders.length > 0 && current.length === group.orders.length;
    setSelectedByGroup((prev) => ({
      ...prev,
      [group.groupKey]: allSelected ? [] : group.orders.map((o) => o.id),
    }));
  };

  const openCreateModal = (group: PendingTransferGroup) => {
    const selected = selectedByGroup[group.groupKey] ?? [];
    const orderIds = selected.length > 0 ? selected : group.orders.map((o) => o.id);
    if (orderIds.length === 0) return;

    setCreateTarget({ group, orderIds });
    setVehiclePlate('');
    setDriverName('');
    setDriverPhone('');
    setCreateNote('');
    setCreateError(null);
  };

  const handleCreateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createTarget || isCreating) return;
    setIsCreating(true);
    setCreateError(null);
    try {
      const created = await createTransfer({
        fromDepotId: createTarget.group.fromDepot.id,
        toDepotId: createTarget.group.toDepot.id,
        direction: createTarget.group.direction,
        orderIds: createTarget.orderIds,
        vehiclePlate: vehiclePlate.trim() || undefined,
        driverName: driverName.trim() || undefined,
        driverPhone: driverPhone.trim() || undefined,
        note: createNote.trim() || undefined,
      });
      toast.success(
        `Đã tạo chuyến trung chuyển ${created.code}!`,
        `Gồm ${created.orderCount} đơn từ ${created.fromDepot?.name ?? ''} đến ${created.toDepot?.name ?? ''}.`,
      );
      setCreateTarget(null);
      setSelectedByGroup((prev) => ({ ...prev, [createTarget.group.groupKey]: [] }));
      setActiveTab('manifests');
      await loadAll();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể tạo chuyến trung chuyển';
      setCreateError(msg);
      toast.error('Tạo chuyến thất bại', msg);
    } finally {
      setIsCreating(false);
    }
  };

  const openActionModal = (kind: ActionModalKind, transfer: HubTransferRecord) => {
    setActionModal({ kind, transfer });
    setActionNote('');
    setActionError(null);
  };

  const handleConfirmAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModal || isSubmittingAction) return;
    setIsSubmittingAction(true);
    setActionError(null);
    const { kind, transfer } = actionModal;
    try {
      let updated: HubTransferRecord;
      if (kind === 'dispatch') {
        updated = await dispatchTransfer(transfer.id, actionNote);
        toast.success(
          `Chuyến ${updated.code} đã xuất bến!`,
          `${updated.orderCount} đơn đã chuyển sang trạng thái Đang trung chuyển (IN_TRANSFER).`,
        );
      } else if (kind === 'arrive') {
        updated = await arriveTransfer(transfer.id, actionNote);
        toast.success(
          `Đã xác nhận nhập kho đích (${updated.toDepot?.name ?? ''})!`,
          `${updated.orderCount} đơn đã cập bến (AT_HUB) và sẵn sàng phân loại vào VRP tại trang Nhập kho Hub.`,
        );
      } else {
        updated = await cancelTransfer(transfer.id, actionNote);
        toast.success(
          `Đã hủy chuyến ${updated.code}`,
          `Toàn bộ ${updated.orderCount} đơn đã được trả về danh sách chờ trung chuyển.`,
        );
      }
      setActionModal(null);
      if (detailTransfer?.id === updated.id) {
        setDetailTransfer(updated);
      }
      await loadAll();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Thao tác thất bại';
      setActionError(msg);
      toast.error('Không thể cập nhật chuyến trung chuyển', msg);
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const visibleGroups = directionFilter
    ? groups.filter((g) => g.direction === directionFilter)
    : groups;
  const visiblePendingOrderCount = visibleGroups.reduce((sum, g) => sum + g.orderCount, 0);

  const totalManifests =
    statusCounts.CREATED +
    statusCounts.IN_TRANSIT +
    statusCounts.ARRIVED +
    statusCounts.CANCELLED;

  const isLoading = loadingPending || loadingTransfers;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <ArrowLeftRight className="text-[#D92D20]" size={22} />
            Trung chuyển liên kho (Middle-Mile Linehaul)
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Gom đơn liên Hub / liên miền, lập bảng kê chuyến xe tải trung chuyển, xác nhận xuất bến và nhập kho đích toàn quốc.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          <Link
            href="/hub-intake"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition-colors"
          >
            <Warehouse size={15} />
            Nhập kho Hub
          </Link>
          <button
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <RefreshCw size={15} className={isLoading ? 'animate-spin' : ''} />
            Làm mới
          </button>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 uppercase">Đơn chờ xếp chuyến</span>
            <Package size={16} className="text-purple-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {pendingSummary.totalOrders}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {pendingSummary.totalGroups} tuyến kho · {pendingSummary.totalWeightKg} kg
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 uppercase">Chuyến chờ xuất bến</span>
            <Warehouse size={16} className="text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {statusCounts.CREATED}
          </p>
          <p className="text-xs text-slate-500 mt-1">Trạng thái CREATED</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 uppercase">Đang trung chuyển</span>
            <Truck size={16} className="text-blue-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {statusCounts.IN_TRANSIT}
          </p>
          <p className="text-xs text-slate-500 mt-1">Xe tải đang trên tuyến liên Hub</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 uppercase">Đã nhập kho đích</span>
            <CheckCircle2 size={16} className="text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {statusCounts.ARRIVED}
          </p>
          <p className="text-xs text-slate-500 mt-1">Chuyến đã hoàn tất cập bến</p>
        </div>
      </div>

      {/* Route Hub Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col md:flex-row md:items-center gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 shrink-0">
          <ArrowLeftRight size={15} className="text-slate-400" />
          Lọc tuyến kho:
        </div>
        <select
          value={fromDepotId}
          onChange={(e) => setFromDepotId(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white flex-1"
          aria-label="Lọc kho xuất phát"
        >
          <option value="">Tất cả kho xuất phát</option>
          {depots.map((d) => (
            <option key={d.id} value={d.id}>
              Từ: {d.name}
            </option>
          ))}
        </select>
        <ArrowRight size={16} className="text-slate-400 hidden md:block shrink-0" />
        <select
          value={toDepotId}
          onChange={(e) => setToDepotId(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white flex-1"
          aria-label="Lọc kho đích"
        >
          <option value="">Tất cả kho đích</option>
          {depots.map((d) => (
            <option key={d.id} value={d.id}>
              Đến: {d.name}
            </option>
          ))}
        </select>
        <select
          value={directionFilter}
          onChange={(e) => setDirectionFilter(e.target.value as HubTransferDirection | '')}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white sm:w-52"
          aria-label="Lọc chiều chuyến"
        >
          <option value="">Tất cả chiều chuyến</option>
          <option value="FORWARD">Chiều đi (FORWARD)</option>
          <option value="RETURN">Chiều hoàn liên kho (RETURN)</option>
        </select>
        {(fromDepotId || toDepotId || directionFilter) && (
          <button
            type="button"
            onClick={() => {
              setFromDepotId('');
              setToDepotId('');
              setDirectionFilter('');
            }}
            className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg cursor-pointer shrink-0"
          >
            Xóa lọc
          </button>
        )}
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
              onClick={() => setActiveTab('pending')}
              className={`pb-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'pending'
                  ? 'border-[#D92D20] text-[#D92D20]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
              id="tab-transfers-pending"
            >
              Đơn chờ trung chuyển ({visiblePendingOrderCount})
            </button>
            <button
              onClick={() => setActiveTab('manifests')}
              className={`pb-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'manifests'
                  ? 'border-[#D92D20] text-[#D92D20]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
              id="tab-transfers-manifests"
            >
              Quản lý chuyến trung chuyển ({totalManifests})
            </button>
          </div>

          {activeTab === 'manifests' && (
            <div className="relative pb-2 sm:w-72">
              <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Tìm mã chuyến, biển số, tài xế, kho..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg"
              />
            </div>
          )}
        </div>

        {activeTab === 'pending' ? (
          <div className="p-4 space-y-5">
            {loadingPending ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Đang tải nhóm đơn chờ trung chuyển...
              </div>
            ) : visibleGroups.length === 0 ? (
              <div className="py-14 text-center">
                <ArrowLeftRight size={36} className="mx-auto text-slate-300" />
                <p className="text-sm font-medium text-slate-700 mt-2">
                  {directionFilter === 'RETURN'
                    ? 'Hiện không có đơn hoàn liên kho nào đang chờ xếp chuyến'
                    : 'Hiện không có đơn nào đang chờ xếp chuyến trung chuyển'}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Đơn hàng sau khi phân loại tại <Link href="/hub-intake" className="text-[#D92D20] underline">Nhập kho Hub</Link> có Hub giao khác Hub hiện tại (hoặc đơn hoàn liên kho ở trạng thái RETURNING) sẽ tự động hiển thị tại đây.
                </p>
              </div>
            ) : (
              visibleGroups.map((group) => {
                const selectedIds = selectedByGroup[group.groupKey] ?? [];
                const allSelected =
                  group.orders.length > 0 && selectedIds.length === group.orders.length;
                const selectedCount = selectedIds.length;
                const actionCount = selectedCount > 0 ? selectedCount : group.orderCount;

                return (
                  <div
                    key={group.groupKey}
                    className="rounded-xl border border-slate-200 overflow-hidden bg-white shadow-2xs"
                  >
                    {/* Group Header */}
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold ${
                              group.direction === 'RETURN'
                                ? 'bg-orange-100 text-orange-800'
                                : 'bg-purple-100 text-purple-800'
                            }`}
                          >
                            {group.direction === 'RETURN' ? (
                              <>
                                <RotateCcw size={11} /> Chiều hoàn liên kho
                              </>
                            ) : (
                              <>
                                <Truck size={11} /> Chiều đi liên kho
                              </>
                            )}
                          </span>
                          <span className="text-sm font-bold text-slate-900">
                            {group.fromDepot.name}
                          </span>
                          <ArrowRight size={15} className="text-[#D92D20] shrink-0" />
                          <span className="text-sm font-bold text-indigo-700">
                            {group.toDepot.name}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                          <span>
                            <strong className="text-slate-800">{group.orderCount}</strong> kiện chờ
                          </span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <Weight size={12} /> {group.totalWeightKg} kg
                          </span>
                          <span>·</span>
                          <span>{group.totalVolumeM3} m³</span>
                          {selectedCount > 0 && (
                            <>
                              <span>·</span>
                              <span className="text-purple-700 font-semibold">
                                Đang chọn {selectedCount}/{group.orderCount} đơn
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleAllInGroup(group)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                        >
                          <CheckSquare size={14} className="text-purple-600" />
                          {allSelected ? 'Bỏ chọn hết' : 'Chọn tất cả'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openCreateModal(group)}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#D92D20] hover:bg-[#B42318] text-white text-xs font-semibold cursor-pointer shadow-xs"
                        >
                          <Plus size={14} />
                          Tạo chuyến trung chuyển ({actionCount} đơn)
                        </button>
                      </div>
                    </div>

                    {/* Group Orders Table */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="bg-white border-b border-slate-100 text-slate-500 text-[11px] uppercase">
                          <tr>
                            <th className="w-10 px-3 py-2 text-center">
                              <input
                                type="checkbox"
                                checked={allSelected}
                                onChange={() => toggleAllInGroup(group)}
                                aria-label={`Chọn tất cả tuyến ${group.fromDepot.name} đến ${group.toDepot.name}`}
                                className="w-4 h-4 rounded border-slate-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
                              />
                            </th>
                            <th className="px-3 py-2">Mã vận đơn</th>
                            <th className="px-3 py-2">Hàng hóa &amp; Khối lượng</th>
                            <th className="px-3 py-2">Người nhận &amp; Địa chỉ giao</th>
                            <th className="px-3 py-2 text-right">COD</th>
                            <th className="px-3 py-2">Trạng thái</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {group.orders.map((ord) => {
                            const checked = selectedIds.includes(ord.id);
                            return (
                              <tr
                                key={ord.id}
                                className={
                                  checked
                                    ? 'bg-purple-50/50 hover:bg-purple-50/80'
                                    : 'hover:bg-slate-50/70'
                                }
                              >
                                <td className="w-10 px-3 py-2.5 text-center">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleOrderInGroup(group.groupKey, ord.id)}
                                    aria-label={`Chọn đơn ${ord.code}`}
                                    className="w-4 h-4 rounded border-slate-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
                                  />
                                </td>
                                <td className="px-3 py-2.5">
                                  <div className="font-mono font-semibold text-xs text-slate-900">
                                    {ord.code}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    Gửi: {ord.senderName || '—'}
                                  </div>
                                </td>
                                <td className="px-3 py-2.5 text-xs">
                                  <div className="font-medium text-slate-900">
                                    {ord.itemName || 'Bưu kiện'}
                                  </div>
                                  <div className="text-slate-500 tabular-nums">
                                    {ord.weightKg} kg · {ord.volumeM3} m³
                                  </div>
                                </td>
                                <td className="px-3 py-2.5 text-xs max-w-xs">
                                  <div className="font-medium text-slate-900">
                                    {ord.receiverName} · {ord.receiverPhone}
                                  </div>
                                  <div className="text-slate-600 line-clamp-1">
                                    {ord.deliveryAddress}
                                  </div>
                                </td>
                                <td className="px-3 py-2.5 text-right text-xs font-semibold tabular-nums text-slate-800">
                                  {ord.codAmount > 0 ? formatCurrency(ord.codAmount) : '—'}
                                </td>
                                <td className="px-3 py-2.5">
                                  <StatusBadge status={ord.status} />
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="p-4 space-y-4">
            {/* Status filter pills */}
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { value: '', label: 'Tất cả', count: totalManifests },
                  { value: 'CREATED', label: 'Mới tạo', count: statusCounts.CREATED },
                  { value: 'IN_TRANSIT', label: 'Đang trung chuyển', count: statusCounts.IN_TRANSIT },
                  { value: 'ARRIVED', label: 'Đã nhập kho đích', count: statusCounts.ARRIVED },
                  { value: 'CANCELLED', label: 'Đã hủy', count: statusCounts.CANCELLED },
                ] as Array<{ value: HubTransferStatus | ''; label: string; count: number }>
              ).map((pill) => {
                const active = statusFilter === pill.value;
                return (
                  <button
                    key={pill.value || 'ALL'}
                    type="button"
                    onClick={() => setStatusFilter(pill.value)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {pill.label}{' '}
                    <span className={active ? 'text-slate-300' : 'text-slate-400'}>
                      ({pill.count})
                    </span>
                  </button>
                );
              })}
            </div>

            {loadingTransfers ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Đang tải danh sách chuyến trung chuyển...
              </div>
            ) : transfers.length === 0 ? (
              <div className="py-14 text-center">
                <Truck size={36} className="mx-auto text-slate-300" />
                <p className="text-sm font-medium text-slate-700 mt-2">
                  Chưa có chuyến trung chuyển nào khớp bộ lọc
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Hãy chuyển sang tab &ldquo;Đơn chờ trung chuyển&rdquo; để gom đơn và tạo chuyến xe tải mới.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                    <tr>
                      <th className="px-3 py-2.5">Mã chuyến</th>
                      <th className="px-3 py-2.5">Tuyến kho trung chuyển</th>
                      <th className="px-3 py-2.5">Xe tải &amp; Tài xế</th>
                      <th className="px-3 py-2.5 text-center">Số đơn / KL</th>
                      <th className="px-3 py-2.5">Trạng thái</th>
                      <th className="px-3 py-2.5">Thời gian</th>
                      <th className="px-3 py-2.5 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {transfers.map((trf) => (
                      <tr key={trf.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-3 align-top">
                          <div className="font-mono font-bold text-xs text-slate-900">
                            {trf.code}
                          </div>
                          <span
                            className={`inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              trf.direction === 'RETURN'
                                ? 'bg-orange-100 text-orange-700'
                                : 'bg-indigo-50 text-indigo-700'
                            }`}
                          >
                            {trf.direction === 'RETURN' ? 'Hoàn liên kho' : 'Chiều đi'}
                          </span>
                        </td>
                        <td className="px-3 py-3 align-top text-xs">
                          <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                            <span>{trf.fromDepot?.name || trf.fromDepotId}</span>
                            <ArrowRight size={13} className="text-[#D92D20] shrink-0" />
                            <span className="text-indigo-700">
                              {trf.toDepot?.name || trf.toDepotId}
                            </span>
                          </div>
                          {trf.note && (
                            <p className="text-slate-500 mt-0.5 line-clamp-1">{trf.note}</p>
                          )}
                        </td>
                        <td className="px-3 py-3 align-top text-xs">
                          <div className="font-semibold text-slate-900">
                            {trf.vehiclePlate || 'Chưa gắn biển số'}
                          </div>
                          <div className="text-slate-500">
                            {trf.driverName || 'Tài xế xe trung chuyển'}
                            {trf.driverPhone ? ` · ${trf.driverPhone}` : ''}
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top text-center text-xs tabular-nums">
                          <div className="font-bold text-slate-900">{trf.orderCount} đơn</div>
                          <div className="text-slate-500">{trf.totalWeightKg} kg</div>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <StatusBadge status={trf.status} context="transfer" />
                        </td>
                        <td className="px-3 py-3 align-top text-[11px] text-slate-500 space-y-0.5 tabular-nums">
                          <div>Tạo: {formatDateTime(trf.createdAt)}</div>
                          {trf.departedAt && <div>Xuất: {formatDateTime(trf.departedAt)}</div>}
                          {trf.arrivedAt && (
                            <div className="text-emerald-700 font-medium">
                              Đến: {formatDateTime(trf.arrivedAt)}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {trf.status === 'CREATED' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openActionModal('dispatch', trf)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                                >
                                  <Send size={12} />
                                  Xuất bến
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openActionModal('cancel', trf)}
                                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-red-200 text-red-600 hover:bg-red-50 text-xs font-medium cursor-pointer"
                                  title="Hủy chuyến trung chuyển"
                                >
                                  <XCircle size={12} />
                                  Hủy
                                </button>
                              </>
                            )}
                            {trf.status === 'IN_TRANSIT' && (
                              <button
                                type="button"
                                onClick={() => openActionModal('arrive', trf)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                              >
                                <CheckCircle2 size={12} />
                                Xác nhận nhập kho đích
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDetailTransfer(trf)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
                            >
                              <Eye size={12} />
                              Chi tiết
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Create Transfer Modal */}
      {createTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Tạo chuyến trung chuyển ({createTarget.orderIds.length} đơn)
              </h2>
              <button
                type="button"
                disabled={isCreating}
                onClick={() => setCreateTarget(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateTransfer} className="p-5 space-y-4">
              {createError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2"
                >
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{createError}</span>
                </div>
              )}

              <div className="bg-slate-50 rounded-lg p-3.5 text-xs space-y-2 border border-slate-200/70">
                <div className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
                  <span>{createTarget.group.fromDepot.name}</span>
                  <ArrowRight size={14} className="text-[#D92D20]" />
                  <span className="text-indigo-700">{createTarget.group.toDepot.name}</span>
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pt-1">
                  {createTarget.group.orders
                    .filter((o) => createTarget.orderIds.includes(o.id))
                    .map((o) => (
                      <span
                        key={o.id}
                        className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-[11px] font-medium text-slate-800"
                      >
                        {o.code} ({o.weightKg}kg)
                      </span>
                    ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Biển số xe tải trung chuyển
                  </label>
                  <input
                    type="text"
                    value={vehiclePlate}
                    onChange={(e) => setVehiclePlate(e.target.value)}
                    placeholder="VD: 51C-889.12"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tên tài xế đường dài
                  </label>
                  <input
                    type="text"
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    placeholder="VD: Nguyễn Văn Tài"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Số điện thoại liên hệ tài xế
                </label>
                <input
                  type="tel"
                  value={driverPhone}
                  onChange={(e) => setDriverPhone(e.target.value)}
                  placeholder="VD: 0909888777"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ghi chú bảng kê / Niêm phong
                </label>
                <textarea
                  rows={2}
                  value={createNote}
                  onChange={(e) => setCreateNote(e.target.value)}
                  placeholder="VD: Chuyến đêm Bắc-Nam, niêm phong chì số #442..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateTarget(null)}
                  disabled={isCreating}
                  className="px-4 py-2 text-sm border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="px-4 py-2 text-sm rounded-lg bg-[#D92D20] hover:bg-[#B42318] text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {isCreating ? 'Đang tạo chuyến...' : 'Tạo bảng kê chuyến'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Action Confirmation Modal (Dispatch / Arrive / Cancel) */}
      {actionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                {actionModal.kind === 'dispatch'
                  ? `Xác nhận xuất bến (${actionModal.transfer.code})`
                  : actionModal.kind === 'arrive'
                    ? `Xác nhận nhập kho đích (${actionModal.transfer.code})`
                    : `Hủy chuyến trung chuyển (${actionModal.transfer.code})`}
              </h2>
              <button
                type="button"
                disabled={isSubmittingAction}
                onClick={() => setActionModal(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleConfirmAction} className="p-5 space-y-4">
              {actionError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2"
                >
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{actionError}</span>
                </div>
              )}

              <div className="bg-slate-50 rounded-lg p-3.5 text-xs space-y-1.5 border border-slate-200/70">
                <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <span>{actionModal.transfer.fromDepot?.name}</span>
                  <ArrowRight size={13} className="text-[#D92D20]" />
                  <span className="text-indigo-700">{actionModal.transfer.toDepot?.name}</span>
                </p>
                <p className="text-slate-600">
                  Số đơn trên chuyến: <strong>{actionModal.transfer.orderCount}</strong> · Tổng khối lượng:{' '}
                  <strong>{actionModal.transfer.totalWeightKg} kg</strong>
                </p>
                {actionModal.kind === 'dispatch' && (
                  <p className="text-blue-700">
                    Toàn bộ đơn trên chuyến sẽ chuyển sang trạng thái <strong>Đang trung chuyển (IN_TRANSFER)</strong>.
                  </p>
                )}
                {actionModal.kind === 'arrive' && (
                  <p className="text-emerald-700">
                    Cập nhật vị trí kho vật lý sang <strong>{actionModal.transfer.toDepot?.name}</strong> và đưa đơn về <strong>AT_HUB</strong> để phân loại vào VRP.
                  </p>
                )}
                {actionModal.kind === 'cancel' && (
                  <p className="text-red-700">
                    Chuyến sẽ chuyển sang Đã hủy và giải phóng toàn bộ đơn về lại danh sách chờ trung chuyển.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ghi chú (tùy chọn)
                </label>
                <input
                  type="text"
                  value={actionNote}
                  onChange={(e) => setActionNote(e.target.value)}
                  placeholder={
                    actionModal.kind === 'arrive'
                      ? 'VD: Đã kiểm đủ kiện nguyên niêm phong tại kho đích...'
                      : 'Nhập ghi chú...'
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActionModal(null)}
                  disabled={isSubmittingAction}
                  className="px-4 py-2 text-sm border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAction}
                  className={`px-4 py-2 text-sm rounded-lg text-white font-semibold disabled:opacity-50 cursor-pointer ${
                    actionModal.kind === 'dispatch'
                      ? 'bg-blue-600 hover:bg-blue-700'
                      : actionModal.kind === 'arrive'
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : 'bg-red-600 hover:bg-red-700'
                  }`}
                >
                  {isSubmittingAction
                    ? 'Đang xử lý...'
                    : actionModal.kind === 'dispatch'
                      ? 'Xác nhận xuất bến'
                      : actionModal.kind === 'arrive'
                        ? 'Xác nhận nhập kho đích'
                        : 'Xác nhận hủy chuyến'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transfer Detail Modal */}
      {detailTransfer && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <h2 className="text-base font-bold text-slate-900 font-mono">
                  {detailTransfer.code}
                </h2>
                <StatusBadge status={detailTransfer.status} context="transfer" />
              </div>
              <button
                type="button"
                onClick={() => setDetailTransfer(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 flex-1">
              {/* Route & Vehicle Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase text-slate-500">
                    Tuyến vận chuyển
                  </p>
                  <p className="text-sm font-bold text-slate-900">
                    {detailTransfer.fromDepot?.name || detailTransfer.fromDepotId}
                  </p>
                  <p className="text-[#D92D20] font-semibold flex items-center gap-1">
                    <ArrowRight size={13} /> {detailTransfer.toDepot?.name || detailTransfer.toDepotId}
                  </p>
                  <p className="text-slate-500">
                    Chiều chuyến:{' '}
                    <strong>
                      {detailTransfer.direction === 'RETURN' ? 'Hoàn liên kho' : 'Chiều đi'}
                    </strong>
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase text-slate-500">
                    Phương tiện &amp; Thời gian
                  </p>
                  <p className="font-semibold text-slate-900">
                    Xe: {detailTransfer.vehiclePlate || 'Chưa cập nhật'} · Tài xế:{' '}
                    {detailTransfer.driverName || '—'}
                  </p>
                  {detailTransfer.driverPhone && (
                    <p className="text-slate-600 flex items-center gap-1">
                      <Phone size={12} /> {detailTransfer.driverPhone}
                    </p>
                  )}
                  <p className="text-slate-500">
                    Tạo lúc: {formatDateTime(detailTransfer.createdAt)}
                    {detailTransfer.createdByName ? ` (${detailTransfer.createdByName})` : ''}
                  </p>
                  {detailTransfer.departedAt && (
                    <p className="text-blue-700">
                      Xuất bến: {formatDateTime(detailTransfer.departedAt)}
                    </p>
                  )}
                  {detailTransfer.arrivedAt && (
                    <p className="text-emerald-700 font-medium">
                      Nhập kho đích: {formatDateTime(detailTransfer.arrivedAt)}
                    </p>
                  )}
                </div>
              </div>

              {detailTransfer.note && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  <strong>Ghi chú:</strong> {detailTransfer.note}
                </div>
              )}

              {/* Manifest Orders Table */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase text-slate-600">
                  Danh sách vận đơn trong chuyến ({detailTransfer.orderCount} đơn ·{' '}
                  {detailTransfer.totalWeightKg} kg · {detailTransfer.totalVolumeM3} m³)
                </h3>
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-600 uppercase text-[11px]">
                        <tr>
                          <th className="px-3 py-2">Mã vận đơn</th>
                          <th className="px-3 py-2">Hàng hóa</th>
                          <th className="px-3 py-2">Người nhận &amp; Địa chỉ</th>
                          <th className="px-3 py-2 text-right">COD</th>
                          <th className="px-3 py-2">Trạng thái đơn</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(detailTransfer.items ?? []).map((it) => (
                          <tr key={it.id} className="hover:bg-slate-50/70">
                            <td className="px-3 py-2.5 font-mono font-semibold text-slate-900">
                              {it.order?.code ?? it.orderId}
                            </td>
                            <td className="px-3 py-2.5 text-slate-700">
                              {it.order?.itemName || 'Bưu kiện'} ({it.order?.weightKg ?? 0} kg)
                            </td>
                            <td className="px-3 py-2.5 max-w-xs">
                              <div className="font-medium text-slate-900">
                                {it.order?.receiverName || '—'} · {it.order?.receiverPhone || ''}
                              </div>
                              <div className="text-slate-500 line-clamp-1">
                                {it.order?.deliveryAddress || '—'}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums font-medium text-slate-800">
                              {it.order && it.order.codAmount > 0
                                ? formatCurrency(it.order.codAmount)
                                : '—'}
                            </td>
                            <td className="px-3 py-2.5">
                              {it.order ? <StatusBadge status={it.order.status} /> : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0 bg-slate-50/60">
              <div className="flex items-center gap-2">
                {detailTransfer.status === 'CREATED' && (
                  <>
                    <button
                      type="button"
                      onClick={() => openActionModal('dispatch', detailTransfer)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Send size={13} />
                      Xuất bến ngay
                    </button>
                    <button
                      type="button"
                      onClick={() => openActionModal('cancel', detailTransfer)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50 text-xs font-medium cursor-pointer"
                    >
                      <XCircle size={13} />
                      Hủy chuyến
                    </button>
                  </>
                )}
                {detailTransfer.status === 'IN_TRANSIT' && (
                  <button
                    type="button"
                    onClick={() => openActionModal('arrive', detailTransfer)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    <CheckCircle2 size={13} />
                    Xác nhận nhập kho đích
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDetailTransfer(null)}
                className="px-4 py-2 text-xs font-medium border border-slate-200 bg-white rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TransfersPage() {
  return (
    <Suspense fallback={null}>
      <TransfersPageContent />
    </Suspense>
  );
}
