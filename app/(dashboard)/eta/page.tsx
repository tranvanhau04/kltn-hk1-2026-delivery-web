'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useToast } from '@/context/ToastContext';
import {
  fetchEtaMetrics,
  triggerEtaTraining,
  type EtaErrorMetrics,
  type EtaMetricsResponse,
  type EtaModelType,
  type EtaTrainResponse,
} from '@/lib/etaApi';
import { ApiError } from '@/lib/api';
import { formatDateTimeVi } from '@/lib/validators';

const MODEL_META: Record<
  EtaModelType,
  { label: string; badgeClass: string; description: string }
> = {
  BASELINE_FALLBACK: {
    label: 'Baseline Fallback (An toàn)',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    description:
      'Ước lượng tất định theo OSRM/Haversine + thời gian phục vụ cố định 8 phút/điểm.',
  },
  RIDGE_REGRESSION: {
    label: 'Ridge Regression (Pure TS)',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    description:
      'Hồi quy tuyến tính chuẩn hóa L2 huấn luyện từ dữ liệu lịch sử giao hàng.',
  },
  WEIGHTED_REGRESSION: {
    label: 'Weighted Ridge (Pure TS)',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    description:
      'Hồi quy Ridge có trọng số suy giảm theo thời gian (ưu tiên dữ liệu gần nhất).',
  },
};

function formatNum(v: number | null | undefined, suffix = ''): string {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '—';
  return `${Number(v).toFixed(2)}${suffix}`;
}

function MetricBarRow({
  label,
  metrics,
  maxRmse,
  highlight,
}: {
  label: string;
  metrics: EtaErrorMetrics | null;
  maxRmse: number;
  highlight?: boolean;
}) {
  if (!metrics) return null;
  const pct = maxRmse > 0 ? Math.min(100, Math.round((metrics.rmseMin / maxRmse) * 100)) : 0;
  return (
    <div
      className={`p-3.5 rounded-xl border ${
        highlight
          ? 'bg-emerald-50/70 border-emerald-200'
          : 'bg-slate-50 border-slate-200'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <span className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          {label}
          {highlight && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white">
              TỐT NHẤT (RMSE THẤP NHẤT)
            </span>
          )}
        </span>
        <div className="flex items-center gap-4 text-xs text-slate-700">
          <span>
            MAE: <strong className="font-mono">{formatNum(metrics.maeMin)}</strong> phút
          </span>
          <span>
            RMSE: <strong className="font-mono">{formatNum(metrics.rmseMin)}</strong> phút
          </span>
          <span>
            MAPE: <strong className="font-mono">{formatNum(metrics.mapePct, '%')}</strong>
          </span>
        </div>
      </div>
      <div className="w-full h-2.5 bg-white rounded-full overflow-hidden border border-slate-200">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            highlight ? 'bg-emerald-500' : 'bg-indigo-500'
          }`}
          style={{ width: `${Math.max(4, pct)}%` }}
        />
      </div>
    </div>
  );
}

export default function EtaDashboardPage() {
  const { currentUser } = useApp();
  const toast = useToast();
  const isAdmin = currentUser?.role === 'ADMIN';

  const [data, setData] = useState<EtaMetricsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [training, setTraining] = useState(false);
  const [lastTrain, setLastTrain] = useState<EtaTrainResponse | null>(null);

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchEtaMetrics();
      setData(res);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Không thể tải dữ liệu đánh giá ETA.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMetrics();
  }, [loadMetrics]);

  const handleTrain = async () => {
    if (!isAdmin || training) return;
    setTraining(true);
    try {
      const result = await triggerEtaTraining();
      setLastTrain(result);
      if (result.activated) {
        toast.success(
          'Đã huấn luyện & kích hoạt mô hình ETA mới!',
          result.reason,
        );
      } else {
        toast.info('Đã huấn luyện xong — giữ nguyên Baseline an toàn', result.reason);
      }
      await loadMetrics();
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'Huấn luyện mô hình ETA thất bại.';
      toast.error('Lỗi huấn luyện ETA', msg);
    } finally {
      setTraining(false);
    }
  };

  const activeMeta = data
    ? MODEL_META[data.activeModel.modelType] ?? MODEL_META.BASELINE_FALLBACK
    : MODEL_META.BASELINE_FALLBACK;

  const progressPct = data
    ? Math.min(
        100,
        Math.round(
          (data.availableCompletedStops / Math.max(1, data.minRequiredSamples)) * 100,
        ),
      )
    : 0;

  const maxTrainRmse = lastTrain
    ? Math.max(
        lastTrain.baselineMetrics?.rmseMin ?? 0,
        lastTrain.ridgeMetrics?.rmseMin ?? 0,
        lastTrain.weightedMetrics?.rmseMin ?? 0,
        1,
      )
    : 1;

  const latestSnap = data?.recentSnapshots?.[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-xs text-slate-500 mb-1 flex items-center gap-1.5">
            <span>Điều hành</span>
            <span>/</span>
            <span className="text-slate-700 font-medium">Dự báo ETA</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2.5">
            <Clock className="text-indigo-600" size={24} />
            Dự báo Thời gian Giao hàng (ETA — Pure TypeScript)
          </h1>
          <p className="text-sm text-slate-500 mt-1 max-w-3xl">
            Tự động dự đoán ETA khi chốt tuyến VRP, đồng bộ sang tra cứu công khai{' '}
            <Link
              href="/track"
              className="text-indigo-600 hover:underline inline-flex items-center gap-0.5 font-medium"
            >
              /track <ExternalLink size={12} />
            </Link>{' '}
            và đối chiếu với thời gian giao thực tế để huấn luyện Ridge / Weighted Ridge Regression.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadMetrics()}
            disabled={loading}
            className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            id="btn-refresh-eta"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            Làm mới
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => void handleTrain()}
              disabled={training || loading}
              className="btn-primary px-4 py-2 text-sm inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
              id="btn-train-eta"
            >
              {training ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  Đang huấn luyện...
                </>
              ) : (
                <>
                  <Sparkles size={15} />
                  Huấn luyện lại mô hình ETA
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Error */}
      {errorMsg && (
        <div
          className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2.5"
          role="alert"
        >
          <AlertCircle size={18} className="shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Loading skeleton */}
      {loading && !data ? (
        <div className="card p-12 flex items-center justify-center gap-2 text-slate-500 text-sm">
          <Loader2 size={18} className="animate-spin text-indigo-600" />
          Đang tải chỉ số mô hình ETA...
        </div>
      ) : data ? (
        <>
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="card p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Mô hình đang chạy</span>
                <Cpu size={16} className="text-indigo-600" />
              </div>
              <span
                className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${activeMeta.badgeClass}`}
                id="eta-active-model-badge"
              >
                {activeMeta.label}
              </span>
              <p className="text-[11px] text-slate-500 font-mono truncate">
                {data.activeModel.modelVersion}
              </p>
            </div>

            <div className="card p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Dữ liệu lịch sử hoàn tất</span>
                <Database size={16} className="text-emerald-600" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-slate-900">
                  {data.availableCompletedStops}
                </span>
                <span className="text-xs text-slate-500">
                  / {data.minRequiredSamples} mẫu tối thiểu
                </span>
              </div>
              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    data.dataSufficient ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="card p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Sai số thực tế (Live)</span>
                <Activity size={16} className="text-sky-600" />
              </div>
              <div className="flex items-baseline gap-3">
                <div>
                  <span className="text-2xl font-bold text-slate-900">
                    {formatNum(data.liveEvaluation?.maeMin)}
                  </span>
                  <span className="text-xs text-slate-500 ml-1">phút MAE</span>
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                RMSE: <strong>{formatNum(data.liveEvaluation?.rmseMin)}</strong> phút (
                {data.liveEvaluation?.comparedCount ?? 0} điểm dừng có đủ dự đoán & thực tế)
              </p>
            </div>

            <div className="card p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Lần huấn luyện gần nhất</span>
                <ShieldAlert size={16} className="text-amber-600" />
              </div>
              <div className="text-lg font-bold text-slate-900">
                {latestSnap
                  ? `RMSE ${formatNum(latestSnap.rmseMin)}p`
                  : 'Chưa huấn luyện'}
              </div>
              <p className="text-[11px] text-slate-500 line-clamp-2">
                {latestSnap
                  ? `Baseline: ${formatNum(latestSnap.baselineRmseMin)}p · ${latestSnap.isActive ? 'Đã kích hoạt' : 'Giữ Fallback'}`
                  : activeMeta.description}
              </p>
            </div>
          </div>

          {/* Active Model Explanation Banner */}
          <div
            className={`p-4 rounded-xl border text-sm flex items-start gap-3 ${
              data.activeModel.modelType === 'BASELINE_FALLBACK'
                ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                : 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
            }`}
          >
            {data.activeModel.modelType === 'BASELINE_FALLBACK' ? (
              <ShieldAlert size={18} className="shrink-0 mt-0.5 text-amber-600" />
            ) : (
              <CheckCircle2 size={18} className="shrink-0 mt-0.5 text-emerald-600" />
            )}
            <div className="space-y-1">
              <p className="font-semibold">
                {data.activeModel.modelType === 'BASELINE_FALLBACK'
                  ? 'Cơ chế bảo vệ chất lượng dự báo đang kích hoạt BASELINE_FALLBACK'
                  : `Đang áp dụng mô hình ${activeMeta.label} cho các tuyến VRP mới`}
              </p>
              <p className="text-xs opacity-90">{data.activeModel.notes}</p>
            </div>
          </div>

          {/* Latest Training Run Result Comparison */}
          {lastTrain && (
            <div className="card p-5 space-y-4" id="eta-train-result-card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Kết quả so sánh lần huấn luyện vừa chạy
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">{lastTrain.reason}</p>
                </div>
                <span
                  className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${
                    lastTrain.activated
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {lastTrain.activated ? 'Đã kích hoạt mô hình mới' : 'Giữ nguyên Baseline'}
                </span>
              </div>

              {lastTrain.baselineMetrics ? (
                <div className="space-y-2.5">
                  <MetricBarRow
                    label="Baseline tĩnh (OSRM/Haversine + 8 phút/điểm)"
                    metrics={lastTrain.baselineMetrics}
                    maxRmse={maxTrainRmse}
                    highlight={lastTrain.selectedModelType === 'BASELINE_FALLBACK'}
                  />
                  <MetricBarRow
                    label="Ridge Regression (L2, λ = 1.0)"
                    metrics={lastTrain.ridgeMetrics}
                    maxRmse={maxTrainRmse}
                    highlight={lastTrain.selectedModelType === 'RIDGE_REGRESSION'}
                  />
                  <MetricBarRow
                    label="Weighted Ridge Regression (decay = 0.05/ngày)"
                    metrics={lastTrain.weightedMetrics}
                    maxRmse={maxTrainRmse}
                    highlight={lastTrain.selectedModelType === 'WEIGHTED_REGRESSION'}
                  />
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Số mẫu hiện có ({lastTrain.sampleCount}/{lastTrain.minRequired}) chưa đủ ngưỡng
                  tối thiểu để chia tập Train/Test 80/20.
                </p>
              )}
            </div>
          )}

          {/* Snapshots History Table */}
          <div className="card overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Lịch sử ảnh chụp mô hình (eta_model_snapshots)
                </h2>
                <p className="text-xs text-slate-500">
                  Mỗi lần huấn luyện trên tập Train/Test 80/20 theo thứ tự thời gian đều được lưu
                  để kiểm toán và so sánh với Baseline.
                </p>
              </div>
              <span className="text-xs text-slate-500 font-medium">
                {data.recentSnapshots.length} bản ghi
              </span>
            </div>

            {data.recentSnapshots.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Chưa có bản ghi huấn luyện nào.{' '}
                {isAdmin && 'Bấm "Huấn luyện lại mô hình ETA" để chạy lần đầu.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3 text-left">Phiên bản / Loại</th>
                      <th className="px-4 py-3 text-center">Trạng thái</th>
                      <th className="px-4 py-3 text-right">Mẫu</th>
                      <th className="px-4 py-3 text-right">MAE / RMSE / MAPE</th>
                      <th className="px-4 py-3 text-right">Baseline RMSE</th>
                      <th className="px-4 py-3 text-left">Ghi chú</th>
                      <th className="px-4 py-3 text-right">Thời gian</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.recentSnapshots.map((s) => {
                      const meta = MODEL_META[s.modelType] ?? MODEL_META.BASELINE_FALLBACK;
                      return (
                        <tr key={s.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <p className="font-mono text-xs text-slate-900 font-semibold">
                              {s.modelVersion}
                            </p>
                            <span
                              className={`inline-flex mt-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${meta.badgeClass}`}
                            >
                              {s.modelType}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-center">
                            {s.isActive ? (
                              <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Đang dùng
                              </span>
                            ) : (
                              <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600">
                                Không kích hoạt
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs text-slate-700">
                            {s.sampleCount}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs text-slate-800 whitespace-nowrap">
                            {formatNum(s.maeMin)} / <strong>{formatNum(s.rmseMin)}</strong> /{' '}
                            {formatNum(s.mapePct, '%')}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs text-slate-600">
                            {formatNum(s.baselineRmseMin)}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 max-w-xs">
                            {s.notes || '—'}
                          </td>
                          <td className="px-4 py-3 text-right text-xs text-slate-500 whitespace-nowrap">
                            {formatDateTimeVi(s.createdAt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Predicted vs Actual Comparison Table */}
          <div className="card overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Đối chiếu ETA dự đoán vs thời gian giao thực tế (arrived_at)
                </h2>
                <p className="text-xs text-slate-500">
                  Dữ liệu từ các điểm dừng đã giao thành công có lưu cả giờ dự đoán và giờ đến
                  thực tế. Độ lệch dương (+) là trễ hơn dự kiến, âm (−) là giao sớm hơn.
                </p>
              </div>
              <span className="text-xs text-slate-500 font-medium">
                {data.recentComparisons?.length ?? 0} điểm dừng
              </span>
            </div>

            {!data.recentComparisons || data.recentComparisons.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Chưa có điểm dừng hoàn tất nào có đủ cả ETA dự đoán và thời gian đến thực tế.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3 text-left">Mã đơn</th>
                      <th className="px-4 py-3 text-center">Thứ tự dừng</th>
                      <th className="px-4 py-3 text-left">Phiên bản mô hình</th>
                      <th className="px-4 py-3 text-right">ETA dự đoán</th>
                      <th className="px-4 py-3 text-right">Thực tế (arrived_at)</th>
                      <th className="px-4 py-3 text-right">Độ lệch</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.recentComparisons.map((row) => {
                      const absErr = Math.abs(row.errorMin ?? 0);
                      const errClass =
                        absErr <= 15
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : absErr <= 30
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200';
                      const signed =
                        row.errorMin !== null
                          ? `${row.errorMin > 0 ? '+' : ''}${row.errorMin.toFixed(1)} phút`
                          : '—';
                      return (
                        <tr key={row.stopId} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                            <Link
                              href={`/track?code=${encodeURIComponent(row.orderCode)}`}
                              className="text-indigo-600 hover:underline inline-flex items-center gap-1"
                            >
                              {row.orderCode}
                              <ExternalLink size={11} />
                            </Link>
                          </td>
                          <td className="px-4 py-3 text-center text-xs text-slate-700">
                            #{row.sequenceNo}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-600">
                            {row.etaModelVersion}
                          </td>
                          <td className="px-4 py-3 text-right text-xs text-slate-700 whitespace-nowrap">
                            {row.predictedEtaAt ? formatDateTimeVi(row.predictedEtaAt) : '—'}
                          </td>
                          <td className="px-4 py-3 text-right text-xs text-slate-700 whitespace-nowrap">
                            {row.arrivedAt ? formatDateTimeVi(row.arrivedAt) : '—'}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-xs font-mono font-semibold border ${errClass}`}
                            >
                              {signed}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
