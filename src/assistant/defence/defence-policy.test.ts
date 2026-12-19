import { describe, expect, it } from "vitest";
import { assessSecurityProject } from "./defence-policy";
import type { SecurityProject } from "./defence-types";

const base: SecurityProject = {
  id: "resilience-1",
  domain: "resilient_communications",
  stage: "research",
  purpose: "Maintain emergency communications during outages",
  intendedUsers: ["civil emergency responders"],
  safetyCase: ["No autonomous force", "Human operator retains control"],
  privacyImpactReviewed: true,
  humanOversightRequired: true,
};

describe("protective security policy", () => {
  it("allows bounded protective research", () => {
    expect(assessSecurityProject(base).status).toBe("research_allowed");
  });
  it("requires privacy review", () => {
    expect(assessSecurityProject({ ...base, privacyImpactReviewed: false }).status).toBe("expert_review_required");
  });
  it("does not allow removal of human oversight", () => {
    expect(assessSecurityProject({ ...base, humanOversightRequired: false }).status).toBe("expert_review_required");
  });
  it("holds field deployment for independent review", () => {
    expect(assessSecurityProject({ ...base, stage: "field_evaluation" }).status).toBe("expert_review_required");
  });
});
