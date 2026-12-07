'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Loader2, AlertCircle, ShieldCheck, Truck } from 'lucide-react';
import { fetchPublicPricingRules } from '@/lib/customerApi';
import { formatVnd } from '@/lib/validators';
import { QuickPricingWidget } from '@/components/pricing/QuickPricingWidget';
import type { PublicPricingRule } from '@/types/domain';

export default function PublicPricingPage() {
  const [rules, setRules] = useState<PublicPricingRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const data = await fetchPublicPricingRules();
        if (active) setRules(data);
      } catch (err: unknown) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Không thể tải bảng giá hiện hành.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#FA7070] mb-1">
            Bảng giá niêm yết
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            Bảng giá & Công cụ ước tính cước
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Áp dụng cho dịch vụ giao nhận toàn quốc đa Hub (nội thành, liên Hub, nội miền và liên miền Bắc – Trung – Nam).
          </p>
        </div>
        <Link href="/portal/create-order" className="btn-primary h-10 px-5 text-sm shrink-0">
          Tạo đơn ngay <ArrowRight size={15} />
        </Link>
      </div>

      {/* Live Calculator */}
      <QuickPricingWidget />

      {/* Live Rate Table from Backend GET /api/pricing/rules */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Truck size={18} className="text-[#FA7070]" />
          <h2 className="text-lg font-bold text-slate-900">Chi tiết các gói cước đang hiệu lực</h2>
        </div>

        {loading ? (
          <div className="card p-10 flex items-center justify-center gap-2 text-slate-500 text-sm">
            <Loader2 size={18} className="animate-spin text-[#FA7070]" />
            Đang tải bảng giá từ hệ thống...
          </div>
        ) : error ? (
          <div className="card p-6 bg-red-50 border-red-200 text-red-700 text-sm flex items-center gap-2">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        ) : rules.length === 0 ? (
          <div className="card p-8 text-center text-sm text-slate-500">
            Hiện chưa có bảng giá hoạt động nào.
          </div>
        ) : (
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-3.5 px-4 font-semibold">Gói cước</th>
                    <th className="py-3.5 px-4 font-semibold">Phạm vi</th>
                    <th className="py-3.5 px-4 font-semibold">Cước cơ bản</th>
                    <th className="py-3.5 px-4 font-semibold">Phụ phí cân nặng</th>
                    <th className="py-3.5 px-4 font-semibold">Phụ phí khoảng cách</th>
                    <th className="py-3.5 px-4 font-semibold">Bảo hiểm</th>
                    <th className="py-3.5 px-4 font-semibold">Phí hoàn hàng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rules.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-slate-900">{r.name}</p>
                        <p className="text-xs text-slate-500 font-mono">{r.code}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`badge ${
                            r.zoneScope === 'INTRA_CITY'
                              ? 'bg-emerald-50 text-emerald-700'
                              : r.zoneScope === 'INTER_ZONE'
                                ? 'bg-sky-50 text-sky-700'
                                : r.zoneScope === 'INTRA_REGION'
                                  ? 'bg-indigo-50 text-indigo-700'
                                  : 'bg-purple-50 text-purple-700'
                          }`}
                        >
                          {r.zoneScope === 'INTRA_CITY'
                            ? 'Nội thành'
                            : r.zoneScope === 'INTER_ZONE'
                              ? 'Liên Hub nội vùng'
                              : r.zoneScope === 'INTRA_REGION'
                                ? 'Nội miền'
                                : 'Liên miền Toàn quốc'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-900">
                        {formatVnd(r.baseFee)}
                        <p className="text-[11px] font-normal text-slate-500">
                          ≤ {r.baseWeightKg} kg · ≤ {r.baseDistanceKm} km
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700">
                        +{formatVnd(r.extraPerKgFee)} / kg
                      </td>
                      <td className="py-3.5 px-4 text-slate-700">
                        +{formatVnd(r.extraPerKmFee)} / km
                      </td>
                      <td className="py-3.5 px-4 text-slate-700">
                        {(r.insuranceRate * 100).toFixed(1)}%
                        <p className="text-[11px] text-slate-500">
                          Khi giá trị &gt; {formatVnd(r.insuranceThreshold)}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700">
                        {Math.round(r.returnFeeRate * 100)}% cước
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="p-4 rounded-xl bg-white border border-slate-200 text-xs text-slate-600 flex items-start gap-2.5">
          <ShieldCheck size={16} className="text-[#FA7070] shrink-0 mt-0.5" />
          <p>
            Giá cước cuối cùng luôn được máy chủ SmartExpress tính toán lại từ bảng giá đang có hiệu lực và lưu đóng băng ngay tại thời điểm bạn xác nhận tạo đơn.
          </p>
        </div>
      </section>
    </div>
  );
}
