'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {
  Package, CheckCircle, DollarSign, AlertTriangle,
  FileSpreadsheet, Loader2, Inbox,
  TrendingUp, Truck, Trophy, Medal, Award, Users,
  ArrowRight, Calendar,
} from 'lucide-react';
import { StatCard } from '@/components/common/StatCard';

const AiAnalystWidget = dynamic(
  () => import('@/components/ai-analyst/AiAnalystWidget').then((m) => m.AiAnalystWidget),
  { ssr: false },
);
const WeeklyBarChart = dynamic(
  () => import('@/components/reports/ReportsCharts').then((m) => m.WeeklyBarChart),
  { ssr: false },
);
const RevenueBarChart = dynamic(
  () => import('@/components/reports/ReportsCharts').then((m) => m.RevenueBarChart),
  { ssr: false },
);
const TopDriversBarChart = dynamic(
  () => import('@/components/reports/ReportsCharts').then((m) => m.TopDriversBarChart),
  { ssr: false },
);
const TopCustomersBarChart = dynamic(
  () => import('@/components/reports/ReportsCharts').then((m) => m.TopCustomersBarChart),
  { ssr: false },
);
import {
  fetchReportKpis,
  exportOrdersExcel,
  fetchAnalytics,
  downloadAnalyticsExcel,
} from '@/lib/api';
import { formatCurrency, cn } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';
import type { ReportKpis, AnalyticsData } from '@/types/domain';
import { withRoleGuard } from '@/components/auth/withRoleGuard';

// ─── Date range → API period mapping ─────────────────────────────────────────

function formatLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCalendarBounds(range: string): { startDate: string; endDate: string; periodSlug: string } {
  const now = new Date();
  if (range === '7d') {
    const day = now.getDay();
    const diffToMon = day === 0 ? -6 : 1 - day;
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    return {
      startDate: formatLocalIsoDate(start),
      endDate: formatLocalIsoDate(end),
      periodSlug: 'tuan-nay',
    };
  }
  if (range === '30d') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return {
      startDate: formatLocalIsoDate(start),
      endDate: formatLocalIsoDate(end),
      periodSlug: `thang-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`,
    };
  }
  const start = new Date(now.getFullYear(), 0, 1);
  const end = new Date(now.getFullYear(), 11, 31);
  return {
    startDate: formatLocalIsoDate(start),
    endDate: formatLocalIsoDate(end),
    periodSlug: `theo-quy-${now.getFullYear()}`,
  };
}

function formatDisplayDate(ymd: string): string {
  const parts = ymd.split('-');
  if (parts.length !== 3) return ymd;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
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

function mapDays(range: string): number {
  if (range === '7d') return 7;
  if (range === '30d') return 30;
  return 90;
}

// ─── Rank Badge ──────────────────────────────────────────────────────────────

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) {
    return (
      <span className="inline-flex items-center justify-center w-6 h-6 rounded bg-amber-50 border border-amber-200 text-amber-600">
        <Trophy size={13} />
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span className="inline-flex items-center justify-center w-6 h-6 rounded bg-slate-100 border border-slate-200 text-slate-600">
        <Medal size={13} />
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span className="inline-flex items-center justify-center w-6 h-6 rounded bg-orange-50 border border-orange-200 text-orange-600">
        <Award size={13} />
      </span>
    );
  }
  return (
    <span className="inline-flex items-center justify-center w-6 h-6 rounded bg-slate-50 border border-slate-200/70 text-slate-500 text-xs font-medium tabular-nums">
      {rank}
    </span>
  );
}

// ─── Tab definitions ─────────────────────────────────────────────────────────

type TabKey = 'overview' | 'revenue' | 'top_drivers' | 'top_customers';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'overview', label: 'Tổng quan & Đơn hàng' },
  { key: 'revenue', label: 'Báo cáo Doanh thu' },
  { key: 'top_drivers', label: 'Top Tài xế Doanh thu' },
  { key: 'top_customers', label: 'Top Khách hàng' },
];

// ─── Main Reports Page ───────────────────────────────────────────────────────

function ReportsPage() {
  const defaultBounds = getDefaultCustomBounds();
  const [dateRange, setDateRange] = useState('7d');
  const [draftStartDate, setDraftStartDate] = useState(defaultBounds.start);
  const [draftEndDate, setDraftEndDate] = useState(defaultBounds.end);
  const [appliedCustomRange, setAppliedCustomRange] = useState<{ start: string; end: string }>(defaultBounds);
  const [kpis, setKpis] = useState<ReportKpis | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const toast = useToast();

  const customRangeLabel = `${formatDisplayDate(appliedCustomRange.start)} – ${formatDisplayDate(appliedCustomRange.end)}`;

  const handleApplyCustomRange = () => {
    if (!draftStartDate || !draftEndDate) {
      toast.warning('Thiếu khoảng thời gian', 'Vui lòng chọn đầy đủ ngày bắt đầu và ngày kết thúc.');
      return;
    }
    if (draftStartDate > draftEndDate) {
      toast.warning('Khoảng thời gian không hợp lệ', 'Ngày bắt đầu không được lớn hơn ngày kết thúc.');
      return;
    }
    setLoading(true);
    setAppliedCustomRange({ start: draftStartDate, end: draftEndDate });
  };

  // Fetch analytics data
  const loadAnalytics = useCallback(
    async (range: string, customStart?: string, customEnd?: string) => {
      setAnalyticsLoading(true);
      try {
        const data =
          range === 'custom' && customStart && customEnd
            ? await fetchAnalytics(30, customStart, customEnd)
            : await fetchAnalytics(mapDays(range));
        setAnalytics(data);
      } catch (err) {
        console.error('Failed to fetch analytics:', err);
      } finally {
        setAnalyticsLoading(false);
      }
    },
    [],
  );

  // Fetch KPIs from API when dateRange or custom range changes
  useEffect(() => {
    let ignore = false;
    async function loadData() {
      try {
        const { period, startDate, endDate } = mapDateRange(
          dateRange,
          appliedCustomRange.start,
          appliedCustomRange.end,
        );
        const data = await fetchReportKpis(period, startDate, endDate);
        if (!ignore) {
          setKpis(data);
        }
      } catch (err) {
        if (!ignore) {
          console.error('Failed to fetch KPIs:', err);
          toast.error('Tải dữ liệu thất bại', 'Không thể kết nối đến server. Vui lòng thử lại.');
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadData();
    loadAnalytics(
      dateRange,
      dateRange === 'custom' ? appliedCustomRange.start : undefined,
      dateRange === 'custom' ? appliedCustomRange.end : undefined,
    );
    return () => {
      ignore = true;
    };
  }, [dateRange, appliedCustomRange, toast, loadAnalytics]);

  // Handle Excel export directly matching the currently displayed tab & timeframe
  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const customStart = dateRange === 'custom' ? appliedCustomRange.start : undefined;
      const customEnd = dateRange === 'custom' ? appliedCustomRange.end : undefined;

      if (activeTab === 'overview') {
        const bounds =
          customStart && customEnd
            ? {
                startDate: customStart,
                endDate: customEnd,
                periodSlug: `${customStart}_den_${customEnd}`,
              }
            : getCalendarBounds(dateRange);
        const blob = await exportOrdersExcel({
          startDate: bounds.startDate,
          endDate: bounds.endDate,
        });
        const objectUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objectUrl;
        a.download = `Bao-cao-don-hang-${bounds.periodSlug}-SmartExpress-${formatLocalIsoDate(new Date())}.xlsx`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(objectUrl);
      } else if (activeTab === 'revenue') {
        await downloadAnalyticsExcel(mapDays(dateRange), 'revenue', customStart, customEnd);
      } else if (activeTab === 'top_drivers') {
        await downloadAnalyticsExcel(mapDays(dateRange), 'top_drivers', customStart, customEnd);
      } else {
        await downloadAnalyticsExcel(mapDays(dateRange), 'top_customers', customStart, customEnd);
      }
      toast.success('Xuất báo cáo thành công', 'File Excel đã được tải xuống theo dữ liệu đang hiển thị');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể xuất file. Vui lòng thử lại.';
      toast.error('Xuất báo cáo thất bại', msg);
    } finally {
      setExporting(false);
    }
  };

  // ─── Revenue Tab Content ─────────────────────────────────────────────────

  const renderRevenueTab = () => {
    if (analyticsLoading) {
      return (
        <div className="flex flex-col items-center justify-center py-20 text-gray-400">
          <Loader2 size={32} className="animate-spin-slow mb-3" />
          <p className="text-sm">Đang tải dữ liệu doanh thu...</p>
        </div>
      );
    }

    if (!analytics) {
      return (
        <div className="flex flex-col items-center justify-center py-20 text-gray-400">
          <Inbox size={40} className="mb-3 text-gray-300" />
          <p className="text-sm font-500">Chưa có dữ liệu phân tích</p>
        </div>
      );
    }

    const { summary, chartData } = analytics.revenueReport;

    return (
      <div className="space-y-6">
        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="card p-5">
            <div className="flex items-center gap-3 mb-2.5">
              <div className="w-8 h-8 rounded-md bg-slate-100 border border-slate-200/70 flex items-center justify-center">
                <DollarSign size={16} className="text-slate-700" />
              </div>
              <div>
                <p className="text-xs text-slate-500 font-medium">Tổng cước vận chuyển</p>
                <p className="text-xl font-semibold text-slate-900 tabular-nums">{formatCurrency(summary.totalGrossRevenue)}</p>
              </div>
            </div>
            <p className="text-xs text-slate-500 tabular-nums">{summary.deliveredCount} đơn giao thành công</p>
          </div>
          <div className="card p-5">
            <div className="flex items-center gap-3 mb-2.5">
              <div className="w-8 h-8 rounded-md bg-emerald-50 border border-emerald-200/70 flex items-center justify-center">
                <TrendingUp size={16} className="text-emerald-600" />
              </div>
              <div>
                <p className="text-xs text-slate-500 font-medium">Doanh thu nền tảng (15%)</p>
                <p className="text-xl font-semibold text-slate-900 tabular-nums">{formatCurrency(summary.totalPlatformRevenue)}</p>
              </div>
            </div>
            <p className="text-xs text-emerald-600 font-medium">Chiết khấu nền tảng</p>
          </div>
          <div className="card p-5">
            <div className="flex items-center gap-3 mb-2.5">
              <div className="w-8 h-8 rounded-md bg-indigo-50 border border-indigo-200/70 flex items-center justify-center">
                <Truck size={16} className="text-indigo-600" />
              </div>
              <div>
                <p className="text-xs text-slate-500 font-medium">Chi trả tài xế (85%)</p>
                <p className="text-xl font-semibold text-slate-900 tabular-nums">{formatCurrency(summary.totalDriverPayout)}</p>
              </div>
            </div>
            <p className="text-xs text-indigo-600 font-medium">Thu nhập tài xế</p>
          </div>
        </div>

        {/* Revenue Bar Chart */}
        <div className="card p-5">
          <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {dateRange === 'custom'
                  ? `Biểu đồ doanh thu (${customRangeLabel})`
                  : dateRange === '30d'
                    ? 'Biểu đồ doanh thu tháng hiện tại (theo ngày)'
                    : dateRange === '90d'
                      ? 'Biểu đồ doanh thu theo Quý (Quý 1 – Quý 4)'
                      : 'Biểu đồ doanh thu tuần này (T2 – CN)'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">Phân bổ doanh thu: cước vận chuyển, nền tảng, tài xế</p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-900 inline-block" />
                <span className="text-slate-600">Tổng cước</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                <span className="text-slate-600">Nền tảng</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-indigo-600 inline-block" />
                <span className="text-slate-600">Tài xế</span>
              </span>
            </div>
          </div>
          <RevenueBarChart chartData={chartData} />
        </div>
      </div>
    );
  };

  // ─── Top Drivers Tab Content ─────────────────────────────────────────────

  const renderTopDriversTab = () => {
    if (analyticsLoading) {
      return (
        <div className="flex flex-col items-center justify-center py-20 text-slate-400">
          <Loader2 size={28} className="animate-spin-slow mb-3" />
          <p className="text-xs">Đang tải dữ liệu tài xế...</p>
        </div>
      );
    }

    if (!analytics || analytics.topDriversByRevenue.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center py-20 text-slate-400">
          <Users size={36} className="mb-2.5 text-slate-300" />
          <p className="text-xs font-medium">Chưa có dữ liệu tài xế</p>
        </div>
      );
    }

    const drivers = analytics.topDriversByRevenue;
    const top5 = drivers.slice(0, 5);

    return (
      <div className="space-y-6">
        {/* Horizontal Bar Chart — Top 5 by Revenue */}
        <div className="card p-5">
          <div className="mb-5">
            <h3 className="text-sm font-semibold text-slate-900">Top 5 Tài xế theo Doanh thu</h3>
            <p className="text-xs text-slate-500 mt-0.5">Tổng cước vận chuyển cao nhất</p>
          </div>
          <TopDriversBarChart top5={top5} />
        </div>

        {/* Drivers Table */}
        <div className="card overflow-hidden">
          <div className="px-5 py-4">
            <h3 className="text-sm font-semibold text-slate-900">Bảng xếp hạng Tài xế</h3>
            <p className="text-xs text-slate-500 mt-0.5">Chi tiết doanh thu và thu nhập từng tài xế</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-y border-slate-200">
                  <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-center">Hạng</th>
                  <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-left">Tên tài xế</th>
                  <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-left">Biển số xe</th>
                  <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-right">Số đơn giao</th>
                  <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-right">Tổng doanh thu</th>
                  <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-right">Chiết khấu NTT (15%)</th>
                  <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-right">Thu nhập thực (85%)</th>
                </tr>
              </thead>
              <tbody>
                {drivers.map((driver, i) => (
                  <tr key={driver.driverId} className="py-2.5 text-sm text-slate-700 border-b border-slate-100 hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-2.5 text-center">
                      <RankBadge rank={i + 1} />
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 font-semibold text-xs">
                          {driver.fullName.charAt(0)}
                        </div>
                        <span className="text-sm font-medium text-slate-900">{driver.fullName}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-xs font-mono text-slate-600">{driver.licensePlate}</td>
                    <td className="px-4 py-2.5 text-sm font-medium text-slate-900 text-right tabular-nums">{driver.deliveredOrders}</td>
                    <td className="px-4 py-2.5 text-sm font-medium text-slate-900 text-right tabular-nums">{formatCurrency(driver.totalGrossRevenue)}</td>
                    <td className="px-4 py-2.5 text-sm font-medium text-emerald-700 text-right tabular-nums">{formatCurrency(driver.platformRevenue)}</td>
                    <td className="px-4 py-2.5 text-sm font-medium text-indigo-700 text-right tabular-nums">{formatCurrency(driver.driverNetIncome)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  // ─── Top Customers Tab Content ───────────────────────────────────────────

  const renderTopCustomersTab = () => {
    if (analyticsLoading) {
      return (
        <div className="flex flex-col items-center justify-center py-20 text-slate-400">
          <Loader2 size={28} className="animate-spin-slow mb-3" />
          <p className="text-xs">Đang tải dữ liệu khách hàng...</p>
        </div>
      );
    }

    if (!analytics || analytics.topCustomersByOrders.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center py-20 text-slate-400">
          <Users size={36} className="mb-2.5 text-slate-300" />
          <p className="text-xs font-medium">Chưa có dữ liệu khách hàng</p>
        </div>
      );
    }

    const customers = analytics.topCustomersByOrders;
    const top5 = customers.slice(0, 5);

    return (
      <div className="space-y-6">
        {/* Vertical Bar Chart — Top 5 by Order Count */}
        <div className="card p-5">
          <div className="mb-5">
            <h3 className="text-sm font-semibold text-slate-900">Top 5 Khách hàng theo Số đơn</h3>
            <p className="text-xs text-slate-500 mt-0.5">Khách hàng có tổng đơn hàng cao nhất</p>
          </div>
          <TopCustomersBarChart top5={top5} />
        </div>

        {/* Customers Table */}
        <div className="card overflow-hidden">
          <div className="px-5 py-4">
            <h3 className="text-sm font-semibold text-slate-900">Bảng xếp hạng Khách hàng</h3>
            <p className="text-xs text-slate-500 mt-0.5">Chi tiết đơn hàng và giá trị từng khách hàng</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-y border-slate-200">
                  <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-center">Hạng</th>
                  <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-left">Tên khách hàng</th>
                  <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-left">SĐT</th>
                  <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-right">Tổng đơn</th>
                  <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-right">Đơn giao OK</th>
                  <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-right">Tổng COD</th>
                  <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-right">Tổng phí ship</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((customer, i) => (
                  <tr key={`${customer.customerPhone}-${i}`} className="py-2.5 text-sm text-slate-700 border-b border-slate-100 hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-2.5 text-center">
                      <RankBadge rank={i + 1} />
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 font-semibold text-xs">
                          {customer.customerName.charAt(0)}
                        </div>
                        <span className="text-sm font-medium text-slate-900">{customer.customerName}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-xs font-mono text-slate-600 tabular-nums">{customer.customerPhone}</td>
                    <td className="px-4 py-2.5 text-sm font-medium text-slate-900 text-right tabular-nums">{customer.totalOrders}</td>
                    <td className="px-4 py-2.5 text-sm font-medium text-emerald-700 text-right tabular-nums">{customer.deliveredOrders}</td>
                    <td className="px-4 py-2.5 text-sm font-medium text-slate-900 text-right tabular-nums">{formatCurrency(customer.totalCodValue)}</td>
                    <td className="px-4 py-2.5 text-sm font-medium text-slate-900 text-right tabular-nums">{formatCurrency(customer.totalShippingFee)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 tracking-tight">Báo cáo &amp; Thống kê</h2>
          <p className="text-xs text-slate-500 mt-0.5">Tổng quan hoạt động giao vận, doanh thu và hiệu suất</p>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Date Range Filters */}
          <div className="inline-flex items-center bg-white border border-slate-200 rounded-md p-0.5">
            {['7d', '30d', '90d', 'custom'].map((r) => (
              <button
                key={r}
                onClick={() => {
                  if (r !== dateRange) {
                    setLoading(true);
                    setDateRange(r);
                  }
                }}
                className={cn(
                  'px-3 h-7 rounded text-xs font-medium tabular-nums transition-colors inline-flex items-center gap-1',
                  dateRange === r
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                )}
                id={`range-${r}`}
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

          {/* Export Excel Button — exports exactly what is currently displayed */}
          <button
            type="button"
            onClick={() => void handleExportExcel()}
            disabled={exporting || loading}
            className="btn-secondary text-xs h-8 px-3 ml-1 disabled:opacity-50"
            id="btn-export-excel"
          >
            {exporting ? (
              <Loader2 size={14} className="animate-spin-slow" />
            ) : (
              <FileSpreadsheet size={14} />
            )}
            Xuất báo cáo Excel
          </button>

          <Link
            href="/dashboard/finance/shifts"
            className="inline-flex items-center gap-1.5 text-xs font-medium h-8 px-3 rounded-md bg-slate-900 hover:bg-slate-800 text-white transition-colors"
            id="link-goto-shift-reconciliation"
          >
            Đối soát ca COD
            <ArrowRight size={13} />
          </Link>
        </div>
      </div>

      {/* Custom Date Range Picker Bar */}
      {dateRange === 'custom' && (
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex items-center justify-between flex-wrap gap-3 shadow-2xs">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <Calendar size={14} className="text-slate-500" />
            <span className="font-medium text-slate-800">Khoảng thời gian thống kê:</span>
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
                id="reports-custom-start"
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
                id="reports-custom-end"
              />
            </label>
            <button
              type="button"
              onClick={handleApplyCustomRange}
              disabled={loading}
              className="btn-primary text-xs h-8 px-3.5 disabled:opacity-50"
              id="btn-apply-reports-custom-range"
            >
              Áp dụng
            </button>
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 stagger">
        <StatCard
          title="Tổng đơn hàng"
          value={kpis?.totalOrders ?? 0}
          trend={5}
          icon={<Package size={16} className="text-slate-700" />}
          iconBg="bg-slate-100"
          loading={loading}
        />
        <StatCard
          title="Tỷ lệ thành công"
          value={`${kpis?.successRate ?? 0}%`}
          trend={2}
          icon={<CheckCircle size={16} className="text-emerald-600" />}
          iconBg="bg-emerald-50"
          loading={loading}
        />
        <StatCard
          title="Tổng COD thu"
          value={formatCurrency(kpis?.totalCodCollected ?? 0)}
          trend={8}
          icon={<DollarSign size={16} className="text-amber-600" />}
          iconBg="bg-amber-50"
          loading={loading}
        />
        <StatCard
          title="Đơn giao thất bại"
          value={kpis?.failedOrders ?? 0}
          trend={-3}
          trendLabel="so với tuần trước"
          icon={<AlertTriangle size={16} className="text-[#D92D20]" />}
          iconBg="bg-red-50"
          loading={loading}
        />
      </div>

      {/* Tab Bar */}
      <div className="bg-slate-100/80 rounded-lg p-1 border border-slate-200/80 inline-flex flex-wrap gap-1">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={cn(
              'px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors',
              activeTab === tab.key
                ? 'bg-white text-slate-900 shadow-2xs border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <>
          {/* Order Trend Bar Chart */}
          <WeeklyBarChart
            data={kpis?.weeklyOrderTrends ?? []}
            dateRange={dateRange}
            customRangeLabel={customRangeLabel}
          />
        </>
      )}

      {activeTab === 'revenue' && renderRevenueTab()}
      {activeTab === 'top_drivers' && renderTopDriversTab()}
      {activeTab === 'top_customers' && renderTopCustomersTab()}

      {/* SmartExpress AI Analyst Widget with Glowing Neon Robot Button */}
      <AiAnalystWidget period={dateRange === 'custom' ? '30d' : dateRange} />
    </div>
  );
}

export default withRoleGuard(ReportsPage, ['ADMIN', 'DISPATCHER']);
