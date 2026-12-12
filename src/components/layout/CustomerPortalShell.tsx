'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Zap,
  Package,
  PlusCircle,
  MapPin,
  User as UserIcon,
  Search,
  LogOut,
  Menu,
  X,
  Calculator,
  Wallet,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';

const PORTAL_NAV = [
  { href: '/portal/orders', label: 'Đơn hàng của tôi', icon: Package },
  { href: '/portal/create-order', label: 'Tạo đơn giao hàng', icon: PlusCircle },
  { href: '/portal/finance', label: 'Tài chính & COD', icon: Wallet },
  { href: '/portal/addresses', label: 'Sổ địa chỉ', icon: MapPin },
  { href: '/portal/profile', label: 'Hồ sơ tài khoản', icon: UserIcon },
];

export function CustomerPortalShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { currentUser, logout } = useApp();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleLogout = () => {
    logout();
    router.replace('/login');
  };

  return (
    <div className="min-h-screen bg-[#F5F6F8] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            aria-label="Mở menu cổng khách hàng"
          >
            {drawerOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#FA7070] to-[#C0392B] flex items-center justify-center shadow-xs">
              <Zap size={17} className="text-white" />
            </div>
            <div>
              <p className="font-bold text-slate-900 text-sm leading-tight">SmartExpress</p>
              <p className="text-[11px] text-slate-500 leading-tight">Cổng Khách hàng</p>
            </div>
          </Link>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/pricing"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            <Calculator size={14} /> Bảng giá
          </Link>
          <Link
            href="/track"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            <Search size={14} /> Tra cứu công khai
          </Link>
          <Link
            href="/portal/create-order"
            className="btn-primary h-9 px-3.5 text-xs sm:text-sm"
            id="portal-header-create-order"
          >
            <PlusCircle size={15} /> Tạo đơn
          </Link>
          <div className="hidden md:flex items-center gap-2 pl-2 border-l border-slate-200">
            <div className="w-8 h-8 rounded-full bg-[#FFF0F0] text-[#D94A4A] font-semibold text-xs flex items-center justify-center">
              {(currentUser?.fullName || 'K').slice(0, 1).toUpperCase()}
            </div>
            <div className="max-w-[140px]">
              <p className="text-xs font-semibold text-slate-800 truncate">
                {currentUser?.fullName || 'Khách hàng'}
              </p>
              <p className="text-[11px] text-slate-500 truncate">{currentUser?.phone || ''}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
            title="Đăng xuất"
            aria-label="Đăng xuất"
            id="btn-portal-logout"
          >
            <LogOut size={17} />
          </button>
        </div>
      </header>

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex flex-col w-64 shrink-0 py-6 pr-4 pl-6">
          <nav className="space-y-1.5 sticky top-22" aria-label="Menu Cổng khách hàng">
            {PORTAL_NAV.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.href ||
                (item.href === '/portal/orders' && pathname?.startsWith('/portal/orders/')) ||
                (item.href === '/portal/finance' && pathname?.startsWith('/portal/finance/'));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    active
                      ? 'bg-[#FA7070] text-white shadow-sm'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <Icon size={17} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <div className="pt-4 mt-4 border-t border-slate-200/80 space-y-1">
              <Link
                href="/track"
                className="flex items-center gap-3 px-3.5 py-2 rounded-xl text-xs font-medium text-slate-500 hover:bg-white hover:text-slate-800"
              >
                <Search size={15} /> Tra cứu vận đơn công khai
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-xs font-medium text-red-600 hover:bg-red-50 transition-colors"
              >
                <LogOut size={15} /> Đăng xuất
              </button>
            </div>
          </nav>
        </aside>

        {/* Mobile Drawer */}
        {drawerOpen && (
          <div className="fixed inset-0 z-40 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/40"
              onClick={() => setDrawerOpen(false)}
            />
            <div className="relative z-50 w-72 max-w-[85vw] bg-white h-full p-5 flex flex-col shadow-2xl">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div>
                  <p className="font-bold text-slate-900 text-sm">
                    {currentUser?.fullName || 'Khách hàng'}
                  </p>
                  <p className="text-xs text-slate-500">{currentUser?.phone}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
                >
                  <X size={18} />
                </button>
              </div>
              <nav className="mt-4 space-y-1 flex-1">
                {PORTAL_NAV.map((item) => {
                  const Icon = item.icon;
                  const active =
                    pathname === item.href ||
                    (item.href === '/portal/orders' && pathname?.startsWith('/portal/orders/')) ||
                    (item.href === '/portal/finance' && pathname?.startsWith('/portal/finance/'));
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setDrawerOpen(false)}
                      className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                        active
                          ? 'bg-[#FA7070] text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Icon size={17} />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  handleLogout();
                }}
                className="btn-secondary justify-center w-full text-red-600 border-red-200 mt-4"
              >
                <LogOut size={16} /> Đăng xuất
              </button>
            </div>
          </div>
        )}

        {/* Main Content */}
        <main className="flex-1 min-w-0 px-4 sm:px-6 py-6">{children}</main>
      </div>
    </div>
  );
}
