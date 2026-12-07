'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  Route,
  Sparkles,
  Truck,
  X,
} from 'lucide-react';
import type { AutoAssignPreviewResponse } from '@/lib/operationsApi';
import { formatCurrency } from '@/lib/utils';

interface AutoAssignPreviewModalProps {
  isOpen: boolean;
  loading: boolean;
  isCommitting: boolean;
  preview: AutoAssignPreviewResponse | null;
  error: string | null;
  scopeLabel: string;
  onClose: () => void;
  onRecalculate: () => void;
  onConfirm: (note: string) => void;
}

export function AutoAssignPreviewModal({
  isOpen,
  loading,
  isCommitting,
  preview,
  error,
  scopeLabel,
  onClose,
  onRecalculate,
  onConfirm,
}: AutoAssignPreviewModalProps) {
  const [note, setNote] = useState('');

  if (!isOpen) return null;

  const canCommit = Boolean(
    !loading && !isCommitting && preview && preview.plans.length > 0,
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Sparkles size={18} className="text-[#D92D20]" />
              Tự động phân công lấy hàng (VRP First-Mile)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Phạm vi: <span className="font-medium text-slate-700">{scopeLabel}</span> · Ưu tiên tài xế cùng Zone, gom đơn cùng Shop và kiểm soát tải trọng thực tế.
            </p>
          </div>
          <button
            type="button"
            disabled={isCommitting}
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer disabled:opacity-40"
            aria-label="Đóng cửa sổ"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2.5"
            >
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="py-16 text-center space-y-3">
              <RefreshCw size={28} className="mx-auto text-[#D92D20] animate-spin" />
              <p className="text-sm font-semibold text-slate-800">
                Đang chạy thuật toán VRP tối ưu tuyến lấy hàng...
              </p>
              <p className="text-xs text-slate-500">
                Đang gom đơn cùng Shop, đối chiếu đa giác Zone, kiểm tra tải trọng trống của từng tài xế và tính lộ trình ngắn nhất.
              </p>
            </div>
          ) : !preview ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Không có dữ liệu phương án phân công.
            </div>
          ) : (
            <>
              {/* KPI Summary Row */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">
                    Đơn sẽ phân công
                  </div>
                  <div className="text-xl font-bold text-emerald-700 mt-1">
                    {preview.summary.assignedOrdersCount}
                    <span className="text-sm font-normal text-slate-500">
                      {' '}/ {preview.summary.totalOrders}
                    </span>
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">
                    Tài xế tham gia
                  </div>
                  <div className="text-xl font-bold text-indigo-700 mt-1">
                    {preview.summary.driversUsedCount}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">
                    Tổng quãng đường dự kiến
                  </div>
                  <div className="text-xl font-bold text-slate-900 mt-1">
                    {preview.summary.totalEstimatedDistanceKm.toFixed(1)}{' '}
                    <span className="text-xs font-normal text-slate-500">km</span>
                  </div>
                </div>
                <div
                  className={`rounded-xl border p-3.5 ${
                    preview.summary.unassignedOrdersCount > 0
                      ? 'border-amber-200 bg-amber-50/80'
                      : 'border-slate-200 bg-slate-50/70'
                  }`}
                >
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">
                    Chưa xếp được
                  </div>
                  <div
                    className={`text-xl font-bold mt-1 ${
                      preview.summary.unassignedOrdersCount > 0
                        ? 'text-amber-700'
                        : 'text-slate-700'
                    }`}
                  >
                    {preview.summary.unassignedOrdersCount}
                  </div>
                </div>
              </div>

              {/* Unassigned Orders Warning Banner */}
              {preview.unassignedOrders.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-amber-900 font-semibold text-sm">
                    <AlertTriangle size={16} className="text-amber-600 shrink-0" />
                    <span>
                      Có {preview.unassignedOrders.length} đơn chưa thể tự động phân công
                    </span>
                  </div>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                    {preview.unassignedOrders.map((item) => (
                      <div
                        key={item.orderId}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs bg-white/90 border border-amber-200/70 rounded-lg px-3 py-2"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-slate-900">
                            {item.code}
                          </span>
                          {item.senderName && (
                            <span className="text-slate-600">· {item.senderName}</span>
                          )}
                          {item.weightKg > 0 && (
                            <span className="text-slate-500">({item.weightKg} kg)</span>
                          )}
                        </div>
                        <span className="text-amber-800 font-medium">{item.reason}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Driver Plans */}
              {preview.plans.length === 0 ? (
                <div className="py-10 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
                  <Truck size={32} className="mx-auto text-slate-300" />
                  <p className="text-sm font-semibold text-slate-700 mt-2">
                    Không tạo được phương án phân công nào
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Kiểm tra lại trạng thái đơn (CONFIRMED + Lấy tận nơi), tọa độ điểm lấy và tải trọng còn trống của tài xế.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {preview.plans.map((plan) => {
                    const currentPct =
                      plan.maxWeightKg > 0
                        ? Math.min(100, (plan.currentPickupWeightKg / plan.maxWeightKg) * 100)
                        : 0;
                    const addedPct =
                      plan.maxWeightKg > 0
                        ? Math.min(
                            100 - currentPct,
                            (plan.addedWeightKg / plan.maxWeightKg) * 100,
                          )
                        : 0;
                    const isNearFull = plan.utilizationPercent >= 85;

                    return (
                      <div
                        key={plan.driverId}
                        className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs"
                      >
                        {/* Driver Header */}
                        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-start gap-3">
                            <div className="w-9 h-9 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                              <Truck size={18} />
                            </div>
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-slate-900 text-sm">
                                  {plan.driverName}
                                </span>
                                <span className="text-xs px-2 py-0.5 rounded bg-slate-200/80 text-slate-700 font-medium">
                                  {plan.licensePlate} · {plan.vehicleType}
                                </span>
                                <span className="text-[11px] px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                                  {plan.depotName}
                                </span>
                                {plan.matchedZoneNames.map((zn) => (
                                  <span
                                    key={zn}
                                    className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800"
                                  >
                                    ★ Cùng Zone: {zn}
                                  </span>
                                ))}
                                {plan.zoneNames
                                  .filter((zn) => !plan.matchedZoneNames.includes(zn))
                                  .map((zn) => (
                                    <span
                                      key={zn}
                                      className="text-[11px] px-2 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200/70"
                                    >
                                      {zn}
                                    </span>
                                  ))}
                              </div>
                              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1">
                                <span className="inline-flex items-center gap-1">
                                  <Package size={12} />
                                  <strong className="text-slate-800">{plan.totalOrdersCount}</strong> đơn ({plan.stops.length} điểm Shop)
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <Route size={12} />
                                  ~{plan.estimatedDistanceKm.toFixed(1)} km
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <Clock size={12} />
                                  ~{plan.estimatedTimeMin} phút
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Capacity Meter */}
                          <div className="min-w-[230px] sm:w-64">
                            <div className="flex items-center justify-between text-[11px] mb-1">
                              <span className="text-slate-600 font-medium">
                                Tải trọng xe ({plan.utilizationPercent}%)
                              </span>
                              <span className="font-semibold text-slate-900">
                                {plan.projectedWeightKg} / {plan.maxWeightKg} kg
                              </span>
                            </div>
                            <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden flex">
                              {currentPct > 0 && (
                                <div
                                  style={{ width: `${currentPct}%` }}
                                  className="h-full bg-slate-500"
                                  title={`Đang giữ: ${plan.currentPickupWeightKg} kg (${plan.activePickupCount} đơn)`}
                                />
                              )}
                              {addedPct > 0 && (
                                <div
                                  style={{ width: `${addedPct}%` }}
                                  className={`h-full ${isNearFull ? 'bg-amber-500' : 'bg-emerald-500'}`}
                                  title={`Phân công thêm: +${plan.addedWeightKg} kg`}
                                />
                              )}
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1">
                              <span>
                                Đang giữ: {plan.currentPickupWeightKg} kg ({plan.activePickupCount} đơn) · Mới: +{plan.addedWeightKg} kg
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Ordered Stops */}
                        <div className="divide-y divide-slate-100">
                          {plan.stops.map((stop) => (
                            <div
                              key={`${plan.driverId}-stop-${stop.sequenceNo}`}
                              className="px-4 py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                            >
                              <div className="flex items-start gap-3">
                                <span className="w-6 h-6 rounded-full bg-[#D92D20] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                                  {stop.sequenceNo}
                                </span>
                                <div className="space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-semibold text-slate-900">
                                      {stop.shopName}
                                    </span>
                                    {stop.shopPhone && (
                                      <span className="text-xs text-slate-500 inline-flex items-center gap-1">
                                        <Phone size={11} />
                                        {stop.shopPhone}
                                      </span>
                                    )}
                                    {stop.zoneName && (
                                      <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                        {stop.zoneName}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-slate-600 flex items-start gap-1">
                                    <MapPin size={12} className="shrink-0 mt-0.5 text-slate-400" />
                                    <span>{stop.pickupAddress}</span>
                                  </p>
                                  <div className="flex flex-wrap gap-1.5 pt-1">
                                    {stop.orders.map((ord) => (
                                      <span
                                        key={ord.id}
                                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-[11px] text-slate-700"
                                      >
                                        <span className="font-mono font-semibold text-slate-900">
                                          {ord.code}
                                        </span>
                                        <span>· {ord.weightKg} kg</span>
                                        {ord.itemName && (
                                          <span className="text-slate-500 max-w-[120px] truncate">
                                            · {ord.itemName}
                                          </span>
                                        )}
                                        {ord.codAmount > 0 && (
                                          <span className="text-slate-500">
                                            · COD {formatCurrency(ord.codAmount)}
                                          </span>
                                        )}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              </div>
                              <div className="text-right shrink-0 text-xs">
                                <span className="font-semibold text-slate-900">
                                  {stop.totalWeightKg} kg
                                </span>
                                <div className="text-[11px] text-slate-500">
                                  {stop.orders.length} đơn hàng
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Optional Dispatch Note */}
              {preview.plans.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Ghi chú điều phối (áp dụng chung cho đợt phân công)
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="VD: Đợt lấy hàng ca sáng - ưu tiên lấy đúng thứ tự lộ trình..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#D92D20]/20 focus:border-[#D92D20]"
                  />
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onRecalculate}
            disabled={loading || isCommitting}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 font-medium disabled:opacity-45 cursor-pointer"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Tính toán lại
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isCommitting}
              className="px-4 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 font-medium disabled:opacity-45 cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={!canCommit}
              onClick={() => onConfirm(note)}
              id="btn-confirm-auto-assign-pickups"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm rounded-lg bg-[#D92D20] hover:bg-[#B42318] text-white font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <CheckCircle2 size={15} />
              {isCommitting
                ? 'Đang phân công...'
                : `Xác nhận phân công (${preview?.summary.assignedOrdersCount ?? 0} đơn)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
