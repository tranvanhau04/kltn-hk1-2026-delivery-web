'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { FinanceSubNav } from '@/components/finance/FinanceSubNav';
import { PayoutDetailView } from '@/components/finance/PayoutDetailView';

export default function CustomerPayoutDetailPage() {
  const params = useParams();
  const payoutId = Array.isArray(params?.id) ? params.id[0] : String(params?.id ?? '');

  return (
    <div>
      <FinanceSubNav
        mode="CUSTOMER"
        title="Chi tiết phiếu thanh toán COD"
        subtitle="Xem bảng kê chi tiết từng đơn hàng, khấu trừ phí vận chuyển/hoàn hàng và bút toán công nợ liên kết."
        breadcrumbs={[
          { label: 'Cổng Khách hàng', href: '/portal/orders' },
          { label: 'Tài chính & COD', href: '/portal/finance' },
          { label: 'Lịch sử thanh toán', href: '/portal/finance/payouts' },
          { label: 'Chi tiết phiếu' },
        ]}
      />
      <PayoutDetailView
        payoutId={payoutId}
        mode="CUSTOMER"
        backHref="/portal/finance/payouts"
      />
    </div>
  );
}
