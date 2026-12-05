export type CodPayoutStatus =
  | 'DRAFT'
  | 'CONFIRMED'
  | 'PAID'
  | 'SETTLED_DEBT_OFFSET'
  | 'DEBT_CARRIED_FORWARD'
  | 'CANCELLED';

export type ShopDebtEntryType =
  | 'DEBT_ACCRUED'
  | 'DEBT_DEDUCTED'
  | 'DEBT_REVERSED'
  | 'MANUAL_PAYMENT';

export interface PayoutStatusDisplay {
  label: string;
  badgeClass: string;
  dotClass: string;
  description: string;
}

export const PAYOUT_STATUS_META: Record<CodPayoutStatus, PayoutStatusDisplay> = {
  DRAFT: {
    label: 'Nháp',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    dotClass: 'bg-slate-500',
    description: 'Phiếu chi vừa khởi tạo, đang khóa đơn hàng chờ xác nhận.',
  },
  CONFIRMED: {
    label: 'Đã xác nhận',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    dotClass: 'bg-blue-600',
    description: 'Phiếu chi đã được duyệt, sẵn sàng chuyển khoản hoặc tất toán cấn trừ.',
  },
  PAID: {
    label: 'Đã thanh toán',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-600',
    description: 'Đã chuyển khoản thành công và tất toán hoàn tất cho Shop.',
  },
  SETTLED_DEBT_OFFSET: {
    label: 'Đã cấn trừ công nợ',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
    dotClass: 'bg-teal-600',
    description: 'Kỳ đối soát khớp vừa đủ cấn trừ hết công nợ/phí (không phát sinh chuyển tiền).',
  },
  DEBT_CARRIED_FORWARD: {
    label: 'Chuyển nợ kỳ sau',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
    description: 'Phát sinh hoặc còn tồn công nợ Shop chuyển sang kỳ đối soát kế tiếp.',
  },
  CANCELLED: {
    label: 'Đã hủy',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
    description: 'Phiếu chi đã hủy; các đơn hàng đã được giải phóng về hàng đợi đối soát.',
  },
};

export interface DebtEntryTypeDisplay {
  label: string;
  badgeClass: string;
  isIncrease: boolean;
}

export const DEBT_ENTRY_TYPE_META: Record<ShopDebtEntryType, DebtEntryTypeDisplay> = {
  DEBT_ACCRUED: {
    label: 'Phát sinh nợ',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    isIncrease: true,
  },
  DEBT_DEDUCTED: {
    label: 'Khấu trừ kỳ đối soát',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    isIncrease: false,
  },
  DEBT_REVERSED: {
    label: 'Điều chỉnh giảm nợ',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    isIncrease: false,
  },
  MANUAL_PAYMENT: {
    label: 'Thanh toán trực tiếp',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    isIncrease: false,
  },
};

export function formatVnd(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  const safe = Number.isFinite(num) ? num : 0;
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatSignedVnd(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  const safe = Number.isFinite(num) ? num : 0;
  if (safe > 0) return `+${formatVnd(safe)}`;
  return formatVnd(safe);
}

export interface AvailablePayoutActions {
  canConfirm: boolean;
  canMarkPaid: boolean;
  canFinalizeOffset: boolean;
  canCancel: boolean;
  isTerminal: boolean;
}

/**
 * Pure state machine mapping matching Backend CodPayoutsService rules.
 */
export function getAvailablePayoutActions(
  status: CodPayoutStatus,
  netPayoutAmount: number,
): AvailablePayoutActions {
  const net = Number(netPayoutAmount) || 0;
  if (status === 'DRAFT') {
    return {
      canConfirm: true,
      canMarkPaid: false,
      canFinalizeOffset: false,
      canCancel: true,
      isTerminal: false,
    };
  }
  if (status === 'CONFIRMED') {
    return {
      canConfirm: false,
      canMarkPaid: net > 0,
      canFinalizeOffset: net === 0,
      canCancel: true,
      isTerminal: false,
    };
  }
  return {
    canConfirm: false,
    canMarkPaid: false,
    canFinalizeOffset: false,
    canCancel: false,
    isTerminal: true,
  };
}

export function validateMarkPaidForm(paymentReference: string): string | null {
  const trimmed = paymentReference.trim();
  if (!trimmed) return 'Vui lòng nhập mã giao dịch chuyển khoản (paymentReference).';
  if (trimmed.length < 3) return 'Mã giao dịch chuyển khoản phải có ít nhất 3 ký tự.';
  if (trimmed.length > 100) return 'Mã giao dịch chuyển khoản tối đa 100 ký tự.';
  return null;
}

export function validateCancelPayoutForm(reason: string): string | null {
  const trimmed = reason.trim();
  if (!trimmed) return 'Vui lòng nhập lý do hủy phiếu chi.';
  if (trimmed.length < 5) return 'Lý do hủy phiếu chi phải có ít nhất 5 ký tự.';
  if (trimmed.length > 1000) return 'Lý do hủy phiếu chi tối đa 1000 ký tự.';
  return null;
}

export function validateManualDebtPaymentForm(params: {
  amount: number;
  currentBalance: number;
  referenceCode: string;
  note: string;
}): string | null {
  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    return 'Số tiền thanh toán phải lớn hơn 0.';
  }
  if (params.currentBalance <= 0) {
    return 'Shop hiện không có dư nợ công nợ cần thanh toán.';
  }
  if (params.amount > params.currentBalance) {
    return `Số tiền thanh toán (${formatVnd(params.amount)}) vượt quá dư nợ hiện tại (${formatVnd(params.currentBalance)}).`;
  }
  const ref = params.referenceCode.trim();
  if (ref.length < 3 || ref.length > 100) {
    return 'Mã tham chiếu giao dịch phải từ 3 đến 100 ký tự.';
  }
  const note = params.note.trim();
  if (note.length < 5 || note.length > 1000) {
    return 'Ghi chú thanh toán phải từ 5 đến 1000 ký tự.';
  }
  return null;
}

export function extractFinanceError(err: unknown): {
  status: number;
  isConflict: boolean;
  isForbidden: boolean;
  message: string;
} {
  if (err && typeof err === 'object') {
    const status = 'status' in err && typeof err.status === 'number' ? err.status : 0;
    const message =
      'message' in err && typeof err.message === 'string' && err.message.trim()
        ? err.message
        : 'Đã xảy ra lỗi khi xử lý yêu cầu tài chính.';
    return {
      status,
      isConflict: status === 409,
      isForbidden: status === 403,
      message,
    };
  }
  return {
    status: 0,
    isConflict: false,
    isForbidden: false,
    message: 'Đã xảy ra lỗi không xác định.',
  };
}
