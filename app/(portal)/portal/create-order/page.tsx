'use client';

import React, { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  MapPin,
  Package,
  Calculator,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Plus,
  Loader2,
  AlertTriangle,
  Info,
  Navigation,
  Copy,
  Truck,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useToast } from '@/context/ToastContext';
import {
  listCustomerAddresses,
  estimateCustomerOrder,
  createCustomerOrder,
  ApiError,
  type CreateCustomerOrderPayload,
} from '@/lib/customerApi';
import { formatVnd, isValidVnPhone } from '@/lib/validators';
import { AddressFormModal } from '@/components/portal/AddressFormModal';
import { StatusBadge } from '@/components/common/StatusBadge';
import type {
  CustomerAddress,
  CustomerOrder,
  FeePayer,
  PickupMethod,
  PricingEstimateResponse,
  ServiceType,
} from '@/types/domain';

const MapPickerModal = dynamic(() => import('@/components/map/MapPickerModal'), {
  ssr: false,
});
const RoutePreviewMap = dynamic(() => import('@/components/map/RoutePreviewMap'), {
  ssr: false,
});

const WIZARD_STEPS = [
  { id: 1, title: 'Điểm lấy hàng' },
  { id: 2, title: 'Điểm giao hàng' },
  { id: 3, title: 'Kiện hàng & Dịch vụ' },
  { id: 4, title: 'Báo giá & Xác nhận' },
];

export default function CreateOrderPage() {
  const { currentUser } = useApp();
  const toast = useToast();

  const [step, setStep] = useState<number>(1);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [loadingAddresses, setLoadingAddresses] = useState(true);

  // Step 1: Pickup
  const [pickupMode, setPickupMode] = useState<'saved' | 'manual'>('manual');
  const [pickupAddressId, setPickupAddressId] = useState<string>('');
  const [senderName, setSenderName] = useState(currentUser?.fullName || '');
  const [senderPhone, setSenderPhone] = useState(currentUser?.phone || '');
  const [pickupAddress, setPickupAddress] = useState('');
  const [pickupLat, setPickupLat] = useState<number | null>(null);
  const [pickupLng, setPickupLng] = useState<number | null>(null);
  const [pickupMethod, setPickupMethod] = useState<PickupMethod>('DOOR_PICKUP');

  // Step 2: Delivery
  const [deliveryMode, setDeliveryMode] = useState<'saved' | 'manual'>('manual');
  const [deliveryAddressId, setDeliveryAddressId] = useState<string>('');
  const [receiverName, setReceiverName] = useState('');
  const [receiverPhone, setReceiverPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryLat, setDeliveryLat] = useState<number | null>(null);
  const [deliveryLng, setDeliveryLng] = useState<number | null>(null);

  // Step 3: Package & Service
  const [itemName, setItemName] = useState('');
  const [weightKg, setWeightKg] = useState('1');
  const [volumeM3, setVolumeM3] = useState('0.01');
  const [declaredValue, setDeclaredValue] = useState('0');
  const [codAmount, setCodAmount] = useState('0');
  const [serviceType, setServiceType] = useState<ServiceType>('STANDARD');
  const [feePayer, setFeePayer] = useState<FeePayer>('SENDER');
  const [notes, setNotes] = useState('');

  // Step 4: Estimate & Submit
  const [estimate, setEstimate] = useState<PricingEstimateResponse | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<CustomerOrder | null>(null);

  // Modals
  const [mapTarget, setMapTarget] = useState<'pickup' | 'delivery' | null>(null);
  const [addAddrModalType, setAddAddrModalType] = useState<'PICKUP' | 'DELIVERY' | null>(null);

  const loadAddresses = useCallback(async (selectCreated?: { id: string; target: 'PICKUP' | 'DELIVERY' }) => {
    setLoadingAddresses(true);
    try {
      const list = await listCustomerAddresses();
      setAddresses(list);

      if (selectCreated) {
        if (selectCreated.target === 'PICKUP') {
          setPickupMode('saved');
          setPickupAddressId(selectCreated.id);
        } else {
          setDeliveryMode('saved');
          setDeliveryAddressId(selectCreated.id);
        }
      } else {
        const pickupEligible = list.filter((a) => a.type === 'PICKUP' || a.type === 'BOTH');
        if (pickupEligible.length > 0) {
          const def = pickupEligible.find((a) => a.isDefault) || pickupEligible[0];
          setPickupMode('saved');
          setPickupAddressId(def.id);
        }
      }
    } catch {
      // Non-fatal: customer can still enter inline address
    } finally {
      setLoadingAddresses(false);
    }
  }, []);

  useEffect(() => {
    void loadAddresses();
  }, [loadAddresses]);

  useEffect(() => {
    if (currentUser) {
      setSenderName((prev) => prev || currentUser.fullName || '');
      setSenderPhone((prev) => prev || currentUser.phone || '');
    }
  }, [currentUser]);

  const pickupAddresses = addresses.filter((a) => a.type === 'PICKUP' || a.type === 'BOTH');
  const deliveryAddresses = addresses.filter((a) => a.type === 'DELIVERY' || a.type === 'BOTH');

  const selectedPickupAddr = pickupAddresses.find((a) => a.id === pickupAddressId) || null;
  const selectedDeliveryAddr = deliveryAddresses.find((a) => a.id === deliveryAddressId) || null;

  const formatAddr = (a: CustomerAddress) =>
    [a.addressLine, a.ward, a.district, a.city].filter(Boolean).join(', ');

  const buildOrderPayload = (): CreateCustomerOrderPayload => {
    const payload: CreateCustomerOrderPayload = {
      itemName: itemName.trim(),
      weightKg: Number(weightKg),
      volumeM3: Number(volumeM3 || 0.01),
      codAmount: Number(codAmount || 0),
      declaredValue: Number(declaredValue || 0),
      pickupMethod,
      serviceType,
      feePayer,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    };

    if (pickupMode === 'saved' && pickupAddressId) {
      payload.pickupAddressId = pickupAddressId;
    } else {
      payload.senderName = senderName.trim();
      payload.senderPhone = senderPhone.trim();
      payload.pickupAddress = pickupAddress.trim();
      if (pickupLat !== null && pickupLng !== null) {
        payload.pickupLatitude = pickupLat;
        payload.pickupLongitude = pickupLng;
      }
    }

    if (deliveryMode === 'saved' && deliveryAddressId) {
      payload.deliveryAddressId = deliveryAddressId;
    } else {
      payload.receiverName = receiverName.trim();
      payload.receiverPhone = receiverPhone.trim();
      payload.deliveryAddress = deliveryAddress.trim();
      if (deliveryLat !== null && deliveryLng !== null) {
        payload.deliveryLatitude = deliveryLat;
        payload.deliveryLongitude = deliveryLng;
      }
    }

    return payload;
  };

  const validateStep1 = (): boolean => {
    setStepError(null);
    setErrorCode(null);
    if (pickupMode === 'saved') {
      if (!pickupAddressId) {
        setStepError('Vui lòng chọn một địa chỉ lấy hàng từ sổ địa chỉ hoặc chuyển sang nhập mới.');
        return false;
      }
      return true;
    }
    if (!senderName.trim() || !pickupAddress.trim()) {
      setStepError('Vui lòng nhập đầy đủ tên người gửi và địa chỉ lấy hàng.');
      return false;
    }
    if (!isValidVnPhone(senderPhone)) {
      setStepError('Số điện thoại người gửi không hợp lệ.');
      return false;
    }
    return true;
  };

  const validateStep2 = (): boolean => {
    setStepError(null);
    setErrorCode(null);
    if (deliveryMode === 'saved') {
      if (!deliveryAddressId) {
        setStepError('Vui lòng chọn địa chỉ giao hàng hoặc chuyển sang nhập mới.');
        return false;
      }
      return true;
    }
    if (!receiverName.trim() || !deliveryAddress.trim()) {
      setStepError('Vui lòng nhập đầy đủ tên người nhận và địa chỉ giao hàng.');
      return false;
    }
    if (!isValidVnPhone(receiverPhone)) {
      setStepError('Số điện thoại người nhận không hợp lệ.');
      return false;
    }
    return true;
  };

  const validateStep3 = (): boolean => {
    setStepError(null);
    setErrorCode(null);
    if (!itemName.trim()) {
      setStepError('Vui lòng nhập tên hàng hóa.');
      return false;
    }
    const w = Number(weightKg);
    const v = Number(volumeM3 || 0.01);
    const cod = Number(codAmount || 0);
    const decl = Number(declaredValue || 0);
    if (Number.isNaN(w) || w <= 0 || w > 1000) {
      setStepError('Khối lượng phải nằm trong khoảng 0.01 – 1000 kg.');
      return false;
    }
    if (Number.isNaN(v) || v <= 0) {
      setStepError('Thể tích phải lớn hơn 0 m³.');
      return false;
    }
    if (Number.isNaN(cod) || cod < 0 || Number.isNaN(decl) || decl < 0) {
      setStepError('Tiền thu hộ COD và giá trị khai báo không được âm.');
      return false;
    }
    return true;
  };

  const runServerEstimate = async () => {
    if (estimating) return;
    setEstimating(true);
    setStepError(null);
    setErrorCode(null);
    setEstimate(null);
    try {
      const result = await estimateCustomerOrder(buildOrderPayload());
      setEstimate(result);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setStepError(err.message);
        setErrorCode(err.code ?? null);
      } else {
        setStepError('Không thể tính phí vận chuyển từ máy chủ. Vui lòng thử lại.');
      }
    } finally {
      setEstimating(false);
    }
  };

  const handleNext = async () => {
    if (step === 1 && !validateStep1()) return;
    if (step === 2 && !validateStep2()) return;
    if (step === 3) {
      if (!validateStep3()) return;
      setStep(4);
      await runServerEstimate();
      return;
    }
    setStep((s) => Math.min(4, s + 1));
  };

  const handleConfirmOrder = async () => {
    if (submitting || estimating) return;
    if (!estimate) {
      setStepError('Vui lòng tính cước thành công trước khi xác nhận tạo đơn.');
      return;
    }
    setSubmitting(true);
    setStepError(null);
    setErrorCode(null);
    try {
      const created = await createCustomerOrder(buildOrderPayload());
      setCreatedOrder(created);
      toast.success(`Đã tạo vận đơn ${created.code} thành công!`);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setStepError(err.message);
        setErrorCode(err.code ?? null);
        toast.error(err.message);
      } else {
        setStepError('Tạo đơn thất bại. Vui lòng thử lại.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const resetWizard = () => {
    setCreatedOrder(null);
    setEstimate(null);
    setStepError(null);
    setErrorCode(null);
    setItemName('');
    setCodAmount('0');
    setDeclaredValue('0');
    setNotes('');
    setStep(1);
  };

  // Resolved coordinates for RoutePreviewMap
  const previewPickup =
    pickupMode === 'saved' && selectedPickupAddr
      ? {
          lat: Number(selectedPickupAddr.latitude),
          lng: Number(selectedPickupAddr.longitude),
          label: formatAddr(selectedPickupAddr),
        }
      : pickupLat !== null && pickupLng !== null
        ? { lat: pickupLat, lng: pickupLng, label: pickupAddress }
        : null;

  const previewDelivery =
    deliveryMode === 'saved' && selectedDeliveryAddr
      ? {
          lat: Number(selectedDeliveryAddr.latitude),
          lng: Number(selectedDeliveryAddr.longitude),
          label: formatAddr(selectedDeliveryAddr),
        }
      : deliveryLat !== null && deliveryLng !== null
        ? { lat: deliveryLat, lng: deliveryLng, label: deliveryAddress }
        : null;

  // Success View after Backend confirms 201 Created
  if (createdOrder) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="card p-7 sm:p-9 space-y-6 animate-fade-in">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 size={34} />
            </div>
            <h1 className="text-2xl font-bold text-slate-900">Tạo vận đơn thành công!</h1>
            <p className="text-sm text-slate-500">
              Hệ thống đã tiếp nhận vận đơn và khóa bảng giá cố định cho đơn hàng của bạn.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs text-slate-500">Mã vận đơn</p>
              <p className="text-xl font-extrabold font-mono text-slate-900" id="created-order-code">
                {createdOrder.code}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={createdOrder.status} />
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(createdOrder.code);
                  toast.success('Đã sao chép mã vận đơn');
                }}
                className="btn-secondary h-9 px-3 text-xs"
              >
                <Copy size={13} /> Sao chép
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div className="p-4 rounded-xl border border-slate-100 bg-white space-y-1">
              <p className="text-xs font-semibold text-emerald-700">Điểm lấy hàng</p>
              <p className="font-semibold text-slate-900">
                {createdOrder.senderName} · {createdOrder.senderPhone}
              </p>
              <p className="text-xs text-slate-600">{createdOrder.pickupAddress}</p>
            </div>
            <div className="p-4 rounded-xl border border-slate-100 bg-white space-y-1">
              <p className="text-xs font-semibold text-[#D94A4A]">Điểm giao hàng</p>
              <p className="font-semibold text-slate-900">
                {createdOrder.receiverName} · {createdOrder.receiverPhone}
              </p>
              <p className="text-xs text-slate-600">{createdOrder.deliveryAddress}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="p-3 rounded-xl bg-slate-50">
              <p className="text-[11px] text-slate-500">Cước vận chuyển</p>
              <p className="text-sm font-bold text-slate-900">{formatVnd(createdOrder.deliveryFee)}</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50">
              <p className="text-[11px] text-slate-500">Bảo hiểm</p>
              <p className="text-sm font-bold text-slate-900">{formatVnd(createdOrder.insuranceFee)}</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50">
              <p className="text-[11px] text-slate-500">COD hàng hóa</p>
              <p className="text-sm font-bold text-slate-900">{formatVnd(createdOrder.codAmount)}</p>
            </div>
            <div className="p-3 rounded-xl bg-[#FFF0F0]">
              <p className="text-[11px] text-[#B83232]">Tài xế thu hộ</p>
              <p className="text-sm font-bold text-[#B83232]">
                {formatVnd(createdOrder.driverCollectAmount)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href={`/portal/orders/${createdOrder.id}`}
              className="btn-primary h-11 px-5 text-sm"
              id="btn-view-created-order"
            >
              Xem chi tiết đơn hàng <ArrowRight size={15} />
            </Link>
            <Link
              href={`/track?code=${encodeURIComponent(createdOrder.code)}`}
              className="btn-secondary h-11 px-5 text-sm"
              id="btn-track-created-order"
            >
              <ExternalLink size={15} /> Theo dõi công khai
            </Link>
            <button
              type="button"
              onClick={resetWizard}
              className="btn-secondary h-11 px-4 text-sm"
            >
              Tạo đơn khác
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Tạo đơn giao hàng</h1>
        <p className="text-sm text-slate-500 mt-1">
          Điền thông tin lấy hàng, giao hàng và kiện hàng để hệ thống tính cước minh bạch trước khi đặt.
        </p>
      </div>

      {/* Stepper */}
      <div className="card p-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {WIZARD_STEPS.map((s) => {
            const active = step === s.id;
            const completed = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  if (s.id < step) {
                    setStep(s.id);
                    setStepError(null);
                  }
                }}
                disabled={s.id > step}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left transition-colors ${
                  active
                    ? 'bg-[#FFF0F0] text-[#D94A4A] border border-rose-200'
                    : completed
                      ? 'bg-emerald-50 text-emerald-700 cursor-pointer'
                      : 'bg-slate-50 text-slate-400 cursor-not-allowed'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                    active
                      ? 'bg-[#FA7070] text-white'
                      : completed
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-500'
                  }`}
                >
                  {completed ? '✓' : s.id}
                </span>
                <span className="text-xs sm:text-sm font-semibold truncate">{s.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Step Card */}
      <div className="card p-6 sm:p-8 space-y-6">
        {/* STEP 1: PICKUP */}
        {step === 1 && (
          <div className="space-y-5 animate-fade-in">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <MapPin size={19} className="text-emerald-600" /> Bước 1: Thông tin lấy hàng
              </h2>
              <button
                type="button"
                onClick={() => setAddAddrModalType('PICKUP')}
                className="btn-secondary h-9 px-3 text-xs"
              >
                <Plus size={14} /> Thêm vào sổ địa chỉ
              </button>
            </div>

            {/* Pickup Method */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                Hình thức gửi hàng
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPickupMethod('DOOR_PICKUP')}
                  className={`p-3.5 rounded-xl border text-left transition-all ${
                    pickupMethod === 'DOOR_PICKUP'
                      ? 'border-[#FA7070] bg-[#FFF0F0]/60'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-sm font-semibold text-slate-900">Tài xế đến lấy tận nơi</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    SmartExpress điều phối tài xế đến điểm lấy hàng của bạn.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setPickupMethod('DROP_OFF_AT_HUB')}
                  className={`p-3.5 rounded-xl border text-left transition-all ${
                    pickupMethod === 'DROP_OFF_AT_HUB'
                      ? 'border-[#FA7070] bg-[#FFF0F0]/60'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-sm font-semibold text-slate-900">Tự mang ra bưu cục (Hub)</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Chủ động gửi hàng trực tiếp tại Hub SmartExpress gần nhất.
                  </p>
                </button>
              </div>
            </div>

            {/* Mode Switch */}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPickupMode('saved')}
                disabled={pickupAddresses.length === 0}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors disabled:opacity-40 ${
                  pickupMode === 'saved'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Chọn từ sổ địa chỉ ({pickupAddresses.length})
              </button>
              <button
                type="button"
                onClick={() => setPickupMode('manual')}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  pickupMode === 'manual'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Nhập địa chỉ mới
              </button>
            </div>

            {pickupMode === 'saved' ? (
              loadingAddresses ? (
                <div className="py-6 text-center text-sm text-slate-500">Đang tải sổ địa chỉ...</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {pickupAddresses.map((addr) => {
                    const selected = pickupAddressId === addr.id;
                    return (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => setPickupAddressId(addr.id)}
                        className={`p-4 rounded-xl border text-left transition-all ${
                          selected
                            ? 'border-[#FA7070] bg-[#FFF0F0]/60 ring-1 ring-[#FA7070]/30'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-sm font-bold text-slate-900">{addr.label}</span>
                          {addr.isDefault && (
                            <span className="badge bg-[#FFF0F0] text-[#D94A4A]">Mặc định</span>
                          )}
                        </div>
                        <p className="text-xs text-slate-700 font-medium">
                          {addr.contactName} · {addr.contactPhone}
                        </p>
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2">{formatAddr(addr)}</p>
                      </button>
                    );
                  })}
                </div>
              )
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tên người gửi <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      placeholder="Shop Minh Anh"
                      className="input-base text-sm"
                      id="co-sender-name"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Số điện thoại người gửi <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="tel"
                      value={senderPhone}
                      onChange={(e) => setSenderPhone(e.target.value)}
                      placeholder="0901234567"
                      className="input-base text-sm"
                      id="co-sender-phone"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Địa chỉ lấy hàng <span className="text-red-500">*</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={pickupAddress}
                      onChange={(e) => {
                        setPickupAddress(e.target.value);
                        setPickupLat(null);
                        setPickupLng(null);
                      }}
                      placeholder="VD: 12 Nguyễn Văn Bảo, Phường 4, Gò Vấp, TP.HCM"
                      className="input-base text-sm flex-1"
                      id="co-pickup-address"
                    />
                    <button
                      type="button"
                      onClick={() => setMapTarget('pickup')}
                      className="btn-secondary px-3.5 text-xs shrink-0"
                      id="btn-co-pickup-map"
                    >
                      <MapPin size={15} className="text-emerald-600" /> Chọn bản đồ
                    </button>
                  </div>
                  {pickupLat !== null && pickupLng !== null ? (
                    <p className="text-[11px] text-emerald-700 mt-1 flex items-center gap-1">
                      <CheckCircle2 size={12} /> Đã ghim GPS: {pickupLat.toFixed(6)},{' '}
                      {pickupLng.toFixed(6)}
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-400 mt-1">
                      Khuyến nghị ghim vị trí trên bản đồ để đảm bảo tọa độ chính xác.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 2: DELIVERY */}
        {step === 2 && (
          <div className="space-y-5 animate-fade-in">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <MapPin size={19} className="text-[#FA7070]" /> Bước 2: Thông tin người nhận & giao hàng
              </h2>
              <button
                type="button"
                onClick={() => setAddAddrModalType('DELIVERY')}
                className="btn-secondary h-9 px-3 text-xs"
              >
                <Plus size={14} /> Thêm vào sổ địa chỉ
              </button>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDeliveryMode('manual')}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  deliveryMode === 'manual'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Nhập người nhận mới
              </button>
              <button
                type="button"
                onClick={() => setDeliveryMode('saved')}
                disabled={deliveryAddresses.length === 0}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors disabled:opacity-40 ${
                  deliveryMode === 'saved'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Chọn từ sổ địa chỉ ({deliveryAddresses.length})
              </button>
            </div>

            {deliveryMode === 'saved' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {deliveryAddresses.map((addr) => {
                  const selected = deliveryAddressId === addr.id;
                  return (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => setDeliveryAddressId(addr.id)}
                      className={`p-4 rounded-xl border text-left transition-all ${
                        selected
                          ? 'border-[#FA7070] bg-[#FFF0F0]/60 ring-1 ring-[#FA7070]/30'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <p className="text-sm font-bold text-slate-900">{addr.label}</p>
                      <p className="text-xs text-slate-700 font-medium mt-0.5">
                        {addr.contactName} · {addr.contactPhone}
                      </p>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2">{formatAddr(addr)}</p>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tên người nhận <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={receiverName}
                      onChange={(e) => setReceiverName(e.target.value)}
                      placeholder="Trần Thị B"
                      className="input-base text-sm"
                      id="co-receiver-name"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Số điện thoại người nhận <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="tel"
                      value={receiverPhone}
                      onChange={(e) => setReceiverPhone(e.target.value)}
                      placeholder="0909876543"
                      className="input-base text-sm"
                      id="co-receiver-phone"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Địa chỉ giao hàng <span className="text-red-500">*</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={deliveryAddress}
                      onChange={(e) => {
                        setDeliveryAddress(e.target.value);
                        setDeliveryLat(null);
                        setDeliveryLng(null);
                      }}
                      placeholder="VD: 45 Lê Lợi, Bến Nghé, Quận 1, TP.HCM"
                      className="input-base text-sm flex-1"
                      id="co-delivery-address"
                    />
                    <button
                      type="button"
                      onClick={() => setMapTarget('delivery')}
                      className="btn-secondary px-3.5 text-xs shrink-0"
                      id="btn-co-delivery-map"
                    >
                      <MapPin size={15} className="text-[#FA7070]" /> Chọn bản đồ
                    </button>
                  </div>
                  {deliveryLat !== null && deliveryLng !== null ? (
                    <p className="text-[11px] text-emerald-700 mt-1 flex items-center gap-1">
                      <CheckCircle2 size={12} /> Đã ghim GPS: {deliveryLat.toFixed(6)},{' '}
                      {deliveryLng.toFixed(6)}
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-400 mt-1">
                      Nhấn &quot;Chọn bản đồ&quot; để ghim chính xác điểm giao hàng.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 3: PACKAGE & SERVICE */}
        {step === 3 && (
          <div className="space-y-5 animate-fade-in">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Package size={19} className="text-[#FA7070]" /> Bước 3: Thông tin kiện hàng & dịch vụ
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tên hàng hóa <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="VD: Áo thun thời trang, Tai nghe Bluetooth..."
                  maxLength={255}
                  className="input-base text-sm"
                  id="co-item-name"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Khối lượng (kg) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.01"
                  max="1000"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  className="input-base text-sm"
                  id="co-weight"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Thể tích ước tính (m³)
                </label>
                <input
                  type="number"
                  step="0.005"
                  min="0.001"
                  max="100"
                  value={volumeM3}
                  onChange={(e) => setVolumeM3(e.target.value)}
                  className="input-base text-sm"
                  id="co-volume"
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
                  id="co-cod"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Tiền hàng thu hộ thuộc về Shop (không bao gồm cước ship).
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Giá trị khai báo hàng hóa (₫)
                </label>
                <input
                  type="number"
                  min="0"
                  step="10000"
                  value={declaredValue}
                  onChange={(e) => setDeclaredValue(e.target.value)}
                  className="input-base text-sm"
                  id="co-declared"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Áp dụng bảo hiểm hàng hóa khi vượt ngưỡng theo bảng giá.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Gói dịch vụ
                </label>
                <select
                  value={serviceType}
                  onChange={(e) => setServiceType(e.target.value as ServiceType)}
                  className="input-base text-sm"
                  id="co-service-type"
                >
                  <option value="STANDARD">Tiêu chuẩn (STANDARD)</option>
                  <option value="EXPRESS">Hỏa tốc (EXPRESS)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Người thanh toán cước
                </label>
                <select
                  value={feePayer}
                  onChange={(e) => setFeePayer(e.target.value as FeePayer)}
                  className="input-base text-sm"
                  id="co-fee-payer"
                >
                  <option value="SENDER">Người gửi (Shop) trả cước</option>
                  <option value="RECEIVER">Người nhận trả cước khi giao</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mô tả hàng hóa & Ghi chú giao hàng
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="VD: Hàng dễ vỡ, gọi trước khi giao 15 phút, cho xem hàng..."
                  maxLength={1000}
                  className="w-full p-3 bg-white border-[1.5px] border-gray-200 rounded-xl text-sm text-gray-800 focus:outline-none focus:border-[#FA7070]"
                  id="co-notes"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: LIVE ESTIMATE & CONFIRM */}
        {step === 4 && (
          <div className="space-y-5 animate-fade-in">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Calculator size={19} className="text-[#FA7070]" /> Bước 4: Báo giá từ máy chủ & Xác nhận
              </h2>
              <button
                type="button"
                onClick={() => void runServerEstimate()}
                disabled={estimating}
                className="btn-secondary h-9 px-3 text-xs"
              >
                {estimating ? <Loader2 size={13} className="animate-spin" /> : 'Tính lại cước'}
              </button>
            </div>

            {/* Route Preview Map */}
            {(previewPickup || previewDelivery) && (
              <RoutePreviewMap pickup={previewPickup} delivery={previewDelivery} height="240px" />
            )}

            {/* Summary */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <p className="text-xs font-semibold text-emerald-700">Lấy hàng ({pickupMethod})</p>
                <p className="font-semibold text-slate-900">
                  {pickupMode === 'saved' && selectedPickupAddr
                    ? `${selectedPickupAddr.contactName} · ${selectedPickupAddr.contactPhone}`
                    : `${senderName} · ${senderPhone}`}
                </p>
                <p className="text-xs text-slate-600">
                  {pickupMode === 'saved' && selectedPickupAddr
                    ? formatAddr(selectedPickupAddr)
                    : pickupAddress}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <p className="text-xs font-semibold text-[#D94A4A]">Giao hàng</p>
                <p className="font-semibold text-slate-900">
                  {deliveryMode === 'saved' && selectedDeliveryAddr
                    ? `${selectedDeliveryAddr.contactName} · ${selectedDeliveryAddr.contactPhone}`
                    : `${receiverName} · ${receiverPhone}`}
                </p>
                <p className="text-xs text-slate-600">
                  {deliveryMode === 'saved' && selectedDeliveryAddr
                    ? formatAddr(selectedDeliveryAddr)
                    : deliveryAddress}
                </p>
              </div>
            </div>

            {estimating ? (
              <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center gap-2.5 text-sm text-slate-600">
                <Loader2 size={18} className="animate-spin text-[#FA7070]" />
                Đang tính cước vận chuyển từ bảng giá SmartExpress...
              </div>
            ) : estimate ? (
              <div className="p-5 rounded-2xl bg-white border-2 border-slate-200 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="badge bg-[#FFF0F0] text-[#D94A4A]">
                      {estimate.ruleName} · {estimate.ruleCode}
                    </span>
                    {estimate.pickupDepot && estimate.deliveryDepot && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/70">
                        {estimate.pickupDepot.name}
                        {estimate.pickupDepot.id !== estimate.deliveryDepot.id
                          ? ` → ${estimate.deliveryDepot.name}`
                          : ''}
                        {' • '}
                        {estimate.routeScope === 'INTER_REGION'
                          ? 'Liên miền'
                          : estimate.routeScope === 'INTRA_REGION'
                            ? 'Nội miền / Liên Hub'
                            : 'Nội Hub'}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-slate-600 flex items-center gap-1.5">
                    <Navigation size={13} className="text-[#FA7070]" />
                    <strong>{estimate.distanceKm} km</strong> (
                    {estimate.distanceSource === 'OSRM_DRIVING'
                      ? 'Khoảng cách đường bộ OSRM'
                      : estimate.distanceSource === 'HAVERSINE_NATIONWIDE'
                        ? 'Tuyến đường dài toàn quốc (Haversine)'
                        : 'Ước tính dự phòng Haversine × 1.35'}
                    )
                  </span>
                </div>

                {estimate.isFallbackDistance && (
                  <div
                    className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2"
                    id="fallback-distance-banner"
                  >
                    <Info size={16} className="shrink-0 mt-0.5 text-amber-600" />
                    <span>
                      <strong>Lưu ý khoảng cách dự phòng:</strong> Khoảng cách hiện đang được ước tính bằng phương pháp dự phòng (Haversine × 1.35) do dịch vụ định tuyến bản đồ tạm thời chậm phản hồi ({estimate.fallbackReason}).
                    </span>
                  </div>
                )}

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>Cước cơ bản</span>
                    <span className="font-medium text-slate-900">{formatVnd(estimate.baseFee)}</span>
                  </div>
                  {estimate.extraWeightFee > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Phụ phí vượt cân nặng</span>
                      <span className="font-medium text-slate-900">
                        +{formatVnd(estimate.extraWeightFee)}
                      </span>
                    </div>
                  )}
                  {estimate.extraDistanceFee > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Phụ phí vượt khoảng cách</span>
                      <span className="font-medium text-slate-900">
                        +{formatVnd(estimate.extraDistanceFee)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-700 font-semibold pt-2 border-t border-slate-100">
                    <span>Cước vận chuyển</span>
                    <span id="est-delivery-fee">{formatVnd(estimate.deliveryFee)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Phí bảo hiểm hàng hóa</span>
                    <span className="font-medium text-slate-900" id="est-insurance-fee">
                      {formatVnd(estimate.insuranceFee)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-500 text-xs">
                    <span>
                      Phí hoàn hàng dự kiến ({Math.round(estimate.returnFeeRate * 100)}% cước nếu hoàn)
                    </span>
                    <span id="est-return-fee">{formatVnd(estimate.estimatedReturnFee)}</span>
                  </div>
                  <div className="flex justify-between items-center pt-3 border-t border-slate-200">
                    <div>
                      <p className="font-bold text-slate-900">Tổng tiền tài xế thu của người nhận</p>
                      <p className="text-xs text-slate-500">
                        {feePayer === 'RECEIVER'
                          ? 'Gồm tiền hàng COD + cước vận chuyển + bảo hiểm'
                          : 'Chỉ thu tiền hàng COD (Shop chịu cước vận chuyển)'}
                      </p>
                    </div>
                    <span
                      className="text-xl font-extrabold text-[#D94A4A]"
                      id="est-driver-collect"
                    >
                      {formatVnd(estimate.driverCollectAmount)}
                    </span>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* Error Display */}
        {stepError && (
          <div
            className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 space-y-2"
            role="alert"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle size={17} className="shrink-0 mt-0.5 text-red-600" />
              <p>{stepError}</p>
            </div>
            {errorCode === 'GEOCODING_FAILED' && (
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setPickupMode('manual');
                    setMapTarget('pickup');
                  }}
                  className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-red-600 text-white hover:bg-red-700"
                >
                  Ghim lại điểm lấy hàng
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep(2);
                    setDeliveryMode('manual');
                    setMapTarget('delivery');
                  }}
                  className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-800 text-white hover:bg-slate-900"
                >
                  Ghim lại điểm giao hàng
                </button>
              </div>
            )}
          </div>
        )}

        {/* Wizard Footer Navigation */}
        <div className="flex items-center justify-between pt-4 border-t border-slate-100">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => {
                setStep((s) => Math.max(1, s - 1));
                setStepError(null);
              }}
              className="btn-secondary h-11 px-5 text-sm"
              id="btn-wizard-prev"
            >
              <ArrowLeft size={16} /> Quay lại
            </button>
          ) : (
            <Link href="/portal/orders" className="btn-secondary h-11 px-5 text-sm">
              Hủy
            </Link>
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={() => void handleNext()}
              className="btn-primary h-11 px-6 text-sm"
              id="btn-wizard-next"
            >
              {step === 3 ? 'Tính phí vận chuyển' : 'Tiếp tục'} <ArrowRight size={16} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleConfirmOrder()}
              disabled={submitting || estimating || !estimate}
              className="btn-primary h-11 px-6 text-sm disabled:opacity-60"
              id="btn-confirm-create-order"
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" /> Đang tạo đơn...
                </>
              ) : (
                <>
                  <Truck size={16} /> Xác nhận đặt đơn
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Map Picker Modal */}
      {mapTarget && (
        <MapPickerModal
          initialLat={
            mapTarget === 'pickup'
              ? pickupLat ?? 10.822205
              : deliveryLat ?? 10.77212
          }
          initialLng={
            mapTarget === 'pickup'
              ? pickupLng ?? 106.687498
              : deliveryLng ?? 106.69834
          }
          title={
            mapTarget === 'pickup'
              ? 'Chọn tọa độ điểm lấy hàng'
              : 'Chọn tọa độ điểm giao hàng'
          }
          onConfirm={(lat, lng, addr) => {
            if (mapTarget === 'pickup') {
              setPickupLat(lat);
              setPickupLng(lng);
              if (!pickupAddress.trim() && addr) setPickupAddress(addr);
            } else {
              setDeliveryLat(lat);
              setDeliveryLng(lng);
              if (!deliveryAddress.trim() && addr) setDeliveryAddress(addr);
            }
            setMapTarget(null);
          }}
          onClose={() => setMapTarget(null)}
        />
      )}

      {/* Quick Add Address Modal */}
      {addAddrModalType && (
        <AddressFormModal
          defaultType={addAddrModalType}
          onSaved={async (saved) => {
            const target = addAddrModalType;
            setAddAddrModalType(null);
            toast.success(`Đã lưu "${saved.label}" vào sổ địa chỉ`);
            await loadAddresses({ id: saved.id, target });
          }}
          onClose={() => setAddAddrModalType(null)}
        />
      )}
    </div>
  );
}
