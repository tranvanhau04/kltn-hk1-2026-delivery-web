import type { ShiftDetail, ShiftDetailStop, ShiftOverviewItem } from '@/types/domain';
import { formatVnd } from '@/lib/financeUtils';

export const MIN_RECONCILE_REASON_LENGTH = 5;
export const MAX_RECONCILE_REASON_LENGTH = 1000;

export type StopCodReconciliationStatus =
  | 'MATCH'
  | 'DEFICIT'
  | 'SURPLUS'
  | 'MISSING_POD'
  | 'DATA_UNAVAILABLE';

export interface StopCodReconciliationResult {
  status: StopCodReconciliationStatus;
  /** Authoritative amount driver must collect from receiver (stop.driverCollectAmount), never substituted with codAmount */
  expectedCollectAmount: number | null;
  /** Actual cash collected by driver at POD (pod.codCollected) */
  podCodCollected: number | null;
  /** expectedCollectAmount - podCodCollected (> 0 means deficit/thiếu, < 0 means surplus/thừa) */
  discrepancy: number | null;
  label: string;
  badgeClass: string;
}

/**
 * Extracts authoritative `stop.driverCollectAmount` from Backend response.
 * Strictly NEVER falls back to `stop.codAmount` because for RECEIVER-paid orders
 * `driverCollectAmount = codAmount + deliveryFee + insuranceFee`.
 */
export function getAuthoritativeDriverCollectAmount(
  stop?: Pick<ShiftDetailStop, 'driverCollectAmount'> | null,
): number | null {
  if (!stop || stop.driverCollectAmount === null || stop.driverCollectAmount === undefined) {
    return null;
  }
  const num = Number(stop.driverCollectAmount);
  if (!Number.isFinite(num) || num < 0) {
    return null;
  }
  return Math.round(num * 100) / 100;
}

/**
 * Compares `pod.codCollected` against authoritative `stop.driverCollectAmount`.
 * Handles SENDER, RECEIVER, deliveryFee, insuranceFee, COD=0, missing POD, and null/undefined API values.
 */
export function evaluateStopCodReconciliation(
  stop?: Pick<ShiftDetailStop, 'driverCollectAmount' | 'pod'> | null,
): StopCodReconciliationResult {
  const expectedCollectAmount = getAuthoritativeDriverCollectAmount(stop);

  if (!stop || !stop.pod) {
    return {
      status: 'MISSING_POD',
      expectedCollectAmount,
      podCodCollected: null,
      discrepancy: null,
      label: 'Chưa có POD',
      badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    };
  }

  const rawPod = stop.pod.codCollected;
  const podCodCollected =
    rawPod !== null && rawPod !== undefined && Number.isFinite(Number(rawPod)) && Number(rawPod) >= 0
      ? Math.round(Number(rawPod) * 100) / 100
      : null;

  if (expectedCollectAmount === null || podCodCollected === null) {
    return {
      status: 'DATA_UNAVAILABLE',
      expectedCollectAmount,
      podCodCollected,
      discrepancy: null,
      label: 'Thiếu dữ liệu đối chiếu',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }

  const discrepancy = Math.round((expectedCollectAmount - podCodCollected) * 100) / 100;

  if (discrepancy === 0) {
    return {
      status: 'MATCH',
      expectedCollectAmount,
      podCodCollected,
      discrepancy: 0,
      label: 'Khớp',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }

  if (discrepancy > 0) {
    return {
      status: 'DEFICIT',
      expectedCollectAmount,
      podCodCollected,
      discrepancy,
      label: `Thiếu ${formatVnd(discrepancy)}`,
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    };
  }

  return {
    status: 'SURPLUS',
    expectedCollectAmount,
    podCodCollected,
    discrepancy,
    label: `Thừa ${formatVnd(Math.abs(discrepancy))}`,
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  };
}

/**
 * Returns initial input string for `submittedAmount` strictly preserving `0` as `'0'`.
 * NEVER replaces `codSubmitted === 0` with `codCollected`.
 */
export function getInitialSubmittedCashInput(
  codSubmitted: number | null | undefined,
): string {
  if (codSubmitted === null || codSubmitted === undefined) {
    return '';
  }
  const num = Number(codSubmitted);
  if (!Number.isFinite(num) || num < 0) {
    return '';
  }
  return String(num);
}

/**
 * Parses treasurer's entered submitted cash string.
 * `'0'` is strictly valid and parses to `0`; empty/invalid strings return `null`.
 */
export function parseSubmittedCashInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100) / 100;
}

export interface ShiftReconciliationSummary {
  submittedAmount: number | null;
  /** detail.codCollected - submittedAmount (> 0 = thiếu nộp, < 0 = thừa nộp, 0 = khớp) */
  shiftCashDiscrepancy: number | null;
  podDeficitCount: number;
  podSurplusCount: number;
  podDiscrepancyTotal: number;
  missingDataCount: number;
  hasPodDiscrepancy: boolean;
  hasShiftDiscrepancy: boolean;
  hasAnyDiscrepancy: boolean;
  requiresReason: boolean;
}

export function evaluateShiftReconciliationSummary(
  detail: Pick<ShiftDetail, 'codCollected' | 'stops'> | null | undefined,
  submittedInput: string,
): ShiftReconciliationSummary {
  const submittedAmount = parseSubmittedCashInput(submittedInput);
  const collected =
    detail && detail.codCollected !== null && detail.codCollected !== undefined && Number.isFinite(Number(detail.codCollected))
      ? Math.round(Number(detail.codCollected) * 100) / 100
      : null;

  const shiftCashDiscrepancy =
    collected !== null && submittedAmount !== null
      ? Math.round((collected - submittedAmount) * 100) / 100
      : null;

  let podDeficitCount = 0;
  let podSurplusCount = 0;
  let podDiscrepancyTotal = 0;
  let missingDataCount = 0;

  for (const stop of detail?.stops ?? []) {
    const res = evaluateStopCodReconciliation(stop);
    if (res.status === 'DEFICIT') {
      podDeficitCount += 1;
      podDiscrepancyTotal += res.discrepancy ?? 0;
    } else if (res.status === 'SURPLUS') {
      podSurplusCount += 1;
      podDiscrepancyTotal += res.discrepancy ?? 0;
    } else if (res.status === 'DATA_UNAVAILABLE') {
      missingDataCount += 1;
    }
  }

  podDiscrepancyTotal = Math.round(podDiscrepancyTotal * 100) / 100;
  const hasPodDiscrepancy = podDeficitCount > 0 || podSurplusCount > 0;
  const hasShiftDiscrepancy = shiftCashDiscrepancy !== null && shiftCashDiscrepancy !== 0;
  const hasAnyDiscrepancy = hasPodDiscrepancy || hasShiftDiscrepancy;

  return {
    submittedAmount,
    shiftCashDiscrepancy,
    podDeficitCount,
    podSurplusCount,
    podDiscrepancyTotal,
    missingDataCount,
    hasPodDiscrepancy,
    hasShiftDiscrepancy,
    hasAnyDiscrepancy,
    requiresReason: hasAnyDiscrepancy,
  };
}

export interface ShiftReconciliationValidation {
  valid: boolean;
  error: string | null;
  submittedAmount: number | null;
  trimmedNotes: string | undefined;
}

export function validateShiftReconciliationForm(params: {
  detail: Pick<ShiftDetail, 'status' | 'reconciledAt' | 'codCollected' | 'stops'> | null | undefined;
  submittedInput: string;
  notes: string;
}): ShiftReconciliationValidation {
  if (!params.detail) {
    return {
      valid: false,
      error: 'Thiếu dữ liệu chi tiết ca làm việc từ hệ thống.',
      submittedAmount: null,
      trimmedNotes: undefined,
    };
  }
  if (params.detail.reconciledAt) {
    return {
      valid: false,
      error: 'Ca làm việc này đã được đối soát trước đó.',
      submittedAmount: null,
      trimmedNotes: undefined,
    };
  }
  if (params.detail.status === 'OPEN') {
    return {
      valid: false,
      error: 'Chỉ có thể đối soát ca đã kết thúc (PENDING_SETTLEMENT).',
      submittedAmount: null,
      trimmedNotes: undefined,
    };
  }

  const summary = evaluateShiftReconciliationSummary(params.detail, params.submittedInput);

  if (summary.submittedAmount === null) {
    return {
      valid: false,
      error: 'Vui lòng nhập số tiền COD thực nhận hợp lệ (>= 0 VNĐ).',
      submittedAmount: null,
      trimmedNotes: undefined,
    };
  }

  if (summary.missingDataCount > 0) {
    return {
      valid: false,
      error:
        'Có đơn hàng thiếu dữ liệu đối chiếu (driverCollectAmount) từ hệ thống — không thể tự động phê duyệt.',
      submittedAmount: summary.submittedAmount,
      trimmedNotes: undefined,
    };
  }

  const trimmed = params.notes.trim();
  if (summary.requiresReason) {
    if (!trimmed) {
      return {
        valid: false,
        error:
          'Phát hiện chênh lệch COD (tại POD hoặc tiền nộp ca). Bắt buộc nhập lý do giải trình trước khi xác nhận.',
        submittedAmount: summary.submittedAmount,
        trimmedNotes: undefined,
      };
    }
    if (trimmed.length < MIN_RECONCILE_REASON_LENGTH) {
      return {
        valid: false,
        error: `Lý do giải trình chênh lệch phải có ít nhất ${MIN_RECONCILE_REASON_LENGTH} ký tự.`,
        submittedAmount: summary.submittedAmount,
        trimmedNotes: undefined,
      };
    }
  }

  if (trimmed.length > MAX_RECONCILE_REASON_LENGTH) {
    return {
      valid: false,
      error: `Ghi chú đối soát tối đa ${MAX_RECONCILE_REASON_LENGTH} ký tự.`,
      submittedAmount: summary.submittedAmount,
      trimmedNotes: undefined,
    };
  }

  return {
    valid: true,
    error: null,
    submittedAmount: summary.submittedAmount,
    trimmedNotes: trimmed ? trimmed : undefined,
  };
}

/**
 * Determines whether a shift row in `/reports` can use 1-click quick approval
 * WITHOUT opening `ShiftDetailModal`.
 *
 * CRITICAL RULE (Task 2.4):
 * - NEVER replaces `codSubmitted === 0` with `codCollected`.
 * - Only allows quick approval when shift is closed-pending (`PENDING_SETTLEMENT` / ended),
 *   NOT reconciled, and `codSubmitted === codCollected` strictly.
 * - Any discrepancy (including `codSubmitted === 0` while `codCollected > 0`) MUST open `ShiftDetailModal`.
 */
export function canQuickApproveShift(
  shift: Pick<
    ShiftOverviewItem,
    'reconciliationStatus' | 'codCollected' | 'codSubmitted' | 'endTime' | 'status'
  >,
): boolean {
  if (shift.reconciliationStatus === 'RECONCILED') return false;
  if (shift.status === 'OPEN' || (!shift.status && !shift.endTime)) return false;

  if (
    shift.codCollected === null ||
    shift.codCollected === undefined ||
    shift.codSubmitted === null ||
    shift.codSubmitted === undefined
  ) {
    return false;
  }

  const collected = Number(shift.codCollected);
  const submitted = Number(shift.codSubmitted);
  if (!Number.isFinite(collected) || !Number.isFinite(submitted) || submitted < 0) {
    return false;
  }

  return Math.round((collected - submitted) * 100) === 0;
}
