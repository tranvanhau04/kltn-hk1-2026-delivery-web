'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  AlertTriangle,
  ClipboardCheck,
  LayoutDashboard,
  FileSpreadsheet,
  PlusCircle,
  BookOpen,
  History,
  ChevronRight,
  Landmark,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useApp } from '@/context/AppContext';

const ADMIN_TABS = [
  { href: '/dashboard/finance', label: 'Tổng quan', icon: LayoutDashboard, exact: true, allowDispatcher: false },
  { href: '/dashboard/finance/shifts', label: 'Đối soát ca tài xế', icon: ClipboardCheck, exact: true, allowDispatcher: true },
  { href: '/dashboard/finance/shortfalls', label: 'Xử lý thiếu COD', icon: AlertTriangle, exact: true, allowDispatcher: false },
  { href: '/dashboard/finance/payouts', label: 'Phiếu chi COD', icon: FileSpreadsheet, exact: false, allowDispatcher: false },
  { href: '/dashboard/finance/payouts/create', label: 'Tạo phiếu chi', icon: PlusCircle, exact: true, allowDispatcher: false },
  { href: '/dashboard/finance/debts', label: 'Công nợ Shop', icon: BookOpen, exact: true, allowDispatcher: false },
  { href: '/dashboard/finance/settlements', label: 'Lịch sử đối soát', icon: History, exact: true, allowDispatcher: false },
  { href: '/dashboard/finance/bank-transactions', label: 'Đối soát ngân hàng', icon: Landmark, exact: true, allowDispatcher: false },
];

const CUSTOMER_TABS = [
  { href: '/portal/finance', label: 'Tổng quan COD', icon: LayoutDashboard, exact: true, allowDispatcher: false },
  { href: '/portal/finance/payouts', label: 'Lịch sử thanh toán', icon: FileSpreadsheet, exact: false, allowDispatcher: false },
  { href: '/portal/finance/debts', label: 'Sổ công nợ', icon: BookOpen, exact: true, allowDispatcher: false },
];

export function FinanceSubNav({
  mode,
  title,
  subtitle,
  breadcrumbs,
  actions,
}: {
  mode: 'ADMIN' | 'CUSTOMER';
  title: string;
  subtitle?: string;
  breadcrumbs?: Array<{ label: string; href?: string }>;
  actions?: React.ReactNode;
}) {
  const pathname = usePathname();
  const { currentUser } = useApp();
  const tabs =
    mode === 'ADMIN'
      ? currentUser?.role === 'DISPATCHER'
        ? ADMIN_TABS.filter((tab) => tab.allowDispatcher)
        : ADMIN_TABS
      : CUSTOMER_TABS;

  return (
    <div className="space-y-4 mb-6">
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1.5 text-xs text-slate-500">
          {breadcrumbs.map((crumb, idx) => (
            <React.Fragment key={`${crumb.label}-${idx}`}>
              {idx > 0 && <ChevronRight size={13} className="text-slate-300" />}
              {crumb.href ? (
                <Link href={crumb.href} className="hover:text-slate-900 transition-colors">
                  {crumb.label}
                </Link>
              ) : (
                <span className="text-slate-800 font-medium">{crumb.label}</span>
              )}
            </React.Fragment>
          ))}
        </nav>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">{title}</h1>
          {subtitle && <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
      </div>

      <div className="border-b border-slate-200 overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = tab.exact
              ? pathname === tab.href
              : pathname === tab.href ||
                (pathname?.startsWith(`${tab.href}/`) &&
                  !tabs.some((other) => other.exact && other.href === pathname));

            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={cn(
                  'inline-flex items-center gap-1.5 px-2.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap',
                  active
                    ? 'border-[#D92D20] text-[#D92D20]'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300',
                )}
              >
                <Icon size={15} />
                {tab.label}
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
