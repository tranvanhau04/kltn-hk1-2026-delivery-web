'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { CustomerPortalShell } from '@/components/layout/CustomerPortalShell';

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  const { currentUser, isAuthenticated, isLoading } = useApp();
  const router = useRouter();
  const pathname = usePathname();
  const isCustomer = currentUser?.role === 'CUSTOMER';

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      const target = pathname ? `?redirect=${encodeURIComponent(pathname)}` : '';
      router.replace(`/login${target}`);
      return;
    }
    if (currentUser?.role === 'ADMIN' || currentUser?.role === 'DISPATCHER') {
      router.replace('/dashboard');
      return;
    }
    if (!isCustomer) {
      router.replace('/');
    }
  }, [currentUser, isAuthenticated, isCustomer, isLoading, pathname, router]);

  if (isLoading || !isAuthenticated || !isCustomer) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F6F8]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-full border-4 border-[#FA7070] border-t-transparent animate-spin-slow" />
          <p className="text-sm text-slate-500">Đang xác thực tài khoản khách hàng...</p>
        </div>
      </div>
    );
  }

  return <CustomerPortalShell>{children}</CustomerPortalShell>;
}
