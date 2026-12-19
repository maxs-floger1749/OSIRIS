import type {
  MarketObservation,
  MarketAnalysisRequest,
  OpportunityAssessment,
  RevenueOpportunity,
} from './market-types';

const MAX_LOOKBACK_DAYS = 3650;
const MAX_TEXT_LENGTH = 2000;

function validText(value: string): boolean {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= MAX_TEXT_LENGTH;
}

function validDate(value: string, now: number): boolean {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && parsed <= now;
}

export function validateMarketAnalysisRequest(
  request: MarketAnalysisRequest,
): { valid: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!Array.isArray(request.domains) || request.domains.length === 0) reasons.push('At least one market domain is required.');
  if (!Array.isArray(request.segments) || request.segments.length === 0 || request.segments.some((s) => !validText(s))) {
    reasons.push('At least one non-empty market segment is required.');
  }
  if (!Number.isInteger(request.lookbackDays) || request.lookbackDays < 1 || request.lookbackDays > MAX_LOOKBACK_DAYS) {
    reasons.push('Lookback window must be between 1 and 3650 days.');
  }
  if (typeof request.includeDelayedData !== 'boolean' || typeof request.includeUnverifiedData !== 'boolean') {
    reasons.push('Data inclusion flags must be explicit booleans.');
  }
  return { valid: reasons.length === 0, reasons };
}

export function validateMarketObservation(
  observation: MarketObservation,
  now = Date.now(),
): { valid: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!validText(observation.symbolOrSegment)) reasons.push('Market symbol or segment is required.');
  if (!validText(observation.source)) reasons.push('A traceable data source is required.');
  if (!validText(observation.unit)) reasons.push('A unit is required.');
  if (!Number.isFinite(observation.value)) reasons.push('Observation value must be finite.');
  if (!validDate(observation.observedAt, now)) reasons.push('Observation timestamp is invalid or in the future.');
  return { valid: reasons.length === 0, reasons };
}

export function filterMarketObservations(
  observations: MarketObservation[],
  options: { includeDelayedData: boolean; includeUnverifiedData: boolean },
  now = Date.now(),
): MarketObservation[] {
  return observations.filter((item) => {
    if (!validateMarketObservation(item, now).valid) return false;
    if (!options.includeDelayedData && item.delayed) return false;
    if (!options.includeUnverifiedData && item.evidence === 'unverified') return false;
    return true;
  });
}

export function assessRevenueOpportunity(
  opportunity: RevenueOpportunity,
): OpportunityAssessment {
  const reasons: string[] = [];
  const finiteRange = (value: number | undefined) => value === undefined || (Number.isFinite(value) && value >= 0);
  const scores = [opportunity.demandScore, opportunity.marginScore, opportunity.competitionScore];
  if (!validText(opportunity.title) || !validText(opportunity.targetCustomer) ||
      !validText(opportunity.problem) || !validText(opportunity.proposedValue)) {
    reasons.push('A clear customer, problem and value proposition are required.');
  }
  if (!Number.isFinite(opportunity.estimatedStartupCost) || opportunity.estimatedStartupCost < 0 ||
      !validText(opportunity.currency)) reasons.push('Startup cost and currency must be valid.');
  if (!scores.every((score) => Number.isFinite(score) && score >= 0 && score <= 100)) {
    reasons.push('Demand, margin and competition scores must be between 0 and 100.');
  }
  if (!finiteRange(opportunity.estimatedMonthlyRevenueLow) ||
      !finiteRange(opportunity.estimatedMonthlyRevenueHigh) ||
      !finiteRange(opportunity.estimatedMonthlyOperatingCost)) {
    reasons.push('Revenue and operating-cost estimates must be non-negative finite values.');
  }
  if (opportunity.estimatedMonthlyRevenueLow !== undefined &&
      opportunity.estimatedMonthlyRevenueHigh !== undefined &&
      opportunity.estimatedMonthlyRevenueHigh < opportunity.estimatedMonthlyRevenueLow) {
    reasons.push('Revenue estimate range is inverted.');
  }
  if (!validText(opportunity.nextValidationStep) || opportunity.assumptions.length === 0 ||
      opportunity.risks.length === 0) reasons.push('Explicit assumptions, risks and a validation step are required.');

  if (reasons.length) {
    return { opportunityId: opportunity.id, score: 0, confidence: 'low', status: 'rejected', reasons, notFinancialAdvice: true };
  }

  const score = Math.round(
    opportunity.demandScore * 0.4 +
    opportunity.marginScore * 0.3 +
    (100 - opportunity.competitionScore) * 0.3,
  );
  const confidence = opportunity.evidence === 'independently_verified' ? 'high'
    : opportunity.evidence === 'corroborated' ? 'medium' : 'low';
  const status = confidence === 'low' ? 'research_needed'
    : score >= 70 ? 'candidate'
    : score >= 45 ? 'hold' : 'rejected';

  return {
    opportunityId: opportunity.id,
    score,
    confidence,
    status,
    reasons: [
      'Score is a screening heuristic, not a forecast or promise of income.',
      'Validate customer demand, real costs, taxes, legal obligations and competition before spending money.',
    ],
    notFinancialAdvice: true,
  };
}
