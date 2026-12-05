'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Zap,
  User as UserIcon,
  Phone,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { isValidEmail, isValidVnPhone, getHomeRouteForRole } from '@/lib/validators';

export default function RegisterPage() {
  const router = useRouter();
  const { registerCustomer, isAuthenticated, isLoading, currentUser } = useApp();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isLoading && isAuthenticated && currentUser) {
      router.replace(getHomeRouteForRole(currentUser.role));
    }
  }, [isLoading, isAuthenticated, currentUser, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError('');

    const trimmedName = fullName.trim();
    const trimmedPhone = phone.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      setError('Họ và tên không được để trống.');
      return;
    }
    if (!isValidVnPhone(trimmedPhone)) {
      setError(
        'Số điện thoại Việt Nam không hợp lệ (10 số bắt đầu bằng 03, 05, 07, 08, 09 hoặc +84).',
      );
      return;
    }
    if (trimmedEmail && !isValidEmail(trimmedEmail)) {
      setError('Địa chỉ email không đúng định dạng.');
      return;
    }
    if (password.length < 6) {
      setError('Mật khẩu phải có ít nhất 6 ký tự.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setLoading(true);
    const res = await registerCustomer({
      fullName: trimmedName,
      phone: trimmedPhone,
      ...(trimmedEmail ? { email: trimmedEmail } : {}),
      password,
    });
    setLoading(false);

    if (res.ok) {
      router.replace('/portal/orders');
    } else {
      setError(res.error || 'Đăng ký tài khoản thất bại. Vui lòng thử lại.');
    }
  };

  return (
    <div className="min-h-screen flex">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex flex-col flex-1 relative overflow-hidden bg-gradient-to-br from-slate-900 via-slate-800 to-[#8B2626] text-white px-12 py-10">
        <Link href="/" className="flex items-center gap-3 w-fit">
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
            <Zap size={22} className="text-[#FA7070]" />
          </div>
          <div>
            <p className="font-extrabold text-base tracking-wide">SMARTEXPRESS</p>
            <p className="text-white/60 text-xs">Cổng khách hàng gửi hàng</p>
          </div>
        </Link>

        <div className="flex-1 flex flex-col justify-center max-w-md space-y-6">
          <h2 className="text-4xl font-extrabold leading-tight">
            Tạo tài khoản gửi hàng chỉ trong <span className="text-[#FA7070]">30 giây</span>.
          </h2>
          <p className="text-slate-300 text-sm leading-relaxed">
            Đăng ký miễn phí bằng số điện thoại để lưu sổ địa chỉ, ước tính cước vận chuyển minh bạch và quản lý toàn bộ vận đơn của bạn.
          </p>
          <ul className="space-y-3 text-sm text-slate-200">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 size={17} className="text-emerald-400 shrink-0" />
              Không bắt buộc email khi đăng ký
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 size={17} className="text-emerald-400 shrink-0" />
              Lưu nhiều địa chỉ kho lấy hàng & đặt mặc định
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 size={17} className="text-emerald-400 shrink-0" />
              Theo dõi hành trình & ảnh POD giao hàng trực tuyến
            </li>
          </ul>
        </div>

        <p className="text-xs text-slate-400">© 2026 SmartExpress · IUH Logistics.</p>
      </div>

      {/* Right Form Panel */}
      <div className="w-full lg:w-[500px] xl:w-[540px] flex items-center justify-center p-6 sm:p-8 bg-[#F5F6F8]">
        <div className="w-full max-w-md">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 mb-5"
          >
            <ArrowLeft size={14} /> Về trang chủ SmartExpress
          </Link>

          <div className="card p-7 sm:p-8 animate-fade-in">
            <div className="mb-6">
              <h1 className="text-2xl font-bold text-slate-900">Đăng ký tài khoản</h1>
              <p className="text-sm text-slate-500 mt-1">
                Tạo tài khoản khách hàng / chủ Shop gửi hàng.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="reg-fullname" className="block text-sm font-medium text-slate-700 mb-1">
                  Họ và tên <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <UserIcon
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                  />
                  <input
                    id="reg-fullname"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nguyễn Văn A / Shop Minh Anh"
                    required
                    maxLength={100}
                    className="input-base pl-10"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-phone" className="block text-sm font-medium text-slate-700 mb-1">
                  Số điện thoại <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Phone
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                  />
                  <input
                    id="reg-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0901234567"
                    required
                    className="input-base pl-10"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-email" className="block text-sm font-medium text-slate-700 mb-1">
                  Email <span className="text-xs font-normal text-slate-400">(không bắt buộc)</span>
                </label>
                <div className="relative">
                  <Mail
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                  />
                  <input
                    id="reg-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="shop@example.com"
                    maxLength={150}
                    className="input-base pl-10"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-password" className="block text-sm font-medium text-slate-700 mb-1">
                    Mật khẩu <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock
                      size={16}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                    />
                    <input
                      id="reg-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Tối thiểu 6 ký tự"
                      required
                      minLength={6}
                      className="input-base pl-10 pr-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      aria-label="Hiện/ẩn mật khẩu"
                    >
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-confirm-password"
                    className="block text-sm font-medium text-slate-700 mb-1"
                  >
                    Xác nhận mật khẩu <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock
                      size={16}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                    />
                    <input
                      id="reg-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Nhập lại mật khẩu"
                      required
                      minLength={6}
                      className="input-base pl-10"
                    />
                  </div>
                </div>
              </div>

              {error && (
                <div
                  className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700"
                  role="alert"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="btn-primary w-full justify-center disabled:opacity-60"
                id="btn-register-submit"
              >
                {loading ? (
                  <>
                    <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin-slow" />
                    Đang tạo tài khoản...
                  </>
                ) : (
                  <>
                    Đăng ký ngay <ArrowRight size={16} />
                  </>
                )}
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-100 text-center text-sm text-slate-600">
              Đã có tài khoản?{' '}
              <Link
                href="/login"
                className="font-semibold text-[#FA7070] hover:text-[#E85D5D] hover:underline"
                id="link-go-login"
              >
                Đăng nhập
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
