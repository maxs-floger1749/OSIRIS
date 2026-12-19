import type {
  IndustrialDecision,
  IndustrialRobotProfile,
  IndustrialTaskPlan,
  WasteItemAssessment,
} from './industrial-types';

const EXCAVATION_CONTROLS = [
  'verified utility survey',
  'approved geotechnical review',
  'groundwater and drainage plan',
  'engineer-approved shoring and temporary works design',
  'continuous underground atmosphere and stability monitoring',
  'site-specific emergency and evacuation plan',
];

export function assessIndustrialTask(
  robot: IndustrialRobotProfile,
  task: IndustrialTaskPlan,
): IndustrialDecision {
  const reasons: string[] = [];

  if (robot.id !== task.robotId) reasons.push('Robot identity does not match the task plan.');
  if (!robot.supportedTasks.includes(task.kind)) reasons.push('Robot profile does not support this task.');
  if (!robot.hasEmergencyStop || !task.emergencyStopTested) reasons.push('Emergency stop is missing or not tested.');
  if (!robot.hasManualOverride || !task.manualOverrideAvailable) reasons.push('Manual override is unavailable.');
  if (robot.sensorHealth !== 'healthy' || !task.sensorChecksPassed) reasons.push('Required sensors are not confirmed healthy.');
  if (!task.operatorApproved) reasons.push('Fresh operator approval is required.');
  if (!task.sitePermitVerified) reasons.push('Verified site permit is required.');
  if (!task.workZoneIsolated) reasons.push('The work zone must be isolated and controlled.');

  if (task.kind === 'excavate' || task.kind === 'install_shoring' || task.kind === 'inspect_underground') {
    if (!task.engineerApproval) reasons.push('Qualified engineer approval is required for underground work.');
    if (!task.utilitySurveyVerified) reasons.push('Underground utility survey must be verified.');
    if (!task.geotechnicalReviewVerified) reasons.push('Geotechnical review must be verified.');
    if (!task.groundwaterPlanVerified) reasons.push('Groundwater and drainage plan must be verified.');
    if (!task.shoringDesignVerified) reasons.push('Temporary works and shoring design must be verified.');
  }

  if (reasons.length > 0) return { allowed: false, reasons };
  return {
    allowed: true,
    requiredControls: task.kind === 'excavate' || task.kind === 'install_shoring' || task.kind === 'inspect_underground'
      ? EXCAVATION_CONTROLS
      : ['maintain emergency stop access', 'maintain manual override', 'log task and sensor status'],
  };
}

export function assessWasteItem(item: WasteItemAssessment): {
  route: 'recyclable_candidate' | 'manual_review' | 'specialist_hazardous_stream';
  reasons: string[];
} {
  const reasons: string[] = [];
  if (!Number.isFinite(item.confidence) || item.confidence < 0 || item.confidence > 1) {
    return { route: 'manual_review', reasons: ['Classification confidence is invalid.'] };
  }
  if (item.classification === 'hazardous') {
    return { route: 'specialist_hazardous_stream', reasons: ['Hazardous material must be isolated for a qualified specialist process.'] };
  }
  if (item.classification === 'unknown' || item.confidence < 0.9 || item.contaminationSuspected || !item.sourceKnown) {
    reasons.push('Material identity, contamination, or source requires human review.');
    return { route: 'manual_review', reasons };
  }
  return { route: 'recyclable_candidate', reasons: ['Candidate classification only; verify material compatibility before processing.'] };
}
