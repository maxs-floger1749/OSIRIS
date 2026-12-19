import type { WorkshopAction, WorkshopCommandContext, WorkshopEquipment, WorkshopJobArtifact } from './equipment-types';
const PHYSICAL_ACTIONS: WorkshopAction[] = ['start_job', 'reset_fault', 'calibrate'];
export function validateEquipment(equipment: WorkshopEquipment): { valid: boolean; reasons: string[] } {
 const reasons: string[] = [];
 if (!equipment.id || !equipment.manufacturer || !equipment.model) reasons.push('Equipment identity is incomplete.');
 if (!equipment.transports.length || !equipment.capabilities.length) reasons.push('Equipment transport and capabilities must be declared.');
 if (PHYSICAL_ACTIONS.some((action) => equipment.capabilities.includes(action)) && (!equipment.safetyInterlocksPresent || !equipment.emergencyStopPresent || !equipment.manualOverridePresent)) reasons.push('Equipment capable of physical operation must declare interlocks, emergency stop and manual override.');
 if (equipment.hazards.includes('fumes') && !equipment.capabilities.includes('inspect')) reasons.push('Fume-producing equipment must support inspection before use.');
 return { valid: reasons.length === 0, reasons };
}
export function validateJobArtifact(artifact: WorkshopJobArtifact): { valid: boolean; reason?: string } {
 if (!artifact.id || !artifact.projectId || !artifact.revision || !artifact.format) return { valid: false, reason: 'Job artifact metadata is incomplete.' };
 if (!/^[a-f0-9]{64}$/i.test(artifact.sha256)) return { valid: false, reason: 'Job artifact must have a valid SHA-256 digest.' };
 if (!artifact.verified) return { valid: false, reason: 'Job artifact must be verified before equipment execution.' };
 return { valid: true };
}
export function evaluateWorkshopCommand(context: WorkshopCommandContext): { allowed: boolean; reasons: string[] } {
 const { equipment, job, action, safety, approvals, now } = context;
 const reasons: string[] = [];
 if (!equipment.capabilities.includes(action)) reasons.push('Equipment does not declare this capability.');
 if (job.equipmentId !== equipment.id) reasons.push('Job is not assigned to this equipment.');
 if (action === 'emergency_stop') return { allowed: equipment.capabilities.includes(action), reasons: equipment.capabilities.includes(action) ? [] : ['Emergency stop is not supported.'] };
 if (PHYSICAL_ACTIONS.includes(action)) {
  const artifact = validateJobArtifact(job.artifact);
  if (!artifact.valid) reasons.push(artifact.reason ?? 'Invalid job artifact.');
  if (!safety.interlocksHealthy) reasons.push('Safety interlocks are not healthy.');
  if (!safety.emergencyStopHealthy) reasons.push('Emergency stop is not healthy.');
  if (!safety.manualOverrideHealthy) reasons.push('Manual override is not healthy.');
  if (!safety.operatorPresent) reasons.push('A trained operator must be present.');
  if (!safety.workAreaClear) reasons.push('Work area is not confirmed clear.');
  if (!safety.inspectionCurrent) reasons.push('Equipment inspection is overdue or missing.');
  if (equipment.hazards.includes('fumes') && !safety.ventilationVerified) reasons.push('Ventilation must be verified.');
  if (equipment.hazards.some((h) => ['heat','motion','laser','mains_voltage','fumes','pinch_point','dust','chemical'].includes(h)) && !safety.protectiveEquipmentVerified) reasons.push('Protective equipment must be verified.');
  const validApproval = approvals.some((approval) => approval.jobId === job.id && approval.scope === action && Date.parse(approval.grantedAt) <= Date.parse(now) && Date.parse(approval.expiresAt) > Date.parse(now));
  if (!validApproval) reasons.push('A fresh, job-scoped owner approval is required.');
 }
 return { allowed: reasons.length === 0, reasons };
}
