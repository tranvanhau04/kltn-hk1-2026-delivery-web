import { apiFetch } from './api';

export type EtaModelType =
  | 'BASELINE_FALLBACK'
  | 'RIDGE_REGRESSION'
  | 'WEIGHTED_REGRESSION';

export interface EtaErrorMetrics {
  maeMin: number;
  rmseMin: number;
  mapePct: number;
}

export interface EtaSnapshotItem {
  id: string;
  modelVersion: string;
  modelType: EtaModelType;
  isActive: boolean;
  sampleCount: number;
  trainSamples?: number;
  testSamples?: number;
  maeMin: number | null;
  rmseMin: number | null;
  mapePct: number | null;
  baselineMaeMin?: number | null;
  baselineRmseMin?: number | null;
  baselineMapePct?: number | null;
  notes?: string | null;
  createdAt: string;
}

export interface EtaComparisonItem {
  stopId: string;
  orderId: string;
  orderCode: string;
  sequenceNo: number;
  etaModelVersion: string;
  baselineDurationMin: number | null;
  predictedEtaAt: string | null;
  arrivedAt: string | null;
  errorMin: number | null;
}

export interface EtaMetricsResponse {
  dataSufficient: boolean;
  availableCompletedStops: number;
  minRequiredSamples: number;
  activeModel: {
    modelVersion: string;
    modelType: EtaModelType;
    sampleCount?: number;
    maeMin?: number | null;
    rmseMin?: number | null;
    mapePct?: number | null;
    baselineMaeMin?: number | null;
    baselineRmseMin?: number | null;
    baselineMapePct?: number | null;
    notes?: string | null;
    createdAt?: string;
  };
  liveEvaluation?: {
    comparedCount: number;
    maeMin: number | null;
    rmseMin: number | null;
  };
  recentSnapshots: EtaSnapshotItem[];
  recentComparisons?: EtaComparisonItem[];
}

export interface EtaTrainResponse {
  activated: boolean;
  reason: string;
  sampleCount: number;
  minRequired: number;
  selectedModelType: EtaModelType;
  modelVersion: string;
  baselineMetrics: EtaErrorMetrics | null;
  ridgeMetrics: EtaErrorMetrics | null;
  weightedMetrics: EtaErrorMetrics | null;
}

export function fetchEtaMetrics(): Promise<EtaMetricsResponse> {
  return apiFetch<EtaMetricsResponse>('/eta/metrics');
}

export function triggerEtaTraining(): Promise<EtaTrainResponse> {
  return apiFetch<EtaTrainResponse>('/eta/train', { method: 'POST' });
}
