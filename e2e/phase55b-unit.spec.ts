import { test, expect } from '@playwright/test';
import {
  getShortfallResolveEligibility,
  SHORTFALL_RESOLUTION_META,
  SHORTFALL_STATUS_META,
  SHORTFALL_TYPE_META,
  validateResolveShortfallForm,
} from '../src/lib/financeUtils';
import {
  canQuickApproveShift,
  evaluateShiftReconciliationSummary,
  evaluateStopCodReconciliation,
  getAuthoritativeDriverCollectAmount,
  getInitialSubmittedCashInput,
  parseSubmittedCashInput,
  validateShiftReconciliationForm,
} from '../src/lib/shiftReconciliationUtils';
import type { ShiftDetail } from '../src/types/domain';

test.describe('Phase 5.5b Unit Tests — Shortfall Management Helpers', () => {
  test('SHORTFALL metadata maps cover all Backend types, statuses, and resolutions', () => {
    expect(SHORTFALL_TYPE_META.POD_SHORTFALL.label).toContain('POD');
    expect(SHORTFALL_TYPE_META.SHIFT_SHORTFALL.label).toContain('ca');
    expect(SHORTFALL_STATUS_META.PENDING.label.length).toBeGreaterThan(0);
    expect(SHORTFALL_STATUS_META.RESOLVED.label.length).toBeGreaterThan(0);
    expect(SHORTFALL_RESOLUTION_META.DRIVER_DEBT_CONFIRMED.label).toContain('DRIVER_DEBT_CONFIRMED');
    expect(SHORTFALL_RESOLUTION_META.ADJUST_SHOP_COD.label).toContain('ADJUST_SHOP_COD');
  });

  test('validateResolveShortfallForm enforces allowedResolutions, note length, and evidenceUrl length', () => {
    // Missing resolution
    expect(
      validateResolveShortfallForm({
        resolution: '',
        allowedResolutions: ['DRIVER_DEBT_CONFIRMED'],
        note: 'Biên bản đầy đủ',
      }),
    ).not.toBeNull();

    // Disallowed resolution (SF-06: ADJUST_SHOP_COD forbidden on SHIFT_SHORTFALL)
    expect(
      validateResolveShortfallForm({
        resolution: 'ADJUST_SHOP_COD',
        allowedResolutions: ['DRIVER_DEBT_CONFIRMED'],
        note: 'Thử điều chỉnh COD cho shift shortfall',
      }),
    ).toContain('không được phép');

    // Empty / too short note
    expect(
      validateResolveShortfallForm({
        resolution: 'DRIVER_DEBT_CONFIRMED',
        allowedResolutions: ['DRIVER_DEBT_CONFIRMED'],
        note: '   ',
      }),
    ).not.toBeNull();

    expect(
      validateResolveShortfallForm({
        resolution: 'DRIVER_DEBT_CONFIRMED',
        allowedResolutions: ['DRIVER_DEBT_CONFIRMED'],
        note: '1234',
      }),
    ).toContain('5 ký tự');

    // Evidence URL > 500 chars
    expect(
      validateResolveShortfallForm({
        resolution: 'DRIVER_DEBT_CONFIRMED',
        allowedResolutions: ['DRIVER_DEBT_CONFIRMED'],
        note: 'Ghi nợ tài xế theo biên bản kiểm kê',
        evidenceUrl: `https://example.com/${'a'.repeat(500)}`,
      }),
    ).toContain('500 ký tự');

    // Valid payload
    expect(
      validateResolveShortfallForm({
        resolution: 'ADJUST_SHOP_COD',
        allowedResolutions: ['DRIVER_DEBT_CONFIRMED', 'ADJUST_SHOP_COD'],
        note: 'Biên bản đồng kiểm xác nhận khách giảm 30.000đ',
        evidenceUrl: 'https://cdn.smartexpress.vn/evidence/1.jpg',
      }),
    ).toBeNull();
  });

  test('getShortfallResolveEligibility blocks double-resolution, OPEN shifts, and unclosed POD_SHORTFALL shifts', () => {
    // Already resolved -> blocked
    expect(
      getShortfallResolveEligibility({
        resolutionStatus: 'RESOLVED',
        codSettlementStatus: 'RECONCILED_AT_HUB',
        shortfallType: 'POD_SHORTFALL',
        shiftStatus: 'CLOSED',
        allowedResolutions: ['DRIVER_DEBT_CONFIRMED'],
      }).canResolve,
    ).toBe(false);

    // OPEN shift -> blocked
    expect(
      getShortfallResolveEligibility({
        resolutionStatus: 'PENDING',
        codSettlementStatus: 'SHORTFALL_PENDING_REVIEW',
        shortfallType: 'SHIFT_SHORTFALL',
        shiftStatus: 'OPEN',
        allowedResolutions: ['DRIVER_DEBT_CONFIRMED'],
      }).canResolve,
    ).toBe(false);

    // POD_SHORTFALL while shift is PENDING_SETTLEMENT (not CLOSED) -> blocked
    expect(
      getShortfallResolveEligibility({
        resolutionStatus: 'PENDING',
        codSettlementStatus: 'SHORTFALL_PENDING_REVIEW',
        shortfallType: 'POD_SHORTFALL',
        shiftStatus: 'PENDING_SETTLEMENT',
        allowedResolutions: ['DRIVER_DEBT_CONFIRMED'],
      }).canResolve,
    ).toBe(false);

    // POD_SHORTFALL while shift is CLOSED -> allowed
    expect(
      getShortfallResolveEligibility({
        resolutionStatus: 'PENDING',
        codSettlementStatus: 'SHORTFALL_PENDING_REVIEW',
        shortfallType: 'POD_SHORTFALL',
        shiftStatus: 'CLOSED',
        allowedResolutions: ['DRIVER_DEBT_CONFIRMED', 'ADJUST_SHOP_COD'],
      }).canResolve,
    ).toBe(true);

    // SHIFT_SHORTFALL while shift is PENDING_SETTLEMENT -> allowed (DRIVER_DEBT_CONFIRMED)
    expect(
      getShortfallResolveEligibility({
        resolutionStatus: 'PENDING',
        codSettlementStatus: 'SHORTFALL_PENDING_REVIEW',
        shortfallType: 'SHIFT_SHORTFALL',
        shiftStatus: 'PENDING_SETTLEMENT',
        allowedResolutions: ['DRIVER_DEBT_CONFIRMED'],
      }).canResolve,
    ).toBe(true);
  });
});

test.describe('Phase 5.5b Unit Tests — Shift Reconciliation Rules (13 Scenarios)', () => {
  test('1-5. Uses authoritative driverCollectAmount (never codAmount) for SENDER, RECEIVER, deliveryFee, and insuranceFee', () => {
    // SENDER pays shipping: codAmount=300k, deliveryFee=25k, insuranceFee=5k => driverCollectAmount=300k
    const senderMatch = evaluateStopCodReconciliation({
      driverCollectAmount: 300000,
      pod: { codCollected: 300000 },
    });
    expect(senderMatch.status).toBe('MATCH');
    expect(senderMatch.expectedCollectAmount).toBe(300000);
    expect(senderMatch.discrepancy).toBe(0);

    // RECEIVER pays shipping: codAmount=300k, deliveryFee=25k, insuranceFee=5k => driverCollectAmount=330k
    // Driver only collected 300k (codAmount) => MUST be flagged DEFICIT 30k, NOT MATCH!
    const receiverDeficit = evaluateStopCodReconciliation({
      driverCollectAmount: 330000,
      pod: { codCollected: 300000 },
    });
    expect(receiverDeficit.status).toBe('DEFICIT');
    expect(receiverDeficit.expectedCollectAmount).toBe(330000);
    expect(receiverDeficit.discrepancy).toBe(30000);
    expect(receiverDeficit.label).toContain('Thiếu');

    // RECEIVER pays shipping full collection: 330k collected vs 330k expected => MATCH
    const receiverMatch = evaluateStopCodReconciliation({
      driverCollectAmount: 330000,
      pod: { codCollected: 330000 },
    });
    expect(receiverMatch.status).toBe('MATCH');
    expect(receiverMatch.discrepancy).toBe(0);
  });

  test('6. Handles COD = 0 orders accurately (both prepaid SENDER and RECEIVER-pays-fee-only)', () => {
    // Prepaid SENDER order: codAmount=0, driverCollectAmount=0, pod=0 => MATCH
    const prepaidMatch = evaluateStopCodReconciliation({
      driverCollectAmount: 0,
      pod: { codCollected: 0 },
    });
    expect(prepaidMatch.status).toBe('MATCH');
    expect(prepaidMatch.expectedCollectAmount).toBe(0);

    // RECEIVER order with COD=0, deliveryFee=25k, insuranceFee=5k => driverCollectAmount=30k
    const receiverZeroCodDeficit = evaluateStopCodReconciliation({
      driverCollectAmount: 30000,
      pod: { codCollected: 0 },
    });
    expect(receiverZeroCodDeficit.status).toBe('DEFICIT');
    expect(receiverZeroCodDeficit.discrepancy).toBe(30000);
  });

  test('7. Handles missing POD and null/undefined API values safely without falling back to codAmount', () => {
    const missingPod = evaluateStopCodReconciliation({
      driverCollectAmount: 250000,
      pod: null,
    });
    expect(missingPod.status).toBe('MISSING_POD');
    expect(missingPod.podCodCollected).toBeNull();
    expect(missingPod.label).toBe('Chưa có POD');

    // Null/undefined driverCollectAmount MUST return null (never silently use codAmount)
    expect(getAuthoritativeDriverCollectAmount({ driverCollectAmount: null })).toBeNull();
    expect(getAuthoritativeDriverCollectAmount({ driverCollectAmount: undefined })).toBeNull();
    expect(getAuthoritativeDriverCollectAmount(null)).toBeNull();

    const missingApiField = evaluateStopCodReconciliation({
      driverCollectAmount: undefined,
      pod: { codCollected: 250000 },
    });
    expect(missingApiField.status).toBe('DATA_UNAVAILABLE');
  });

  test('8-9. Distinguishes deficit (Thiếu) and surplus (Thừa) clearly', () => {
    const deficit = evaluateStopCodReconciliation({
      driverCollectAmount: 500000,
      pod: { codCollected: 450000 },
    });
    expect(deficit.status).toBe('DEFICIT');
    expect(deficit.discrepancy).toBe(50000);
    expect(deficit.label).toContain('Thiếu');

    const surplus = evaluateStopCodReconciliation({
      driverCollectAmount: 500000,
      pod: { codCollected: 520000 },
    });
    expect(surplus.status).toBe('SURPLUS');
    expect(surplus.discrepancy).toBe(-20000);
    expect(surplus.label).toContain('Thừa');
  });

  test('10-11. Requires discrepancy reason when POD or shift cash has discrepancy, optional when matched', () => {
    const baseDetail: Pick<ShiftDetail, 'status' | 'reconciledAt' | 'codCollected' | 'stops'> = {
      status: 'PENDING_SETTLEMENT',
      reconciledAt: null,
      codCollected: 300000,
      stops: [
        {
          stopId: 's-1',
          sequenceNo: 1,
          status: 'COMPLETED',
          orderId: 'o-1',
          orderCode: 'ORD-1',
          receiverName: 'Khách A',
          receiverPhone: '0901234567',
          deliveryAddress: 'HCM',
          codAmount: 300000,
          deliveryFee: 25000,
          insuranceFee: 5000,
          feePayer: 'RECEIVER',
          driverCollectAmount: 330000,
          pod: { codCollected: 300000 },
        },
      ],
    };

    // Even if cash submitted matches codCollected (300k === 300k), POD has deficit (300k vs 330k) => reason REQUIRED
    const summary = evaluateShiftReconciliationSummary(baseDetail, '300000');
    expect(summary.hasPodDiscrepancy).toBe(true);
    expect(summary.requiresReason).toBe(true);

    // Missing reason -> BLOCKED
    const missingReason = validateShiftReconciliationForm({
      detail: baseDetail,
      submittedInput: '300000',
      notes: '',
    });
    expect(missingReason.valid).toBe(false);
    expect(missingReason.error).toContain('Bắt buộc nhập lý do giải trình');

    // Too short reason (< 5 chars) -> BLOCKED
    const shortReason = validateShiftReconciliationForm({
      detail: baseDetail,
      submittedInput: '300000',
      notes: '123',
    });
    expect(shortReason.valid).toBe(false);
    expect(shortReason.error).toContain('5 ký tự');

    // Valid reason -> ALLOWED
    const withReason = validateShiftReconciliationForm({
      detail: baseDetail,
      submittedInput: '300000',
      notes: 'Khách thanh toán thiếu phí ship, chuyển bộ phận Shortfall xử lý',
    });
    expect(withReason.valid).toBe(true);
    expect(withReason.submittedAmount).toBe(300000);
    expect(withReason.trimmedNotes).toBe(
      'Khách thanh toán thiếu phí ship, chuyển bộ phận Shortfall xử lý',
    );

    // Matched 100% (POD matches & shift cash matches) -> notes optional
    const matchedDetail: Pick<ShiftDetail, 'status' | 'reconciledAt' | 'codCollected' | 'stops'> = {
      status: 'PENDING_SETTLEMENT',
      reconciledAt: null,
      codCollected: 330000,
      stops: [
        {
          ...baseDetail.stops[0],
          pod: { codCollected: 330000 },
        },
      ],
    };
    const matchedOk = validateShiftReconciliationForm({
      detail: matchedDetail,
      submittedInput: '330000',
      notes: '',
    });
    expect(matchedOk.valid).toBe(true);
    expect(matchedOk.trimmedNotes).toBeUndefined();
  });

  test('12. codSubmitted === 0 is NEVER replaced with codCollected', () => {
    expect(getInitialSubmittedCashInput(0)).toBe('0');
    expect(getInitialSubmittedCashInput(null)).toBe('');
    expect(getInitialSubmittedCashInput(undefined)).toBe('');
    expect(parseSubmittedCashInput('0')).toBe(0);
    expect(parseSubmittedCashInput('')).toBeNull();

    // Quick approve MUST be FALSE when codSubmitted === 0 and codCollected > 0
    expect(
      canQuickApproveShift({
        reconciliationStatus: 'PENDING',
        status: 'PENDING_SETTLEMENT',
        endTime: '2026-12-05T08:00:00.000Z',
        codCollected: 500000,
        codSubmitted: 0,
      }),
    ).toBe(false);

    // Quick approve is TRUE when BOTH codCollected === 0 and codSubmitted === 0 (legitimate zero-COD shift)
    expect(
      canQuickApproveShift({
        reconciliationStatus: 'PENDING',
        status: 'PENDING_SETTLEMENT',
        endTime: '2026-12-05T08:00:00.000Z',
        codCollected: 0,
        codSubmitted: 0,
      }),
    ).toBe(true);

    // Quick approve is TRUE when codCollected === codSubmitted > 0
    expect(
      canQuickApproveShift({
        reconciliationStatus: 'PENDING',
        status: 'PENDING_SETTLEMENT',
        endTime: '2026-12-05T08:00:00.000Z',
        codCollected: 500000,
        codSubmitted: 500000,
      }),
    ).toBe(true);

    // Quick approve MUST be FALSE when shift is OPEN even if amounts match
    expect(
      canQuickApproveShift({
        reconciliationStatus: 'PENDING',
        status: 'OPEN',
        endTime: null,
        codCollected: 0,
        codSubmitted: 0,
      }),
    ).toBe(false);
  });

  test('13. Blocks approval when required fields or authoritative data are missing', () => {
    // Missing detail
    expect(
      validateShiftReconciliationForm({
        detail: null,
        submittedInput: '100000',
        notes: 'Valid note',
      }).valid,
    ).toBe(false);

    // Empty submitted input
    expect(
      validateShiftReconciliationForm({
        detail: { status: 'PENDING_SETTLEMENT', reconciledAt: null, codCollected: 100000, stops: [] },
        submittedInput: '',
        notes: '',
      }).valid,
    ).toBe(false);

    // OPEN shift
    expect(
      validateShiftReconciliationForm({
        detail: { status: 'OPEN', reconciledAt: null, codCollected: 100000, stops: [] },
        submittedInput: '100000',
        notes: '',
      }).valid,
    ).toBe(false);

    // Missing authoritative driverCollectAmount on a stop with POD
    expect(
      validateShiftReconciliationForm({
        detail: {
          status: 'PENDING_SETTLEMENT',
          reconciledAt: null,
          codCollected: 100000,
          stops: [
            {
              stopId: 's-missing',
              sequenceNo: 1,
              status: 'COMPLETED',
              orderId: 'o-missing',
              orderCode: 'ORD-MISS',
              receiverName: 'Khách',
              receiverPhone: '0900000000',
              deliveryAddress: 'HCM',
              codAmount: 100000,
              driverCollectAmount: null,
              pod: { codCollected: 100000 },
            },
          ],
        },
        submittedInput: '100000',
        notes: 'Valid note',
      }).valid,
    ).toBe(false);
  });
});
