'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Calculator,
  MapPin,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Info,
  Navigation,
} from 'lucide-react';
import { estimatePublicPricing, ApiError } from '@/lib/customerApi';
import { formatVnd } from '@/lib/validators';
import type { FeePayer, PricingEstimateResponse, ServiceType } from '@/types/domain';

const MapPickerModal = dynamic(() => import('@/components/map/MapPickerModal'), {
  ssr: false,
});

interface PointState {
  address: string;
  lat: number | null;
  lng: number | null;
}

export function QuickPricingWidget({ compact = false }: { compact?: boolean }) {
  const [pickup, setPickup] = useState<PointState>({
    address: '',
    lat: null,
    lng: null,
  });
  const [delivery, setDelivery] = useState<PointState>({
    address: '',
    lat: null,
    lng: null,
  });
  const [weightKg, setWeightKg] = useState('1.5');
  const [codAmount, setCodAmount] = useState('0');
  const [declaredValue, setDeclaredValue] = useState('0');
  const [serviceType, setServiceType] = useState<ServiceType>('STANDARD');
  const [feePayer, setFeePayer] = useState<FeePayer>('SENDER');

  const [mapTarget, setMapTarget] = useState<'pickup' | 'delivery' | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [result, setResult] = useState<PricingEstimateResponse | null>(null);

  const handleEstimate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setErrorCode(null);
    setResult(null);

    const w = Number(weightKg);
    const cod = Number(codAmount || 0);
    const val = Number(declaredValue || 0);

    if (!pickup.address.trim() && (pickup.lat === null || pickup.lng === null)) {
      setError('Vui lòng nhập địa chỉ hoặc chọn điểm lấy hàng trên bản đồ.');
      return;
    }
    if (!delivery.address.trim() && (delivery.lat === null || delivery.lng === null)) {
      setError('Vui lòng nhập địa chỉ hoặc chọn điểm giao hàng trên bản đồ.');
      return;
    }
    if (Number.isNaN(w) || w <= 0) {
      setError('Khối lượng kiện hàng phải lớn hơn 0 kg.');
      return;
    }

    setLoading(true);
    try {
      const data = await estimatePublicPricing({
        ...(pickup.lat !== null && pickup.lng !== null
          ? { pickupLatitude: pickup.lat, pickupLongitude: pickup.lng }
          : { pickupAddress: pickup.address.trim() }),
        ...(delivery.lat !== null && delivery.lng !== null
          ? { deliveryLatitude: delivery.lat, deliveryLongitude: delivery.lng }
          : { deliveryAddress: delivery.address.trim() }),
        weightKg: w,
        codAmount: Number.isNaN(cod) ? 0 : cod,
        declaredValue: Number.isNaN(val) ? 0 : val,
        serviceType,
        feePayer,
      });
      setResult(data);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setError(err.message);
        setErrorCode(err.code ?? null);
      } else {
        setError('Không thể ước tính cước vận chuyển. Vui lòng thử lại.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card p-6 sm:p-8">
      <div className="flex items-center gap-3 mb-5">
        <div className="w-10 h-10 rounded-xl bg-[#FFF0F0] text-[#FA7070] flex items-center justify-center shrink-0">
          <Calculator size={20} />
        </div>
        <div>
          <h3 className="text-lg font-bold text-slate-900">Ước tính cước vận chuyển</h3>
          <p className="text-xs text-slate-500">
            Tính cước trực tiếp từ bảng giá SmartExpress toàn quốc (Nội thành, Nội miền &amp; Liên miền Bắc – Trung – Nam)
          </p>
        </div>
      </div>

      <form onSubmit={handleEstimate} className="space-y-4">
        <div className={compact ? 'grid grid-cols-1 md:grid-cols-2 gap-4' : 'grid grid-cols-1 md:grid-cols-2 gap-4'}>
          {/* Pickup */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Điểm lấy hàng
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={pickup.address}
                onChange={(e) =>
                  setPickup({ address: e.target.value, lat: null, lng: null })
                }
                placeholder="VD: 12 Nguyễn Văn Bảo, Gò Vấp, TP.HCM"
                className="input-base text-sm flex-1"
                id="quick-pricing-pickup"
              />
              <button
                type="button"
                onClick={() => setMapTarget('pickup')}
                className="btn-secondary px-3 shrink-0"
                title="Chọn điểm lấy hàng trên bản đồ"
                id="btn-quick-pickup-map"
              >
                <MapPin size={16} className="text-[#FA7070]" />
              </button>
            </div>
            {pickup.lat !== null && pickup.lng !== null && (
              <p className="text-[11px] text-emerald-600 mt-1 flex items-center gap-1">
                <CheckCircle2 size={12} /> Đã ghim tọa độ: {pickup.lat.toFixed(5)},{' '}
                {pickup.lng.toFixed(5)}
              </p>
            )}
          </div>

          {/* Delivery */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Điểm giao hàng
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={delivery.address}
                onChange={(e) =>
                  setDelivery({ address: e.target.value, lat: null, lng: null })
                }
                placeholder="VD: 45 Lê Lợi, Quận 1, TP.HCM"
                className="input-base text-sm flex-1"
                id="quick-pricing-delivery"
              />
              <button
                type="button"
                onClick={() => setMapTarget('delivery')}
                className="btn-secondary px-3 shrink-0"
                title="Chọn điểm giao hàng trên bản đồ"
                id="btn-quick-delivery-map"
              >
                <MapPin size={16} className="text-blue-600" />
              </button>
            </div>
            {delivery.lat !== null && delivery.lng !== null && (
              <p className="text-[11px] text-emerald-600 mt-1 flex items-center gap-1">
                <CheckCircle2 size={12} /> Đã ghim tọa độ: {delivery.lat.toFixed(5)},{' '}
                {delivery.lng.toFixed(5)}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Khối lượng (kg)
            </label>
            <input
              type="number"
              step="0.1"
              min="0.1"
              max="1000"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              className="input-base text-sm"
              id="quick-pricing-weight"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tiền thu hộ COD (₫)
            </label>
            <input
              type="number"
              min="0"
              step="1000"
              value={codAmount}
              onChange={(e) => setCodAmount(e.target.value)}
              className="input-base text-sm"
              id="quick-pricing-cod"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Giá trị khai báo (₫)
            </label>
            <input
              type="number"
              min="0"
              step="10000"
              value={declaredValue}
              onChange={(e) => setDeclaredValue(e.target.value)}
              className="input-base text-sm"
              id="quick-pricing-declared"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Gói dịch vụ
            </label>
            <select
              value={serviceType}
              onChange={(e) => setServiceType(e.target.value as ServiceType)}
              className="input-base text-sm"
              id="quick-pricing-service"
            >
              <option value="STANDARD">Tiêu chuẩn (STANDARD)</option>
              <option value="EXPRESS">Hỏa tốc (EXPRESS)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Người trả cước
            </label>
            <select
              value={feePayer}
              onChange={(e) => setFeePayer(e.target.value as FeePayer)}
              className="input-base text-sm"
              id="quick-pricing-feepayer"
            >
              <option value="SENDER">Người gửi trả</option>
              <option value="RECEIVER">Người nhận trả</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-500">
            Mẹo: Nhấn biểu tượng <MapPin size={12} className="inline text-[#FA7070]" /> để ghim vị trí chính xác trên bản đồ OpenStreetMap.
          </p>
          <button
            type="submit"
            disabled={loading}
            className="btn-primary justify-center px-6 disabled:opacity-60"
            id="btn-quick-estimate"
          >
            {loading ? (
              <>
                <Loader2 size={16} className="animate-spin" /> Đang tính cước...
              </>
            ) : (
              <>
                <Calculator size={16} /> Tính phí vận chuyển
              </>
            )}
          </button>
        </div>
      </form>

      {error && (
        <div
          className="mt-4 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-start gap-2.5"
          role="alert"
        >
          <AlertTriangle size={18} className="shrink-0 mt-0.5 text-red-600" />
          <div>
            <p className="font-medium">{error}</p>
            {errorCode === 'GEOCODING_FAILED' && (
              <p className="text-xs text-red-600 mt-1">
                Vui lòng nhấn nút bản đồ bên cạnh ô địa chỉ để chọn vị trí chính xác.
              </p>
            )}
          </div>
        </div>
      )}

      {result && (
        <div className="mt-5 p-5 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-4 animate-fade-in">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-[#FFF0F0] text-[#D94A4A]">
                {result.ruleName} (
                {result.zoneScope === 'INTRA_CITY'
                  ? 'Nội thành'
                  : result.zoneScope === 'INTER_ZONE'
                    ? 'Liên Hub nội vùng'
                    : result.zoneScope === 'INTRA_REGION'
                      ? 'Nội miền'
                      : 'Liên miền Toàn quốc'}
                )
              </span>
              {result.pickupDepot && result.deliveryDepot && (
                <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/70">
                  {result.pickupDepot.name}
                  {result.pickupDepot.id !== result.deliveryDepot.id
                    ? ` → ${result.deliveryDepot.name}`
                    : ' (Nội Hub)'}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <Navigation size={13} className="text-[#FA7070]" />
              <span>
                Khoảng cách: <strong>{result.distanceKm} km</strong>{' '}
                (
                {result.distanceSource === 'OSRM_DRIVING'
                  ? 'Đường bộ OSRM'
                  : result.distanceSource === 'HAVERSINE_NATIONWIDE'
                    ? 'Tuyến toàn quốc (Haversine)'
                    : 'Ước tính dự phòng'}
                )
              </span>
            </div>
          </div>

          {result.isFallbackDistance && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
              <Info size={15} className="shrink-0 mt-0.5 text-amber-600" />
              <span>
                Khoảng cách đang được ước tính bằng phương pháp dự phòng (Haversine × 1.35) do dịch vụ bản đồ OSRM phản hồi chậm ({result.fallbackReason}).
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl p-3 border border-slate-100">
              <p className="text-[11px] text-slate-500">Cước vận chuyển</p>
              <p className="text-base font-bold text-slate-900 mt-0.5">
                {formatVnd(result.deliveryFee)}
              </p>
            </div>
            <div className="bg-white rounded-xl p-3 border border-slate-100">
              <p className="text-[11px] text-slate-500">Phí bảo hiểm</p>
              <p className="text-base font-bold text-slate-900 mt-0.5">
                {formatVnd(result.insuranceFee)}
              </p>
            </div>
            <div className="bg-white rounded-xl p-3 border border-slate-100">
              <p className="text-[11px] text-slate-500">Phí hoàn dự kiến ({Math.round(result.returnFeeRate * 100)}%)</p>
              <p className="text-base font-bold text-slate-700 mt-0.5">
                {formatVnd(result.estimatedReturnFee)}
              </p>
            </div>
            <div className="bg-[#FFF0F0] rounded-xl p-3 border border-rose-200">
              <p className="text-[11px] text-[#B83232] font-medium">Tổng tài xế thu hộ</p>
              <p className="text-base font-bold text-[#B83232] mt-0.5">
                {formatVnd(result.driverCollectAmount)}
              </p>
            </div>
          </div>
        </div>
      )}

      {mapTarget && (
        <MapPickerModal
          initialLat={
            mapTarget === 'pickup'
              ? pickup.lat ?? 10.822205
              : delivery.lat ?? 10.77212
          }
          initialLng={
            mapTarget === 'pickup'
              ? pickup.lng ?? 106.687498
              : delivery.lng ?? 106.69834
          }
          title={
            mapTarget === 'pickup'
              ? 'Chọn điểm lấy hàng trên bản đồ'
              : 'Chọn điểm giao hàng trên bản đồ'
          }
          onConfirm={(lat, lng, addr) => {
            if (mapTarget === 'pickup') {
              setPickup({
                address: addr || pickup.address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
                lat,
                lng,
              });
            } else {
              setDelivery({
                address: addr || delivery.address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
                lat,
                lng,
              });
            }
            setMapTarget(null);
          }}
          onClose={() => setMapTarget(null)}
        />
      )}
    </div>
  );
}
