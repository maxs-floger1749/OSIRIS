export type IndustrialRobotRole =
  | 'builder'
  | 'material_handler'
  | 'site_inspector'
  | 'excavator'
  | 'waste_collector'
  | 'sorting_robot'
  | 'recycling_operator';

export type IndustrialTaskKind =
  | 'survey_site'
  | 'inspect_structure'
  | 'move_material'
  | 'assemble_module'
  | 'sort_waste'
  | 'process_recyclable'
  | 'excavate'
  | 'install_shoring'
  | 'inspect_underground';

export type WasteClass =
  | 'paper'
  | 'cardboard'
  | 'plastic'
  | 'glass'
  | 'metal'
  | 'wood'
  | 'organic'
  | 'construction_mineral'
  | 'electronic'
  | 'unknown'
  | 'hazardous';

export interface IndustrialRobotProfile {
  id: string;
  role: IndustrialRobotRole;
  supportedTasks: IndustrialTaskKind[];
  maxPayloadKg?: number;
  indoorRated: boolean;
  hasEmergencyStop: boolean;
  hasManualOverride: boolean;
  sensorHealth: 'healthy' | 'degraded' | 'unknown';
}

export interface IndustrialTaskPlan {
  id: string;
  kind: IndustrialTaskKind;
  siteId: string;
  robotId: string;
  objective: string;
  operatorApproved: boolean;
  sitePermitVerified: boolean;
  workZoneIsolated: boolean;
  emergencyStopTested: boolean;
  manualOverrideAvailable: boolean;
  sensorChecksPassed: boolean;
  engineerApproval?: boolean;
  utilitySurveyVerified?: boolean;
  geotechnicalReviewVerified?: boolean;
  groundwaterPlanVerified?: boolean;
  shoringDesignVerified?: boolean;
}

export interface WasteItemAssessment {
  itemId: string;
  classification: WasteClass;
  confidence: number;
  contaminationSuspected: boolean;
  sourceKnown: boolean;
}

export type IndustrialDecision =
  | { allowed: true; requiredControls: string[] }
  | { allowed: false; reasons: string[] };
