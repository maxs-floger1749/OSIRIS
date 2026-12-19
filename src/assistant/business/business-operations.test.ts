import { describe, expect, it } from 'vitest';
import { calculateBusinessMetrics, validateBusinessProject } from './business-operations';
const project = { id: 'b1', name: 'Pilot', stage: 'pilot' as const, customerSegment: 'Small firms', problem: 'Manual reports', valueProposition: 'Automated reports', currency: 'EUR', monthlyRevenue: 1200, monthlyCosts: 400, oneTimeCosts: 100, evidenceRefs: ['interview:1', 'pilot:1'], assumptions: ['retention'] };
describe('business operations', () => {
 it('validates a traceable business case', () => expect(validateBusinessProject(project)).toEqual([]));
 it('calculates operating surplus and margin', () => expect(calculateBusinessMetrics(project)).toMatchObject({ grossOperatingSurplus: 800, marginPercent: 66.66666666666666 }));
});
