export interface GrowthScenarioInput {
 initialCapital: number;
 monthlyContribution: number;
 annualNominalReturnPercent: number;
 annualInflationPercent: number;
 annualFeePercent: number;
 years: number;
}
export interface GrowthScenarioResult {
 months: number;
 contributedCapital: number;
 nominalEndingValue: number;
 realEndingValue: number;
 nominalGainOrLoss: number;
 realGainOrLoss: number;
 assumptions: string[];
}
export function simulateGrowth(input: GrowthScenarioInput): GrowthScenarioResult {
 const values = [input.initialCapital,input.monthlyContribution,input.annualNominalReturnPercent,input.annualInflationPercent,input.annualFeePercent,input.years];
 if (values.some((value) => !Number.isFinite(value))) throw new Error('All scenario inputs must be finite numbers.');
 if (input.initialCapital < 0 || input.monthlyContribution < 0 || input.years < 0 || input.years > 100) throw new Error('Capital and contributions must be non-negative; horizon must be between 0 and 100 years.');
 if (input.annualFeePercent < 0 || input.annualFeePercent > 100 || input.annualInflationPercent < -100 || input.annualInflationPercent > 100 || input.annualNominalReturnPercent < -100 || input.annualNominalReturnPercent > 1000) throw new Error('Scenario rates are outside supported bounds.');
 const months = Math.round(input.years * 12);
 const monthlyReturn = Math.pow(1 + (input.annualNominalReturnPercent-input.annualFeePercent)/100,1/12)-1;
 const monthlyInflation = Math.pow(1 + input.annualInflationPercent/100,1/12)-1;
 let balance = input.initialCapital;
 for (let month=0; month<months; month+=1) balance = balance*(1+monthlyReturn)+input.monthlyContribution;
 const contributedCapital = input.initialCapital + input.monthlyContribution*months;
 const realEndingValue = balance/Math.pow(1+monthlyInflation,months);
 return { months, contributedCapital, nominalEndingValue:balance, realEndingValue, nominalGainOrLoss:balance-contributedCapital, realGainOrLoss:realEndingValue-contributedCapital, assumptions:['Constant monthly return, inflation and fee assumptions; actual markets vary.','Contributions are added at the end of each month.','Taxes, transaction costs, currency movements and sequence-of-returns risk are not modelled.','A scenario is not a forecast and does not imply a likely or guaranteed outcome.'] };
}
export function buildThreeScenarioSet(base: Omit<GrowthScenarioInput,'annualNominalReturnPercent'>): GrowthScenarioResult[] {
 return [-5,0,5].map((adjustment) => simulateGrowth({...base,annualNominalReturnPercent:adjustment}));
}
