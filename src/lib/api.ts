/**
 * API Client for IUH Logistics Web Dashboard
 * Connects to NestJS backend on localhost:3001
 */

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL && process.env.NEXT_PUBLIC_API_URL.trim() !== ''
    ? process.env.NEXT_PUBLIC_API_URL.trim().replace(/\/+$/, '')
    : 'http://localhost:3001/api';

// ─── Types ────────────────────────────────────────────────────────────────────

import type { Order, OrderStatus, CodSettlementStatus, Driver, User, Region } from '@/types/domain';

export interface ApiOrder {
  id: string;
  code: string;
  depotId?: string;
  depot?: ApiDepot;
  receiverName: string;
  receiverPhone: string;
  deliveryAddress: string;
  latitude: number;
  longitude: number;
  weightKg: number;
  volumeM3: number;
  codAmount: number;
  status: OrderStatus;
  codSettlementStatus?: CodSettlementStatus;
  returnReason?: string | null;
  createdAt: string;
  driverName?: string;
  driverId?: string;
}

export interface ApiPodData {
  hasPod: boolean;
  photoUrl?: string;
  codCollected?: number;
  failureReason?: string;
  confirmedAt?: string;
}

export interface ApiDepot {
  id: string;
  regionId?: string;
  region?: Region;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
}

export interface ApiVrpStopResult {
  sequenceNo: number;
  orderId: string;
  code: string;
  receiverName: string;
  receiverPhone: string;
  deliveryAddress: string;
  latitude: number;
  longitude: number;
  weightKg: number;
  codAmount: number;
}

export interface ApiVrpRouteResult {
  driverId: string;
  driverName: string;
  licensePlate: string;
  vehicleType: string;
  color: string;
  stops: ApiVrpStopResult[];
  totalDistanceKm: number;
  totalEstimatedTimeMin: number;
  totalWeightKg: number;
  polyline: [number, number][];
  estimatedFuelLiters?: number;
  estimatedFuelCostVnd?: number;
}

export interface ApiVrpSolution {
  routes: ApiVrpRouteResult[];
  totalDistanceKm: number;
  totalOrders: number;
  optimizationTimeMs: number;
  depot: ApiDepot;
  totalFuelLiters?: number;
  totalFuelCostVnd?: number;
}

export interface ApiLiveDriver {
  driverId: string;
  fullName: string;
  phone: string;
  licensePlate: string;
  vehicleType: string;
  currentShiftStatus: string;
  currentLat: number | null;
  currentLng: number | null;
  /** true when the backend has no real GPS log for this driver */
  positionUnknown: boolean;
  lastUpdated: string | null;
  activeRoute: {
    routeId: string;
    totalDistanceKm: number;
    totalEstimatedTimeMin: number;
    status: string;
    polyline: [number, number][];
  } | null;
}

// ─── Structured API Error & Helper ────────────────────────────────────────────

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ApiFetchOptions extends RequestInit {
  /** Skip automatic redirect to /login on 401 (used for public/auth calls) */
  skipAuthRedirect?: boolean;
  /** Skip attaching Authorization header (for purely public calls) */
  publicRequest?: boolean;
}

export function getApiBaseUrl(): string {
  return API_BASE;
}

export async function apiFetch<T>(path: string, options?: ApiFetchOptions): Promise<T> {
  const fullUrl = `${API_BASE}${path}`;
  const { skipAuthRedirect = false, publicRequest = false, ...fetchOptions } = options ?? {};

  let token: string | null = null;
  if (!publicRequest) {
    token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    if (!token && typeof document !== 'undefined') {
      const cookieMatch = document.cookie.match(/(?:^|;\s*)(?:accessToken|token)=([^;]+)/);
      if (cookieMatch) token = decodeURIComponent(cookieMatch[1]);
    }
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(fullUrl, {
      ...fetchOptions,
      headers: { ...headers, ...fetchOptions?.headers },
    });
  } catch {
    throw new ApiError(
      'Không thể kết nối đến máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.',
      0,
      'NETWORK_ERROR',
    );
  }

  if (!res.ok) {
    let parsedBody: {
      message?: string | string[];
      code?: string;
      error?: string;
      details?: unknown;
    } | null = null;
    try {
      parsedBody = (await res.json()) as {
        message?: string | string[];
        code?: string;
        error?: string;
        details?: unknown;
      };
    } catch {
      parsedBody = null;
    }

    const rawMsg = parsedBody?.message;
    const message = Array.isArray(rawMsg)
      ? rawMsg.join('; ')
      : typeof rawMsg === 'string' && rawMsg.trim() !== ''
        ? rawMsg
        : `Yêu cầu thất bại (${res.status} ${res.statusText})`;

    if (res.status === 401 && !skipAuthRedirect && typeof window !== 'undefined') {
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      localStorage.removeItem('iuh_user');
      document.cookie = 'accessToken=; path=/; max-age=0; SameSite=Lax';
      document.cookie = 'iuh_user=; path=/; max-age=0; SameSite=Lax';
      const currentPath = window.location.pathname;
      if (currentPath !== '/login' && currentPath !== '/register') {
        const redirectTarget = encodeURIComponent(currentPath + window.location.search);
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.href = `/login?redirect=${redirectTarget}`;
      }
      throw new ApiError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 401, 'UNAUTHORIZED');
    }

    throw new ApiError(message, res.status, parsedBody?.code, parsedBody?.details ?? parsedBody);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}

// ─── Auth ─────────────────────────────────────────────────────────────────────

export async function forgotPassword(email: string): Promise<{ message: string }> {
  return apiFetch<{ message: string }>('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function resetPassword(token: string, newPassword: string, email: string): Promise<{ message: string }> {
  return apiFetch<{ message: string }>('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, newPassword, email }),
  });
}

// ─── API Functions ────────────────────────────────────────────────────────────

const REFERENCE_CACHE_TTL_MS = 30_000;
let regionsCache: { data: Region[]; expiresAt: number } | null = null;
let regionsInFlight: Promise<Region[]> | null = null;
const depotsCache = new Map<string, { data: ApiDepot[]; expiresAt: number }>();
const depotsInFlight = new Map<string, Promise<ApiDepot[]>>();

/** Fetch all regions from the backend (deduplicated + 30s TTL cache) */
export async function fetchRegions(): Promise<Region[]> {
  const now = Date.now();
  if (regionsCache && regionsCache.expiresAt > now) {
    return regionsCache.data;
  }
  if (regionsInFlight) {
    return regionsInFlight;
  }
  regionsInFlight = apiFetch<Region[]>('/regions')
    .then((data) => {
      regionsCache = { data, expiresAt: Date.now() + REFERENCE_CACHE_TTL_MS };
      return data;
    })
    .finally(() => {
      regionsInFlight = null;
    });
  return regionsInFlight;
}

/** Fetch depots from the backend, optionally filtered by region (deduplicated + 30s TTL cache) */
export async function fetchDepots(regionId?: string): Promise<ApiDepot[]> {
  const cacheKey = regionId || '__ALL__';
  const now = Date.now();
  const cached = depotsCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }
  const existingReq = depotsInFlight.get(cacheKey);
  if (existingReq) {
    return existingReq;
  }
  const query = regionId ? `?regionId=${encodeURIComponent(regionId)}` : '';
  const req = apiFetch<ApiDepot[]>(`/depots${query}`)
    .then((data) => {
      depotsCache.set(cacheKey, { data, expiresAt: Date.now() + REFERENCE_CACHE_TTL_MS });
      return data;
    })
    .finally(() => {
      depotsInFlight.delete(cacheKey);
    });
  depotsInFlight.set(cacheKey, req);
  return req;
}

/** Fetch all orders from the backend */
export async function fetchOrders(query?: {
  status?: string | string[];
  zoneId?: string;
  hubId?: string;
  regionId?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{ data: ApiOrder[]; total: number }> {
  const params = new URLSearchParams();
  if (query) {
    if (query.status) {
      if (Array.isArray(query.status)) query.status.forEach((s) => params.append('status', s));
      else params.append('status', query.status);
    }
    if (query.regionId) params.append('regionId', query.regionId);
    if (query.hubId) params.append('hubId', query.hubId);
    if (query.zoneId) params.append('zoneId', query.zoneId);
    if (query.search) params.append('search', query.search);
    if (query.page) params.append('page', String(query.page));
    if (query.limit) params.append('limit', String(query.limit));
  }
  const qs = params.toString();
  return apiFetch<{ data: ApiOrder[]; total: number }>(`/orders${qs ? `?${qs}` : ''}`);
}

export async function fetchOrderStatusCounts(query?: {
  hubId?: string;
  regionId?: string;
}): Promise<Record<string, number>> {
  const params = new URLSearchParams();
  if (query?.hubId) params.append('hubId', query.hubId);
  if (query?.regionId) params.append('regionId', query.regionId);
  const qs = params.toString();
  return apiFetch<Record<string, number>>(`/orders/stats/counts${qs ? `?${qs}` : ''}`);
}

/** Create a new order */
export async function createOrder(data: Partial<ApiOrder>): Promise<ApiOrder> {
  return apiFetch<ApiOrder>('/orders', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateOrder(id: string, data: Partial<ApiOrder>): Promise<ApiOrder> {
  return apiFetch<ApiOrder>(`/orders/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export interface ApiOrderTimelineItem {
  id: string;
  status: OrderStatus;
  note: string | null;
  createdAt: string;
}

export interface ApiOrderPickupTaskBrief {
  id: string;
  status: string;
  driverId: string;
  driverName: string | null;
  driverPhone: string | null;
  driverLicensePlate: string | null;
  targetHubId: string;
  targetHubName: string | null;
  pickupPhotoUrl: string | null;
  failureReason: string | null;
  assignedAt: string | null;
  startedAt: string | null;
  pickedUpAt: string | null;
  handedOverAt: string | null;
  completedAt: string | null;
}

export interface ApiOrderDetail extends Order {
  source?: 'ADMIN' | 'EXCEL' | 'ONLINE';
  pickupMethod?: 'DOOR_PICKUP' | 'DROP_OFF_AT_HUB';
  serviceType?: 'STANDARD' | 'EXPRESS';
  feePayer?: 'SENDER' | 'RECEIVER';
  pickupAddress?: string | null;
  pickupLatitude?: number | null;
  pickupLongitude?: number | null;
  pickedUpAt?: string | null;
  hubArrivedAt?: string | null;
  updatedAt?: string;
  itemName?: string | null;
  declaredValue?: number;
  insuranceFee?: number;
  driverCollectAmount?: number;
  pickupDepot?: { id: string; name: string; address?: string; regionId?: string } | null;
  currentDepot?: { id: string; name: string; address?: string; regionId?: string } | null;
  customer?: { id: string; fullName: string; phone?: string; email?: string | null } | null;
  driverPhone?: string | null;
  driverLicensePlate?: string | null;
  pickupDriverName?: string | null;
  pickupDriverPhone?: string | null;
  pickupDriverLicensePlate?: string | null;
  zoneName?: string | null;
  timeline?: ApiOrderTimelineItem[];
  pickupTasks?: ApiOrderPickupTaskBrief[];
}

/** Fetch full single order detail (3PL sender/hub/driver/timeline/pickupTasks) */
export async function fetchOrderDetail(orderId: string): Promise<ApiOrderDetail> {
  return apiFetch<ApiOrderDetail>(`/orders/${encodeURIComponent(orderId)}`);
}

/** Fetch POD data for a specific order */
export async function fetchOrderPod(orderId: string): Promise<ApiPodData> {
  return apiFetch<ApiPodData>(`/orders/${orderId}/pod`);
}

/** Fetch all unassigned (NEW) orders from the backend, optionally filtered by hub or region */
export async function fetchOrderPool(hubId?: string, regionId?: string): Promise<ApiOrder[]> {
  const params = new URLSearchParams();
  if (hubId) params.append('hubId', hubId);
  if (regionId) params.append('regionId', regionId);
  const qs = params.toString();
  return apiFetch<ApiOrder[]>(`/orders/pool${qs ? `?${qs}` : ''}`);
}

/** Run VRP optimization on selected orders/drivers */
export async function runVRPOptimize(
  orderIds: string[],
  depotId?: string,
  driverIds?: string[],
): Promise<ApiVrpSolution> {
  return apiFetch<ApiVrpSolution>('/vrp/optimize', {
    method: 'POST',
    body: JSON.stringify({ orderIds, depotId, driverIds }),
  });
}

/** Confirm and dispatch VRP solution — writes routes/stops to DB */
export async function confirmVRPDispatch(solution: ApiVrpSolution): Promise<{ message: string; routeIds: string[] }> {
  const routes = solution.routes.map((r) => ({
    depotId: solution.depot.id,
    driverId: r.driverId,
    stops: r.stops.map((s) => ({
      orderId: s.orderId,
      sequenceNo: s.sequenceNo,
      latitude: s.latitude,
      longitude: s.longitude,
    })),
    totalDistanceKm: r.totalDistanceKm,
    totalEstimatedTimeMin: r.totalEstimatedTimeMin,
    polyline: r.polyline,
  }));

  return apiFetch<{ message: string; routeIds: string[] }>('/vrp/confirm', {
    method: 'POST',
    body: JSON.stringify({ routes }),
  });
}

/** Fetch live driver positions + active route polylines */
export async function fetchLiveTracking(): Promise<ApiLiveDriver[]> {
  return apiFetch<ApiLiveDriver[]>('/tracking/live');
}

export interface ApiRouteStop {
  id: string;
  routeId: string;
  orderId: string;
  sequenceNo: number;
  status: string; // 'PENDING' | 'ARRIVED' | 'COMPLETED' | 'FAILED' | 'SKIPPED'
  arrivedAt?: string | null;
  order: {
    id: string;
    code: string;
    receiverName: string;
    receiverPhone: string;
    deliveryAddress: string;
    latitude: number;
    longitude: number;
    lat?: number;
    lng?: number;
    codAmount: number;
    status: string;
    createdAt?: string;
  } | null;
}

export interface ApiDriverRouteTodayResponse {
  success: boolean;
  message?: string;
  route: {
    id: string;
    driverId: string;
    routeDate: string;
    totalDistanceKm: number;
    totalEstimatedTimeMin: number;
    status: string;
    polyline: [number, number][];
  } | null;
  stops: ApiRouteStop[];
  orders: ApiOrder[];
}

/**
 * GET /tracking/driver/:driverId/route-today
 * Fetches the full active delivery route details, stops sequence and polyline for a driver.
 */
export async function fetchDriverRouteToday(driverId: string): Promise<ApiDriverRouteTodayResponse | null> {
  try {
    const res = await apiFetch<ApiDriverRouteTodayResponse>(`/tracking/driver/${driverId}/route-today`);
    if (res && res.success) {
      return res;
    }
    return null;
  } catch (err) {
    console.warn(`[api] fetchDriverRouteToday failed for driver ${driverId}:`, err);
    return null;
  }
}

/**
 * GET /tracking/driver/:driverId/route-today
 * Fetches the active delivery route and assigned orders/stops for a driver.
 */
export async function fetchDriverActiveOrders(driverId: string): Promise<ApiOrder[]> {
  try {
    const res = await apiFetch<{
      success: boolean;
      route?: unknown;
      stops?: Array<{ id: string; sequenceNo: number; status: string; order?: ApiOrder }>;
      orders?: ApiOrder[];
    }>(`/tracking/driver/${driverId}/route-today`);

    if (res.orders && res.orders.length > 0) {
      return res.orders;
    }
    if (res.stops && res.stops.length > 0) {
      return res.stops.filter((s) => s.order).map((s) => s.order as ApiOrder);
    }
  } catch {
    // Fallback: try /orders/driver/:driverId/today
    try {
      const orders = await apiFetch<ApiOrder[]>(`/orders/driver/${driverId}/today`);
      if (Array.isArray(orders)) return orders;
    } catch {
      // no active orders
    }
  }
  return [];
}

/** Fetch all drivers from the backend, optionally filtered by hub */
export async function fetchDrivers(hubId?: string): Promise<Driver[]> {
  const query = hubId ? `&hubId=${encodeURIComponent(hubId)}` : '';
  const res = await apiFetch<{ data: unknown[] }>(`/drivers?limit=100${query}`);
  type RawDriver = Driver & { user?: { fullName?: string; phone?: string; email?: string | null } };
  return (res.data as RawDriver[]).map((d) => ({
    ...d,
    fullName: d.user?.fullName || '',
    phone: d.user?.phone || '',
    email: d.user?.email || '',
  }));
}

/** Search drivers by name, phone, or license plate via backend query */
export async function searchDrivers(search: string, limit = 5): Promise<Driver[]> {
  const trimmed = search.trim();
  if (!trimmed) return [];
  const params = new URLSearchParams({
    search: trimmed,
    limit: String(limit),
  });
  const res = await apiFetch<{ data: unknown[] }>(`/drivers?${params.toString()}`);
  type RawDriver = Driver & { user?: { fullName?: string; phone?: string; email?: string | null } };
  return (res.data as RawDriver[]).map((d) => ({
    ...d,
    fullName: d.user?.fullName || '',
    phone: d.user?.phone || '',
    email: d.user?.email || '',
  }));
}

/** Fetch online drivers (ONLINE_READY) from the backend, optionally filtered by hub or region */
export async function fetchOnlineDrivers(hubId?: string, regionId?: string): Promise<Driver[]> {
  const params = new URLSearchParams();
  params.append('currentShiftStatus', 'ONLINE_READY');
  params.append('limit', '100');
  if (hubId) params.append('hubId', hubId);
  if (regionId) params.append('regionId', regionId);
  const qs = params.toString();
  const res = await apiFetch<{ data: unknown[] }>(`/drivers?${qs}`);
  type RawDriver = Driver & { user?: { fullName?: string; phone?: string; email?: string | null } };
  return (res.data as RawDriver[]).map((d) => ({
    ...d,
    fullName: d.user?.fullName || '',
    phone: d.user?.phone || '',
    email: d.user?.email || '',
  }));
}

/** Dedicated return flow: FAILED -> RETURNING (ADMIN/DISPATCHER) */
export async function startOrderReturnApi(id: string, returnReason: string): Promise<ApiOrder> {
  return apiFetch<ApiOrder>(`/orders/${encodeURIComponent(id)}/return/start`, {
    method: 'POST',
    body: JSON.stringify({ returnReason }),
  });
}

/** Dedicated return flow: RETURNING -> RETURNED with RETURN_FEE_PENDING (ADMIN/DISPATCHER) */
export async function completeOrderReturnApi(id: string, note?: string): Promise<ApiOrder> {
  return apiFetch<ApiOrder>(`/orders/${encodeURIComponent(id)}/return/complete`, {
    method: 'POST',
    body: JSON.stringify(note?.trim() ? { note: note.trim() } : {}),
  });
}

export interface CreateDriverAccountPayload {
  fullName: string;
  phone: string;
  email?: string;
  password?: string;
  licensePlate: string;
  vehicleType: string;
  depotId?: string;
  maxWeightKg: number;
  maxVolumeM3: number;
  currentShiftStatus?: string;
}

/** Atomically create User (DRIVER) + Driver vehicle profile (ADMIN & DISPATCHER) */
export async function createDriverAccount(data: CreateDriverAccountPayload): Promise<Driver> {
  return apiFetch<Driver>('/drivers', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

/** Create Driver profile */
export async function createDriver(userId: string, data: Partial<Driver>): Promise<Driver> {
  return apiFetch<Driver>(`/drivers/${userId}`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

/** Update Driver specs */
export async function updateDriverSpecs(userId: string, data: Partial<Driver>): Promise<Driver> {
  return apiFetch<Driver>(`/drivers/${userId}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

/** Update Driver shift status */
export async function updateShiftStatus(userId: string, currentShiftStatus: string): Promise<Driver> {
  return apiFetch<Driver>(`/drivers/${userId}/shift-status`, {
    method: 'PATCH',
    body: JSON.stringify({ currentShiftStatus }),
  });
}

// ─── Users ────────────────────────────────────────────────────────────────────

export async function fetchUsers(): Promise<User[]> {
  const res = await apiFetch<User[] | { data?: User[] }>('/users?limit=100');
  if (Array.isArray(res)) return res;
  if (res && 'data' in res && Array.isArray(res.data)) return res.data;
  return [];
}

export interface CreateUserPayload {
  fullName: string;
  email?: string;
  phone: string;
  role: string;
  depotId?: string | null;
  password?: string;
}

export async function createUser(data: CreateUserPayload): Promise<User> {
  return apiFetch<User>('/users', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateUserDepot(userId: string, depotId: string | null): Promise<User> {
  return apiFetch<User>(`/users/${userId}`, {
    method: 'PATCH',
    body: JSON.stringify({ depotId }),
  });
}

export async function updateUserStatus(userId: string, status: string): Promise<unknown> {
  return apiFetch<unknown>(`/users/${userId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

// ─── Bulk Excel Import & Templates (Users & Drivers) ─────────────────────────

export interface ExcelImportErrorItem {
  row: number;
  field?: string;
  message: string;
}

export interface BulkExcelImportResult {
  totalRows?: number;
  successCount: number;
  failedCount: number;
  errors: ExcelImportErrorItem[];
}

function getStoredAccessToken(): string | null {
  let token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
  if (!token && typeof document !== 'undefined') {
    const cookieMatch = document.cookie.match(/(?:^|;\s*)(?:accessToken|token)=([^;]+)/);
    if (cookieMatch) token = decodeURIComponent(cookieMatch[1]);
  }
  return token;
}

async function parseErrorResponseMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { message?: string | string[] };
    if (Array.isArray(data.message)) return data.message.join('; ');
    if (typeof data.message === 'string' && data.message.trim()) return data.message;
  } catch {
    // ignore JSON parse errors
  }
  return `${fallback} (${res.status})`;
}

/** POST /users/import — Bulk import users from Excel (.xlsx / .xls) */
export async function importUsersExcel(file: File): Promise<BulkExcelImportResult> {
  const fullUrl = `${API_BASE}/users/import`;
  const formData = new FormData();
  formData.append('file', file);

  const token = getStoredAccessToken();
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(fullUrl, {
    method: 'POST',
    headers,
    body: formData,
  });

  if (!res.ok) {
    const message = await parseErrorResponseMessage(res, 'Nhập danh sách người dùng thất bại');
    throw new Error(message);
  }
  return res.json() as Promise<BulkExcelImportResult>;
}

/** GET /users/import/template — Download sample .xlsx template for Users import */
export async function downloadUsersTemplate(): Promise<void> {
  const fullUrl = `${API_BASE}/users/import/template`;
  const token = getStoredAccessToken();
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(fullUrl, { headers });
  if (!res.ok) {
    const message = await parseErrorResponseMessage(res, 'Không thể tải file mẫu người dùng');
    throw new Error(message);
  }

  const blob = await res.blob();
  const objectUrl = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = 'mau_nhap_nguoi_dung.xlsx';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(objectUrl);
}

/** POST /drivers/import — Bulk import drivers from Excel (.xlsx / .xls) */
export async function importDriversExcel(file: File): Promise<BulkExcelImportResult> {
  const fullUrl = `${API_BASE}/drivers/import`;
  const formData = new FormData();
  formData.append('file', file);

  const token = getStoredAccessToken();
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(fullUrl, {
    method: 'POST',
    headers,
    body: formData,
  });

  if (!res.ok) {
    const message = await parseErrorResponseMessage(res, 'Nhập danh sách tài xế thất bại');
    throw new Error(message);
  }
  return res.json() as Promise<BulkExcelImportResult>;
}

/** GET /drivers/import/template — Download sample .xlsx template for Drivers import */
export async function downloadDriversTemplate(): Promise<void> {
  const fullUrl = `${API_BASE}/drivers/import/template`;
  const token = getStoredAccessToken();
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(fullUrl, { headers });
  if (!res.ok) {
    const message = await parseErrorResponseMessage(res, 'Không thể tải file mẫu tài xế');
    throw new Error(message);
  }

  const blob = await res.blob();
  const objectUrl = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = 'mau_nhap_tai_xe.xlsx';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(objectUrl);
}

export async function importOrdersExcel(file: File): Promise<{ totalRows: number; importedCount: number; failedCount: number; errors: string[] }> {
  const fullUrl = `${API_BASE}/orders/import-excel`;
  const formData = new FormData();
  formData.append('file', file);
  
  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(fullUrl, {
    method: 'POST',
    headers,
    body: formData,
  });
  
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API failed: ${res.statusText} - ${text}`);
  }
  return res.json();
}

// ─── Orders – Coordinate Patch ────────────────────────────────────────────────

/**
 * PATCH /orders/:id/coordinates
 * Dispatcher-initiated coordinate correction.
 * Throws if order is in DELIVERED status (backend returns 400).
 */
export async function patchOrderCoordinates(
  orderId: string,
  latitude: number,
  longitude: number,
): Promise<ApiOrder> {
  return apiFetch<ApiOrder>(`/orders/${orderId}/coordinates`, {
    method: 'PATCH',
    body: JSON.stringify({ latitude, longitude }),
  });
}

/**
 * PATCH /orders/:id/status
 * Updates the status of an order and persists to the database.
 */
export async function updateOrderStatusApi(
  orderId: string,
  status: OrderStatus,
  note?: string,
): Promise<ApiOrder> {
  return apiFetch<ApiOrder>(`/orders/${orderId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, note }),
  });
}

// ─── Zones ────────────────────────────────────────────────────────────────────

export interface ApiZoneMetrics {
  totalOrders: number;
  demandWeight: number;
  demandVolume: number;
  activeDriversCount: number;
  fleetCapacityWeight: number;
  fleetCapacityVolume: number;
  weightRatio: number;
  volumeRatio: number;
  isOverloaded: boolean;
  overloadSeverity: 'NORMAL' | 'WARNING' | 'CRITICAL';
}

export interface ApiZone {
  id: string;
  name: string;
  boundaryGeoJson: object | null;
  createdAt: string;
  assignedDriverIds: string[];
  metrics: ApiZoneMetrics;
}

/** GET /zones — all zones with live overload metrics */
export async function fetchZones(): Promise<ApiZone[]> {
  return apiFetch<ApiZone[]>('/zones');
}

/** GET /zones/:id — single zone with live metrics */
export async function fetchZone(id: string): Promise<ApiZone> {
  return apiFetch<ApiZone>(`/zones/${id}`);
}

/** POST /zones — create a new zone */
export async function createZone(name: string, boundaryGeoJson?: string): Promise<ApiZone> {
  return apiFetch<ApiZone>('/zones', {
    method: 'POST',
    body: JSON.stringify({ name, boundaryGeoJson }),
  });
}

/** PATCH /zones/:id/boundary — update GeoJSON polygon */
export async function updateZoneBoundary(
  zoneId: string,
  boundaryGeoJson: string,
): Promise<ApiZone> {
  return apiFetch<ApiZone>(`/zones/${zoneId}/boundary`, {
    method: 'PATCH',
    body: JSON.stringify({ boundaryGeoJson }),
  });
}

/**
 * POST /zones/:id/drivers — assign driver(s) to zone.
 * Idempotent: duplicates silently ignored by backend.
 */
export async function assignDriversToZone(
  zoneId: string,
  driverIds: string[],
): Promise<ApiZone> {
  return apiFetch<ApiZone>(`/zones/${zoneId}/drivers`, {
    method: 'POST',
    body: JSON.stringify({ driverIds }),
  });
}

/** DELETE /zones/:id/drivers/:driverId — remove driver from zone */
export async function unassignDriverFromZone(
  zoneId: string,
  driverId: string,
): Promise<ApiZone> {
  return apiFetch<ApiZone>(`/zones/${zoneId}/drivers/${driverId}`, {
    method: 'DELETE',
  });
}

/** DELETE /zones/:id — delete zone */
export async function deleteZone(
  zoneId: string,
): Promise<{ success: boolean; deletedId: string }> {
  return apiFetch<{ success: boolean; deletedId: string }>(`/zones/${zoneId}`, {
    method: 'DELETE',
  });
}

// ─── Reports ──────────────────────────────────────────────────────────────────

import type { ReportKpis } from '@/types/domain';

export interface DashboardStats {
  totalOrders: number;
  activeDrivers: number;
  totalCOD: number;
  successRate: number;
  chartData: Array<{
    day: string;
    orders: number;
    delivered: number;
    failed: number;
  }>;
}

/** GET /reports/dashboard — Realtime dashboard summary metrics & charts */
export async function fetchDashboardStats(): Promise<DashboardStats> {
  return apiFetch<DashboardStats>('/reports/dashboard');
}

/** GET /reports/kpis — KPI metrics, weekly trends, shift reconciliation overview */
export async function fetchReportKpis(
  period: 'week' | 'month' | 'quarter' | 'custom' = 'week',
  startDate?: string,
  endDate?: string,
): Promise<ReportKpis> {
  const params = new URLSearchParams({ period });
  if (startDate) params.append('startDate', startDate);
  if (endDate) params.append('endDate', endDate);
  return apiFetch<ReportKpis>(`/reports/kpis?${params.toString()}`);
}

/** GET /reports/shifts/:id — Lấy chi tiết ca làm việc (KLTN-131) */
export async function fetchShiftDetail(shiftId: string): Promise<import('@/types/domain').ShiftDetail> {
  return apiFetch<import('@/types/domain').ShiftDetail>(`/reports/shifts/${shiftId}`);
}

/** POST /reports/shifts/bulk-reconcile — Duyệt đối soát hàng loạt (KLTN-131) */
export async function bulkReconcileShifts(
  shiftIds: string[],
): Promise<import('@/types/domain').BulkReconcileResult> {
  return apiFetch<import('@/types/domain').BulkReconcileResult>('/reports/shifts/bulk-reconcile', {
    method: 'POST',
    body: JSON.stringify({ shiftIds }),
  });
}

export interface ReconcileShiftResponse {
  success: boolean;
  reconciled?: boolean;
  hasDiscrepancy?: boolean;
  hasPodShortfall?: boolean;
  codCollected?: number;
  codSubmitted?: number;
  discrepancy?: number;
  reconciledOrderIds?: string[];
  shortfallOrderIds?: string[];
  message: string;
}

/** PATCH /reports/shifts/:id/reconcile — Approve COD reconciliation for a shift */
export async function reconcileShift(
  shiftId: string,
  submittedAmount: number,
  notes?: string,
): Promise<ReconcileShiftResponse> {
  return apiFetch<ReconcileShiftResponse>(
    `/reports/shifts/${shiftId}/reconcile`,
    {
      method: 'PATCH',
      body: JSON.stringify(notes ? { submittedAmount, notes } : { submittedAmount }),
    },
  );
}

/**
 * GET /reports/export/excel — Download Excel report as blob.
 * Handles auth headers, error checking, and Object URL memory cleanup.
 */
export async function downloadReportExcel(
  startDate?: string,
  endDate?: string,
  driverId?: string,
): Promise<void> {
  const params = new URLSearchParams();
  if (startDate) params.append('startDate', startDate);
  if (endDate) params.append('endDate', endDate);
  if (driverId) params.append('driverId', driverId);

  const fullUrl = `${API_BASE}/reports/export/excel${params.toString() ? `?${params}` : ''}`;
  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;

  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(fullUrl, { headers });

  if (!res.ok) {
    throw new Error(`Lỗi xuất file (${res.status})`);
  }

  const blob = await res.blob();
  const objectUrl = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  const rangeSuffix =
    startDate && endDate ? `${startDate}_den_${endDate}` : new Date().toISOString().split('T')[0];
  a.download = `Bao-cao-doi-soat-SmartExpress-${rangeSuffix}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(objectUrl); // Avoid memory leak
}

/**
 * GET /reports/export/orders — Export orders as Excel file (.xlsx) and return Blob
 */
export async function exportOrdersExcel(params?: {
  startDate?: string;
  endDate?: string;
  status?: string;
}): Promise<Blob> {
  const query = new URLSearchParams();
  if (params?.startDate) query.append('startDate', params.startDate);
  if (params?.endDate) query.append('endDate', params.endDate);
  if (params?.status && params.status !== 'ALL') query.append('status', params.status);

  const fullUrl = `${API_BASE}/reports/export/orders${query.toString() ? `?${query.toString()}` : ''}`;
  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;

  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(fullUrl, { headers });

  if (!res.ok) {
    throw new Error(`Lỗi xuất file Excel đơn hàng (${res.status})`);
  }

  return res.blob();
}

// ─── Analytics Reports ────────────────────────────────────────────────────────

import type { AnalyticsData } from '@/types/domain';

/** GET /reports/analytics — Revenue, top drivers, top customers analytics */
export async function fetchAnalytics(
  days: number = 7,
  startDate?: string,
  endDate?: string,
): Promise<AnalyticsData> {
  const params = new URLSearchParams({ days: String(days) });
  if (startDate && endDate) {
    params.append('startDate', startDate);
    params.append('endDate', endDate);
  }
  return apiFetch<AnalyticsData>(`/reports/analytics?${params.toString()}`);
}

/** GET /reports/export-analytics — Download analytics Excel report */
export async function downloadAnalyticsExcel(
  days: number,
  type: 'revenue' | 'top_drivers' | 'top_customers',
  startDate?: string,
  endDate?: string,
): Promise<void> {
  const params = new URLSearchParams({ days: String(days), type });
  if (startDate && endDate) {
    params.append('startDate', startDate);
    params.append('endDate', endDate);
  }
  const fullUrl = `${API_BASE}/reports/export-analytics?${params.toString()}`;
  let token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
  if (!token && typeof document !== 'undefined') {
    const cookieMatch = document.cookie.match(/(?:^|;\s*)(?:accessToken|token)=([^;]+)/);
    if (cookieMatch) token = decodeURIComponent(cookieMatch[1]);
  }

  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(fullUrl, { headers });

  if (!res.ok) {
    throw new Error(`Lỗi xuất file (${res.status})`);
  }

  const typeNameMap: Record<string, string> = {
    revenue: 'doanh-thu',
    top_drivers: 'top-tai-xe',
    top_customers: 'top-khach-hang',
  };
  const suffix = typeNameMap[type] || 'phan-tich';

  const blob = await res.blob();
  const objectUrl = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  const periodLabel =
    startDate && endDate
      ? `${startDate}_den_${endDate}`
      : days <= 7
        ? 'tuan-nay'
        : days <= 31
          ? 'thang-nay'
          : 'theo-quy';
  a.download = `Bao-cao-${suffix}-${periodLabel}-SmartExpress-${new Date().toISOString().split('T')[0]}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(objectUrl);
}

// ─── AI Analyst API ───────────────────────────────────────────────────────────

import type { AiInsightsData, AiChatResponse } from '@/types/domain';

/** GET /ai-analyst/insights — Phân tích hồi quy OLS, Z-Score đỉnh tải & hệ chuyên gia */
export async function fetchAiInsights(days: number = 7): Promise<AiInsightsData> {
  return apiFetch<AiInsightsData>(`/ai-analyst/insights?days=${days}`);
}

/** POST /ai-analyst/chat — Chatbot trợ lý phân tích dữ liệu vận hành & doanh thu */
export async function sendAiChat(message: string, days: number = 7): Promise<AiChatResponse> {
  return apiFetch<AiChatResponse>('/ai-analyst/chat', {
    method: 'POST',
    body: JSON.stringify({ message, days }),
  });
}
