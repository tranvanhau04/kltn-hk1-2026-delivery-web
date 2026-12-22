// ============================================================
// SmartExpress / IUH Logistics — Domain Types
// Maps 1:1 to the ERD / Class Diagram
// ============================================================

// --------------- Enums ---------------

export type UserRole = 'ADMIN' | 'DISPATCHER' | 'DRIVER' | 'CUSTOMER';
export type UserStatus = 'ACTIVE' | 'INACTIVE' | 'LOCKED';

export type VehicleType = 'MOTORBIKE' | 'VAN_500KG' | 'TRUCK_1TON' | 'TRUCK_2TON';
export type ShiftStatus =
  | 'OPEN'
  | 'PENDING_SETTLEMENT'
  | 'CLOSED'
  | 'ACTIVE'
  | 'COMPLETED'
  | 'PENDING';
export type DriverShiftStatus = 'OFFLINE' | 'ONLINE_READY' | 'BUSY';

export type OrderStatus =
  | 'NEW'
  | 'ASSIGNED'
  | 'IN_TRANSIT'
  | 'DELIVERED'
  | 'FAILED'
  | 'RESCHEDULED'
  | 'CANCELLED'
  | 'CREATED'
  | 'CONFIRMED'
  | 'PICKUP_ASSIGNED'
  | 'PICKING_UP'
  | 'PICKED_UP'
  | 'AT_HUB'
  | 'READY_FOR_TRANSFER'
  | 'IN_TRANSFER'
  | 'RETURNING'
  | 'RETURNED';

export type HubTransferDirection = 'FORWARD' | 'RETURN';
export type HubTransferStatus = 'CREATED' | 'IN_TRANSIT' | 'ARRIVED' | 'CANCELLED';
export type RouteScope = 'INTRA_HUB' | 'INTRA_REGION' | 'INTER_REGION';

export type PickupTaskStatus =
  | 'ASSIGNED'
  | 'PICKING_UP'
  | 'PICKED_UP'
  | 'HANDOVER_PENDING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export type OrderSource = 'ADMIN' | 'EXCEL' | 'ONLINE';
export type PickupMethod = 'DOOR_PICKUP' | 'DROP_OFF_AT_HUB';
export type ServiceType = 'STANDARD' | 'EXPRESS';
export type FeePayer = 'SENDER' | 'RECEIVER';
export type CustomerAddressType = 'PICKUP' | 'DELIVERY' | 'BOTH';
export type PricingZoneScope = 'INTRA_CITY' | 'INTER_ZONE' | 'INTRA_REGION' | 'INTER_REGION';
export type CodSettlementStatus =
  | 'NONE'
  | 'PENDING_COLLECTION'
  | 'COLLECTED_BY_DRIVER'
  | 'SHORTFALL_PENDING_REVIEW'
  | 'RECONCILED_AT_HUB'
  | 'RETURN_FEE_PENDING'
  | 'PAYOUT_PROCESSING'
  | 'PAID_TO_SENDER'
  | 'SETTLED_BY_OFFSET';

export type StopStatus = 'PENDING' | 'ARRIVED' | 'COMPLETED' | 'FAILED' | 'SKIPPED';

export type RouteStatus = 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

// --------------- Core Entities ---------------

export interface User {
  id: string;
  fullName: string;
  email: string | null;
  phone?: string;
  passwordHash?: string;
  role: UserRole;
  depotId?: string | null;
  status: UserStatus;
  createdAt: string; // ISO datetime
  updatedAt?: string;
}

export interface Driver {
  userId: string; // FK → USER.id
  depotId?: string; // FK → DEPOT.id
  depot?: Depot;
  licensePlate: string;
  vehicleType: VehicleType;
  maxWeightKg: number;
  maxVolumeM3: number;
  currentShiftStatus: DriverShiftStatus;
  // Denormalized from User for convenience
  fullName: string;
  phone: string;
  email: string;
  avatarUrl?: string;
  // Live tracking (populated from TrackingLog)
  currentLat?: number;
  currentLng?: number;
  currentSpeedKmh?: number;
}

export interface Region {
  id: string;
  code: string;
  name: string;
  description?: string;
  createdAt?: string;
  updatedAt?: string;
  hubs?: Depot[];
}

export interface Depot {
  id: string;
  regionId?: string;
  region?: Region;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  capacity?: number;
  contactPhone?: string;
}

export type OverloadSeverity = 'NORMAL' | 'WARNING' | 'CRITICAL';

export interface ZoneOverloadMetrics {
  totalOrders: number;
  demandWeight: number;
  demandVolume: number;
  activeDriversCount: number;
  fleetCapacityWeight: number;
  fleetCapacityVolume: number;
  weightRatio: number;
  volumeRatio: number;
  isOverloaded: boolean;
  overloadSeverity: OverloadSeverity;
}

export interface Zone {
  id: string;
  name: string;
  /** Parsed GeoJSON object from backend, or null if not set */
  boundaryGeoJson: object | string | null;
  createdAt: string;
  // Assigned driver IDs from zone_drivers table
  assignedDriverIds?: string[];
  // Live overload metrics from backend
  metrics?: ZoneOverloadMetrics;
  // Legacy / mock compat fields
  drivers?: Driver[];
  orderCount?: number;
  capacity?: number;
}

export interface Order {
  id: string;
  code: string;
  dispatcherId?: string; // FK → USER.id
  zoneId?: string; // FK → ZONE.id (nullable)
  depotId?: string; // FK → DEPOT.id (nullable) - Delivery Hub
  depot?: Depot;
  pickupDepotId?: string | null;
  pickupDepot?: DepotBrief | null;
  currentDepotId?: string | null;
  currentDepot?: DepotBrief | null;
  receiverName: string;
  receiverPhone: string;
  deliveryAddress: string;
  latitude: number;
  longitude: number;
  weightKg: number;
  volumeM3: number;
  codAmount: number;
  senderName?: string;
  senderPhone?: string;
  deliveryFee?: number;
  status: OrderStatus;
  codSettlementStatus?: CodSettlementStatus;
  returnReason?: string | null;
  createdAt: string;
  // Denormalized for display
  driverName?: string;
  driverId?: string;
  estimatedDelivery?: string;
  notes?: string;
  /**
   * false when geocoding failed and depot fallback was used.
   * UI should flag this order for manual coordinate review.
   */
  isGeocoded?: boolean;
}

export interface Shift {
  id: string;
  driverId: string; // FK → DRIVER.user_id
  startTime: string;
  endTime?: string;
  status: ShiftStatus;
  codCollected: number;
  codSubmitted: number;
  reconciledBy?: string; // FK → USER.id (nullable)
  reconciledAt?: string; // nullable
}

export interface Route {
  id: string;
  depotId: string;
  driverId: string;
  shiftId?: string; // nullable
  dispatcherId: string;
  routeDate: string;
  totalDistanceKm: number;
  totalEstimatedTimeMin: number;
  status: RouteStatus;
  polyline: string; // encoded polyline or GeoJSON
  stops?: Stop[];
}

export interface Stop {
  id: string;
  routeId: string;
  orderId: string;
  sequenceNo: number;
  arrivedAt?: string;
  status: StopStatus;
  // Denormalized
  order?: Order;
}

export interface ProofOfDelivery {
  id: string;
  stopId: string; // FK → STOP.id
  photoUrl?: string;
  codCollected: number;
  failureReason?: string;
  rescheduledDate?: string;
  confirmedAt?: string;
}

export interface TrackingLog {
  id: string;
  driverId: string; // FK → DRIVER.user_id
  latitude: number;
  longitude: number;
  timestamp: string;
}

export interface OrderStatusHistory {
  id: string;
  orderId: string;
  status: OrderStatus;
  timestamp: string;
  note?: string;
}

// --------------- Reports ---------------

export interface Report {
  id: string;
  dispatcherId: string;
  fromDate: string;
  toDate: string;
  totalOrders: number;
  successfulOrders: number;
  totalCodCollected: number;
  createdAt: string;
}

/** API response from GET /reports/kpis */
export interface ReportKpis {
  totalOrders: number;
  successOrders: number;
  failedOrders: number;
  successRate: number;
  totalCodCollected: number;
  weeklyOrderTrends: WeeklyTrendItem[];
  shiftOverview: ShiftOverviewItem[];
}

export interface WeeklyTrendItem {
  label: string; // 'T2', 'T3', ..., 'CN'
  count: number;
}

export interface ShiftOverviewItem {
  shiftId: string;
  status?: ShiftStatus;
  driverName: string;
  driverId: string;
  licensePlate: string;
  startTime: string;
  endTime: string | null;
  codCollected: number;
  codSubmitted: number;
  reconciliationStatus: 'RECONCILED' | 'PENDING';
  reconciledBy: string | null;
  reconciledAt: string | null;
}

// --------------- Shift Detail (KLTN-131) ---------------

export interface ShiftDetailStop {
  stopId: string;
  sequenceNo: number;
  status: StopStatus;
  arrivedAt?: string | null;
  orderId: string;
  orderCode: string;
  receiverName: string;
  receiverPhone: string;
  deliveryAddress: string;
  codAmount: number;
  deliveryFee?: number | null;
  insuranceFee?: number | null;
  feePayer?: 'SENDER' | 'RECEIVER' | null;
  driverCollectAmount?: number | null;
  codSettlementStatus?: string | null;
  shortfallAmount?: number | null;
  pod?: {
    photoUrl?: string | null;
    codCollected: number;
    failureReason?: string | null;
    confirmedAt?: string | null;
  } | null;
}

export interface ShiftDetailRoute {
  id: string;
  totalDistanceKm: number;
  totalEstimatedTimeMin: number;
  status: string;
  totalOrders: number;
  deliveredCount: number;
  failedCount: number;
}

export interface ShiftDetail {
  shiftId: string;
  driverId: string;
  driverName: string;
  driverPhone?: string | null;
  licensePlate: string;
  vehicleType: string;
  startTime: string;
  endTime?: string | null;
  status: ShiftStatus;
  startingCashCod: number;
  codCollected: number;
  codSubmitted: number;
  codDifference: number;
  reconciledBy?: string | null;
  reconciledByName?: string | null;
  reconciledAt?: string | null;
  route?: ShiftDetailRoute | null;
  stops: ShiftDetailStop[];
}

export interface BulkReconcileResult {
  success: boolean;
  reconciledCount: number;
  reconciledShiftIds: string[];
  skippedCount: number;
  message: string;
}

export interface DriverPerformance {
  driver: Driver;
  totalOrders: number;
  deliveredOrders: number;
  failedOrders: number;
  successRate: number;
  codCollected: number;
  codSubmitted: number;
  isReconciled: boolean;
  shiftId?: string;
}

// --------------- VRP (Frontend-only) ---------------

export interface VrpSolution {
  routes: VrpRoute[];
  totalDistanceKm: number;
  totalOrders: number;
  optimizationTimeMs: number;
}

export interface VrpRoute {
  driver: Driver;
  driverId?: string;
  driverName?: string;
  vehicleType?: string;
  licensePlate?: string;
  maxWeightAllowedKg?: number;
  stops: Order[];
  totalDistanceKm: number;
  totalEstimatedTimeMin: number;
  totalWeightKg: number;
  totalVolM3: number;
  color: string; // hex color for map polyline
  polyline?: [number, number][];
}

// --------------- Navigation ---------------

export interface NavItem {
  label: string;
  href: string;
  icon: string; // Lucide icon name
  badge?: number;
}

// --------------- Customer Portal & Public Web (Phase 3) ---------------

export interface CustomerAddress {
  id: string;
  customerId: string;
  label: string;
  contactName: string;
  contactPhone: string;
  addressLine: string;
  ward: string | null;
  district: string | null;
  city: string | null;
  latitude: number;
  longitude: number;
  type: CustomerAddressType;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublicPricingRule {
  id: string;
  code: string;
  name: string;
  serviceType: ServiceType;
  zoneScope: PricingZoneScope;
  baseWeightKg: number;
  baseDistanceKm: number;
  baseFee: number;
  extraPerKgFee: number;
  extraPerKmFee: number;
  insuranceRate: number;
  insuranceThreshold: number;
  returnFeeRate: number;
  maxDistanceKm: number;
  effectiveFrom: string;
  effectiveTo: string | null;
}

export interface DepotBrief {
  id: string;
  name: string;
  regionId?: string;
  address?: string;
  contactPhone?: string | null;
}

export interface OrderPricingSnapshot {
  ruleId?: string;
  ruleCode?: string;
  serviceType?: string;
  zoneScope?: string;
  routeScope?: RouteScope;
  requiresTransfer?: boolean;
  distanceKm?: number;
  straightLineKm?: number;
  distanceSource?: 'OSRM_DRIVING' | 'HAVERSINE_FALLBACK_1_35X' | 'HAVERSINE_NATIONWIDE' | string;
  isFallbackDistance?: boolean;
  fallbackReason?: string | null;
  baseFee?: number;
  extraWeightFee?: number;
  extraDistanceFee?: number;
  insuranceFee?: number;
  returnFeeRate?: number;
  estimatedReturnFee?: number;
  maxAllowedKm?: number;
  nearestPickupHubId?: string;
  nearestDeliveryHubId?: string;
  pickupHubStraightKm?: number;
  deliveryHubStraightKm?: number;
}

export interface PricingEstimateResponse {
  ruleId: string;
  ruleCode: string;
  ruleName: string;
  serviceType: ServiceType;
  zoneScope: PricingZoneScope;
  routeScope?: RouteScope;
  requiresTransfer?: boolean;
  feePayer: FeePayer;
  weightKg: number;
  declaredValue: number;
  codAmount: number;
  distanceKm: number;
  straightLineKm: number;
  distanceSource: 'OSRM_DRIVING' | 'HAVERSINE_FALLBACK_1_35X' | 'HAVERSINE_NATIONWIDE';
  isFallbackDistance: boolean;
  fallbackReason: string | null;
  maxAllowedKm: number;
  nearestPickupHubId: string;
  nearestDeliveryHubId: string;
  pickupDepot?: DepotBrief | null;
  deliveryDepot?: DepotBrief | null;
  currentDepot?: DepotBrief | null;
  pickupHubStraightKm: number;
  deliveryHubStraightKm: number;
  baseFee: number;
  extraWeightFee: number;
  extraDistanceFee: number;
  deliveryFee: number;
  insuranceFee: number;
  totalFee: number;
  returnFeeRate: number;
  estimatedReturnFee: number;
  driverCollectAmount: number;
  pricingSnapshot: OrderPricingSnapshot;
}

export interface CustomerOrder {
  id: string;
  code: string;
  source: OrderSource;
  status: OrderStatus;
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
  deliveryLatitude: number;
  deliveryLongitude: number;
  itemName: string | null;
  weightKg: number;
  volumeM3: number;
  codAmount: number;
  declaredValue: number;
  deliveryFee: number;
  insuranceFee: number;
  driverCollectAmount: number;
  codSettlementStatus: CodSettlementStatus;
  pricingRuleId: string | null;
  pricingSnapshot: OrderPricingSnapshot | null;
  pickupDepotId?: string | null;
  depotId?: string | null;
  currentDepotId?: string | null;
  pickupDepot?: DepotBrief | null;
  deliveryDepot?: DepotBrief | null;
  currentDepot?: DepotBrief | null;
  routeScope?: RouteScope | null;
  requiresTransfer?: boolean;
  returnReason?: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerOrderTimelineItem {
  id: string;
  status: OrderStatus | string;
  note: string | null;
  timestamp: string;
}

export interface CustomerOrderDetail extends CustomerOrder {
  timeline: CustomerOrderTimelineItem[];
  podPhotoUrl: string | null;
}

export interface PaginatedCustomerOrders {
  data: CustomerOrder[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface PublicTrackingTimelineItem {
  status: string;
  statusLabel: string;
  description: string;
  timestamp: string;
}

export interface PublicTrackingData {
  code: string;
  status: OrderStatus;
  statusLabel: string;
  serviceType: ServiceType;
  pickupMethod: PickupMethod;
  itemName: string | null;
  weightKg: number;
  returnReason?: string | null;
  pickupDepotName?: string | null;
  currentDepotName?: string | null;
  deliveryDepotName?: string | null;
  sender: {
    name: string | null;
    area: string | null;
  };
  receiver: {
    name: string;
    phone: string;
    area: string;
  };
  createdAt: string;
  updatedAt: string;
  estimatedDeliveryAt?: string | null;
  timeline: PublicTrackingTimelineItem[];
}

// --------------- Analytics Reports ---------------

export interface RevenueChartItem {
  label: string;
  grossRevenue: number;
  platformRevenue: number;
  driverPayout: number;
  deliveredOrders: number;
}

export interface RevenueSummary {
  totalGrossRevenue: number;
  totalPlatformRevenue: number;
  totalDriverPayout: number;
  deliveredCount: number;
}

export interface TopDriverItem {
  driverId: string;
  fullName: string;
  licensePlate: string;
  vehicleType: string;
  deliveredOrders: number;
  totalGrossRevenue: number;
  platformRevenue: number;
  driverNetIncome: number;
}

export interface TopCustomerItem {
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  totalOrders: number;
  deliveredOrders: number;
  totalCodValue: number;
  totalShippingFee: number;
}

export interface AnalyticsData {
  revenueReport: {
    summary: RevenueSummary;
    chartData: RevenueChartItem[];
  };
  topDriversByRevenue: TopDriverItem[];
  topCustomersByOrders: TopCustomerItem[];
}

// --------------- AI Analyst Reports ---------------

export interface ZScoreDetailItem {
  label: string;
  value: number;
  zScore: number;
  isPeak: boolean;
}

export interface PeakDayAnalysis {
  peakDay: string;
  peakValue: number;
  zScore: number;
  isAbnormal: boolean;
  mean: number;
  stdDev: number;
  details: ZScoreDetailItem[];
  alertMessage: string;
}

export interface ForecastResult {
  metric: string;
  slope: number;
  intercept: number;
  rSquared: number;
  trend: 'UP' | 'DOWN' | 'STABLE';
  growthRatePercent: number;
  historicalAvg: number;
  predictedNext: number;
  nextPoints: { label: string; predicted: number }[];
  peakDayAnalysis: PeakDayAnalysis;
}

export interface AiRecommendationItem {
  id: string;
  category: 'OPERATIONS' | 'REVENUE' | 'CUSTOMERS' | 'FLEET';
  categoryLabel: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  title: string;
  description: string;
  actionableStep: string;
  impact: string;
  iconType: string;
}

export interface AiInsightsData {
  periodDays: number;
  generatedAt: string;
  summary: {
    totalOrders: number;
    successOrders: number;
    failedOrders: number;
    successRate: number;
    totalCodCollected: number;
    totalGrossRevenue: number;
    totalPlatformRevenue: number;
    totalDriverPayout: number;
    deliveredCount: number;
  };
  forecast: ForecastResult;
  recommendations: AiRecommendationItem[];
}

export interface AiChatResponse {
  reply: string;
  intent: string;
  confidence: number;
  suggestedQuestions: string[];
  timestamp: string;
}

