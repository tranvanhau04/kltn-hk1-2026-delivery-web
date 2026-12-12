'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Search,
  Truck,
  Zap,
  ShieldCheck,
  MapPin,
  Clock,
  CheckCircle2,
  Package,
  BookOpen,
} from 'lucide-react';
import { QuickPricingWidget } from '@/components/pricing/QuickPricingWidget';
import { useApp } from '@/context/AppContext';

const SERVICES = [
  {
    icon: Truck,
    title: 'Giao hàng Tiêu chuẩn (STANDARD)',
    desc: 'Tối ưu chi phí cho shop online và cá nhân gửi hàng nội thành, nội miền và liên miền toàn quốc.',
    badge: 'Tiết kiệm',
    accent: 'bg-sky-50 text-sky-600',
  },
  {
    icon: Zap,
    title: 'Giao hàng Hỏa tốc (EXPRESS)',
    desc: 'Ưu tiên lấy hàng tận nơi, trung chuyển nhanh liên Hub và điều phối giao hàng tốc độ cao trên toàn quốc.',
    badge: 'Ưu tiên nhanh',
    accent: 'bg-[#FFF0F0] text-[#FA7070]',
  },
  {
    icon: ShieldCheck,
    title: 'Thu hộ COD & Bảo hiểm hàng hóa',
    desc: 'Minh bạch tiền hàng, cước vận chuyển và bảo hiểm hàng giá trị cao với lịch sử đối soát rõ ràng.',
    badge: 'An toàn',
    accent: 'bg-emerald-50 text-emerald-600',
  },
];

const FEATURES = [
  {
    icon: MapPin,
    title: 'Định vị chính xác OpenStreetMap',
    desc: 'Ghim tọa độ lấy và giao hàng trực tiếp trên bản đồ, tránh sai địa chỉ và tính khoảng cách đường bộ chuẩn.',
  },
  {
    icon: BookOpen,
    title: 'Sổ địa chỉ đa điểm thông minh',
    desc: 'Lưu sẵn địa chỉ kho lấy hàng và khách quen, đặt địa chỉ mặc định để tạo đơn chỉ trong vài giây.',
  },
  {
    icon: Clock,
    title: 'Theo dõi hành trình minh bạch',
    desc: 'Cập nhật từng mốc trạng thái từ lúc tạo đơn, tài xế lấy hàng, nhập Hub đến ảnh xác nhận giao (POD).',
  },
  {
    icon: CheckCircle2,
    title: 'Đóng băng bảng giá khi tạo đơn',
    desc: 'Hệ thống tính cước tự động từ bảng giá hiệu lực và lưu snapshot cố định cho từng vận đơn.',
  },
];

const STEPS = [
  {
    step: '01',
    title: 'Đăng ký & Lưu sổ địa chỉ',
    desc: 'Tạo tài khoản bằng số điện thoại và lưu địa chỉ kho gửi hàng mặc định.',
  },
  {
    step: '02',
    title: 'Tạo đơn & Xem cước tức thì',
    desc: 'Chọn điểm lấy/giao, nhập thông tin kiện hàng và xem báo giá chi tiết trước khi xác nhận.',
  },
  {
    step: '03',
    title: 'Tài xế đến lấy & Nhập Hub',
    desc: 'Điều phối viên phân công tài xế lấy hàng tận nơi hoặc bạn tự mang kiện ra bưu cục gần nhất.',
  },
  {
    step: '04',
    title: 'Giao hàng & Theo dõi POD',
    desc: 'Hệ thống tối ưu tuyến giao đến người nhận, cập nhật ảnh xác nhận và tra cứu công khai mọi lúc.',
  },
];

export default function LandingPage() {
  const router = useRouter();
  const { currentUser } = useApp();
  const [trackingCode, setTrackingCode] = useState('');

  const createOrderHref =
    currentUser?.role === 'CUSTOMER' ? '/portal/create-order' : '/register';

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = trackingCode.trim();
    if (!cleaned) {
      router.push('/track');
      return;
    }
    router.push(`/track?code=${encodeURIComponent(cleaned)}`);
  };

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-slate-900 via-slate-800 to-[#8B2626] text-white">
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-[#FA7070]/15 blur-3xl pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs font-medium text-rose-100">
                <Zap size={14} className="text-[#FA7070]" />
                <span>Nền tảng giao nhận 3PL Toàn quốc · Mạng lưới Hub Bắc – Trung – Nam</span>
              </div>
              <h1 className="text-3xl sm:text-5xl font-extrabold leading-tight tracking-tight">
                Gửi hàng nhanh gọn,{' '}
                <span className="text-[#FA7070]">minh bạch cước phí</span> trên từng cây số.
              </h1>
              <p className="text-slate-300 text-base sm:text-lg max-w-2xl leading-relaxed">
                SmartExpress giúp chủ shop và khách hàng tự tạo vận đơn trực tuyến, tính phí tự động theo khoảng cách thực tế, quản lý sổ địa chỉ và theo dõi hành trình giao nhận mọi lúc mọi nơi.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href={createOrderHref}
                  className="btn-primary h-12 px-6 text-sm sm:text-base"
                  id="hero-cta-create-order"
                >
                  Đặt đơn ngay <ArrowRight size={18} />
                </Link>
                <Link
                  href="/track"
                  className="inline-flex items-center gap-2 h-12 px-6 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold text-sm sm:text-base transition-colors"
                  id="hero-cta-track"
                >
                  <Search size={17} /> Tra cứu vận đơn
                </Link>
              </div>
            </div>

            {/* Quick Track Card inside Hero */}
            <div className="lg:col-span-5" id="quick-track">
              <div className="bg-white text-slate-900 rounded-2xl p-6 sm:p-7 shadow-2xl border border-slate-100">
                <div className="flex items-center gap-2.5 mb-3">
                  <div className="w-9 h-9 rounded-xl bg-[#FFF0F0] text-[#FA7070] flex items-center justify-center">
                    <Package size={18} />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Tra cứu vận đơn nhanh</h2>
                    <p className="text-xs text-slate-500">Không cần đăng nhập · Bảo vệ thông tin cá nhân</p>
                  </div>
                </div>
                <form onSubmit={handleTrackSubmit} className="space-y-3 mt-4">
                  <div className="relative">
                    <Search
                      size={16}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      type="text"
                      value={trackingCode}
                      onChange={(e) => setTrackingCode(e.target.value)}
                      placeholder="Nhập mã vận đơn (VD: ORD-20261204-XXXXXX)"
                      className="input-base pl-10 text-sm"
                      id="hero-track-input"
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn-primary w-full justify-center"
                    id="hero-track-submit"
                  >
                    Kiểm tra hành trình <ArrowRight size={16} />
                  </button>
                </form>
                <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-3 gap-2 text-center">
                  <div>
                    <p className="text-lg font-bold text-slate-900">10 Hub</p>
                    <p className="text-[11px] text-slate-500">Phủ Bắc – Trung – Nam</p>
                  </div>
                  <div>
                    <p className="text-lg font-bold text-slate-900">Toàn quốc</p>
                    <p className="text-[11px] text-slate-500">Trung chuyển liên kho</p>
                  </div>
                  <div>
                    <p className="text-lg font-bold text-slate-900">100%</p>
                    <p className="text-[11px] text-slate-500">Minh bạch cước</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Services Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#FA7070] mb-2">
            Dịch vụ giao nhận
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
            Linh hoạt theo nhu cầu của từng đơn hàng
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {SERVICES.map((svc) => {
            const Icon = svc.icon;
            return (
              <div key={svc.title} className="card p-6 flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${svc.accent}`}>
                    <Icon size={22} />
                  </div>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                    {svc.badge}
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900 mb-2">{svc.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed flex-1">{svc.desc}</p>
                <Link
                  href="/pricing"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#FA7070] hover:text-[#D94A4A] mt-4"
                >
                  Xem bảng giá <ArrowRight size={14} />
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      {/* Quick Pricing Section */}
      <section className="bg-white border-y border-slate-200/70 py-16" id="quick-pricing">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-8">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#FA7070] mb-2">
              Báo giá tức thì
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
              Tra cứu cước phí chính xác trước khi tạo đơn
            </h2>
          </div>
          <QuickPricingWidget compact />
        </div>
      </section>

      {/* Features Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#FA7070] mb-2">
            Tính năng nổi bật
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
            Thiết kế tối ưu cho chủ Shop và khách gửi hàng
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <div key={feat.title} className="card p-5">
                <div className="w-10 h-10 rounded-xl bg-[#FFF0F0] text-[#FA7070] flex items-center justify-center mb-3.5">
                  <Icon size={19} />
                </div>
                <h3 className="text-sm font-bold text-slate-900 mb-1.5">{feat.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{feat.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How It Works */}
      <section className="bg-slate-900 text-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#FA7070] mb-2">
              Quy trình đơn giản
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold">
              Gửi hàng chỉ với 4 bước
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {STEPS.map((s) => (
              <div
                key={s.step}
                className="rounded-2xl bg-white/5 border border-white/10 p-6 space-y-3"
              >
                <span className="inline-block text-2xl font-extrabold text-[#FA7070]">
                  {s.step}
                </span>
                <h3 className="text-base font-bold text-white">{s.title}</h3>
                <p className="text-sm text-slate-300 leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
          <div className="mt-10 text-center">
            <Link
              href={createOrderHref}
              className="btn-primary h-12 px-8 text-base"
            >
              Bắt đầu gửi hàng ngay <ArrowRight size={18} />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
