import type { BuildApproval, BuildCapability, BuildExecutionContext, BuildProject, BuildStage, HazardClass } from './build-types';
const HUMAN_GATED: BuildStage[] = ['procurement_approval', 'fabrication', 'soldering', 'assembly', 'inspection', 'testing', 'certification', 'commissioning'];
const HAZARD_APPROVAL: Partial<Record<HazardClass, string[]>> = {
  low_voltage_electronics: ['qualified_operator'], hot_work: ['qualified_operator', 'safety_officer'],
  mains_electrical: ['licensed_engineer', 'safety_officer'], battery_thermal: ['qualified_operator', 'safety_officer'],
  rotating_machinery: ['qualified_operator', 'safety_officer'], flight: ['qualified_operator', 'safety_officer'],
  lifting: ['qualified_operator', 'safety_officer'], excavation: ['licensed_engineer', 'safety_officer', 'authority'],
  confined_space: ['licensed_engineer', 'safety_officer', 'authority'], structural: ['licensed_engineer', 'safety_officer', 'authority'],
  chemical: ['qualified_operator', 'safety_officer'], unknown: ['licensed_engineer', 'safety_officer'],
};
function hasDependencyCycle(project: BuildProject): boolean {
  const byId = new Map(project.tasks.map((task) => [task.id, task]));
  const visiting = new Set<string>(), visited = new Set<string>();
  const visit = (id: string): boolean => {
    if (visiting.has(id)) return true;
    if (visited.has(id)) return false;
    visiting.add(id);
    for (const dependency of byId.get(id)?.dependsOn ?? []) if (byId.has(dependency) && visit(dependency)) return true;
    visiting.delete(id); visited.add(id); return false;
  };
  return project.tasks.some((task) => visit(task.id));
}
export function validateBuildProject(project: BuildProject): { valid: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!project.id?.trim() || !project.ownerId?.trim() || !project.title?.trim() || !project.objective?.trim()) reasons.push('Project identity and objective are required.');
  if (!project.requirements.length) reasons.push('At least one measurable requirement is required.');
  if (project.requirements.some((r) => !r.id?.trim() || !r.description.trim() || !r.measurableAcceptance.trim())) reasons.push('Every requirement needs an ID and measurable acceptance criterion.');
  if (new Set(project.requirements.map((r) => r.id)).size !== project.requirements.length) reasons.push('Requirement IDs must be unique.');
  if (project.tasks.some((t) => !t.id?.trim() || !t.title.trim())) reasons.push('Every task needs an ID and title.');
  if (new Set(project.tasks.map((t) => t.id)).size !== project.tasks.length) reasons.push('Task IDs must be unique.');
  const ids = new Set(project.tasks.map((t) => t.id));
  if (project.tasks.some((t) => t.dependsOn.some((id) => !ids.has(id) || id === t.id))) reasons.push('Task dependencies must reference existing, different tasks.');
  if (hasDependencyCycle(project)) reasons.push('Task dependency graph must be acyclic.');
  if (project.materials.some((m) => !m.id?.trim() || !m.name.trim() || !Number.isFinite(m.quantity) || m.quantity <= 0 || !m.unit || !m.specification)) reasons.push('Material IDs, names, quantities and specifications must be valid.');
  if (new Set(project.materials.map((m) => m.id)).size !== project.materials.length) reasons.push('Material IDs must be unique.');
  if (!Number.isFinite(Date.parse(project.createdAt))) reasons.push('Project creation timestamp must be valid.');
  return { valid: reasons.length === 0, reasons };
}
export function requiredApprovalsForTask(project: BuildProject, stage: BuildStage): string[] {
  const required = new Set<string>();
  if (HUMAN_GATED.includes(stage)) required.add('owner');
  if (stage === 'soldering' || stage === 'fabrication' || stage === 'assembly' || stage === 'testing') required.add('qualified_operator');
  if (stage === 'certification' || stage === 'commissioning') required.add('licensed_engineer');
  for (const material of project.materials) for (const role of HAZARD_APPROVAL[material.hazard] ?? ['licensed_engineer', 'safety_officer']) required.add(role);
  if (project.domain === 'building' || project.domain === 'infrastructure') { required.add('licensed_engineer'); required.add('safety_officer'); required.add('authority'); }
  if (project.domain === 'uav') { required.add('qualified_operator'); required.add('safety_officer'); }
  return [...required];
}
export function evaluateBuildExecution(context: BuildExecutionContext): { allowed: boolean; reasons: string[]; requiredApprovals: string[] } {
  const { project, task, environment } = context;
  const reasons: string[] = [];
  const requiredApprovals = requiredApprovalsForTask(project, task.stage);
  const registeredTask = project.tasks.find((candidate) => candidate.id === task.id);
  if (!registeredTask) reasons.push('Task is not part of this project.');
  else if (registeredTask.stage !== task.stage) reasons.push('Task stage does not match the registered project task.');
  if (task.status !== 'ready') reasons.push('Only a ready task may enter execution; duplicate or resumed execution is blocked.');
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
  const now = Date.parse(context.now);
  if (!Number.isFinite(now)) reasons.push('Execution time must be valid.');
  for (const role of requiredApprovals) {
    const valid = context.approvals.some((approval: BuildApproval) => approval.projectId === project.id && approval.taskId === task.id && approval.approverId.trim().length > 0 && approval.approvalType === role && Number.isFinite(Date.parse(approval.grantedAt)) && Number.isFinite(Date.parse(approval.expiresAt)) && Date.parse(approval.grantedAt) <= now && Date.parse(approval.expiresAt) > now && approval.scope === task.stage);
    if (!valid) reasons.push('Fresh task-scoped approval required: ' + role + '.');
  }
  if ((project.domain === 'building' || project.domain === 'infrastructure') && ['fabrication', 'assembly', 'commissioning'].includes(task.stage) && project.permits.length === 0) reasons.push('Construction permits and approved engineering documents are required.');
  return { allowed: reasons.length === 0, reasons, requiredApprovals };
}
export function validateCapabilityBinding(capability: BuildCapability, stage: BuildStage, domain: BuildProject['domain']): { valid: boolean; reason?: string } {
  if (!capability.supports.includes(stage)) return { valid: false, reason: 'Capability does not support this stage.' };
  if (!capability.domains.includes(domain)) return { valid: false, reason: 'Capability does not support this project domain.' };
  if (capability.requiresPhysicalDevice && !capability.requiresHumanOperator) return { valid: false, reason: 'Physical execution must have an accountable human operator.' };
  return { valid: true };
}
