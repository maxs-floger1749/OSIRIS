import { describe, expect, it } from 'vitest';
import { assessRevenueOpportunity, filterMarketObservations, validateMarketAnalysisRequest } from './market-policy';
import type { RevenueOpportunity } from './market-types';

const opportunity: RevenueOpportunity = {
  id: 'opp-1',
  title: 'Local automation service',
  model: 'freelance_service',
  targetCustomer: 'Small local businesses',
  problem: 'Manual repetitive admin work',
  proposedValue: 'Set up low-cost workflow automation',
  estimatedStartupCost: 100,
  currency: 'EUR',
  estimatedMonthlyRevenueLow: 200,
  estimatedMonthlyRevenueHigh: 800,
  estimatedMonthlyOperatingCost: 30,
  demandScore: 80,
  marginScore: 75,
  competitionScore: 30,
  evidence: 'corroborated',
  assumptions: ['At least two paying pilot customers can be found'],
  risks: ['Customer acquisition may take longer than expected'],
  nextValidationStep: 'Interview five target businesses and obtain one paid pilot',
};

describe('market analysis policy', () => {
  it('requires explicit valid analysis scope', () => {
    expect(validateMarketAnalysisRequest({
      domains: ['ecommerce'], segments: ['local services'], lookbackDays: 30,
      includeDelayedData: false, includeUnverifiedData: false,
    }).valid).toBe(true);
    expect(validateMarketAnalysisRequest({
      domains: [], segments: [], lookbackDays: 0,
      includeDelayedData: false, includeUnverifiedData: false,
    }).valid).toBe(false);
  });

  it('filters invalid, delayed and unverified observations by policy', () => {
    const now = Date.parse('2026-12-19T12:00:00Z');
    const base = {
      domain: 'equities' as const, symbolOrSegment: 'ABC', kind: 'price' as const,
      value: 12, unit: 'EUR', observedAt: '2026-12-19T11:00:00Z', source: 'licensed-feed',
      evidence: 'corroborated' as const,
    };
    expect(filterMarketObservations([
      base, { ...base, symbolOrSegment: 'DELAYED', delayed: true },
      { ...base, symbolOrSegment: 'UNVERIFIED', evidence: 'unverified' },
      { ...base, symbolOrSegment: 'FUTURE', observedAt: '2027-01-01T00:00:00Z' },
    ], { includeDelayedData: false, includeUnverifiedData: false }, now).map((x) => x.symbolOrSegment))
      .toEqual(['ABC']);
  });

  it('scores an opportunity transparently without promising income', () => {
    const result = assessRevenueOpportunity(opportunity);
    expect(result.score).toBe(74);
    expect(result.status).toBe('candidate');
    expect(result.notFinancialAdvice).toBe(true);
  });

  it('rejects invalid financial estimates and missing assumptions', () => {
    const result = assessRevenueOpportunity({
      ...opportunity, estimatedStartupCost: -1, estimatedMonthlyRevenueHigh: -5, assumptions: [],
    });
    expect(result.status).toBe('rejected');
    expect(result.reasons.length).toBeGreaterThan(0);
  });

  it('holds a candidate with weak evidence even if its heuristic score is high', () => {
    const result = assessRevenueOpportunity({ ...opportunity, evidence: 'unverified' });
    expect(result.status).toBe('research_needed');
    expect(result.confidence).toBe('low');
  });
});
