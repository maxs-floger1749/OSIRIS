import type { FinancialObservation, FinancialAssetClass } from './finance-types';

export interface FinancialDataQuery {
 assetClasses: FinancialAssetClass[];
 instruments?: string[];
 metrics: FinancialObservation['metric'][];
 baseCurrency: string;
 from?: string;
 to: string;
}
export interface FinancialSourceMetadata {
 providerId: string;
 providerName: string;
 termsUrl?: string;
 attributionRequired: boolean;
 rateLimitPerMinute?: number;
}
export interface FinancialDataResult {
 providerId: string;
 retrievedAt: string;
 observations: FinancialObservation[];
 warnings: string[];
}
export interface FinancialDataProvider {
 readonly metadata: FinancialSourceMetadata;
 fetch(query: FinancialDataQuery, signal?: AbortSignal): Promise<FinancialDataResult>;
}
export interface FinancialDataProviderHealth {
 providerId: string;
 available: boolean;
 checkedAt: string;
 latencyMs?: number;
 errorCategory?: 'timeout' | 'rate_limited' | 'unauthorized' | 'unavailable' | 'invalid_payload';
}
export function validateProviderResult(result: FinancialDataResult, expectedProviderId: string): string[] {
 const errors: string[] = [];
 if (result.providerId !== expectedProviderId) errors.push('Provider identity mismatch.');
 if (!Number.isFinite(Date.parse(result.retrievedAt))) errors.push('Provider retrieval timestamp is invalid.');
 if (!Array.isArray(result.observations)) errors.push('Provider observations must be an array.');
 for (const observation of result.observations ?? []) {
  if (!Number.isFinite(observation.value)) errors.push('Provider returned a non-finite observation value.');
  if (!observation.sourceName.trim()) errors.push('Provider returned an observation without source attribution.');
  if (observation.sourceName !== expectedProviderId && !observation.sourceName.trim()) errors.push('Provider attribution is missing.');
 }
 return [...new Set(errors)];
}
