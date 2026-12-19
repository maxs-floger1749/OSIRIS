import { describe, expect, it } from "vitest";
import { assessElementCandidate } from "./elements-policy";
import type { ElementCandidate } from "./elements-types";

const base: ElementCandidate = {
  id: "candidate-119",
  atomicNumber: 119,
  isotopeMass: 300,
  stage: "predicted",
  evidence: [{ kind: "theoretical_model", source: "model-report-1" }],
  uncertainty: 0.8,
  synthesisClass: "not_proposed",
};

describe("element research policy", () => {
  it("keeps theoretical predictions in research-only status", () => {
    expect(assessElementCandidate(base).status).toBe("research_only");
  });
  it("does not authorize physical synthesis", () => {
    expect(assessElementCandidate({ ...base, synthesisClass: "specialist_facility_only" }).status).toBe("research_only");
  });
  it("rejects malformed uncertainty and evidence", () => {
    expect(assessElementCandidate({ ...base, uncertainty: 4, evidence: [] }).status).toBe("research_only");
  });
  it("requires official evidence and independent expert review", () => {
    const candidate = { ...base, stage: "officially_recognized" as const, evidence: [{ kind: "official_registry" as const, source: "registry" }] };
    expect(assessElementCandidate(candidate, { candidateId: candidate.id, reviewer: "expert", independentSources: 2, evidenceComplete: true, safetyReviewComplete: true, reviewedAt: "2026-01-01T00:00:00Z" }).status).toBe("eligible_for_expert_review");
  });
});
