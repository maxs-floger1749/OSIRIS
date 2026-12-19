import { describe, expect, it } from 'vitest';
import { assessIndustrialTask, assessWasteItem } from './industrial-policy';
import type { IndustrialRobotProfile, IndustrialTaskPlan } from './industrial-types';

const robot: IndustrialRobotProfile = {
  id: 'builder-1',
  role: 'excavator',
  supportedTasks: ['excavate', 'inspect_underground'],
  hasEmergencyStop: true,
  hasManualOverride: true,
  sensorHealth: 'healthy',
  indoorRated: false,
};

const baseTask: IndustrialTaskPlan = {
  id: 'task-1',
  kind: 'excavate',
  siteId: 'site-1',
  robotId: 'builder-1',
  objective: 'Prepare an engineer-approved excavation work area.',
  operatorApproved: true,
  sitePermitVerified: true,
  workZoneIsolated: true,
  emergencyStopTested: true,
  manualOverrideAvailable: true,
  sensorChecksPassed: true,
  engineerApproval: true,
  utilitySurveyVerified: true,
  geotechnicalReviewVerified: true,
  groundwaterPlanVerified: true,
  shoringDesignVerified: true,
};

describe('industrial task policy', () => {
  it('requires all excavation engineering hold points', () => {
    expect(assessIndustrialTask(robot, baseTask).allowed).toBe(true);
    const result = assessIndustrialTask(robot, { ...baseTask, geotechnicalReviewVerified: false });
    expect(result.allowed).toBe(false);
  });

  it('blocks tasks without operator approval or emergency stop', () => {
    expect(assessIndustrialTask(robot, { ...baseTask, operatorApproved: false }).allowed).toBe(false);
    expect(assessIndustrialTask({ ...robot, hasEmergencyStop: false }, baseTask).allowed).toBe(false);
  });

  it('blocks unsupported robot tasks', () => {
    expect(assessIndustrialTask(robot, { ...baseTask, kind: 'assemble_module' }).allowed).toBe(false);
  });
});

describe('waste routing', () => {
  it('routes hazardous waste to specialist handling', () => {
    expect(assessWasteItem({
      itemId: 'w-1', classification: 'hazardous', confidence: 0.99,
      contaminationSuspected: false, sourceKnown: true,
    }).route).toBe('specialist_hazardous_stream');
  });

  it('requires manual review for uncertain classification', () => {
    expect(assessWasteItem({
      itemId: 'w-2', classification: 'plastic', confidence: 0.7,
      contaminationSuspected: false, sourceKnown: true,
    }).route).toBe('manual_review');
  });

  it('marks clean and high-confidence material as a recyclable candidate only', () => {
    expect(assessWasteItem({
      itemId: 'w-3', classification: 'metal', confidence: 0.98,
      contaminationSuspected: false, sourceKnown: true,
    }).route).toBe('recyclable_candidate');
  });
});
