import { apiFetch, ApiError } from '@/lib/api';
import type {
  CustomerAddress,
  CustomerAddressType,
  CustomerOrder,
  CustomerOrderDetail,
  FeePayer,
  OrderStatus,
  PaginatedCustomerOrders,
  PickupMethod,
  PricingEstimateResponse,
  PublicPricingRule,
  PublicTrackingData,
  ServiceType,
  User,
} from '@/types/domain';

export { ApiError };

// ─── Auth & Profile ───────────────────────────────────────────────────────────

export interface AuthTokenResponse {
  accessToken: string;
  refreshToken?: string;
  tokenType: string;
  expiresIn: string;
  user: User;
}

export interface RegisterCustomerPayload {
  fullName: string;
  phone: string;
  email?: string;
  password: string;
}

export interface UpdateProfilePayload {
  fullName?: string;
  phone?: string;
  email?: string | null;
}

export async function registerCustomerApi(
  payload: RegisterCustomerPayload,
): Promise<AuthTokenResponse> {
  return apiFetch<AuthTokenResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
    publicRequest: true,
    skipAuthRedirect: true,
  });
}

export async function loginWithIdentifierApi(
  identifier: string,
  password: string,
): Promise<AuthTokenResponse> {
  return apiFetch<AuthTokenResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier: identifier.trim(), password }),
    publicRequest: true,
    skipAuthRedirect: true,
  });
}

export async function fetchMyProfile(): Promise<User & { sub?: string }> {
  return apiFetch<User & { sub?: string }>('/auth/profile');
}

export async function updateMyProfile(
  payload: UpdateProfilePayload,
): Promise<User & { sub?: string }> {
  return apiFetch<User & { sub?: string }>('/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

// ─── Customer Addresses ───────────────────────────────────────────────────────

export interface CreateCustomerAddressPayload {
  label: string;
  contactName: string;
  contactPhone: string;
  addressLine: string;
  ward?: string | null;
  district?: string | null;
  city?: string | null;
  latitude?: number;
  longitude?: number;
  type?: CustomerAddressType;
  isDefault?: boolean;
}

export type UpdateCustomerAddressPayload = Partial<CreateCustomerAddressPayload>;

export async function listCustomerAddresses(
  type?: CustomerAddressType,
): Promise<CustomerAddress[]> {
  const qs = type ? `?type=${encodeURIComponent(type)}` : '';
  return apiFetch<CustomerAddress[]>(`/customer/addresses${qs}`);
}

export async function getCustomerAddress(id: string): Promise<CustomerAddress> {
  return apiFetch<CustomerAddress>(`/customer/addresses/${encodeURIComponent(id)}`);
}

export async function createCustomerAddress(
  payload: CreateCustomerAddressPayload,
): Promise<CustomerAddress> {
  return apiFetch<CustomerAddress>('/customer/addresses', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCustomerAddress(
  id: string,
  payload: UpdateCustomerAddressPayload,
): Promise<CustomerAddress> {
  return apiFetch<CustomerAddress>(`/customer/addresses/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function setDefaultCustomerAddress(id: string): Promise<CustomerAddress> {
  return apiFetch<CustomerAddress>(`/customer/addresses/${encodeURIComponent(id)}/default`, {
    method: 'PATCH',
  });
}

export async function deleteCustomerAddress(id: string): Promise<{ success: true; id: string }> {
  return apiFetch<{ success: true; id: string }>(
    `/customer/addresses/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  );
}

// ─── Public Pricing ───────────────────────────────────────────────────────────

export interface EstimatePricingPayload {
  pickupAddress?: string;
  pickupLatitude?: number;
  pickupLongitude?: number;
  deliveryAddress?: string;
  deliveryLatitude?: number;
  deliveryLongitude?: number;
  weightKg: number;
  declaredValue?: number;
  codAmount?: number;
  serviceType?: ServiceType;
  feePayer?: FeePayer;
}

export async function fetchPublicPricingRules(): Promise<PublicPricingRule[]> {
  return apiFetch<PublicPricingRule[]>('/pricing/rules', {
    publicRequest: true,
    skipAuthRedirect: true,
  });
}

export async function estimatePublicPricing(
  payload: EstimatePricingPayload,
): Promise<PricingEstimateResponse> {
  return apiFetch<PricingEstimateResponse>('/pricing/estimate', {
    method: 'POST',
    body: JSON.stringify(payload),
    publicRequest: true,
    skipAuthRedirect: true,
  });
}

// ─── Customer Orders ──────────────────────────────────────────────────────────

export interface CreateCustomerOrderPayload {
  pickupAddressId?: string;
  senderName?: string;
  senderPhone?: string;
  pickupAddress?: string;
  pickupLatitude?: number;
  pickupLongitude?: number;
  deliveryAddressId?: string;
  receiverName?: string;
  receiverPhone?: string;
  deliveryAddress?: string;
  deliveryLatitude?: number;
  deliveryLongitude?: number;
  itemName: string;
  weightKg: number;
  volumeM3?: number;
  codAmount?: number;
  declaredValue?: number;
  pickupMethod?: PickupMethod;
  serviceType?: ServiceType;
  feePayer?: FeePayer;
  notes?: string;
}

export interface QueryCustomerOrdersParams {
  status?: OrderStatus | '';
  search?: string;
  page?: number;
  limit?: number;
}

export async function estimateCustomerOrder(
  payload: CreateCustomerOrderPayload,
): Promise<PricingEstimateResponse> {
  return apiFetch<PricingEstimateResponse>('/customer/orders/estimate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createCustomerOrder(
  payload: CreateCustomerOrderPayload,
): Promise<CustomerOrder> {
  return apiFetch<CustomerOrder>('/customer/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function listCustomerOrders(
  params?: QueryCustomerOrdersParams,
): Promise<PaginatedCustomerOrders> {
  const qs = new URLSearchParams();
  if (params?.status) qs.append('status', params.status);
  if (params?.search?.trim()) qs.append('search', params.search.trim());
  if (params?.page) qs.append('page', String(params.page));
  if (params?.limit) qs.append('limit', String(params.limit));
  const queryStr = qs.toString();
  return apiFetch<PaginatedCustomerOrders>(
    `/customer/orders${queryStr ? `?${queryStr}` : ''}`,
  );
}

export async function getCustomerOrderDetail(id: string): Promise<CustomerOrderDetail> {
  return apiFetch<CustomerOrderDetail>(`/customer/orders/${encodeURIComponent(id)}`);
}

export async function cancelCustomerOrder(
  id: string,
  reason?: string,
): Promise<CustomerOrder> {
  return apiFetch<CustomerOrder>(`/customer/orders/${encodeURIComponent(id)}/cancel`, {
    method: 'PATCH',
    body: JSON.stringify(reason?.trim() ? { reason: reason.trim() } : {}),
  });
}

export async function requestOrderRedelivery(id: string): Promise<CustomerOrder> {
  return apiFetch<CustomerOrder>(`/customer/orders/${encodeURIComponent(id)}/redeliver`, {
    method: 'POST',
  });
}

// ─── Public Tracking ──────────────────────────────────────────────────────────

export async function fetchPublicTracking(orderCode: string): Promise<PublicTrackingData> {
  return apiFetch<PublicTrackingData>(
    `/tracking/public/${encodeURIComponent(orderCode.trim())}`,
    {
      publicRequest: true,
      skipAuthRedirect: true,
    },
  );
}
