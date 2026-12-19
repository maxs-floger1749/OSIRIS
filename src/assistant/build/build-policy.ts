import type { BuildApproval, BuildCapability, BuildExecutionContext, BuildProject, BuildStage, HazardClass } from './build-types';
const HUMAN_GATED: BuildStage[] = ['procurement_approval', 'fabrication', 'soldering', 'assembly', 'inspection', 'testing', 'certification', 'commissioning'];
const HAZARD_APPROVAL: Partial<Record<HazardClass, string[]>> = {
  low_voltage_electronics: ['qualified_operator'],
  hot_work: ['qualified_operator', 'safety_officer'],
  mains_electrical: ['licensed_engineer', 'safety_officer'],
  battery_thermal: ['qualified_operator', 'safety_officer'],
  rotating_machinery: ['qualified_operator', 'safety_officer'],
  flight: ['qualified_operator', 'safety_officer'],
  lifting: ['qualified_operator', 'safety_officer'],
  excavation: ['licensed_engineer', 'safety_officer', 'authority'],
  confined_space: ['licensed_engineer', 'safety_officer', 'authority'],
  structural: ['licensed_engineer', 'safety_officer', 'authority'],
  chemical: ['qualified_operator', 'safety_officer'],
  unknown: ['licensed_engineer', 'safety_officer'],
};
export function validateBuildProject(project: BuildProject): { valid: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!project.id || !project.ownerId || !project.title.trim() || !project.objective.trim()) reasons.push('Project identity and objective are required.');
  if (!project.requirements.length) reasons.push('At least one measurable requirement is required.');
  if (project.requirements.some((r) => !r.description.trim() || !r.measurableAcceptance.trim())) reasons.push('Every requirement needs a measurable acceptance criterion.');
  if (new Set(project.tasks.map((t) => t.id)).size !== project.tasks.length) reasons.push('Task IDs must be unique.');
  const ids = new Set(project.tasks.map((t) => t.id));
  if (project.tasks.some((t) => t.dependsOn.some((id) => !ids.has(id) || id === t.id))) reasons.push('Task dependencies must reference existing, different tasks.');
  if (project.materials.some((m) => !Number.isFinite(m.quantity) || m.quantity <= 0 || !m.unit || !m.specification)) reasons.push('Material quantities and specifications must be valid.');
  return { valid: reasons.length === 0, reasons };
}
export function requiredApprovalsForTask(project: BuildProject, stage: BuildStage): string[] {
  const required = new Set<string>();
  if (HUMAN_GATED.includes(stage)) required.add('owner');
  if (stage === 'soldering' || stage === 'fabrication' || stage === 'assembly' || stage === 'testing') required.add('qualified_operator');
  if (stage === 'certification' || stage === 'commissioning') required.add('licensed_engineer');
  for (const material of project.materials) for (const role of HAZARD_APPROVAL[material.hazard] ?? ['licensed_engineer', 'safety_officer']) required.add(role);
  if (project.domain === 'building' || project.domain === 'infrastructure') {
    required.add('licensed_engineer');
    required.add('safety_officer');
    required.add('authority');
  }
  if (project.domain === 'uav') {
    required.add('qualified_operator');
    required.add('safety_officer');
  }
  return [...required];
}
export function evaluateBuildExecution(context: BuildExecutionContext): { allowed: boolean; reasons: string[]; requiredApprovals: string[] } {
  const { project, task, environment } = context;
  const reasons: string[] = [];
  const requiredApprovals = requiredApprovalsForTask(project, task.stage);
  if (!project.riskAssessmentComplete) reasons.push('Risk assessment is incomplete.');
  if (task.dependsOn.some((id) => !project.tasks.some((candidate) => candidate.id === id && candidate.status === 'completed'))) reasons.push('Prerequisite tasks are not completed.');
  if (task.stage === 'simulation' && !environment.simulationPassed) reasons.push('Required simulation has not passed.');
  if (['fabrication', 'soldering', 'assembly', 'testing', 'commissioning'].includes(task.stage)) {
    if (!environment.emergencyStopAvailable) reasons.push('Emergency stop is unavailable.');
    if (!environment.manualOverrideAvailable) reasons.push('Manual override is unavailable.');
    if (!environment.trainedOperatorPresent) reasons.push('A trained human operator must be present.');
    if (!environment.workAreaControlled) reasons.push('The work area is not controlled.');
    if (!environment.protectiveEquipmentChecked) reasons.push('Protective equipment check is incomplete.');
  }
  for (const role of requiredApprovals) {
    const valid = context.approvals.some((approval) => approval.projectId === project.id && approval.taskId === task.id && approval.approvalType === role && Date.parse(approval.grantedAt) <= Date.parse(context.now) && Date.parse(approval.expiresAt) > Date.parse(context.now));
    if (!valid) reasons.push('Fresh approval required: ' + role + '.');
  }
  if (project.domain === 'building' && ['fabrication', 'assembly', 'commissioning'].includes(task.stage) && project.permits.length === 0) reasons.push('Construction permits and approved engineering documents are required.');
  return { allowed: reasons.length === 0, reasons, requiredApprovals };
}
export function validateCapabilityBinding(capability: BuildCapability, stage: BuildStage, domain: BuildProject['domain']): { valid: boolean; reason?: string } {
  if (!capability.supports.includes(stage)) return { valid: false, reason: 'Capability does not support this stage.' };
  if (!capability.domains.includes(domain)) return { valid: false, reason: 'Capability does not support this project domain.' };
  if (capability.requiresPhysicalDevice && !capability.requiresHumanOperator) return { valid: false, reason: 'Physical execution must have an accountable human operator.' };
  return { valid: true };
}
