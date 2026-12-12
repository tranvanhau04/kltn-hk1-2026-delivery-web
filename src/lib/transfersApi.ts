import { apiFetch, ApiError } from '@/lib/api';
import type {
  HubTransferDirection,
  HubTransferStatus,
  OrderStatus,
} from '@/types/domain';

export { ApiError };

export interface TransferDepotBrief {
  id: string;
  name: string;
  regionId: string;
  address: string;
  contactPhone?: string | null;
}

export interface PendingTransferOrderBrief {
  id: string;
  code: string;
  status: OrderStatus;
  itemName: string | null;
  weightKg: number;
  volumeM3: number;
  codAmount: number;
  receiverName: string;
  receiverPhone: string;
  deliveryAddress: string;
  senderName: string | null;
  createdAt: string;
}

export interface PendingTransferGroup {
  groupKey: string;
  direction: HubTransferDirection;
  fromDepot: TransferDepotBrief;
  toDepot: TransferDepotBrief;
  orderCount: number;
  totalWeightKg: number;
  totalVolumeM3: number;
  orders: PendingTransferOrderBrief[];
}

export interface PendingTransferGroupsResponse {
  groups: PendingTransferGroup[];
  summary: {
    totalGroups: number;
    totalOrders: number;
    totalWeightKg: number;
  };
}

export interface HubTransferOrderItem {
  id: string;
  orderId: string;
  activeOrderId: string | null;
  createdAt: string;
  order: {
    id: string;
    code: string;
    status: OrderStatus;
    itemName: string | null;
    weightKg: number;
    volumeM3: number;
    codAmount: number;
    receiverName: string;
    receiverPhone: string;
    deliveryAddress: string;
    senderName: string | null;
    pickupDepotId: string | null;
    currentDepotId: string | null;
    depotId: string | null;
  } | null;
}

export interface HubTransferRecord {
  id: string;
  code: string;
  fromDepotId: string;
  toDepotId: string;
  fromDepot: TransferDepotBrief | null;
  toDepot: TransferDepotBrief | null;
  direction: HubTransferDirection;
  vehiclePlate: string | null;
  driverName: string | null;
  driverPhone: string | null;
  status: HubTransferStatus;
  note: string | null;
  departedAt: string | null;
  arrivedAt: string | null;
  createdBy: string | null;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
  orderCount: number;
  totalWeightKg: number;
  totalVolumeM3: number;
  items: HubTransferOrderItem[];
}

export interface HubTransferListResponse {
  data: HubTransferRecord[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  statusCounts: Record<HubTransferStatus, number>;
}

export interface CreateTransferPayload {
  fromDepotId: string;
  toDepotId: string;
  direction?: HubTransferDirection;
  orderIds: string[];
  vehiclePlate?: string;
  driverName?: string;
  driverPhone?: string;
  note?: string;
}

export async function fetchPendingTransferGroups(query?: {
  fromDepotId?: string;
  toDepotId?: string;
}): Promise<PendingTransferGroupsResponse> {
  const params = new URLSearchParams();
  if (query?.fromDepotId) params.set('fromDepotId', query.fromDepotId);
  if (query?.toDepotId) params.set('toDepotId', query.toDepotId);
  const qs = params.toString();
  return apiFetch<PendingTransferGroupsResponse>(
    `/transfers/pending-groups${qs ? `?${qs}` : ''}`,
  );
}

export async function fetchTransfers(query?: {
  status?: HubTransferStatus | '';
  direction?: HubTransferDirection | '';
  fromDepotId?: string;
  toDepotId?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<HubTransferListResponse> {
  const params = new URLSearchParams();
  if (query?.status) params.set('status', query.status);
  if (query?.direction) params.set('direction', query.direction);
  if (query?.fromDepotId) params.set('fromDepotId', query.fromDepotId);
  if (query?.toDepotId) params.set('toDepotId', query.toDepotId);
  if (query?.search?.trim()) params.set('search', query.search.trim());
  if (query?.page) params.set('page', String(query.page));
  if (query?.limit) params.set('limit', String(query.limit));
  const qs = params.toString();
  return apiFetch<HubTransferListResponse>(`/transfers${qs ? `?${qs}` : ''}`);
}

export async function fetchTransferDetail(id: string): Promise<HubTransferRecord> {
  return apiFetch<HubTransferRecord>(`/transfers/${encodeURIComponent(id)}`);
}

export async function createTransfer(payload: CreateTransferPayload): Promise<HubTransferRecord> {
  return apiFetch<HubTransferRecord>('/transfers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function dispatchTransfer(
  id: string,
  note?: string,
): Promise<HubTransferRecord> {
  return apiFetch<HubTransferRecord>(`/transfers/${encodeURIComponent(id)}/dispatch`, {
    method: 'POST',
    body: JSON.stringify(note?.trim() ? { note: note.trim() } : {}),
  });
}

export async function arriveTransfer(
  id: string,
  note?: string,
): Promise<HubTransferRecord> {
  return apiFetch<HubTransferRecord>(`/transfers/${encodeURIComponent(id)}/arrive`, {
    method: 'POST',
    body: JSON.stringify(note?.trim() ? { note: note.trim() } : {}),
  });
}

export async function cancelTransfer(
  id: string,
  note?: string,
): Promise<HubTransferRecord> {
  return apiFetch<HubTransferRecord>(`/transfers/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
    body: JSON.stringify(note?.trim() ? { note: note.trim() } : {}),
  });
}
