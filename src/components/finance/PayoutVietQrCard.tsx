'use client';

import React, { useEffect, useState } from 'react';
import { QrCode, Zap, Copy, Check } from 'lucide-react';
import {
  fetchPayoutVietQr,
  triggerBankSimulator,
  type PayoutVietQrResponse,
} from '@/lib/financeApi';
import { useToast } from '@/context/ToastContext';

export function PayoutVietQrCard({
  payoutId,
  onConfirmed,
}: {
  payoutId: string;
  onConfirmed: () => void;
}) {
  const toast = useToast();
  const [qr, setQr] = useState<PayoutVietQrResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const [simulating, setSimulating] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchPayoutVietQr(payoutId)
      .then((res) => {
        if (active) setQr(res);
      })
      .catch(() => {
        if (active) setQr(null);
      });
    return () => {
      active = false;
    };
  }, [payoutId]);

  if (!qr) return null;

  const handleCopy = () => {
    void navigator.clipboard.writeText(qr.transferContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleSimulate = async () => {
    setSimulating(true);
    try {
      const res = await triggerBankSimulator(payoutId);
      if (res.ok && res.status === 'MATCHED') {
        toast.success('Đã xác nhận tự động qua Mock SePay', `Phiếu ${qr.payoutCode} đã chuyển sang PAID.`);
        onConfirmed();
      } else {
        toast.error('Không thể tự động khớp', res.reason || `Trạng thái: ${res.status}`);
      }
    } catch (err) {
      toast.error('Simulator bị chặn hoặc lỗi', err instanceof Error ? err.message : 'Thử lại sau.');
    } finally {
      setSimulating(false);
    }
  };

  return (
    <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/50 p-4 flex flex-col sm:flex-row items-start sm:items-center gap-4">
      {qr.qrImageUrl ? (
        <img
          src={qr.qrImageUrl}
          alt={`VietQR ${qr.payoutCode}`}
          className="w-32 h-32 rounded-lg border border-blue-100 bg-white object-contain shrink-0"
        />
      ) : (
        <div className="w-24 h-24 rounded-lg border border-dashed border-blue-200 bg-white flex items-center justify-center text-blue-400 shrink-0">
          <QrCode size={32} />
        </div>
      )}

      <div className="flex-1 space-y-2 text-xs text-slate-700">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-slate-900">
            Thanh toán tự động VietQR + SePay Webhook
          </span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-blue-100 text-blue-800">
            Tự động đối soát
          </span>
        </div>

        <p>
          Số tiền: <strong className="text-slate-900">{qr.amount.toLocaleString('vi-VN')} đ</strong>
          {qr.bankName && qr.bankAccountNo ? ` · ${qr.bankName} — ${qr.bankAccountNo}` : ''}
        </p>

        <div className="flex items-center gap-2 flex-wrap">
          <span>Nội dung CK bắt buộc:</span>
          <code className="px-2 py-0.5 rounded bg-white border border-blue-200 font-mono font-semibold text-blue-900">
            {qr.transferContent}
          </code>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline"
          >
            {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? 'Đã chép' : 'Sao chép'}
          </button>
        </div>

        {qr.simulatorEnabled && (
          <div className="pt-1">
            <button
              type="button"
              disabled={simulating}
              onClick={() => void handleSimulate()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium disabled:opacity-50"
            >
              <Zap size={13} />
              {simulating ? 'Đang gửi webhook giả lập...' : 'Giả lập chuyển khoản (Demo Mode)'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
