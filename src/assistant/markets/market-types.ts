export type MarketDomain =
  | 'equities'
  | 'foreign_exchange'
  | 'crypto_assets'
  | 'commodities'
  | 'energy'
  | 'real_estate'
  | 'ecommerce'
  | 'services'
  | 'jobs'
  | 'software'
  | 'other';

export type MarketDataKind =
  | 'price'
  | 'volume'
  | 'demand'
  | 'supply'
  | 'competition'
  | 'customer_feedback'
  | 'cost'
  | 'macro_indicator'
  | 'job_posting';

export type RevenueModel =
  | 'freelance_service'
  | 'consulting'
  | 'digital_product'
  | 'software_subscription'
  | 'marketplace_seller'
  | 'content_and_affiliate'
  | 'local_service'
  | 'employment'
  | 'other';

export type EvidenceQuality = 'unverified' | 'single_source' | 'corroborated' | 'independently_verified';

export interface MarketObservation {
  domain: MarketDomain;
  symbolOrSegment: string;
  kind: MarketDataKind;
  value: number;
  unit: string;
  observedAt: string;
  source: string;
  evidence: EvidenceQuality;
  delayed?: boolean;
}

export interface MarketSnapshot {
  domain: MarketDomain;
  segment: string;
  observations: MarketObservation[];
  generatedAt: string;
  limitations: string[];
}

export interface RevenueOpportunity {
  id: string;
  title: string;
  model: RevenueModel;
  targetCustomer: string;
  problem: string;
  proposedValue: string;
  estimatedStartupCost: number;
  currency: string;
  estimatedMonthlyRevenueLow?: number;
  estimatedMonthlyRevenueHigh?: number;
  estimatedMonthlyOperatingCost?: number;
  demandScore: number;
  marginScore: number;
  competitionScore: number;
  evidence: EvidenceQuality;
  assumptions: string[];
  risks: string[];
  nextValidationStep: string;
}

export interface OpportunityAssessment {
  opportunityId: string;
  score: number;
  confidence: 'low' | 'medium' | 'high';
  status: 'research_needed' | 'candidate' | 'hold' | 'rejected';
  reasons: string[];
  notFinancialAdvice: true;
}

export interface MarketAnalysisRequest {
  domains: MarketDomain[];
  segments: string[];
  lookbackDays: number;
  includeDelayedData: boolean;
  includeUnverifiedData: boolean;
}
