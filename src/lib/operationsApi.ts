import { apiFetch, ApiError } from '@/lib/api';
import type { FeePayer, OrderStatus, PickupMethod, PickupTaskStatus, ServiceType } from '@/types/domain';

export { ApiError };

// ─── Pending Orders for Pickup Dispatch ───────────────────────────────────────

export interface PendingPickupOrderItem {
  id: string;
  code: string;
  status: OrderStatus;
  source: string;
  pickupMethod: PickupMethod;
  serviceType: ServiceType;
  feePayer: FeePayer;
  senderName: string | null;
  senderPhone: string | null;
  pickupAddress: string | null;
  pickupLatitude: number | null;
  pickupLongitude: number | null;
  receiverName: string;
  receiverPhone: string;
  deliveryAddress: string;
  itemName: string | null;
  weightKg: number;
  codAmount: number;
  deliveryFee: number;
  insuranceFee: number;
  driverCollectAmount: number;
  pickupDepotId: string | null;
  pickupDepot: { id: string; name: string; address: string; regionId: string } | null;
  depotId: string | null;
  depot: { id: string; name: string; regionId: string } | null;
  previousAttemptCount: number;
  lastFailureReason: string | null;
  notes: string | null;
  createdAt: string;
}

export interface PendingPickupOrdersResponse {
  data: PendingPickupOrderItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  summary: {
    createdCount: number;
    confirmedDoorCount: number;
    confirmedDropOffCount: number;
  };
}

// ─── Pickup Tasks ─────────────────────────────────────────────────────────────

export interface PickupTaskOrderSummary {
  id: string;
  code: string;
  status: OrderStatus;
  source: string;
  pickupMethod: PickupMethod;
  serviceType: ServiceType;
  feePayer: FeePayer;
  senderName: string | null;
  senderPhone: string | null;
  pickupAddress: string | null;
  pickupLatitude: number | null;
  pickupLongitude: number | null;
  receiverName: string;
  receiverPhone: string;
  deliveryAddress: string;
  latitude: number;
  longitude: number;
  itemName: string | null;
  weightKg: number;
  volumeM3: number;
  codAmount: number;
  deliveryFee: number;
  insuranceFee: number;
  driverCollectAmount: number;
  notes: string | null;
  pickupDepotId: string | null;
  depotId: string | null;
  pickedUpAt: string | null;
  hubArrivedAt: string | null;
  createdAt: string;
}

export interface PickupTaskRecord {
  id: string;
  orderId: string;
  activeOrderId: string | null;
  driverId: string;
  targetHubId: string;
  assignedBy: string | null;
  status: PickupTaskStatus;
  pickupPhotoUrl: string | null;
  failureReason: string | null;
  assignedAt: string;
  startedAt: string | null;
  pickedUpAt: string | null;
  handedOverAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  order: PickupTaskOrderSummary | null;
  driver: {
    userId: string;
    fullName: string;
    phone: string;
    licensePlate: string;
    vehicleType: string;
    currentShiftStatus: string;
    depotId: string | null;
  } | null;
  targetHub: {
    id: string;
    name: string;
    address: string;
    regionId: string;
    latitude: number;
    longitude: number;
  } | null;
  assignedByUser: {
    id: string;
    fullName: string;
  } | null;
}

export interface PickupTaskListResponse {
  data: PickupTaskRecord[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  statusCounts: Record<PickupTaskStatus, number>;
}

export interface PickupTaskDetailResponse extends PickupTaskRecord {
  timeline: Array<{
    id: string;
    status: OrderStatus;
    note: string | null;
    createdAt: string;
  }>;
  attemptHistory: Array<{
    id: string;
    status: PickupTaskStatus;
    driverId: string;
    driverName: string;
    targetHubName: string | null;
    failureReason: string | null;
    assignedAt: string;
    startedAt: string | null;
    pickedUpAt: string | null;
    handedOverAt: string | null;
    completedAt: string | null;
  }>;
}

// ─── Hub Intake & Sorting Types ───────────────────────────────────────────────

export interface HubInboundTaskItem {
  taskId: string;
  taskStatus: PickupTaskStatus;
  handedOverAt: string | null;
  pickedUpAt: string | null;
  targetHubId: string;
  targetHub: { id: string; name: string; regionId: string; address: string } | null;
  driver: { userId: string; fullName: string; phone: string; licensePlate: string } | null;
  order: {
    id: string;
    code: string;
    status: OrderStatus;
    pickupMethod: PickupMethod;
    serviceType: ServiceType;
    senderName: string | null;
    senderPhone: string | null;
    receiverName: string;
    receiverPhone: string;
    deliveryAddress: string;
    itemName: string | null;
    weightKg: number;
    codAmount: number;
    driverCollectAmount: number;
    pickupDepotId: string | null;
    depotId: string | null;
  } | null;
}

export interface HubDropOffOrderItem {
  id: string;
  code: string;
  status: OrderStatus;
  pickupMethod: PickupMethod;
  serviceType: ServiceType;
  senderName: string | null;
  senderPhone: string | null;
  receiverName: string;
  receiverPhone: string;
  deliveryAddress: string;
  itemName: string | null;
  weightKg: number;
  codAmount: number;
  driverCollectAmount: number;
  pickupDepotId: string | null;
  pickupDepot: { id: string; name: string; regionId: string } | null;
  createdAt: string;
}

export interface HubSortingOrderItem {
  id: string;
  code: string;
  status: OrderStatus;
  pickupMethod: PickupMethod;
  serviceType: ServiceType;
  feePayer: FeePayer;
  senderName: string | null;
  senderPhone: string | null;
  receiverName: string;
  receiverPhone: string;
  deliveryAddress: string;
  latitude: number;
  longitude: number;
  itemName: string | null;
  weightKg: number;
  codAmount: number;
  deliveryFee: number;
  insuranceFee: number;
  driverCollectAmount: number;
  pickupDepotId: string | null;
  pickupDepot: { id: string; name: string; regionId: string } | null;
  suggestedDeliveryDepotId: string | null;
  depotId: string | null;
  zoneId: string | null;
  hubArrivedAt: string | null;
  createdAt: string;
}

export interface HubPendingInboundResponse {
  inboundTasks: HubInboundTaskItem[];
  dropOffOrders: HubDropOffOrderItem[];
  sortingOrders: HubSortingOrderItem[];
  summary: {
    pendingInboundCount: number;
    pendingDropOffCount: number;
    atHubSortingCount: number;
  };
}

export type HubLookupActionHint =
  | 'READY_FOR_INBOUND'
  | 'READY_FOR_SORT'
  | 'NOT_HANDED_OVER'
  | 'ALREADY_SORTED'
  | 'NOT_ELIGIBLE';

export interface HubLookupResponse {
  order: {
    id: string;
    code: string;
    status: OrderStatus;
    pickupMethod: PickupMethod;
    serviceType: ServiceType;
    senderName: string | null;
    senderPhone: string | null;
    receiverName: string;
    receiverPhone: string;
    deliveryAddress: string;
    itemName: string | null;
    weightKg: number;
    codAmount: number;
    driverCollectAmount: number;
    pickupDepotId: string | null;
    pickupDepot: { id: string; name: string; regionId: string } | null;
    depotId: string | null;
    suggestedDeliveryDepotId: string | null;
    zoneId: string | null;
    hubArrivedAt: string | null;
  };
  pickupTask: {
    id: string;
    status: PickupTaskStatus;
    isActive: boolean;
    targetHubId: string;
    targetHubName: string | null;
    driverName: string | null;
    driverPhone: string | null;
    handedOverAt: string | null;
    completedAt: string | null;
  } | null;
  actionHint: HubLookupActionHint;
  message: string;
}

// ─── API Functions ────────────────────────────────────────────────────────────

export async function fetchPendingPickupOrders(query?: {
  status?: 'CREATED' | 'CONFIRMED';
  pickupMethod?: PickupMethod;
  hubId?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<PendingPickupOrdersResponse> {
  const params = new URLSearchParams();
  if (query?.status) params.set('status', query.status);
  if (query?.pickupMethod) params.set('pickupMethod', query.pickupMethod);
  if (query?.hubId) params.set('hubId', query.hubId);
  if (query?.search?.trim()) params.set('search', query.search.trim());
  if (query?.page) params.set('page', String(query.page));
  if (query?.limit) params.set('limit', String(query.limit));
  const qs = params.toString();
  return apiFetch<PendingPickupOrdersResponse>(`/pickups/pending-orders${qs ? `?${qs}` : ''}`);
}

export async function fetchPickupTasks(query?: {
  status?: PickupTaskStatus;
  hubId?: string;
  driverId?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<PickupTaskListResponse> {
  const params = new URLSearchParams();
  if (query?.status) params.set('status', query.status);
  if (query?.hubId) params.set('hubId', query.hubId);
  if (query?.driverId) params.set('driverId', query.driverId);
  if (query?.search?.trim()) params.set('search', query.search.trim());
  if (query?.page) params.set('page', String(query.page));
  if (query?.limit) params.set('limit', String(query.limit));
  const qs = params.toString();
  return apiFetch<PickupTaskListResponse>(`/pickups${qs ? `?${qs}` : ''}`);
}

export async function fetchPickupTaskDetail(id: string): Promise<PickupTaskDetailResponse> {
  return apiFetch<PickupTaskDetailResponse>(`/pickups/${encodeURIComponent(id)}`);
}

export async function confirmOrderForPickup(
  orderId: string,
  payload: { pickupDepotId?: string; note?: string },
): Promise<{ success: boolean; order: { id: string; code: string; status: OrderStatus; pickupHubName: string } }> {
  return apiFetch(`/pickups/orders/${encodeURIComponent(orderId)}/confirm`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function assignPickupDriver(payload: {
  orderId: string;
  driverId: string;
  targetHubId?: string;
  note?: string;
}): Promise<{ success: boolean; task: PickupTaskRecord | null }> {
  return apiFetch('/pickups/assign', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function cancelPickupTask(
  taskId: string,
  reason?: string,
): Promise<{ success: boolean; taskId: string; taskStatus: PickupTaskStatus; orderStatus: OrderStatus }> {
  return apiFetch(`/pickups/${encodeURIComponent(taskId)}/cancel`, {
    method: 'PATCH',
    body: JSON.stringify({ reason: reason?.trim() || undefined }),
  });
}

export async function fetchHubPendingInbound(query?: {
  hubId?: string;
  search?: string;
}): Promise<HubPendingInboundResponse> {
  const params = new URLSearchParams();
  if (query?.hubId) params.set('hubId', query.hubId);
  if (query?.search?.trim()) params.set('search', query.search.trim());
  const qs = params.toString();
  return apiFetch<HubPendingInboundResponse>(`/hub/pending-inbound${qs ? `?${qs}` : ''}`);
}

export async function lookupHubOrder(orderCode: string): Promise<HubLookupResponse> {
  return apiFetch<HubLookupResponse>(`/hub/lookup/${encodeURIComponent(orderCode.trim())}`);
}

export async function scanHubInbound(payload: {
  orderCode: string;
  hubId: string;
  note?: string;
}): Promise<{
  success: boolean;
  order: { id: string; code: string; status: OrderStatus; hubName: string; hubArrivedAt: string };
  pickupTask: { id: string; status: PickupTaskStatus; activeOrderId: null } | null;
}> {
  return apiFetch('/hub/scan-inbound', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function sortHubOrderReady(payload: {
  orderId: string;
  deliveryDepotId: string;
  zoneId?: string | null;
  note?: string;
}): Promise<{
  success: boolean;
  order: {
    id: string;
    code: string;
    status: OrderStatus;
    depotId: string;
    deliveryHubName: string;
    zoneId: string | null;
    zoneName: string | null;
  };
}> {
  return apiFetch('/hub/sort-ready', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
