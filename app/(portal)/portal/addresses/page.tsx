'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  MapPin,
  Plus,
  Star,
  Pencil,
  Trash2,
  Phone,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import {
  listCustomerAddresses,
  setDefaultCustomerAddress,
  deleteCustomerAddress,
  ApiError,
} from '@/lib/customerApi';
import { AddressFormModal } from '@/components/portal/AddressFormModal';
import type { CustomerAddress, CustomerAddressType } from '@/types/domain';

const TYPE_TABS: Array<{ value: CustomerAddressType | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'PICKUP', label: 'Điểm lấy hàng (PICKUP)' },
  { value: 'DELIVERY', label: 'Điểm giao hàng (DELIVERY)' },
  { value: 'BOTH', label: 'Cả hai (BOTH)' },
];

const TYPE_LABEL: Record<CustomerAddressType, { text: string; cls: string }> = {
  PICKUP: { text: 'Lấy hàng', cls: 'bg-emerald-50 text-emerald-700' },
  DELIVERY: { text: 'Giao hàng', cls: 'bg-sky-50 text-sky-700' },
  BOTH: { text: 'Lấy & Giao', cls: 'bg-violet-50 text-violet-700' },
};

export default function CustomerAddressesPage() {
  const toast = useToast();

  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [filterType, setFilterType] = useState<CustomerAddressType | 'ALL'>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<CustomerAddress | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<CustomerAddress | null>(null);

  const fetchAddresses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listCustomerAddresses(
        filterType === 'ALL' ? undefined : filterType,
      );
      setAddresses(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách sổ địa chỉ.');
    } finally {
      setLoading(false);
    }
  }, [filterType]);

  useEffect(() => {
    void fetchAddresses();
  }, [fetchAddresses]);

  const handleSetDefault = async (addr: CustomerAddress) => {
    if (addr.isDefault || actionId) return;
    setActionId(addr.id);
    try {
      await setDefaultCustomerAddress(addr.id);
      toast.success(`Đã đặt "${addr.label}" làm địa chỉ mặc định`);
      await fetchAddresses();
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.message : 'Không thể đặt làm mặc định';
      toast.error(msg);
    } finally {
      setActionId(null);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete || actionId) return;
    setActionId(confirmDelete.id);
    try {
      await deleteCustomerAddress(confirmDelete.id);
      toast.success(`Đã xóa địa chỉ "${confirmDelete.label}"`);
      setConfirmDelete(null);
      await fetchAddresses();
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.message : 'Không thể xóa địa chỉ';
      toast.error(msg);
    } finally {
      setActionId(null);
    }
  };

  const formatFullAddress = (a: CustomerAddress) =>
    [a.addressLine, a.ward, a.district, a.city].filter(Boolean).join(', ');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Sổ địa chỉ</h1>
          <p className="text-sm text-slate-500 mt-1">
            Lưu trữ các điểm lấy hàng và giao hàng thường xuyên để tạo đơn nhanh hơn.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingAddress(null);
            setModalOpen(true);
          }}
          className="btn-primary h-10 px-4 text-sm shrink-0"
          id="btn-add-address"
        >
          <Plus size={16} /> Thêm địa chỉ mới
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {TYPE_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => setFilterType(tab.value)}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors ${
              filterType === tab.value
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="card p-12 flex items-center justify-center gap-2 text-slate-500 text-sm">
          <Loader2 size={18} className="animate-spin text-[#FA7070]" />
          Đang tải sổ địa chỉ...
        </div>
      ) : error ? (
        <div className="card p-6 bg-red-50 border-red-200 text-red-700 text-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchAddresses()}
            className="btn-secondary h-9 px-3 text-xs"
          >
            Thử lại
          </button>
        </div>
      ) : addresses.length === 0 ? (
        <div className="card p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF0F0] text-[#FA7070] flex items-center justify-center mx-auto">
            <MapPin size={22} />
          </div>
          <h3 className="text-base font-bold text-slate-900">Chưa có địa chỉ nào</h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Thêm địa chỉ kho hoặc cửa hàng của bạn để chọn nhanh khi tạo vận đơn. Địa chỉ đầu tiên sẽ tự động được đặt làm mặc định.
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingAddress(null);
              setModalOpen(true);
            }}
            className="btn-primary h-10 px-5 text-sm mx-auto"
          >
            <Plus size={15} /> Thêm địa chỉ đầu tiên
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {addresses.map((addr) => {
            const typeMeta = TYPE_LABEL[addr.type];
            const isBusy = actionId === addr.id;
            return (
              <div
                key={addr.id}
                className={`card p-5 flex flex-col justify-between gap-4 border ${
                  addr.isDefault ? 'border-[#FA7070]/60 ring-1 ring-[#FA7070]/20' : 'border-slate-200/80'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900">{addr.label}</h3>
                      <span className={`badge ${typeMeta.cls}`}>{typeMeta.text}</span>
                      {addr.isDefault && (
                        <span className="badge bg-[#FFF0F0] text-[#D94A4A]">
                          <Star size={11} className="fill-current" /> Mặc định
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-sm text-slate-700 space-y-1">
                    <p className="font-medium">
                      {addr.contactName}{' '}
                      <span className="text-slate-400 font-normal">·</span>{' '}
                      <span className="inline-flex items-center gap-1 text-slate-600">
                        <Phone size={12} /> {addr.contactPhone}
                      </span>
                    </p>
                    <p className="text-slate-600 leading-relaxed flex items-start gap-1.5">
                      <MapPin size={14} className="text-[#FA7070] shrink-0 mt-0.5" />
                      <span>{formatFullAddress(addr)}</span>
                    </p>
                  </div>

                  <p className="text-[11px] text-emerald-700 font-mono flex items-center gap-1">
                    <CheckCircle2 size={12} />
                    GPS: {Number(addr.latitude).toFixed(5)}, {Number(addr.longitude).toFixed(5)}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  {!addr.isDefault ? (
                    <button
                      type="button"
                      disabled={Boolean(actionId)}
                      onClick={() => void handleSetDefault(addr)}
                      className="text-xs font-semibold text-[#D94A4A] hover:underline disabled:opacity-50"
                    >
                      {isBusy ? 'Đang cập nhật...' : 'Đặt làm mặc định'}
                    </button>
                  ) : (
                    <span className="text-xs text-slate-400">Địa chỉ mặc định hiện tại</span>
                  )}

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAddress(addr);
                        setModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
                    >
                      <Pencil size={13} /> Sửa
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(actionId)}
                      onClick={() => setConfirmDelete(addr)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                    >
                      <Trash2 size={13} /> Xóa
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <AddressFormModal
          initialAddress={editingAddress}
          onSaved={async () => {
            setModalOpen(false);
            setEditingAddress(null);
            toast.success(
              editingAddress ? 'Đã cập nhật địa chỉ' : 'Đã thêm địa chỉ mới',
            );
            await fetchAddresses();
          }}
          onClose={() => {
            setModalOpen(false);
            setEditingAddress(null);
          }}
        />
      )}

      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(15,23,42,0.45)', backdropFilter: 'blur(6px)' }}
        >
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-scale-in">
            <h3 className="text-lg font-bold text-slate-900">Xác nhận xóa địa chỉ</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Bạn có chắc muốn xóa địa chỉ <strong>{confirmDelete.label}</strong> khỏi sổ địa chỉ không? Các đơn hàng cũ đã tạo trước đó vẫn được giữ nguyên thông tin địa chỉ gốc.
            </p>
            {confirmDelete.isDefault && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
                Đây là địa chỉ mặc định. Sau khi xóa, hệ thống sẽ tự động chuyển địa chỉ gần nhất còn lại làm mặc định.
              </p>
            )}
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="btn-secondary h-10 text-sm"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={Boolean(actionId)}
                onClick={() => void handleDelete()}
                className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold disabled:opacity-60"
                id="btn-confirm-delete-address"
              >
                {actionId ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                Xóa địa chỉ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
