import { apiFetch, ApiError } from '@/lib/api';
import type {
  CodPayoutStatus,
  ShopDebtEntryType,
  ShortfallResolution,
  ShortfallResolutionStatus,
  ShortfallType,
} from '@/lib/financeUtils';

export { ApiError };

// ─── Shop / Customer Directory (ADMIN) ────────────────────────────────────────

export interface FinanceShopUser {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  role: string;
  status: string;
  createdAt?: string;
}

export async function fetchFinanceShops(search?: string): Promise<FinanceShopUser[]> {
  const qs = new URLSearchParams({ role: 'CUSTOMER', limit: '100' });
  if (search?.trim()) qs.set('search', search.trim());
  const res = await apiFetch<{ data?: FinanceShopUser[] } | FinanceShopUser[]>(
    `/users?${qs.toString()}`,
  );
  if (Array.isArray(res)) return res;
  return Array.isArray(res?.data) ? res.data : [];
}

// ─── Eligible COD Orders Preview ──────────────────────────────────────────────

export interface EligibleOrderPreviewItem {
  orderId: string;
  orderCode: string;
  status: string;
  codSettlementStatus: string;
  feePayer: 'SENDER' | 'RECEIVER';
  codAmount: number;
  settledShopCodAmount: number;
  shippingFeeDeducted: number;
  returnFeeDeducted: number;
  netItemAmount: number;
  updatedAt: string;
}

export interface PayoutPeriodSummary {
  totalOrders: number;
  totalCodCollected: number;
  totalShippingFee: number;
  totalReturnFee: number;
  grossPeriodNet: number;
  previousDebtBroughtForward: number;
  rawBalance: number;
  debtDeductedAmount: number;
  newDebtCarriedForward: number;
  netPayoutAmount: number;
  expectedTerminalStatus: 'PAID' | 'SETTLED_DEBT_OFFSET' | 'DEBT_CARRIED_FORWARD';
}

export interface EligibleOrdersPreviewResponse {
  success: boolean;
  customer: {
    id: string;
    fullName: string;
    phone: string;
    email: string | null;
  };
  hasActivePayout: boolean;
  activePayout: {
    id: string;
    code: string;
    status: CodPayoutStatus;
    createdAt: string;
  } | null;
  currentDebtBalance: number;
  summary: PayoutPeriodSummary;
  orders: EligibleOrderPreviewItem[];
}

export async function fetchEligibleOrdersPreview(
  customerId: string,
): Promise<EligibleOrdersPreviewResponse> {
  return apiFetch<EligibleOrdersPreviewResponse>(
    `/settlements/shops/${encodeURIComponent(customerId)}/eligible-orders`,
  );
}

// ─── COD Payouts ──────────────────────────────────────────────────────────────

export interface PayoutRecord {
  id: string;
  code: string;
  customerId: string;
  customer?: {
    id: string;
    fullName: string | null;
    phone: string | null;
    email: string | null;
  };
  status: CodPayoutStatus;
  totalOrders: number;
  totalCodCollected: number;
  totalShippingFee: number;
  totalReturnFee: number;
  grossPeriodNet: number;
  previousDebtBroughtForward: number;
  debtDeductedAmount: number;
  newDebtCarriedForward: number;
  netPayoutAmount: number;
  bankName: string | null;
  bankAccountNo: string | null;
  bankAccountHolder: string | null;
  paymentReference: string | null;
  cancelledReason: string | null;
  createdBy: string | null;
  createdByName?: string | null;
  confirmedBy: string | null;
  confirmedByName?: string | null;
  confirmedAt: string | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PayoutListResponse {
  success: boolean;
  items: PayoutRecord[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PayoutItemDetail {
  id: string;
  payoutId: string;
  orderId: string;
  orderCode: string | null;
  receiverName: string | null;
  feePayer: string | null;
  activeOrderId: string | null;
  orderStatusSnapshot: string;
  codAmountSnapshot: number;
  settledShopCodAmount: number;
  shippingFeeDeducted: number;
  returnFeeDeducted: number;
  netItemAmount: number;
  createdAt: string;
}

export interface PayoutLedgerEntry {
  id: string;
  entryType: ShopDebtEntryType;
  amount: number;
  balanceAfter: number;
  referenceCode: string | null;
  note: string | null;
  createdBy: string | null;
  createdAt: string;
}

export interface PayoutDetailResponse {
  success: boolean;
  payout: PayoutRecord;
  items: PayoutItemDetail[];
  ledgerEntries: PayoutLedgerEntry[];
}

export interface CreatePayoutPayload {
  customerId: string;
  orderIds?: string[];
  bankName?: string;
  bankAccountNo?: string;
  bankAccountHolder?: string;
}

export interface CreatePayoutResponse {
  success: boolean;
  message: string;
  payout: PayoutRecord;
  expectedTerminalStatus: CodPayoutStatus;
}

export async function fetchAllPayouts(params?: {
  page?: number;
  limit?: number;
  customerId?: string;
  status?: CodPayoutStatus | '';
  search?: string;
}): Promise<PayoutListResponse> {
  const qs = new URLSearchParams();
  if (params?.page) qs.set('page', String(params.page));
  if (params?.limit) qs.set('limit', String(params.limit));
  if (params?.customerId) qs.set('customerId', params.customerId);
  if (params?.status) qs.set('status', params.status);
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch<PayoutListResponse>(`/settlements/payouts${suffix}`);
}

export async function fetchShopPayouts(
  customerId: string,
  params?: {
    page?: number;
    limit?: number;
    status?: CodPayoutStatus | '';
    search?: string;
  },
): Promise<PayoutListResponse> {
  const qs = new URLSearchParams();
  if (params?.page) qs.set('page', String(params.page));
  if (params?.limit) qs.set('limit', String(params.limit));
  if (params?.status) qs.set('status', params.status);
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch<PayoutListResponse>(
    `/settlements/shops/${encodeURIComponent(customerId)}/payouts${suffix}`,
  );
}

export async function fetchPayoutDetail(payoutId: string): Promise<PayoutDetailResponse> {
  return apiFetch<PayoutDetailResponse>(`/settlements/payouts/${encodeURIComponent(payoutId)}`);
}

export async function createCodPayout(payload: CreatePayoutPayload): Promise<CreatePayoutResponse> {
  return apiFetch<CreatePayoutResponse>('/settlements/payouts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function confirmCodPayout(payoutId: string): Promise<{
  success: boolean;
  message: string;
  payout: PayoutRecord;
}> {
  return apiFetch(`/settlements/payouts/${encodeURIComponent(payoutId)}/confirm`, {
    method: 'PATCH',
  });
}

export async function markCodPayoutPaid(
  payoutId: string,
  payload: { paymentReference: string; note?: string },
): Promise<{
  success: boolean;
  message: string;
  payout: PayoutRecord;
  finalShopDebtBalance: number;
  ledgerEntry: PayoutLedgerEntry | null;
}> {
  return apiFetch(`/settlements/payouts/${encodeURIComponent(payoutId)}/mark-paid`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function finalizeOffsetCodPayout(
  payoutId: string,
  payload?: { note?: string },
): Promise<{
  success: boolean;
  message: string;
  payout: PayoutRecord;
  finalShopDebtBalance: number;
  ledgerEntry: PayoutLedgerEntry | null;
}> {
  return apiFetch(`/settlements/payouts/${encodeURIComponent(payoutId)}/finalize-offset`, {
    method: 'PATCH',
    body: JSON.stringify(payload ?? {}),
  });
}

export async function cancelCodPayout(
  payoutId: string,
  payload: { reason: string },
): Promise<{
  success: boolean;
  message: string;
  payout: PayoutRecord;
  restoredOrderIds: string[];
}> {
  return apiFetch(`/settlements/payouts/${encodeURIComponent(payoutId)}/cancel`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

// ─── Shop Debt Ledger ─────────────────────────────────────────────────────────

export interface ShopDebtLedgerItem {
  id: string;
  customerId: string;
  payoutId: string | null;
  entryType: ShopDebtEntryType;
  amount: number;
  balanceAfter: number;
  referenceCode: string | null;
  note: string | null;
  createdBy: string | null;
  createdByName: string | null;
  createdAt: string;
}

export interface ShopDebtLedgerResponse {
  success: boolean;
  customer: {
    id: string;
    fullName: string;
    phone: string;
    email: string | null;
  };
  currentBalance: number;
  summary: {
    totalAccrued: number;
    totalDeducted: number;
    totalReversed: number;
    totalManualPaid: number;
    entryCount: number;
  };
  items: ShopDebtLedgerItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export async function fetchShopDebtLedger(
  customerId: string,
  params?: {
    page?: number;
    limit?: number;
    entryType?: ShopDebtEntryType | '';
    startDate?: string;
    endDate?: string;
  },
): Promise<ShopDebtLedgerResponse> {
  const qs = new URLSearchParams();
  if (params?.page) qs.set('page', String(params.page));
  if (params?.limit) qs.set('limit', String(params.limit));
  if (params?.entryType) qs.set('entryType', params.entryType);
  if (params?.startDate) qs.set('startDate', params.startDate);
  if (params?.endDate) qs.set('endDate', params.endDate);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch<ShopDebtLedgerResponse>(
    `/settlements/shops/${encodeURIComponent(customerId)}/debt-ledger${suffix}`,
  );
}

export async function recordManualShopDebtPayment(
  customerId: string,
  payload: { amount: number; referenceCode: string; note: string },
): Promise<{
  success: boolean;
  idempotentReplay: boolean;
  message: string;
  previousBalance: number;
  currentBalance: number;
  entry: ShopDebtLedgerItem;
}> {
  return apiFetch(
    `/settlements/shops/${encodeURIComponent(customerId)}/record-debt-payment`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

// ─── COD Shortfalls Management (ADMIN only) ──────────────────────────────────

export interface ShortfallDriverInfo {
  id: string;
  fullName: string | null;
  phone: string | null;
  licensePlate: string | null;
  vehicleType?: string | null;
}

export interface ShortfallShopInfo {
  id: string;
  fullName: string | null;
  phone: string | null;
  email: string | null;
}

export interface ShortfallListItem {
  orderId: string;
  orderCode: string;
  orderStatus: string;
  codSettlementStatus: string;
  shortfallType: ShortfallType;
  resolutionStatus: ShortfallResolutionStatus;
  shiftId: string | null;
  shiftStatus: string | null;
  shiftCodCollected: number | null;
  shiftCodSubmitted: number | null;
  shiftDiscrepancy: number;
  driver: ShortfallDriverInfo | null;
  shop: ShortfallShopInfo | null;
  feePayer: 'SENDER' | 'RECEIVER';
  codAmount: number;
  deliveryFee: number;
  insuranceFee: number;
  driverCollectAmount: number;
  podCodCollected: number | null;
  podShortfallAmount: number;
  shortfallAmount: number;
  reason: string;
  allowedResolutions: ShortfallResolution[];
  shortfallResolution: ShortfallResolution | null;
  shortfallResolvedBy: string | null;
  shortfallResolvedByName: string | null;
  shortfallResolvedAt: string | null;
  shortfallResolutionNote: string | null;
  driverDebtAmount: number;
  settledShopCodAmount: number | null;
  platformFeeCollected: number | null;
  updatedAt: string;
}

export interface ShortfallListResponse {
  success: boolean;
  items: ShortfallListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  summary: {
    pendingCount: number;
    resolvedCount: number;
  };
}

export interface ShortfallAllocationPreview {
  codAmount: number;
  totalFee: number;
  driverCollectAmount: number;
  podCodCollected: number;
  driverDebtAmount: number;
  settledShopCodAmount: number;
  platformFeeCollected: number;
  expectedShippingFeeDeducted: number;
  expectedNetItemAmount: number;
  accountingBalanced: boolean;
}

export interface ShortfallDetailResponse {
  success: boolean;
  order: {
    id: string;
    code: string;
    status: string;
    feePayer: 'SENDER' | 'RECEIVER';
    codAmount: number;
    deliveryFee: number;
    insuranceFee: number;
    driverCollectAmount: number;
    codSettlementStatus: string;
    shortfallAmount: number;
    shortfallResolution: ShortfallResolution | null;
    shortfallResolvedBy: string | null;
    shortfallResolvedByName: string | null;
    shortfallResolvedAt: string | null;
    shortfallResolutionNote: string | null;
    driverDebtAmount: number;
    settledShopCodAmount: number | null;
    platformFeeCollected: number | null;
  };
  pod: {
    id: string;
    stopId: string | null;
    codCollected: number;
    photoUrl: string | null;
    confirmedAt: string | null;
  } | null;
  shift: {
    id: string;
    status: string | null;
    startTime: string | null;
    endTime: string | null;
    codCollected: number;
    codSubmitted: number;
    discrepancy: number;
    reconciledBy: string | null;
    reconciledAt: string | null;
  } | null;
  driver: ShortfallDriverInfo | null;
  shop: ShortfallShopInfo | null;
  classification: {
    shortfallType: ShortfallType;
    resolutionStatus: ShortfallResolutionStatus;
    podShortfallAmount: number;
    shiftDiscrepancy: number;
    effectiveShortfallAmount: number;
    reason: string;
    allowedResolutions: ShortfallResolution[];
  };
  accountingPreview: {
    DRIVER_DEBT_CONFIRMED: ShortfallAllocationPreview;
    ADJUST_SHOP_COD: ShortfallAllocationPreview | null;
  };
}

export interface ResolveShortfallPayload {
  resolution: ShortfallResolution;
  note: string;
  evidenceUrl?: string;
}

export interface ResolveShortfallResponse {
  success: boolean;
  message: string;
  shortfallType: ShortfallType;
  order: ShortfallDetailResponse['order'];
  allocation: ShortfallAllocationPreview;
}

export interface ShortfallsSummaryResponse {
  success: boolean;
  total: number;
  summary: {
    pendingCount: number;
    resolvedCount: number;
  };
}

export async function fetchShortfallsSummary(): Promise<ShortfallsSummaryResponse> {
  return apiFetch<ShortfallsSummaryResponse>('/settlements/shortfalls?status=PENDING&limit=1');
}

export async function fetchShortfalls(params?: {
  page?: number;
  limit?: number;
  status?: 'PENDING' | 'RESOLVED' | 'ALL';
  shortfallType?: ShortfallType | '';
  driverId?: string;
  shiftId?: string;
  search?: string;
}): Promise<ShortfallListResponse> {
  const qs = new URLSearchParams();
  if (params?.page) qs.set('page', String(params.page));
  if (params?.limit) qs.set('limit', String(params.limit));
  if (params?.status) qs.set('status', params.status);
  if (params?.shortfallType) qs.set('shortfallType', params.shortfallType);
  if (params?.driverId?.trim()) qs.set('driverId', params.driverId.trim());
  if (params?.shiftId?.trim()) qs.set('shiftId', params.shiftId.trim());
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch<ShortfallListResponse>(`/settlements/shortfalls${suffix}`);
}

export async function fetchShortfallDetail(orderId: string): Promise<ShortfallDetailResponse> {
  return apiFetch<ShortfallDetailResponse>(
    `/settlements/shortfalls/${encodeURIComponent(orderId)}`,
  );
}

export async function resolveShortfallOrder(
  orderId: string,
  payload: ResolveShortfallPayload,
): Promise<ResolveShortfallResponse> {
  return apiFetch<ResolveShortfallResponse>(
    `/settlements/orders/${encodeURIComponent(orderId)}/resolve-shortfall`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

// ─── Authoritative Admin Finance Summary & Debts Overview ─────────────────────

export interface FinanceDashboardSummaryResponse {
  totalCodSettled: number;
  totalShippingFee: number;
  totalReturnFee: number;
  totalPaidOut: number;
  pendingPayoutCount: number;
  completedPayoutCount: number;
  totalShopDebt: number;
  shopsWithDebtCount: number;
  totalShopsCount: number;
  pendingShortfallCount: number;
  recentPayouts: PayoutRecord[];
}

export async function fetchFinanceSummary(): Promise<FinanceDashboardSummaryResponse> {
  return apiFetch<FinanceDashboardSummaryResponse>('/settlements/summary');
}

export interface ShopDebtOverviewItem {
  shop: FinanceShopUser;
  currentBalance: number;
  totalAccrued: number;
  totalDeducted: number;
  totalManualPaid: number;
  entryCount: number;
}

export interface DebtsOverviewResponse {
  totals: {
    totalBalance: number;
    shopsWithDebt: number;
    totalShops: number;
    totalAccrued: number;
    totalDeducted: number;
    totalManualPaid: number;
    totalSettled: number;
  };
  items: ShopDebtOverviewItem[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export async function fetchDebtsOverview(params?: {
  search?: string;
  onlyWithDebt?: boolean;
  page?: number;
  limit?: number;
}): Promise<DebtsOverviewResponse> {
  const qs = new URLSearchParams();
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  if (params?.onlyWithDebt) qs.set('onlyWithDebt', 'true');
  if (params?.page) qs.set('page', String(params.page));
  if (params?.limit) qs.set('limit', String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch<DebtsOverviewResponse>(`/settlements/debts/overview${suffix}`);
}


// ─── Phase 4: SePay Webhook + VietQR + Gated Mock Simulator ───────────────────

export interface BankTransactionItem {
  id: string;
  provider: 'SEPAY' | 'MOCK';
  externalTxId: string;
  direction: 'IN' | 'OUT';
  amount: number;
  transferContent: string;
  accountNo: string | null;
  gateway: string | null;
  transactionAt: string | null;
  matchedType: 'COD_PAYOUT' | 'SHOP_DEBT' | null;
  matchedId: string | null;
  status: 'RECEIVED' | 'MATCHED' | 'UNMATCHED' | 'AMOUNT_MISMATCH' | 'DUPLICATE' | 'FAILED';
  errorNote: string | null;
  createdAt: string;
}

export interface BankTransactionsResponse {
  data: BankTransactionItem[];
  simulatorEnabled: boolean;
}

export interface PayoutVietQrResponse {
  payoutId: string;
  payoutCode: string;
  status: CodPayoutStatus;
  amount: number;
  bankName: string | null;
  bankAccountNo: string | null;
  bankAccountHolder: string | null;
  transferContent: string;
  qrImageUrl: string | null;
  simulatorEnabled: boolean;
}

export async function fetchBankTransactions(status?: string): Promise<BankTransactionsResponse> {
  const qs = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
  return apiFetch<BankTransactionsResponse>(`/payments/bank-transactions${qs}`);
}

export async function fetchPayoutVietQr(payoutId: string): Promise<PayoutVietQrResponse> {
  return apiFetch<PayoutVietQrResponse>(`/payments/payouts/${encodeURIComponent(payoutId)}/vietqr`);
}

export async function triggerBankSimulator(
  payoutId: string,
  amountOverride?: number,
): Promise<{ ok: boolean; status: string; reason?: string; payoutStatus?: string }> {
  return apiFetch('/payments/simulator/trigger', {
    method: 'POST',
    body: JSON.stringify({ payoutId, amountOverride }),
  });
}
