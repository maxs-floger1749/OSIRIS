import type { InvestmentAnalysisRequest, InvestmentAnalysisReport, InstrumentAssessment, FinancialObservation, FinancialAssetClass } from './finance-types';
const RISK_ORDER: Record<string, number> = { capital_preservation:0, conservative:1, balanced:2, growth:3, aggressive:4 };
const HORIZON_ORDER: Record<string, number> = { under_1_year:0, '1_to_3_years':1, '3_to_7_years':2, over_7_years:3 };
const RISKY_ASSETS: FinancialAssetClass[] = ['equities','equity_funds','real_estate','commodities','crypto_assets'];
const HIGH_RISK_ASSETS: FinancialAssetClass[] = ['crypto_assets','commodities'];
const MAX_AGE_DAYS: Record<FinancialObservation['metric'], number> = { price:2, volume:2, return:30, volatility:30, drawdown:30, yield:90, fee:365, valuation:90, inflation:120, rate:30 };
export function validateFinancialObservation(observation: FinancialObservation, asOf: string): { valid: boolean; reasons: string[] } {
 const reasons: string[] = [];
 if (!Number.isFinite(observation.value)) reasons.push('Observation value must be finite.');
 if (!observation.sourceName.trim()) reasons.push('A named source is required.');
 const time = Date.parse(observation.observedAt), reference = Date.parse(asOf);
 if (!Number.isFinite(time) || !Number.isFinite(reference)) reasons.push('Observation timestamps must be valid.');
 else {
  if (time > reference) reasons.push('Future-dated observations are rejected.');
  else if ((reference-time)/86400000 > MAX_AGE_DAYS[observation.metric]) reasons.push(`Observation is stale for metric ${observation.metric}; maximum age is ${MAX_AGE_DAYS[observation.metric]} days.`);
 }
 if (!observation.verified) reasons.push('Observation is unverified.');
 if (observation.delayed) reasons.push('Observation is delayed and must be labelled as such.');
 return { valid: reasons.length === 0, reasons };
}
export function assessInstrumentFit(request: InvestmentAnalysisRequest, instrumentId: string): InstrumentAssessment {
 const instrument = request.instruments.find((item) => item.id === instrumentId);
 if (!instrument) return { instrumentId, suitability:'insufficient_data', reasons:['Instrument is not present in the analysis request.'], evidenceQuality:'insufficient' };
 const related = request.observations.filter((item) => item.instrument === instrumentId || item.assetClass === instrument.assetClass);
 const valid = related.filter((item) => validateFinancialObservation(item, request.asOf).valid);
 const reasons: string[] = [];
 const risk = RISK_ORDER[request.profile.riskProfile] ?? 0;
 const horizon = HORIZON_ORDER[request.profile.horizon] ?? 0;
 if (HIGH_RISK_ASSETS.includes(instrument.assetClass) && risk < 4) reasons.push('High-volatility asset class may exceed the stated risk tolerance.');
 if (RISKY_ASSETS.includes(instrument.assetClass) && horizon === 0) reasons.push('Short investment horizon increases the risk of needing to sell during a downturn.');
 if (RISKY_ASSETS.includes(instrument.assetClass) && request.profile.liquidityNeed === 'immediate') reasons.push('This asset class may not meet an immediate liquidity need.');
 if (instrument.feePercent !== undefined && (!Number.isFinite(instrument.feePercent) || instrument.feePercent < 0)) reasons.push('Instrument fee data is invalid.');
 if (instrument.feePercent !== undefined && instrument.feePercent > 1) reasons.push('Reported ongoing fee exceeds 1%; compare lower-cost alternatives.');
 if (request.profile.emergencyReserveMonths !== undefined && request.profile.emergencyReserveMonths < 3) reasons.push('Emergency reserve is below three months; consider liquidity and resilience before taking investment risk.');
 if (!request.profile.debtContextProvided) reasons.push('Debt and interest-cost context is missing.');
 if (valid.length === 0) return { instrumentId, suitability:'insufficient_data', reasons:[...reasons,'No current, verified, non-delayed observations support this assessment.'], evidenceQuality:'insufficient' };
 const poorFit = (HIGH_RISK_ASSETS.includes(instrument.assetClass) && risk < 3) || (RISKY_ASSETS.includes(instrument.assetClass) && horizon === 0);
 return { instrumentId, suitability:poorFit?'poor_fit':reasons.length?'caution':'potentially_consistent', reasons:reasons.length?reasons:['No obvious mismatch found from the limited profile supplied; this is not a buy recommendation.'], evidenceQuality:valid.length >= 3?'strong':'limited' };
}
export function analyzeInvestments(request: InvestmentAnalysisRequest): InvestmentAnalysisReport {
 const assessments = request.instruments.map((item) => assessInstrumentFit(request, item.id));
 const missingData = request.observations.filter((item) => !validateFinancialObservation(item, request.asOf).valid).map((item) => `${item.sourceName}: ${validateFinancialObservation(item, request.asOf).reasons.join(' ')}`);
 const concentrationWarnings: string[] = [];
 const diversificationNotes: string[] = [];
 if (request.portfolio?.length) {
  const totals = new Map<string, number>(); let total = 0;
  for (const position of request.portfolio) { if (Number.isFinite(position.marketValue) && position.marketValue > 0) { totals.set(position.instrumentId,(totals.get(position.instrumentId)??0)+position.marketValue); total += position.marketValue; } }
  for (const [id,value] of totals) if (total > 0 && value/total > 0.25) concentrationWarnings.push(`${id} represents more than 25% of the supplied portfolio value.`);
  if (totals.size < 3) diversificationNotes.push('The supplied portfolio contains fewer than three positions; review concentration and asset-class diversification.');
 } else diversificationNotes.push('No portfolio holdings were supplied; portfolio diversification cannot be assessed.');
 return { asOf:request.asOf, profileSummary:[`Risk profile: ${request.profile.riskProfile}.`,`Horizon: ${request.profile.horizon}.`,`Liquidity need: ${request.profile.liquidityNeed}.`,`Goals: ${request.profile.goals.join(', ')}.`], assessments, portfolioReview:{concentrationWarnings,missingData,diversificationNotes}, scenarioNotes:['Compare optimistic, base and adverse scenarios, including fees, inflation, taxes and currency effects.','Historical returns do not predict future results.','Keep emergency savings and near-term spending needs separate from volatile investments.'],limitations:['This report is educational decision support, not individualized regulated investment advice.','No return, profit or capital preservation is guaranteed.','Data quality, source freshness, tax residence, debt, income stability and full financial circumstances may materially change the assessment.','No broker connection, order placement or automatic trading is permitted by this module.'] };
}
