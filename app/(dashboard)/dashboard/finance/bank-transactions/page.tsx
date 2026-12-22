'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { RefreshCw, CheckCircle2, AlertTriangle, XCircle, Clock, ShieldCheck } from 'lucide-react';
import { withRoleGuard } from '@/components/auth/withRoleGuard';
import { FinanceSubNav } from '@/components/finance/FinanceSubNav';
import { fetchBankTransactions, type BankTransactionItem } from '@/lib/financeApi';
import { formatDateTime, cn } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';

const STATUS_META: Record<
  BankTransactionItem['status'],
  { label: string; className: string; icon: React.ComponentType<{ size?: number }> }
> = {
  MATCHED: { label: 'Đã khớp & xác nhận', className: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: CheckCircle2 },
  AMOUNT_MISMATCH: { label: 'Lệch số tiền', className: 'bg-amber-50 text-amber-800 border-amber-200', icon: AlertTriangle },
  UNMATCHED: { label: 'Chưa khớp mã', className: 'bg-slate-100 text-slate-700 border-slate-200', icon: Clock },
  DUPLICATE: { label: 'Trùng lặp (bỏ qua)', className: 'bg-sky-50 text-sky-700 border-sky-200', icon: ShieldCheck },
  FAILED: { label: 'Lỗi xử lý', className: 'bg-rose-50 text-rose-700 border-rose-200', icon: XCircle },
  RECEIVED: { label: 'Đã tiếp nhận', className: 'bg-blue-50 text-blue-700 border-blue-200', icon: Clock },
};

function BankTransactionsPage() {
  const toast = useToast();
  const [items, setItems] = useState<BankTransactionItem[]>([]);
  const [simulatorEnabled, setSimulatorEnabled] = useState(false);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchBankTransactions(statusFilter);
      setItems(res.data || []);
      setSimulatorEnabled(Boolean(res.simulatorEnabled));
    } catch (err) {
      toast.error('Lỗi tải giao dịch', err instanceof Error ? err.message : 'Không thể tải lịch sử webhook ngân hàng.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, toast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  return (
    <div className="space-y-4 animate-fade-in">
      <FinanceSubNav
        mode="ADMIN"
        title="Đối soát giao dịch ngân hàng (SePay / VietQR)"
        subtitle="Nhật ký webhook tự động xác nhận chuyển khoản chi trả COD (chống trùng lặp & kiểm toán sai lệch)"
        breadcrumbs={[
          { label: 'Tài chính', href: '/dashboard/finance' },
          { label: 'Đối soát ngân hàng' },
        ]}
        actions={
          <button
            type="button"
            onClick={() => void loadData()}
            className="btn-secondary text-xs inline-flex items-center gap-1.5"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới
          </button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {['ALL', 'MATCHED', 'AMOUNT_MISMATCH', 'UNMATCHED', 'FAILED'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={cn(
                'px-3 py-1.5 rounded-md text-xs font-medium border transition-colors',
                statusFilter === st
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50',
              )}
            >
              {st === 'ALL' ? 'Tất cả' : STATUS_META[st as BankTransactionItem['status']].label}
            </button>
          ))}
        </div>

        <span
          className={cn(
            'text-[11px] font-medium px-2.5 py-1 rounded-full border',
            simulatorEnabled
              ? 'bg-amber-50 text-amber-800 border-amber-200'
              : 'bg-emerald-50 text-emerald-700 border-emerald-200',
          )}
        >
          {simulatorEnabled
            ? 'Mock Simulator: ĐANG BẬT (chỉ môi trường demo)'
            : 'Mock Simulator: ĐÃ TẮT (Production-safe)'}
        </span>
      </div>

      <div className="card bg-white overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500 bg-slate-50/70">
              <th className="py-2.5 px-3">Mã GD / Nguồn</th>
              <th className="py-2.5 px-3">Chiều / Số tiền</th>
              <th className="py-2.5 px-3">Nội dung chuyển khoản</th>
              <th className="py-2.5 px-3">Phiếu chi khớp</th>
              <th className="py-2.5 px-3">Trạng thái</th>
              <th className="py-2.5 px-3">Thời gian</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-400">
                  Đang tải lịch sử giao dịch ngân hàng...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-400">
                  Chưa có giao dịch webhook ngân hàng nào được ghi nhận.
                </td>
              </tr>
            ) : (
              items.map((tx) => {
                const meta = STATUS_META[tx.status] ?? STATUS_META.RECEIVED;
                const Icon = meta.icon;
                return (
                  <tr key={tx.id} className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-3">
                      <p className="font-mono font-medium text-slate-900">{tx.externalTxId}</p>
                      <p className="text-[11px] text-slate-500">{tx.provider} · {tx.gateway || 'N/A'}</p>
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">
                      <p className="font-semibold text-slate-900">
                        {tx.direction === 'OUT' ? '-' : '+'}
                        {tx.amount.toLocaleString('vi-VN')} đ
                      </p>
                    </td>
                    <td className="py-2.5 px-3 max-w-[260px]">
                      <p className="text-slate-700 break-words">{tx.transferContent}</p>
                      {tx.errorNote && (
                        <p className="text-[11px] text-rose-600 mt-0.5">{tx.errorNote}</p>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      {tx.matchedId ? (
                        <Link
                          href={`/dashboard/finance/payouts/${tx.matchedId}`}
                          className="text-sky-700 hover:underline font-medium"
                        >
                          Xem phiếu chi
                        </Link>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-medium whitespace-nowrap',
                          meta.className,
                        )}
                      >
                        <Icon size={12} /> {meta.label}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateTime(tx.transactionAt || tx.createdAt)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default withRoleGuard(BankTransactionsPage, ['ADMIN']);
