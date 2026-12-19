export type BuildDomain = 'electronics' | 'uav' | 'ugv' | 'robotic_arm' | 'manufacturing' | 'building' | 'infrastructure' | 'research';
export type BuildStage = 'requirements' | 'research' | 'design' | 'simulation' | 'bill_of_materials' | 'sourcing' | 'procurement_approval' | 'fabrication' | 'soldering' | 'assembly' | 'inspection' | 'testing' | 'certification' | 'commissioning' | 'maintenance';
export type WorkStatus = 'blocked' | 'ready' | 'in_progress' | 'awaiting_approval' | 'completed' | 'failed';
export type HazardClass = 'low_voltage_electronics' | 'hot_work' | 'mains_electrical' | 'battery_thermal' | 'rotating_machinery' | 'flight' | 'lifting' | 'excavation' | 'confined_space' | 'structural' | 'chemical' | 'unknown';
export interface BuildRequirement { id: string; description: string; measurableAcceptance: string; source?: string; }
export interface BuildMaterial { id: string; name: string; quantity: number; unit: string; specification: string; approvedAlternatives: string[]; hazard: HazardClass; }
export interface BuildTask { id: string; title: string; stage: BuildStage; status: WorkStatus; dependsOn: string[]; requiredApprovals: string[]; assignedCapability?: string; outputArtifact?: string; }
export interface BuildProject { id: string; ownerId: string; title: string; domain: BuildDomain; objective: string; requirements: BuildRequirement[]; materials: BuildMaterial[]; tasks: BuildTask[]; designRevision: string; riskAssessmentComplete: boolean; permits: string[]; createdAt: string; }
export interface BuildApproval { id: string; projectId: string; taskId: string; approverId: string; approvalType: 'owner' | 'qualified_operator' | 'licensed_engineer' | 'safety_officer' | 'authority'; grantedAt: string; expiresAt: string; scope: string; }
export interface BuildEnvironment { simulationPassed: boolean; emergencyStopAvailable: boolean; manualOverrideAvailable: boolean; trainedOperatorPresent: boolean; workAreaControlled: boolean; protectiveEquipmentChecked: boolean; }
export interface BuildExecutionContext { project: BuildProject; task: BuildTask; approvals: BuildApproval[]; environment: BuildEnvironment; now: string; }
export interface BuildCapability { id: string; supports: BuildStage[]; domains: BuildDomain[]; requiresHumanOperator: boolean; requiresPhysicalDevice: boolean; }
