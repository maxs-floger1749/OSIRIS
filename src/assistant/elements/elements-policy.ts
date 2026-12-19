import type { ElementCandidate, ElementDecision, ElementReview } from "./elements-types";

const validStages = new Set(["hypothesis", "predicted", "peer_reviewed", "experimentally_observed", "independently_reproduced", "officially_recognized"]);
const validEvidence = new Set(["theoretical_model", "spectroscopy", "mass_measurement", "decay_chain", "independent_replication", "official_registry"]);

export function assessElementCandidate(candidate: ElementCandidate, review?: ElementReview): ElementDecision {
  const reasons: string[] = [];
  if (!candidate.id.trim()) reasons.push("Candidate identifier is required.");
  if (!Number.isFinite(candidate.uncertainty) || candidate.uncertainty < 0 || candidate.uncertainty > 1) reasons.push("Uncertainty must be between 0 and 1.");
  if (!validStages.has(candidate.stage)) reasons.push("Unknown research stage.");
  if (candidate.atomicNumber !== undefined && (!Number.isInteger(candidate.atomicNumber) || candidate.atomicNumber < 1 || candidate.atomicNumber > 200)) reasons.push("Atomic number is outside the supported research range.");
  if (candidate.isotopeMass !== undefined && (!Number.isInteger(candidate.isotopeMass) || candidate.isotopeMass < 1)) reasons.push("Isotope mass must be a positive integer.");
  if (!candidate.evidence.length || candidate.evidence.some(e => !validEvidence.has(e.kind) || !e.source.trim())) reasons.push("Evidence must contain recognized, traceable sources.");
  if (candidate.synthesisClass !== "not_proposed" && candidate.synthesisClass !== "specialist_facility_only" && candidate.synthesisClass !== "prohibited") reasons.push("Unknown synthesis classification.");
  if (candidate.synthesisClass !== "not_proposed") reasons.push("Physical synthesis is outside OSIRIS automation and requires independent specialist facility governance.");
  if (reasons.length) return { status: "research_only", reasons };
  if (candidate.stage === "officially_recognized" && candidate.evidence.some(e => e.kind === "official_registry") && review?.evidenceComplete && review.safetyReviewComplete && review.reviewer.trim() && review.independentSources >= 2) {
    return { status: "eligible_for_expert_review", reasons: ["Evidence package may be reviewed by qualified domain experts; OSIRIS does not certify or synthesize elements."] };
  }
  return { status: "research_only", reasons: ["A hypothesis or observation is not a confirmed element; independent evidence and expert review are required."] };
}
