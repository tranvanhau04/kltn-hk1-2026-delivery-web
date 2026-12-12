'use client';

import React, { Suspense, useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Eye,
  EyeOff,
  Zap,
  Package,
  Route,
  Navigation,
  User as UserIcon,
  Mail,
  Lock,
  ArrowRight,
  X,
  ArrowLeft,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { forgotPassword } from '@/lib/api';
import { getHomeRouteForRole, isSafePortalRedirect } from '@/lib/validators';

function ForgotPasswordModal({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState<'email' | 'sent'>('email');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await forgotPassword(email);
      setStep('sent');
    } catch (err: unknown) {
      setError((err as Error).message || 'Lỗi gửi yêu cầu');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(8px)' }}
    >
      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-[0_24px_64px_rgba(0,0,0,0.2)] animate-scale-in p-8">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 flex items-center justify-center w-8 h-8 rounded-lg text-gray-400 hover:bg-gray-100 transition-colors"
          aria-label="Đóng"
        >
          <X size={18} />
        </button>

        {step === 'email' ? (
          <>
            <div className="w-12 h-12 rounded-2xl bg-[#FFF0F0] flex items-center justify-center mb-4">
              <Lock size={22} className="text-[#FA7070]" />
            </div>
            <h2 className="text-xl font-bold text-gray-900 mb-1">Quên mật khẩu?</h2>
            <p className="text-sm text-gray-500 mb-6">
              Nhập email đã đăng ký của bạn để nhận liên kết đặt lại mật khẩu.
            </p>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Địa chỉ email
                </label>
                <div className="relative flex items-center">
                  <Mail
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400"
                  />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    required
                    className="input-base pl-11 w-full"
                    id="forgot-email"
                  />
                </div>
              </div>
              {error && <p className="text-xs text-red-500">{error}</p>}
              <button
                type="submit"
                disabled={loading}
                className="btn-primary w-full justify-center disabled:opacity-60"
              >
                {loading ? (
                  <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin-slow" />
                ) : (
                  <>
                    Gửi liên kết đặt lại <ArrowRight size={16} />
                  </>
                )}
              </button>
            </form>
          </>
        ) : (
          <div className="text-center py-4">
            <div className="w-16 h-16 rounded-full bg-green-50 flex items-center justify-center mx-auto mb-4">
              <Mail size={28} className="text-green-500" />
            </div>
            <h2 className="text-xl font-bold text-gray-900 mb-2">Email đã được gửi!</h2>
            <p className="text-sm text-gray-500 mb-6">
              Kiểm tra hộp thư của <strong>{email}</strong> và làm theo hướng dẫn.
            </p>
            <button onClick={onClose} className="btn-primary w-full justify-center">
              Quay lại đăng nhập
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const FEATURES = [
  { icon: <Package size={20} />, text: 'Tạo đơn gửi hàng nhanh & quản lý sổ địa chỉ' },
  { icon: <Route size={20} />, text: 'Tối ưu tuyến giao nhận nội vùng đa Hub' },
  { icon: <Navigation size={20} />, text: 'Theo dõi hành trình & ảnh POD minh bạch' },
];

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { loginWithResult, currentUser, isAuthenticated, isLoading, logout } = useApp();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [driverNotice, setDriverNotice] = useState(false);
  const [showForgot, setShowForgot] = useState(false);

  const redirectParam = searchParams.get('redirect');

  useEffect(() => {
    if (isLoading || !isAuthenticated || !currentUser) return;
    if (currentUser.role === 'DRIVER') {
      setDriverNotice(true);
      return;
    }
    if (currentUser.role === 'CUSTOMER') {
      const safePortal = isSafePortalRedirect(redirectParam);
      router.replace(safePortal || '/portal/orders');
      return;
    }
    router.replace(getHomeRouteForRole(currentUser.role));
  }, [isLoading, isAuthenticated, currentUser, redirectParam, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setDriverNotice(false);

    if (!identifier.trim() || !password) {
      setError('Vui lòng nhập số điện thoại/email và mật khẩu.');
      return;
    }

    setLoading(true);
    const result = await loginWithResult(identifier, password);
    setLoading(false);

    if (result.ok && result.user) {
      if (result.user.role === 'DRIVER') {
        setDriverNotice(true);
        return;
      }
      if (result.user.role === 'CUSTOMER') {
        const safePortal = isSafePortalRedirect(redirectParam);
        router.replace(safePortal || '/portal/orders');
      } else {
        router.replace(getHomeRouteForRole(result.user.role));
      }
    } else {
      setError(
        result.error === 'Invalid credentials'
          ? 'Số điện thoại/email hoặc mật khẩu không chính xác.'
          : result.error || 'Đăng nhập thất bại. Vui lòng thử lại.',
      );
    }
  };

  return (
    <div className="min-h-screen flex">
      {/* Left Hero Panel */}
      <div className="hidden lg:flex flex-col flex-1 relative overflow-hidden bg-gradient-to-br from-[#8B2626] via-[#C0392B] to-[#FA7070]">
        <div className="absolute -top-20 -left-20 w-80 h-80 rounded-full bg-white/5" />
        <div className="absolute top-40 -right-32 w-64 h-64 rounded-full bg-white/5" />
        <div className="absolute bottom-0 right-0 w-96 h-96 rounded-full bg-black/10" />

        <div className="relative z-10 flex flex-col h-full px-12 py-10">
          <Link href="/" className="flex items-center gap-3 w-fit">
            <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-white/20">
              <Zap size={22} className="text-white" />
            </div>
            <div>
              <p className="text-white font-extrabold text-base tracking-wide">SMARTEXPRESS</p>
              <p className="text-white/70 text-xs">IUH Logistics Platform</p>
            </div>
          </Link>

          <div className="flex-1 flex flex-col justify-center">
            <p className="text-white/75 text-sm mb-4 uppercase tracking-widest">
              Nền tảng giao nhận hàng hóa
            </p>
            <h2 className="text-4xl xl:text-5xl font-extrabold text-white leading-tight mb-6">
              Precision in<br />
              <span className="text-white/85">every movement.</span>
            </h2>
            <p className="text-white/80 text-base leading-relaxed max-w-sm mb-10">
              Đăng nhập bằng số điện thoại hoặc email để quản lý vận đơn, sổ địa chỉ và theo dõi giao nhận theo thời gian thực.
            </p>

            <div className="space-y-3">
              {FEATURES.map((f, i) => (
                <div key={i} className="flex items-center gap-3">
                  <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-white/15 text-white shrink-0">
                    {f.icon}
                  </div>
                  <span className="text-white/85 text-sm">{f.text}</span>
                </div>
              ))}
            </div>
          </div>

          <p className="text-white/50 text-xs">© 2026 SmartExpress · IUH Logistics.</p>
        </div>
      </div>

      {/* Right Auth Panel */}
      <div className="w-full lg:w-[480px] xl:w-[520px] flex items-center justify-center p-6 sm:p-8 bg-[#F5F6F8]">
        <div className="w-full max-w-sm">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 mb-5"
          >
            <ArrowLeft size={14} /> Về trang chủ SmartExpress
          </Link>

          <div className="card p-7 sm:p-8 animate-fade-in">
            <div className="mb-6">
              <h1 className="text-2xl font-bold text-gray-900">Đăng nhập</h1>
              <p className="text-sm text-gray-500 mt-1">
                Sử dụng số điện thoại hoặc email đã đăng ký.
              </p>
            </div>

            {driverNotice && (
              <div className="mb-5 p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                <p className="font-semibold">Tài khoản Tài xế (DRIVER)</p>
                <p>
                  Vui lòng sử dụng ứng dụng di động <strong>SmartExpress Driver App</strong> để nhận tuyến và giao hàng.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setDriverNotice(false);
                  }}
                  className="text-xs font-semibold text-amber-800 underline"
                >
                  Đăng xuất và dùng tài khoản khác
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-identifier"
                  className="block text-sm font-medium text-gray-700 mb-1.5"
                >
                  Số điện thoại hoặc Email
                </label>
                <div className="relative flex items-center">
                  <UserIcon
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400"
                  />
                  <input
                    id="login-identifier"
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="0901234567 hoặc email@example.com"
                    required
                    autoComplete="username"
                    className="input-base pl-11 w-full"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="login-password" className="text-sm font-medium text-gray-700">
                    Mật khẩu
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowForgot(true)}
                    className="text-xs text-[#FA7070] hover:text-[#E85D5D] font-medium hover:underline"
                    id="btn-forgot-password"
                  >
                    Quên mật khẩu?
                  </button>
                </div>
                <div className="relative flex items-center">
                  <Lock
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400"
                  />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    autoComplete="current-password"
                    className="input-base pl-11 pr-10 w-full"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                    id="toggle-password"
                    aria-label="Hiện hoặc ẩn mật khẩu"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  className="flex items-center gap-2 p-3 bg-red-50 border border-red-100 rounded-xl animate-fade-in"
                  role="alert"
                >
                  <span className="w-4 h-4 rounded-full bg-red-100 flex items-center justify-center text-red-600 text-[10px] shrink-0 font-bold">
                    !
                  </span>
                  <p className="text-xs text-red-600">{error}</p>
                </div>
              )}

              <button
                id="btn-sign-in"
                type="submit"
                disabled={loading}
                className="btn-primary w-full justify-center mt-2 disabled:opacity-70"
              >
                {loading ? (
                  <>
                    <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin-slow" />
                    Đang đăng nhập...
                  </>
                ) : (
                  <>
                    Đăng nhập <ArrowRight size={16} />
                  </>
                )}
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-100 text-center text-sm text-slate-600">
              Chưa có tài khoản gửi hàng?{' '}
              <Link
                href="/register"
                className="font-semibold text-[#FA7070] hover:text-[#E85D5D] hover:underline"
                id="link-go-register"
              >
                Đăng ký ngay
              </Link>
            </div>
          </div>
        </div>
      </div>

      {showForgot && <ForgotPasswordModal onClose={() => setShowForgot(false)} />}
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F5F6F8]">
          <div className="w-8 h-8 rounded-full border-4 border-[#FA7070] border-t-transparent animate-spin-slow" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
