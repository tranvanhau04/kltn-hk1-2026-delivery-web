'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { withRoleGuard } from '@/components/auth/withRoleGuard';
import { FinanceSubNav } from '@/components/finance/FinanceSubNav';
import { PayoutDetailView } from '@/components/finance/PayoutDetailView';

function AdminPayoutDetailPage() {
  const params = useParams();
  const payoutId = Array.isArray(params?.id) ? params.id[0] : String(params?.id ?? '');

  return (
    <div className="max-w-7xl mx-auto">
      <FinanceSubNav
        mode="ADMIN"
        title="Chi tiết phiếu chi COD"
        subtitle="Kiểm tra bảng kê đơn hàng, dòng tiền đối soát và thực hiện các bước duyệt / tất toán."
        breadcrumbs={[
          { label: 'Bảng điều khiển', href: '/dashboard' },
          { label: 'Tài chính COD', href: '/dashboard/finance' },
          { label: 'Phiếu chi COD', href: '/dashboard/finance/payouts' },
          { label: 'Chi tiết phiếu chi' },
        ]}
      />
      <PayoutDetailView
        payoutId={payoutId}
        mode="ADMIN"
        backHref="/dashboard/finance/payouts"
      />
    </div>
  );
}

export default withRoleGuard(AdminPayoutDetailPage, ['ADMIN'], '/dashboard');
