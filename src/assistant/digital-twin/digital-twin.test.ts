import { describe, expect, it } from 'vitest';
import { runTwinScenario } from './digital-twin';
describe('digital twin', () => {
 it('runs isolated what-if scenarios and flags bounds', () => { const result = runTwinScenario({ id: 'r1', kind: 'robot', variables: [{ name: 'speed', value: 1, unit: 'm/s', max: 2 }] }, { id: 's1', title: 'Faster', entityId: 'r1', changes: { speed: 3 }, assumptions: ['flat floor'] }); expect(result.simulatedOnly).toBe(true); expect(result.warnings).toHaveLength(1); expect(result.before[0].value).toBe(1); });
});
