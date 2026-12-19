export type SecurityDomain =
  | "situational_awareness"
  | "resilient_communications"
  | "cyber_defence"
  | "critical_infrastructure"
  | "protective_materials"
  | "hazard_detection"
  | "medical_evacuation"
  | "disaster_logistics"
  | "training_simulation";

export type SecurityProjectStage = "concept" | "research" | "simulation" | "independent_review" | "approved_pilot" | "field_evaluation" | "retired";

export interface SecurityProject {
  id: string;
  domain: SecurityDomain;
  stage: SecurityProjectStage;
  purpose: string;
  intendedUsers: string[];
  safetyCase: string[];
  privacyImpactReviewed: boolean;
  humanOversightRequired: boolean;
}

export type SecurityDecision =
  | { status: "research_allowed"; reasons: string[] }
  | { status: "expert_review_required"; reasons: string[] }
  | { status: "out_of_scope"; reasons: string[] };

export interface SecurityResearchAdapter {
  evaluate(project: SecurityProject): Promise<SecurityDecision>;
}

export interface ResilientCommunicationProfile {
  id: string;
  transports: Array<"wifi" | "cellular" | "satellite" | "mesh" | "radio" | "wired">;
  encryptionRequired: boolean;
  storeAndForward: boolean;
  emergencyFallbackDocumented: boolean;
}
