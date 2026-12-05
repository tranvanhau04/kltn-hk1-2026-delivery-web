'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { MapPin, X, Loader2, CheckCircle2, AlertTriangle, Save } from 'lucide-react';
import {
  createCustomerAddress,
  updateCustomerAddress,
  ApiError,
} from '@/lib/customerApi';
import { isValidVnPhone } from '@/lib/validators';
import type { CustomerAddress, CustomerAddressType } from '@/types/domain';

const MapPickerModal = dynamic(() => import('@/components/map/MapPickerModal'), {
  ssr: false,
});

interface AddressFormModalProps {
  initialAddress?: CustomerAddress | null;
  defaultType?: CustomerAddressType;
  onSaved: (saved: CustomerAddress) => void;
  onClose: () => void;
}

export function AddressFormModal({
  initialAddress,
  defaultType = 'BOTH',
  onSaved,
  onClose,
}: AddressFormModalProps) {
  const isEdit = Boolean(initialAddress);

  const [label, setLabel] = useState(initialAddress?.label ?? '');
  const [contactName, setContactName] = useState(initialAddress?.contactName ?? '');
  const [contactPhone, setContactPhone] = useState(initialAddress?.contactPhone ?? '');
  const [addressLine, setAddressLine] = useState(initialAddress?.addressLine ?? '');
  const [ward, setWard] = useState(initialAddress?.ward ?? '');
  const [district, setDistrict] = useState(initialAddress?.district ?? '');
  const [city, setCity] = useState(initialAddress?.city ?? 'TP.HCM');
  const [type, setType] = useState<CustomerAddressType>(initialAddress?.type ?? defaultType);
  const [isDefault, setIsDefault] = useState<boolean>(initialAddress?.isDefault ?? false);
  const [latitude, setLatitude] = useState<number | null>(
    initialAddress ? Number(initialAddress.latitude) : null,
  );
  const [longitude, setLongitude] = useState<number | null>(
    initialAddress ? Number(initialAddress.longitude) : null,
  );

  const [showMap, setShowMap] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsMapPin, setNeedsMapPin] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);
    setNeedsMapPin(false);

    if (!label.trim() || !contactName.trim() || !addressLine.trim()) {
      setError('Vui lòng điền đầy đủ nhãn địa chỉ, tên liên hệ và địa chỉ chi tiết.');
      return;
    }
    if (!isValidVnPhone(contactPhone)) {
      setError('Số điện thoại Việt Nam không hợp lệ (10 số bắt đầu 03/05/07/08/09 hoặc +84).');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        label: label.trim(),
        contactName: contactName.trim(),
        contactPhone: contactPhone.trim(),
        addressLine: addressLine.trim(),
        ward: ward.trim() || null,
        district: district.trim() || null,
        city: city.trim() || null,
        type,
        isDefault,
        ...(latitude !== null && longitude !== null ? { latitude, longitude } : {}),
      };

      const saved = isEdit && initialAddress
        ? await updateCustomerAddress(initialAddress.id, payload)
        : await createCustomerAddress(payload);

      onSaved(saved);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.code === 'GEOCODING_FAILED' || err.status === 422) {
          setNeedsMapPin(true);
        }
      } else {
        setError('Không thể lưu địa chỉ. Vui lòng thử lại.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(15,23,42,0.45)', backdropFilter: 'blur(6px)' }}
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden animate-scale-in">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {isEdit ? 'Chỉnh sửa địa chỉ' : 'Thêm địa chỉ mới'}
            </h2>
            <p className="text-xs text-slate-500">
              Ghim vị trí trên bản đồ OpenStreetMap để định vị chính xác nhất.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:bg-slate-100"
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nhãn gợi nhớ <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="VD: Kho Gò Vấp, Cửa hàng Q1"
                required
                maxLength={100}
                className="input-base text-sm"
                id="addr-label"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Loại địa chỉ
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as CustomerAddressType)}
                className="input-base text-sm"
                id="addr-type"
              >
                <option value="BOTH">Cả lấy & giao (BOTH)</option>
                <option value="PICKUP">Điểm lấy hàng (PICKUP)</option>
                <option value="DELIVERY">Điểm giao hàng (DELIVERY)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tên người liên hệ <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Nguyễn Văn A"
                required
                maxLength={100}
                className="input-base text-sm"
                id="addr-contact-name"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Số điện thoại <span className="text-red-500">*</span>
              </label>
              <input
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="0901234567"
                required
                className="input-base text-sm"
                id="addr-contact-phone"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Số nhà, tên đường <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={addressLine}
              onChange={(e) => setAddressLine(e.target.value)}
              placeholder="12 Nguyễn Văn Bảo"
              required
              maxLength={500}
              className="input-base text-sm"
              id="addr-line"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phường / Xã</label>
              <input
                type="text"
                value={ward}
                onChange={(e) => setWard(e.target.value)}
                placeholder="Phường 4"
                maxLength={100}
                className="input-base text-sm"
                id="addr-ward"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Quận / Huyện</label>
              <input
                type="text"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                placeholder="Gò Vấp"
                maxLength={100}
                className="input-base text-sm"
                id="addr-district"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tỉnh / Thành phố</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="TP.HCM"
                maxLength={100}
                className="input-base text-sm"
                id="addr-city"
              />
            </div>
          </div>

          {/* Map Coordinate Pin Section */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs">
              {latitude !== null && longitude !== null ? (
                <p className="text-emerald-700 font-medium flex items-center gap-1.5">
                  <CheckCircle2 size={15} className="shrink-0" />
                  Đã xác nhận tọa độ GPS: {latitude.toFixed(6)}, {longitude.toFixed(6)}
                </p>
              ) : (
                <p className="text-slate-600">
                  Chưa ghim tọa độ thủ công — hệ thống sẽ thử tự động tìm tọa độ theo địa chỉ.
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              {latitude !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setLatitude(null);
                    setLongitude(null);
                  }}
                  className="text-xs text-slate-500 hover:text-slate-800 underline"
                >
                  Xóa ghim
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowMap(true)}
                className="btn-secondary h-9 px-3 text-xs"
                id="btn-addr-open-map"
              >
                <MapPin size={14} className="text-[#FA7070]" />
                {latitude !== null ? 'Đổi vị trí bản đồ' : 'Chọn trên bản đồ'}
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2.5 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="w-4 h-4 accent-[#FA7070] rounded"
              id="addr-is-default"
            />
            <span className="text-sm text-slate-700">Đặt làm địa chỉ mặc định</span>
          </label>

          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 space-y-2">
              <div className="flex items-start gap-2">
                <AlertTriangle size={15} className="shrink-0 mt-0.5 text-red-600" />
                <p>{error}</p>
              </div>
              {needsMapPin && (
                <button
                  type="button"
                  onClick={() => setShowMap(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
                >
                  <MapPin size={13} /> Mở bản đồ ghim vị trí ngay
                </button>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button type="button" onClick={onClose} className="btn-secondary h-10 text-sm">
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-primary h-10 text-sm disabled:opacity-60"
              id="btn-addr-save"
            >
              {saving ? (
                <>
                  <Loader2 size={15} className="animate-spin" /> Đang lưu...
                </>
              ) : (
                <>
                  <Save size={15} /> {isEdit ? 'Lưu thay đổi' : 'Thêm địa chỉ'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {showMap && (
        <MapPickerModal
          initialLat={latitude ?? 10.822205}
          initialLng={longitude ?? 106.687498}
          title="Ghim tọa độ chính xác cho địa chỉ"
          onConfirm={(lat, lng, addr) => {
            setLatitude(lat);
            setLongitude(lng);
            if (!addressLine.trim() && addr) {
              setAddressLine(addr);
            }
            setNeedsMapPin(false);
            setError(null);
            setShowMap(false);
          }}
          onClose={() => setShowMap(false)}
        />
      )}
    </div>
  );
}
