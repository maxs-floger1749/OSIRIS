import { describe, expect, it } from 'vitest';
import { buildThreeScenarioSet, simulateGrowth } from './finance-simulator';
describe('financial growth scenario simulator',()=>{
 it('returns initial capital when horizon is zero',()=>{expect(simulateGrowth({initialCapital:1000,monthlyContribution:100,annualNominalReturnPercent:7,annualInflationPercent:2,annualFeePercent:0.2,years:0}).nominalEndingValue).toBe(1000);});
 it('includes contributions and fees in the scenario',()=>{const result=simulateGrowth({initialCapital:1000,monthlyContribution:100,annualNominalReturnPercent:5,annualInflationPercent:2,annualFeePercent:0.5,years:1});expect(result.contributedCapital).toBe(2200);expect(result.nominalEndingValue).toBeGreaterThan(2200);expect(result.realEndingValue).toBeLessThan(result.nominalEndingValue);});
 it('rejects invalid and unbounded inputs',()=>{expect(()=>simulateGrowth({initialCapital:-1,monthlyContribution:0,annualNominalReturnPercent:5,annualInflationPercent:2,annualFeePercent:0,years:2})).toThrow();expect(()=>simulateGrowth({initialCapital:1,monthlyContribution:0,annualNominalReturnPercent:5,annualInflationPercent:2,annualFeePercent:0,years:101})).toThrow();});
 it('creates three explicit stress scenarios',()=>{const scenarios=buildThreeScenarioSet({initialCapital:1000,monthlyContribution:50,annualInflationPercent:2,annualFeePercent:0.2,years:5});expect(scenarios).toHaveLength(3);expect(scenarios[0].nominalEndingValue).toBeLessThan(scenarios[1].nominalEndingValue);expect(scenarios[2].nominalEndingValue).toBeGreaterThan(scenarios[1].nominalEndingValue);});
});
