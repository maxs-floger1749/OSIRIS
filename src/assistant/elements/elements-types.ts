export type ElementResearchStage = "hypothesis" | "predicted" | "peer_reviewed" | "experimentally_observed" | "independently_reproduced" | "officially_recognized";
export type ElementEvidenceKind = "theoretical_model" | "spectroscopy" | "mass_measurement" | "decay_chain" | "independent_replication" | "official_registry";
export type ElementSynthesisClass = "not_proposed" | "specialist_facility_only" | "prohibited";
export interface ElementCandidate {
  id: string;
  proposedName?: string;
  atomicNumber?: number;
  isotopeMass?: number;
  stage: ElementResearchStage;
  evidence: Array<{ kind: ElementEvidenceKind; source: string; reviewedBy?: string }>;
  uncertainty: number;
  synthesisClass: ElementSynthesisClass;
}
export interface ElementReview {
  candidateId: string;
  reviewer: string;
  independentSources: number;
  evidenceComplete: boolean;
  safetyReviewComplete: boolean;
  reviewedAt: string;
}
export type ElementDecision =
  | { status: "research_only"; reasons: string[] }
  | { status: "eligible_for_expert_review"; reasons: string[] }
  | { status: "reject"; reasons: string[] };
export interface ElementResearchAdapter {
  predict(input: { atomicNumber?: number; isotopeMass?: number }): Promise<ElementCandidate[]>;
  validate(candidate: ElementCandidate): Promise<ElementDecision>;
}
