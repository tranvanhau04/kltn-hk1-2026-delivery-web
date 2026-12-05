import { test, expect } from '@playwright/test';
import {
  DEBT_ENTRY_TYPE_META,
  extractFinanceError,
  formatSignedVnd,
  formatVnd,
  getAvailablePayoutActions,
  PAYOUT_STATUS_META,
  validateCancelPayoutForm,
  validateManualDebtPaymentForm,
  validateMarkPaidForm,
  type CodPayoutStatus,
  type ShopDebtEntryType,
} from '../src/lib/financeUtils';

test.describe('Phase 5.5 Unit Tests — financeUtils', () => {
  test('formatVnd & formatSignedVnd format Vietnamese currency accurately', () => {
    const zero = formatVnd(0);
    expect(zero).toContain('0');
    expect(zero).toContain('₫');

    const pos = formatVnd(250000);
    expect(pos).toContain('250.000');
    expect(pos).toContain('₫');

    const nullFallback = formatVnd(null);
    expect(nullFallback).toContain('0');

    const nanFallback = formatVnd('invalid');
    expect(nanFallback).toContain('0');

    expect(formatSignedVnd(50000).startsWith('+')).toBe(true);
    expect(formatSignedVnd(50000)).toContain('50.000');
    expect(formatSignedVnd(-20000)).toContain('-20.000');
    expect(formatSignedVnd(0).startsWith('+')).toBe(false);
  });

  test('PAYOUT_STATUS_META covers all 6 backend statuses with exact Vietnamese labels', () => {
    const expected: Record<CodPayoutStatus, string> = {
      DRAFT: 'Nháp',
      CONFIRMED: 'Đã xác nhận',
      PAID: 'Đã thanh toán',
      SETTLED_DEBT_OFFSET: 'Đã cấn trừ công nợ',
      DEBT_CARRIED_FORWARD: 'Chuyển nợ kỳ sau',
      CANCELLED: 'Đã hủy',
    };
    (Object.keys(expected) as CodPayoutStatus[]).forEach((status) => {
      expect(PAYOUT_STATUS_META[status].label).toBe(expected[status]);
      expect(PAYOUT_STATUS_META[status].badgeClass.length).toBeGreaterThan(0);
      expect(PAYOUT_STATUS_META[status].description.length).toBeGreaterThan(0);
    });
  });

  test('DEBT_ENTRY_TYPE_META covers all 4 backend shop debt ledger entry types', () => {
    const types: ShopDebtEntryType[] = [
      'DEBT_ACCRUED',
      'DEBT_DEDUCTED',
      'DEBT_REVERSED',
      'MANUAL_PAYMENT',
    ];
    types.forEach((t) => {
      expect(DEBT_ENTRY_TYPE_META[t].label.length).toBeGreaterThan(0);
    });
    expect(DEBT_ENTRY_TYPE_META.DEBT_ACCRUED.isIncrease).toBe(true);
    expect(DEBT_ENTRY_TYPE_META.DEBT_DEDUCTED.isIncrease).toBe(false);
    expect(DEBT_ENTRY_TYPE_META.MANUAL_PAYMENT.isIncrease).toBe(false);
  });

  test('getAvailablePayoutActions enforces exact backend state machine rules', () => {
    // DRAFT -> confirm & cancel only
    expect(getAvailablePayoutActions('DRAFT', 150000)).toEqual({
      canConfirm: true,
      canMarkPaid: false,
      canFinalizeOffset: false,
      canCancel: true,
      isTerminal: false,
    });

    // CONFIRMED with netPayoutAmount > 0 -> markPaid & cancel only
    expect(getAvailablePayoutActions('CONFIRMED', 150000)).toEqual({
      canConfirm: false,
      canMarkPaid: true,
      canFinalizeOffset: false,
      canCancel: true,
      isTerminal: false,
    });

    // CONFIRMED with netPayoutAmount === 0 -> finalizeOffset & cancel only
    expect(getAvailablePayoutActions('CONFIRMED', 0)).toEqual({
      canConfirm: false,
      canMarkPaid: false,
      canFinalizeOffset: true,
      canCancel: true,
      isTerminal: false,
    });

    // Terminal statuses -> no mutations allowed
    const terminals: CodPayoutStatus[] = [
      'PAID',
      'SETTLED_DEBT_OFFSET',
      'DEBT_CARRIED_FORWARD',
      'CANCELLED',
    ];
    for (const status of terminals) {
      expect(getAvailablePayoutActions(status, 100000)).toEqual({
        canConfirm: false,
        canMarkPaid: false,
        canFinalizeOffset: false,
        canCancel: false,
        isTerminal: true,
      });
    }
  });

  test('validateMarkPaidForm validates bank transfer reference length', () => {
    expect(validateMarkPaidForm('')).not.toBeNull();
    expect(validateMarkPaidForm('  ')).not.toBeNull();
    expect(validateMarkPaidForm('AB')).not.toBeNull();
    expect(validateMarkPaidForm('A'.repeat(101))).not.toBeNull();
    expect(validateMarkPaidForm('VCB-FT261205001')).toBeNull();
  });

  test('validateCancelPayoutForm validates mandatory cancellation reason', () => {
    expect(validateCancelPayoutForm('')).not.toBeNull();
    expect(validateCancelPayoutForm('1234')).not.toBeNull();
    expect(validateCancelPayoutForm('A'.repeat(1001))).not.toBeNull();
    expect(validateCancelPayoutForm('Sai thông tin đơn hàng cần tách kỳ')).toBeNull();
  });

  test('validateManualDebtPaymentForm prevents overpayment and invalid fields', () => {
    expect(
      validateManualDebtPaymentForm({
        amount: 0,
        currentBalance: 50000,
        referenceCode: 'FT-001',
        note: 'Shop chuyển khoản trả nợ',
      }),
    ).not.toBeNull();

    expect(
      validateManualDebtPaymentForm({
        amount: 60000,
        currentBalance: 50000,
        referenceCode: 'FT-001',
        note: 'Shop chuyển khoản trả nợ',
      }),
    ).toContain('vượt quá');

    expect(
      validateManualDebtPaymentForm({
        amount: 20000,
        currentBalance: 50000,
        referenceCode: 'FT',
        note: 'Shop chuyển khoản trả nợ',
      }),
    ).not.toBeNull();

    expect(
      validateManualDebtPaymentForm({
        amount: 20000,
        currentBalance: 50000,
        referenceCode: 'FT-001',
        note: '1234',
      }),
    ).not.toBeNull();

    expect(
      validateManualDebtPaymentForm({
        amount: 50000,
        currentBalance: 50000,
        referenceCode: 'FT-261205-SHOP',
        note: 'Shop đã chuyển khoản tất toán công nợ',
      }),
    ).toBeNull();
  });

  test('extractFinanceError identifies 409 Conflict, 403 Forbidden, and fallback errors', () => {
    const conflict = extractFinanceError({
      status: 409,
      message: 'Shop đã có phiếu chi đang mở',
    });
    expect(conflict.isConflict).toBe(true);
    expect(conflict.isForbidden).toBe(false);
    expect(conflict.message).toBe('Shop đã có phiếu chi đang mở');

    const forbidden = extractFinanceError({
      status: 403,
      message: 'Forbidden resource',
    });
    expect(forbidden.isForbidden).toBe(true);
    expect(forbidden.isConflict).toBe(false);

    const unknown = extractFinanceError(null);
    expect(unknown.status).toBe(0);
    expect(unknown.isConflict).toBe(false);
    expect(unknown.isForbidden).toBe(false);
  });
});
