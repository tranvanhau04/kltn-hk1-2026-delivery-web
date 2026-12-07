'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Zap,
  Menu,
  X,
  Package,
  LayoutDashboard,
  Search,
  Calculator,
  ArrowRight,
  LogOut,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { getHomeRouteForRole } from '@/lib/validators';

const PUBLIC_NAV = [
  { href: '/', label: 'Trang chủ' },
  { href: '/pricing', label: 'Bảng giá & Ước tính' },
  { href: '/track', label: 'Tra cứu vận đơn' },
];

export function PublicHeader() {
  const pathname = usePathname();
  const { currentUser, isAuthenticated, logout } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  const roleHome = getHomeRouteForRole(currentUser?.role);
  const isCustomer = currentUser?.role === 'CUSTOMER';
  const isInternal = currentUser?.role === 'ADMIN' || currentUser?.role === 'DISPATCHER';

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FA7070] to-[#C0392B] flex items-center justify-center shadow-sm">
            <Zap size={19} className="text-white" />
          </div>
          <div>
            <p className="font-bold text-slate-900 text-base leading-tight tracking-tight">
              SmartExpress
            </p>
            <p className="text-[11px] text-slate-500 leading-tight">Nền tảng giao nhận toàn quốc</p>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-1" aria-label="Điều hướng chính">
          {PUBLIC_NAV.map((item) => {
            const active =
              item.href === '/' ? pathname === '/' : pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#FFF0F0] text-[#D94A4A]'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Desktop Actions */}
        <div className="hidden md:flex items-center gap-2.5">
          {!isAuthenticated ? (
            <>
              <Link
                href="/login"
                className="px-4 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                id="nav-login"
              >
                Đăng nhập
              </Link>
              <Link
                href="/register"
                className="btn-primary h-10 px-4 text-sm"
                id="nav-register"
              >
                Đăng ký gửi hàng <ArrowRight size={15} />
              </Link>
            </>
          ) : (
            <>
              <Link
                href={roleHome}
                className="btn-primary h-10 px-4 text-sm"
                id="nav-role-home"
              >
                {isCustomer ? (
                  <>
                    <Package size={15} /> Cổng gửi hàng
                  </>
                ) : isInternal ? (
                  <>
                    <LayoutDashboard size={15} /> Vào Dashboard
                  </>
                ) : (
                  <>Tài khoản</>
                )}
              </Link>
              <button
                type="button"
                onClick={logout}
                className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                title="Đăng xuất"
                aria-label="Đăng xuất"
              >
                <LogOut size={17} />
              </button>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="md:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
          aria-label="Mở menu"
          id="btn-mobile-menu"
        >
          {mobileOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden bg-white border-t border-slate-100 px-4 py-4 space-y-2 shadow-lg">
          {PUBLIC_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {item.href === '/track' && <Search size={15} className="text-[#FA7070]" />}
              {item.href === '/pricing' && <Calculator size={15} className="text-[#FA7070]" />}
              {item.href === '/' && <Zap size={15} className="text-[#FA7070]" />}
              {item.label}
            </Link>
          ))}
          <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
            {!isAuthenticated ? (
              <>
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="btn-secondary justify-center w-full h-10 text-sm"
                >
                  Đăng nhập
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileOpen(false)}
                  className="btn-primary justify-center w-full h-10 text-sm"
                >
                  Đăng ký gửi hàng
                </Link>
              </>
            ) : (
              <>
                <Link
                  href={roleHome}
                  onClick={() => setMobileOpen(false)}
                  className="btn-primary justify-center w-full h-10 text-sm"
                >
                  {isCustomer ? 'Vào Cổng gửi hàng' : 'Vào Dashboard'}
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setMobileOpen(false);
                  }}
                  className="btn-secondary justify-center w-full h-10 text-sm text-red-600 border-red-200"
                >
                  Đăng xuất
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
