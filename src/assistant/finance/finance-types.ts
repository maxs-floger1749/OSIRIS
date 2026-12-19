export type FinancialAssetClass = 'cash' | 'government_bonds' | 'corporate_bonds' | 'equities' | 'equity_funds' | 'real_estate' | 'commodities' | 'crypto_assets' | 'other';
export type InvestorRiskProfile = 'capital_preservation' | 'conservative' | 'balanced' | 'growth' | 'aggressive';
export type InvestmentHorizon = 'under_1_year' | '1_to_3_years' | '3_to_7_years' | 'over_7_years';
export type LiquidityNeed = 'immediate' | 'within_1_year' | 'within_3_years' | 'long_term';
export type FinancialGoal = 'emergency_reserve' | 'capital_preservation' | 'income' | 'long_term_growth' | 'retirement' | 'education' | 'other';
export interface InvestorProfile { riskProfile: InvestorRiskProfile; horizon: InvestmentHorizon; liquidityNeed: LiquidityNeed; goals: FinancialGoal[]; baseCurrency: string; emergencyReserveMonths?: number; debtContextProvided: boolean; }
export interface FinancialObservation { assetClass: FinancialAssetClass; instrument?: string; metric: 'price' | 'return' | 'volatility' | 'drawdown' | 'yield' | 'fee' | 'valuation' | 'inflation' | 'rate'; value: number; unit: string; currency?: string; observedAt: string; sourceName: string; sourceUrl?: string; verified: boolean; delayed: boolean; }
export interface FinancialInstrument { id: string; name: string; assetClass: FinancialAssetClass; currency: string; region?: string; feePercent?: number; riskNotes: string[]; sourceIds: string[]; }
export interface PortfolioPosition { instrumentId: string; marketValue: number; currency: string; }
export interface InvestmentAnalysisRequest { profile: InvestorProfile; instruments: FinancialInstrument[]; observations: FinancialObservation[]; portfolio?: PortfolioPosition[]; asOf: string; }
export interface InstrumentAssessment { instrumentId: string; suitability: 'potentially_consistent' | 'caution' | 'poor_fit' | 'insufficient_data'; reasons: string[]; evidenceQuality: 'strong' | 'limited' | 'insufficient'; }
export interface PortfolioRiskReview { concentrationWarnings: string[]; missingData: string[]; diversificationNotes: string[]; }
export interface InvestmentAnalysisReport { asOf: string; profileSummary: string[]; assessments: InstrumentAssessment[]; portfolioReview: PortfolioRiskReview; scenarioNotes: string[]; limitations: string[]; }
