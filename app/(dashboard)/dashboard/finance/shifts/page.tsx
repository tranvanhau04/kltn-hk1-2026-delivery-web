'use client';

import React, { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import {
  Calendar,
  Check,
  FileSpreadsheet,
  Loader2,
  Inbox,
  Eye,
  Square,
  CheckSquare,
  RefreshCw,
} from 'lucide-react';
import { withRoleGuard } from '@/components/auth/withRoleGuard';
import { FinanceSubNav } from '@/components/finance/FinanceSubNav';
import {
  fetchReportKpis,
  reconcileShift,
  bulkReconcileShifts,
  downloadReportExcel,
} from '@/lib/api';
import { formatCurrency, formatDateTime, cn } from '@/lib/utils';
import { canQuickApproveShift } from '@/lib/shiftReconciliationUtils';
import { useToast } from '@/context/ToastContext';
import { useApp } from '@/context/AppContext';
import type { ShiftOverviewItem } from '@/types/domain';

const ShiftDetailModal = dynamic(() => import('@/components/reports/ShiftDetailModal'), {
  ssr: false,
});

function formatLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDefaultCustomBounds(): { start: string; end: string } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  return {
    start: formatLocalIsoDate(start),
    end: formatLocalIsoDate(now),
  };
}

function mapDateRange(
  range: string,
  customStart?: string,
  customEnd?: string,
): {
  period: 'week' | 'month' | 'quarter' | 'custom';
  startDate?: string;
  endDate?: string;
} {
  if (range === 'custom' && customStart && customEnd) {
    return { period: 'custom', startDate: customStart, endDate: customEnd };
  }
  if (range === '7d') return { period: 'week' };
  if (range === '30d') return { period: 'month' };
  return { period: 'quarter' };
}

function ReconciliationTable({
  shifts,
  loading,
  onReconcile,
  onViewDetail,
  onBulkReconcile,
}: {
  shifts: ShiftOverviewItem[];
  loading: boolean;
  onReconcile: (
    shiftId: string,
    submittedAmount: number,
    driverName: string,
    notes?: string,
  ) => Promise<boolean> | void;
  onViewDetail: (shiftId: string) => void;
  onBulkReconcile: (shiftIds: string[]) => Promise<void>;
}) {
  const [reconcilingId, setReconcilingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkLoading, setBulkLoading] = useState(false);

  useEffect(() => {
    setSelectedIds(new Set());
  }, [shifts]);

  const pendingShifts = shifts.filter((s) => s.reconciliationStatus === 'PENDING');

  const allPendingSelected =
    pendingShifts.length > 0 && pendingShifts.every((s) => selectedIds.has(s.shiftId));
  const somePendingSelected =
    pendingShifts.some((s) => selectedIds.has(s.shiftId)) && !allPendingSelected;

  const toggleAll = () => {
    if (allPendingSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(pendingShifts.map((s) => s.shiftId)));
    }
  };

  const toggleOne = (shiftId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(shiftId)) {
        next.delete(shiftId);
      } else {
        next.add(shiftId);
      }
      return next;
    });
  };

  const handleClick = async (shift: ShiftOverviewItem) => {
    if (!canQuickApproveShift(shift)) {
      onViewDetail(shift.shiftId);
      return;
    }
    setReconcilingId(shift.shiftId);
    await onReconcile(shift.shiftId, shift.codSubmitted, shift.driverName);
    setReconcilingId(null);
  };

  const handleBulkClick = async () => {
    setBulkLoading(true);
    await onBulkReconcile(Array.from(selectedIds));
    setSelectedIds(new Set());
    setBulkLoading(false);
  };

  const selectedCount = selectedIds.size;
  const selectedTotalCod = shifts
    .filter((s) => selectedIds.has(s.shiftId))
    .reduce((sum, s) => sum + s.codCollected, 0);

  if (loading && shifts.length === 0) {
    return (
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Đối soát COD theo ca</h3>
          <p className="text-xs text-slate-500 mt-0.5">Duyệt đối soát COD từng tài xế theo ca làm việc</p>
        </div>
        <div className="flex flex-col items-center justify-center py-14 text-slate-400">
          <Loader2 size={28} className="animate-spin mb-2.5 text-slate-400" />
          <p className="text-xs font-medium text-slate-500">Đang tải danh sách ca làm việc...</p>
        </div>
      </div>
    );
  }

  if (shifts.length === 0) {
    return (
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Đối soát COD theo ca</h3>
          <p className="text-xs text-slate-500 mt-0.5">Duyệt đối soát COD từng tài xế theo ca làm việc</p>
        </div>
        <div className="flex flex-col items-center justify-center py-14 text-slate-400">
          <Inbox size={32} className="mb-2.5 text-slate-300" />
          <p className="text-xs font-medium text-slate-600">Không có ca làm việc trong khoảng thời gian này</p>
          <p className="text-xs mt-0.5 text-slate-400">Thử thay đổi bộ lọc ngày để xem dữ liệu</p>
        </div>
      </div>
    );
  }

  return (
    <div className="card overflow-hidden">
      {/* Table Header */}
      <div className="px-5 py-4 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Đối soát COD theo ca</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Nhấn vào dòng để xem chi tiết · Chọn nhiều ca để duyệt hàng loạt
          </p>
        </div>
        {pendingShifts.length > 0 && (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded tabular-nums">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            {pendingShifts.length} ca chờ duyệt
          </span>
        )}
      </div>

      {/* Bulk Action Bar */}
      {selectedCount > 0 && (
        <div className="bg-slate-900 text-white px-5 py-2.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-xs">
            <CheckSquare size={15} className="text-emerald-400" />
            <span className="tabular-nums">
              Đã chọn <strong>{selectedCount}</strong> ca ·{' '}
              Tổng COD: <strong>{formatCurrency(selectedTotalCod)}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSelectedIds(new Set())}
              className="text-xs text-slate-300 hover:text-white px-2.5 py-1 rounded-md hover:bg-slate-800 transition-colors"
            >
              Hủy chọn
            </button>
            <button
              onClick={handleBulkClick}
              disabled={bulkLoading}
              className="flex items-center gap-1.5 text-xs font-medium text-white bg-[#D92D20] hover:bg-[#B42318] disabled:opacity-50 px-3 py-1.5 rounded-md transition-colors tabular-nums"
            >
              {bulkLoading ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
              Duyệt {selectedCount} ca đã chọn
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-slate-50/80 border-y border-slate-200">
              <th className="pl-4 pr-2 py-2.5 w-10">
                <button
                  onClick={toggleAll}
                  className="text-slate-400 hover:text-slate-800 transition-colors"
                  title={allPendingSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả ca chờ duyệt'}
                >
                  {allPendingSelected ? (
                    <CheckSquare size={15} className="text-slate-900" />
                  ) : somePendingSelected ? (
                    <Square size={15} className="text-slate-600 opacity-70" />
                  ) : (
                    <Square size={15} />
                  )}
                </button>
              </th>
              <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-left">Tài xế</th>
              <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-left">Biển số</th>
              <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-center">Bắt đầu</th>
              <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-right">COD Thu</th>
              <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-right">COD Nộp</th>
              <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-right">Chênh lệch</th>
              <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-center">Hành động</th>
            </tr>
          </thead>
          <tbody>
            {shifts.map((shift) => {
              const diff = shift.codCollected - shift.codSubmitted;
              const isReconciled = shift.reconciliationStatus === 'RECONCILED';
              const isSelected = selectedIds.has(shift.shiftId);

              return (
                <tr
                  key={shift.shiftId}
                  className={cn(
                    'py-2.5 text-sm text-slate-700 border-b border-slate-100 transition-colors cursor-pointer',
                    isSelected
                      ? 'bg-slate-100/80 hover:bg-slate-100'
                      : 'hover:bg-slate-50/70',
                  )}
                  onClick={() => onViewDetail(shift.shiftId)}
                >
                  <td
                    className="pl-4 pr-2 py-2.5 w-10"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isReconciled) toggleOne(shift.shiftId);
                    }}
                  >
                    {!isReconciled ? (
                      <button className="text-slate-400 hover:text-slate-800 transition-colors">
                        {isSelected ? (
                          <CheckSquare size={15} className="text-slate-900" />
                        ) : (
                          <Square size={15} />
                        )}
                      </button>
                    ) : (
                      <span className="w-4 h-4 block" />
                    )}
                  </td>

                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 font-semibold text-xs">
                        {shift.driverName.charAt(0)}
                      </div>
                      <span className="text-sm font-medium text-slate-900">{shift.driverName}</span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-xs font-mono text-slate-600">{shift.licensePlate}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-500 text-center tabular-nums">
                    {shift.startTime ? formatDateTime(shift.startTime) : '–'}
                  </td>
                  <td className="px-4 py-2.5 text-sm font-medium text-slate-900 text-right tabular-nums">
                    {formatCurrency(shift.codCollected)}
                  </td>
                  <td className="px-4 py-2.5 text-sm font-medium text-slate-900 text-right tabular-nums">
                    {formatCurrency(shift.codSubmitted)}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    <span
                      className={cn(
                        'text-sm font-medium tabular-nums',
                        diff > 0 ? 'text-[#D92D20]' : diff < 0 ? 'text-amber-600' : 'text-emerald-600',
                      )}
                    >
                      {diff === 0 ? '0 ₫' : (diff > 0 ? '-' : '+') + formatCurrency(Math.abs(diff))}
                    </span>
                  </td>

                  <td
                    className="px-4 py-2.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <button
                        onClick={() => onViewDetail(shift.shiftId)}
                        className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                        title="Xem chi tiết ca"
                      >
                        <Eye size={14} />
                      </button>

                      {isReconciled ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50/70 border border-emerald-200 px-2 py-0.5 rounded">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Đã duyệt
                        </span>
                      ) : canQuickApproveShift(shift) ? (
                        <button
                          onClick={() => void handleClick(shift)}
                          disabled={reconcilingId === shift.shiftId}
                          className="btn-primary text-xs h-7 px-2.5 disabled:opacity-50 disabled:cursor-not-allowed"
                          id={`btn-reconcile-${shift.shiftId}`}
                        >
                          {reconcilingId === shift.shiftId ? (
                            <Loader2 size={12} className="animate-spin-slow" />
                          ) : null}
                          Duyệt
                        </button>
                      ) : (
                        <button
                          onClick={() => onViewDetail(shift.shiftId)}
                          className="inline-flex items-center gap-1 text-xs font-medium h-7 px-2.5 rounded-md border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 transition-colors"
                          id={`btn-reconcile-${shift.shiftId}`}
                          title="Mở chi tiết ca để kiểm tra chênh lệch và xác nhận số tiền thực nhận"
                        >
                          Kiểm tra
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function getExportDateBounds(
  range: string,
  customStart?: string,
  customEnd?: string,
): { startDate: string; endDate: string } {
  if (range === 'custom' && customStart && customEnd) {
    return { startDate: customStart, endDate: customEnd };
  }
  const now = new Date();
  if (range === '7d') {
    const day = now.getDay();
    const diffToMon = day === 0 ? -6 : 1 - day;
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    return { startDate: formatLocalIsoDate(start), endDate: formatLocalIsoDate(end) };
  }
  if (range === '30d') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { startDate: formatLocalIsoDate(start), endDate: formatLocalIsoDate(end) };
  }
  const start = new Date(now.getFullYear(), 0, 1);
  const end = new Date(now.getFullYear(), 11, 31);
  return { startDate: formatLocalIsoDate(start), endDate: formatLocalIsoDate(end) };
}

function ShiftReconciliationPage() {
  const { currentUser } = useApp();
  const defaultBounds = getDefaultCustomBounds();
  const [dateRange, setDateRange] = useState('30d');
  const [draftStartDate, setDraftStartDate] = useState(defaultBounds.start);
  const [draftEndDate, setDraftEndDate] = useState(defaultBounds.end);
  const [appliedCustomRange, setAppliedCustomRange] = useState<{ start: string; end: string }>(defaultBounds);
  const [shifts, setShifts] = useState<ShiftOverviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [selectedShiftId, setSelectedShiftId] = useState<string | null>(null);
  const toast = useToast();

  const handleApplyCustomRange = () => {
    if (!draftStartDate || !draftEndDate) {
      toast.warning('Thiếu khoảng thời gian', 'Vui lòng chọn đầy đủ ngày bắt đầu và ngày kết thúc.');
      return;
    }
    if (draftStartDate > draftEndDate) {
      toast.warning('Khoảng thời gian không hợp lệ', 'Ngày bắt đầu không được lớn hơn ngày kết thúc.');
      return;
    }
    setAppliedCustomRange({ start: draftStartDate, end: draftEndDate });
  };

  const loadShifts = useCallback(async () => {
    setLoading(true);
    try {
      const { period, startDate, endDate } = mapDateRange(
        dateRange,
        appliedCustomRange.start,
        appliedCustomRange.end,
      );
      const data = await fetchReportKpis(period, startDate, endDate);
      setShifts(data.shiftOverview ?? []);
    } catch (err) {
      console.error('Failed to fetch shifts for reconciliation:', err);
      toast.error('Tải dữ liệu thất bại', 'Không thể kết nối đến server. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, [dateRange, appliedCustomRange, toast]);

  useEffect(() => {
    void loadShifts();
  }, [loadShifts]);

  const handleReconcile = async (
    shiftId: string,
    submittedAmount: number,
    driverName: string,
    notes?: string,
  ): Promise<boolean> => {
    try {
      const result = await reconcileShift(shiftId, submittedAmount, notes);
      if (result.reconciled === false || result.hasDiscrepancy) {
        toast.warning(
          'Ghi nhận chênh lệch COD',
          result.message || `Ca của ${driverName} vẫn giữ trạng thái chờ xử lý chênh lệch.`,
        );
      } else {
        toast.success('Đối soát COD thành công', result.message || `Đã duyệt đối soát cho ${driverName}`);
      }
      await loadShifts();
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể duyệt đối soát. Vui lòng thử lại.';
      toast.error('Đối soát thất bại', msg);
      return false;
    }
  };

  const handleBulkReconcile = async (shiftIds: string[]) => {
    try {
      const result = await bulkReconcileShifts(shiftIds);
      toast.success(
        'Duyệt hàng loạt thành công',
        result.message || `Đã duyệt ${result.reconciledCount} ca`,
      );
      await loadShifts();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể duyệt hàng loạt. Vui lòng thử lại.';
      toast.error('Duyệt hàng loạt thất bại', msg);
    }
  };

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const { startDate, endDate } = getExportDateBounds(
        dateRange,
        appliedCustomRange.start,
        appliedCustomRange.end,
      );
      await downloadReportExcel(startDate, endDate);
      toast.success('Xuất báo cáo thành công', 'File Excel đối soát ca COD đã được tải xuống');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể xuất file. Vui lòng thử lại.';
      toast.error('Xuất báo cáo thất bại', msg);
    } finally {
      setExporting(false);
    }
  };

  const isAdmin = currentUser?.role === 'ADMIN';

  return (
    <div className="max-w-7xl mx-auto">
      <FinanceSubNav
        mode="ADMIN"
        title="Đối soát ca tài xế"
        subtitle="Kiểm tra tiền mặt COD tài xế nộp về Hub, xem chi tiết ca và duyệt đối soát đơn lẻ hoặc hàng loạt."
        breadcrumbs={
          isAdmin
            ? [
                { label: 'Bảng điều khiển', href: '/dashboard' },
                { label: 'Tài chính COD', href: '/dashboard/finance' },
                { label: 'Đối soát ca tài xế' },
              ]
            : [
                { label: 'Bảng điều khiển', href: '/dashboard' },
                { label: 'Đối soát ca tài xế' },
              ]
        }
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center bg-white border border-slate-200 rounded-md p-0.5">
              {['7d', '30d', '90d', 'custom'].map((r) => (
                <button
                  key={r}
                  onClick={() => setDateRange(r)}
                  className={cn(
                    'px-3 h-7 rounded text-xs font-medium tabular-nums transition-colors inline-flex items-center gap-1',
                    dateRange === r
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50',
                  )}
                  id={`shift-range-${r}`}
                >
                  {r === 'custom' && <Calendar size={12} />}
                  {r === '7d'
                    ? '7 ngày'
                    : r === '30d'
                      ? '30 ngày'
                      : r === '90d'
                        ? 'Theo Quý'
                        : 'Tùy chọn'}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void handleExportExcel()}
              disabled={exporting || loading}
              className="btn-secondary text-xs h-8 px-3 disabled:opacity-50"
              id="btn-export-shifts-excel"
            >
              {exporting ? (
                <Loader2 size={14} className="animate-spin-slow" />
              ) : (
                <FileSpreadsheet size={14} />
              )}
              Xuất Excel đối soát
            </button>
            <button
              type="button"
              onClick={() => void loadShifts()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới
            </button>
          </div>
        }
      />

      {dateRange === 'custom' && (
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 mb-4 flex items-center justify-between flex-wrap gap-3 shadow-2xs">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <Calendar size={14} className="text-slate-500" />
            <span className="font-medium text-slate-800">Khoảng thời gian đối soát:</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
              <span>Từ</span>
              <input
                type="date"
                value={draftStartDate}
                max={draftEndDate || undefined}
                onChange={(e) => setDraftStartDate(e.target.value)}
                className="h-8 px-2.5 rounded-md border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-400"
                id="shifts-custom-start"
              />
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
              <span>Đến</span>
              <input
                type="date"
                value={draftEndDate}
                min={draftStartDate || undefined}
                onChange={(e) => setDraftEndDate(e.target.value)}
                className="h-8 px-2.5 rounded-md border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-400"
                id="shifts-custom-end"
              />
            </label>
            <button
              type="button"
              onClick={handleApplyCustomRange}
              disabled={loading}
              className="btn-primary text-xs h-8 px-3.5 disabled:opacity-50"
              id="btn-apply-shifts-custom-range"
            >
              Áp dụng
            </button>
          </div>
        </div>
      )}

      <ReconciliationTable
        shifts={shifts}
        loading={loading}
        onReconcile={(shiftId, submittedAmount, driverName, notes) =>
          handleReconcile(shiftId, submittedAmount, driverName, notes)
        }
        onViewDetail={(shiftId) => setSelectedShiftId(shiftId)}
        onBulkReconcile={handleBulkReconcile}
      />

      {selectedShiftId && (
        <ShiftDetailModal
          shiftId={selectedShiftId}
          onClose={() => setSelectedShiftId(null)}
          onReconcile={(shiftId, submittedAmount, driverName, notes) =>
            handleReconcile(shiftId, submittedAmount, driverName, notes)
          }
        />
      )}
    </div>
  );
}

export default withRoleGuard(ShiftReconciliationPage, ['ADMIN', 'DISPATCHER'], '/dashboard');
