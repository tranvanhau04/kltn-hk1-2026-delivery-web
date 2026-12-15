'use client';

import React, { useState, useRef, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  Search, Bell, Settings, ChevronDown, Check,
  Package, Truck, AlertTriangle, CheckCircle, Loader2,
} from 'lucide-react';
import { cn, formatTime } from '@/lib/utils';
import { useApp } from '@/context/AppContext';
import { fetchOrders, searchDrivers, type ApiOrder } from '@/lib/api';
import { useDebounce } from '@/hooks/useDebounce';
import { StatusBadge } from '@/components/common/StatusBadge';
import type { Driver } from '@/types/domain';

const PAGE_TITLES: Record<string, { title: string; breadcrumb: string[] }> = {
  '/dashboard': { title: 'Tổng quan', breadcrumb: ['Trang chủ'] },
  '/dashboard/finance': { title: 'Tài chính COD', breadcrumb: ['Trang chủ', 'Tài chính COD'] },
  '/dashboard/finance/shifts': { title: 'Đối soát ca tài xế', breadcrumb: ['Trang chủ', 'Tài chính COD', 'Đối soát ca tài xế'] },
  '/dashboard/finance/shortfalls': { title: 'Xử lý thiếu COD', breadcrumb: ['Trang chủ', 'Tài chính COD', 'Xử lý thiếu COD'] },
  '/dashboard/finance/payouts': { title: 'Phiếu chi COD', breadcrumb: ['Trang chủ', 'Tài chính COD', 'Phiếu chi'] },
  '/dashboard/finance/payouts/create': { title: 'Tạo phiếu chi COD', breadcrumb: ['Trang chủ', 'Tài chính COD', 'Tạo phiếu chi'] },
  '/dashboard/finance/debts': { title: 'Công nợ Shop', breadcrumb: ['Trang chủ', 'Tài chính COD', 'Công nợ Shop'] },
  '/dashboard/finance/settlements': { title: 'Lịch sử đối soát COD', breadcrumb: ['Trang chủ', 'Tài chính COD', 'Lịch sử đối soát'] },
  '/orders':     { title: 'Quản lý đơn hàng',       breadcrumb: ['Trang chủ', 'Đơn hàng'] },
  '/pickups':    { title: 'Quản lý lấy hàng',       breadcrumb: ['Trang chủ', 'Lấy hàng'] },
  '/hub-intake': { title: 'Nhập kho Hub',           breadcrumb: ['Trang chủ', 'Nhập kho Hub'] },
  '/transfers':  { title: 'Trung chuyển liên kho',  breadcrumb: ['Trang chủ', 'Trung chuyển liên kho'] },
  '/drivers':    { title: 'Quản lý tài xế',         breadcrumb: ['Trang chủ', 'Tài xế'] },
  '/users':      { title: 'Quản lý người dùng',     breadcrumb: ['Trang chủ', 'Người dùng'] },
  '/vrp':        { title: 'Tối ưu hóa tuyến đường', breadcrumb: ['Trang chủ', 'VRP'] },
  '/tracking':   { title: 'Theo dõi thực time',     breadcrumb: ['Trang chủ', 'Tracking'] },
  '/reports':    { title: 'Báo cáo & Thống kê',    breadcrumb: ['Trang chủ', 'Báo cáo'] },
  '/zones':      { title: 'Quản lý khu vực',        breadcrumb: ['Trang chủ', 'Khu vực'] },
  '/settings':   { title: 'Cài đặt hệ thống',       breadcrumb: ['Trang chủ', 'Cài đặt'] },
};

const NOTIF_ICONS: Record<string, React.ReactNode> = {
  info:    <Package size={14} />,
  success: <CheckCircle size={14} />,
  warning: <AlertTriangle size={14} />,
  error:   <Truck size={14} />,
};

const NOTIF_COLORS: Record<string, string> = {
  info:    'bg-blue-50 text-blue-600',
  success: 'bg-green-50 text-green-600',
  warning: 'bg-amber-50 text-amber-600',
  error:   'bg-red-50 text-red-600',
};

const SEARCHABLE_LIST_ROUTES = new Set([
  '/orders',
  '/drivers',
  '/pickups',
  '/hub-intake',
  '/transfers',
  '/users',
]);

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { notifications, unreadCount, markAllRead, currentUser, logout } = useApp();
  const [showNotifs, setShowNotifs] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [searchOpen, setSearchOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [matchedOrders, setMatchedOrders] = useState<ApiOrder[]>([]);
  const [matchedDrivers, setMatchedDrivers] = useState<Driver[]>([]);
  const searchRef = useRef<HTMLDivElement>(null);
  const notifsRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const pageInfo =
    PAGE_TITLES[pathname] ??
    (pathname.startsWith('/dashboard/finance/payouts/')
      ? { title: 'Chi tiết phiếu chi COD', breadcrumb: ['Trang chủ', 'Tài chính COD', 'Chi tiết phiếu chi'] }
      : { title: 'Dashboard', breadcrumb: ['Trang chủ'] });

  // Close dropdowns on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setSearchOpen(false);
      if (notifsRef.current && !notifsRef.current.contains(e.target as Node)) setShowNotifs(false);
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setShowProfile(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Live search Orders + Drivers for quick popover
  useEffect(() => {
    const q = debouncedSearch.trim();
    if (!q) {
      setMatchedOrders([]);
      setMatchedDrivers([]);
      setIsSearching(false);
      return;
    }

    let active = true;
    setIsSearching(true);
    Promise.all([
      fetchOrders({ search: q, limit: 5 }).then((res) => res.data).catch(() => [] as ApiOrder[]),
      searchDrivers(q, 5).catch(() => [] as Driver[]),
    ])
      .then(([orders, drivers]) => {
        if (!active) return;
        setMatchedOrders(orders);
        setMatchedDrivers(drivers);
      })
      .finally(() => {
        if (active) setIsSearching(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedSearch]);

  const navigateWithSearch = (targetRoute: string, query: string, replaceCurrent = false) => {
    const trimmed = query.trim();
    const url = trimmed ? `${targetRoute}?search=${encodeURIComponent(trimmed)}` : targetRoute;
    setSearchOpen(false);
    if (replaceCurrent) {
      router.replace(url);
    } else {
      router.push(url);
    }
  };

  return (
    <header className="header flex items-center gap-3 px-6 bg-white border-b border-slate-200 z-30">
      {/* Title & Breadcrumb */}
      <div className="flex-1 min-w-0 flex items-center gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-semibold text-slate-900 leading-tight truncate">{pageInfo.title}</h1>
            <span className="hidden sm:inline text-slate-300 text-xs">·</span>
            <nav className="hidden sm:flex items-center gap-1">
              {pageInfo.breadcrumb.map((crumb, i) => (
                <React.Fragment key={i}>
                  {i > 0 && <span className="text-slate-300 text-xs">/</span>}
                  <span className={cn(
                    'text-xs',
                    i === pageInfo.breadcrumb.length - 1 ? 'text-slate-700 font-medium' : 'text-slate-400'
                  )}>
                    {crumb}
                  </span>
                </React.Fragment>
              ))}
            </nav>
          </div>
        </div>
      </div>

      {/* Global Search */}
      <div ref={searchRef} className="relative hidden md:block w-72">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const q = search.trim();
            if (!q) {
              if (SEARCHABLE_LIST_ROUTES.has(pathname)) {
                navigateWithSearch(pathname, '', true);
              }
              return;
            }
            if (SEARCHABLE_LIST_ROUTES.has(pathname)) {
              navigateWithSearch(pathname, q, true);
              return;
            }
            if (matchedDrivers.length > 0 && matchedOrders.length === 0) {
              navigateWithSearch('/drivers', q);
              return;
            }
            navigateWithSearch('/orders', q);
          }}
          className="relative flex items-center w-full"
        >
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400" />
          <input
            type="text"
            value={search}
            onFocus={() => {
              if (search.trim()) setSearchOpen(true);
            }}
            onChange={(e) => {
              const val = e.target.value;
              setSearch(val);
              setSearchOpen(Boolean(val.trim()));
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setSearchOpen(false);
            }}
            placeholder="Tìm đơn hàng, tài xế (Enter)..."
            className="input-base pl-9 pr-7 h-8 text-xs w-full bg-slate-50/70 focus:bg-white"
            id="header-global-search"
            autoComplete="off"
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setMatchedOrders([]);
                setMatchedDrivers([]);
                setSearchOpen(false);
                if (SEARCHABLE_LIST_ROUTES.has(pathname)) {
                  navigateWithSearch(pathname, '', true);
                }
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-sm font-bold"
              title="Xóa tìm kiếm"
            >
              ×
            </button>
          )}
        </form>

        {searchOpen && search.trim().length > 0 && (
          <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-lg border border-slate-200 shadow-lg z-50 overflow-hidden max-h-96 overflow-y-auto">
            {isSearching ? (
              <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
                <Loader2 size={14} className="animate-spin text-slate-400" />
                <span>Đang tìm đơn hàng & tài xế...</span>
              </div>
            ) : matchedOrders.length === 0 && matchedDrivers.length === 0 ? (
              <div className="py-6 px-4 text-center text-xs text-slate-400">
                Không tìm thấy đơn hàng hoặc tài xế khớp &ldquo;{search.trim()}&rdquo;
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {matchedOrders.length > 0 && (
                  <div className="py-1.5">
                    <div className="px-3 py-1 flex items-center justify-between">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Đơn hàng ({matchedOrders.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => navigateWithSearch('/orders', search)}
                        className="text-[10px] font-medium text-indigo-600 hover:text-indigo-800"
                      >
                        Xem tất cả
                      </button>
                    </div>
                    {matchedOrders.map((ord) => (
                      <button
                        key={ord.id}
                        type="button"
                        onClick={() => navigateWithSearch('/orders', ord.code)}
                        className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center justify-between gap-2 transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Package size={13} className="text-slate-400 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-mono font-semibold text-slate-900 truncate">{ord.code}</p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {ord.receiverName} · {ord.receiverPhone}
                            </p>
                          </div>
                        </div>
                        <StatusBadge status={ord.status} showDot={false} className="text-[10px] shrink-0" />
                      </button>
                    ))}
                  </div>
                )}

                {matchedDrivers.length > 0 && (
                  <div className="py-1.5">
                    <div className="px-3 py-1 flex items-center justify-between">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Tài xế ({matchedDrivers.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => navigateWithSearch('/drivers', search)}
                        className="text-[10px] font-medium text-indigo-600 hover:text-indigo-800"
                      >
                        Xem tất cả
                      </button>
                    </div>
                    {matchedDrivers.map((drv) => (
                      <button
                        key={drv.userId}
                        type="button"
                        onClick={() => navigateWithSearch('/drivers', drv.fullName || drv.licensePlate)}
                        className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center justify-between gap-2 transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Truck size={13} className="text-indigo-500 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-slate-900 truncate">{drv.fullName}</p>
                            <p className="text-[11px] text-slate-500 truncate tabular-nums">
                              {drv.licensePlate}{drv.depot?.name ? ` · ${drv.depot.name}` : ''}
                            </p>
                          </div>
                        </div>
                        <StatusBadge status={drv.currentShiftStatus} showDot={false} className="text-[10px] shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Notifications */}
      <div ref={notifsRef} className="relative">
        <button
          id="header-notifications"
          onClick={() => { setShowNotifs((v) => !v); setShowProfile(false); }}
          className="relative flex items-center justify-center w-8 h-8 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
        >
          <Bell size={16} />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex items-center justify-center min-w-4 h-4 px-1 text-[9px] font-semibold tabular-nums bg-[#D92D20] text-white rounded-full">
              {unreadCount}
            </span>
          )}
        </button>

        {showNotifs && (
          <div className="absolute right-0 top-10 w-80 bg-white rounded-lg shadow-lg border border-slate-200 overflow-hidden animate-scale-in z-50">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200 bg-slate-50/60">
              <div>
                <p className="text-xs font-semibold text-slate-900">Thông báo</p>
                <p className="text-[11px] text-slate-500 tabular-nums">{unreadCount} chưa đọc</p>
              </div>
              <button
                onClick={() => { markAllRead(); }}
                className="flex items-center gap-1 text-xs text-slate-700 hover:text-slate-900 font-medium hover:underline"
              >
                <Check size={12} /> Đánh dấu đã đọc
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={cn(
                    'flex items-start gap-3 px-4 py-2.5 transition-colors cursor-pointer',
                    !n.read ? 'bg-slate-50/80' : 'hover:bg-slate-50'
                  )}
                >
                  <div className={cn('flex items-center justify-center w-7 h-7 rounded-md shrink-0 mt-0.5 border border-slate-200/60', NOTIF_COLORS[n.type])}>
                    {NOTIF_ICONS[n.type]}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-slate-700 leading-snug">{n.message}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">{formatTime(n.createdAt)}</p>
                  </div>
                  {!n.read && <span className="w-1.5 h-1.5 rounded-full bg-[#D92D20] shrink-0 mt-1.5" />}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Settings */}
      {currentUser?.role === 'ADMIN' && (
        <button
          id="header-settings"
          onClick={() => router.push('/settings')}
          className="flex items-center justify-center w-8 h-8 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          title="Cài đặt hệ thống"
        >
          <Settings size={16} />
        </button>
      )}

      {/* Profile dropdown */}
      <div ref={profileRef} className="relative">
        <button
          id="header-profile"
          onClick={() => { setShowProfile((v) => !v); setShowNotifs(false); }}
          className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-md hover:bg-slate-100 transition-colors border border-transparent hover:border-slate-200"
        >
          <div className="w-6 h-6 rounded bg-slate-900 flex items-center justify-center text-white text-[11px] font-semibold shrink-0">
            {currentUser?.fullName?.charAt(0) ?? 'A'}
          </div>
          <div className="hidden sm:block text-left">
            <p className="text-xs font-medium text-slate-900 leading-tight">{currentUser?.fullName ?? 'Admin'}</p>
            <p className="text-[10px] text-slate-500">{currentUser?.role === 'ADMIN' ? 'Quản trị viên' : 'Điều phối'}</p>
          </div>
          <ChevronDown size={13} className="text-slate-400 ml-0.5" />
        </button>

        {showProfile && (
          <div className="absolute right-0 top-10 w-48 bg-white rounded-lg shadow-lg border border-slate-200 overflow-hidden animate-scale-in z-50 py-1">
            {currentUser?.role === 'ADMIN' && (
              <button
                onClick={() => { router.push('/settings'); setShowProfile(false); }}
                className="w-full flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <Settings size={14} className="text-slate-400" /> Cài đặt hệ thống
              </button>
            )}
            <div className="border-t border-slate-100 my-1" />
            <button
              onClick={() => { logout(); router.replace('/login'); }}
              className="w-full flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#D92D20] hover:bg-red-50 transition-colors"
            >
              Đăng xuất
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
