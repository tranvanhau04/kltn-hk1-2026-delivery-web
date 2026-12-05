'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Sidebar } from '@/components/layout/Sidebar';
import { Header } from '@/components/layout/Header';
import { useApp } from '@/context/AppContext';

const INTERNAL_ROLES = new Set(['ADMIN', 'DISPATCHER']);

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { currentUser, isAuthenticated, isLoading } = useApp();
  const router = useRouter();
  const isInternal = currentUser ? INTERNAL_ROLES.has(currentUser.role) : false;

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      router.replace('/login');
      return;
    }
    if (currentUser?.role === 'CUSTOMER') {
      router.replace('/portal/orders');
      return;
    }
    if (!isInternal) {
      router.replace('/login');
    }
  }, [currentUser, isAuthenticated, isInternal, isLoading, router]);

  if (isLoading || !isAuthenticated || !isInternal) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-full border-4 border-[#FA7070] border-t-transparent animate-spin-slow" />
          <p className="text-sm text-gray-400">Đang xác thực quyền truy cập...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard-layout">
      <Sidebar />
      <Header />
      <main className="main-content bg-canvas p-6">
        {children}
      </main>
    </div>
  );
}
