export type SecurityCapability =
  | "cryptography_review"
  | "key_management"
  | "post_quantum_readiness"
  | "secure_communications"
  | "identity_access"
  | "vulnerability_management"
  | "authorized_security_testing"
  | "incident_response"
  | "digital_forensics"
  | "spyware_detection"
  | "privacy_protection"
  | "threat_intelligence";

export type SecurityAssessmentStage = "draft" | "scoped" | "lab_test" | "independent_review" | "approved" | "closed";

export interface SecurityEngagement {
  id: string;
  capability: SecurityCapability;
  stage: SecurityAssessmentStage;
  purpose: string;
  assetOwner: string;
  authorizedAssets: string[];
  authorizationReference?: string;
  testWindow?: { startsAt: string; endsAt: string };
  dataHandlingPlan: string;
  humanApprover: string;
}

export type SecurityGateResult =
  | { allowed: true; mode: "defensive_analysis" | "authorized_lab_testing"; reasons: string[] }
  | { allowed: false; mode: "blocked"; reasons: string[] };

export interface CryptographyReview {
  algorithmName: string;
  useCase: string;
  keyLifecycleDocumented: boolean;
  threatModelDocumented: boolean;
  independentReviewComplete: boolean;
  postQuantumMigrationConsidered: boolean;
}

export interface SecurityToolAdapter {
  assess(engagement: SecurityEngagement): Promise<SecurityGateResult>;
}
