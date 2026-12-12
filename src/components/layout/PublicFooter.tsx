import Link from 'next/link';
import { Zap, MapPin, Phone, Mail, Clock } from 'lucide-react';

export function PublicFooter() {
  return (
    <footer className="bg-slate-900 text-slate-300 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {/* Brand */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FA7070] to-[#C0392B] flex items-center justify-center">
                <Zap size={18} className="text-white" />
              </div>
              <div>
                <p className="font-bold text-white text-base">SmartExpress</p>
                <p className="text-xs text-slate-400">IUH Logistics Platform</p>
              </div>
            </div>
            <p className="text-sm text-slate-400 leading-relaxed">
              Nền tảng giao nhận hàng hóa 3PL toàn quốc đa Hub với công cụ tính cước minh bạch, trung chuyển liên kho và theo dõi hành trình thời gian thực.
            </p>
          </div>

          {/* Services */}
          <div>
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider mb-3">
              Dịch vụ
            </h3>
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/pricing" className="hover:text-[#FA7070] transition-colors">
                  Giao hàng Tiêu chuẩn toàn quốc
                </Link>
              </li>
              <li>
                <Link href="/pricing" className="hover:text-[#FA7070] transition-colors">
                  Giao hàng Hỏa tốc trong ngày
                </Link>
              </li>
              <li>
                <Link href="/portal/create-order" className="hover:text-[#FA7070] transition-colors">
                  Lấy hàng tận nơi & Thu hộ COD
                </Link>
              </li>
              <li>
                <Link href="/track" className="hover:text-[#FA7070] transition-colors">
                  Tra cứu hành trình vận đơn
                </Link>
              </li>
            </ul>
          </div>

          {/* Customer Portal */}
          <div>
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider mb-3">
              Khách hàng & Shop
            </h3>
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/register" className="hover:text-[#FA7070] transition-colors">
                  Đăng ký tài khoản gửi hàng
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-[#FA7070] transition-colors">
                  Đăng nhập hệ thống
                </Link>
              </li>
              <li>
                <Link href="/portal/orders" className="hover:text-[#FA7070] transition-colors">
                  Quản lý đơn hàng của tôi
                </Link>
              </li>
              <li>
                <Link href="/portal/addresses" className="hover:text-[#FA7070] transition-colors">
                  Quản lý sổ địa chỉ
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider mb-3">
              Trung tâm hỗ trợ
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li className="flex items-start gap-2">
                <MapPin size={16} className="text-[#FA7070] shrink-0 mt-0.5" />
                <span>Hệ thống Hub toàn quốc: TP.HCM · Hà Nội · Đà Nẵng · Nha Trang · Gia Lai · Cần Thơ</span>
              </li>
              <li className="flex items-center gap-2">
                <Phone size={15} className="text-[#FA7070] shrink-0" />
                <span>028 3800 0999</span>
              </li>
              <li className="flex items-center gap-2">
                <Mail size={15} className="text-[#FA7070] shrink-0" />
                <span>support@smartexpress.vn</span>
              </li>
              <li className="flex items-center gap-2">
                <Clock size={15} className="text-[#FA7070] shrink-0" />
                <span>07:30 – 21:00 (Thứ 2 – Chủ nhật)</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <p>© 2026 SmartExpress – IUH Logistics. Tất cả quyền được bảo lưu.</p>
          <p>Dịch vụ giao nhận 3PL toàn quốc · Trung chuyển liên Hub Bắc – Trung – Nam</p>
        </div>
      </div>
    </footer>
  );
}
