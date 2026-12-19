import { describe, expect, it } from "vitest";
import { assessSecurityEngagement } from "./security-policy";
import type { SecurityEngagement } from "./security-types";

const base: SecurityEngagement = {
  id: "crypto-review-1",
  capability: "cryptography_review",
  stage: "draft",
  purpose: "Review encryption and key lifecycle for an owned service",
  assetOwner: "OSIRIS operator",
  authorizedAssets: ["owned-test-service"],
  dataHandlingPlan: "Use synthetic data; redact secrets from reports",
  humanApprover: "security lead",
};

describe("OSIRIS security engagement policy", () => {
  it("allows bounded defensive analysis", () => {
    expect(assessSecurityEngagement(base).allowed).toBe(true);
  });
  it("blocks security testing without written authorization", () => {
    expect(assessSecurityEngagement({ ...base, capability: "authorized_security_testing" }).allowed).toBe(false);
  });
  it("requires a defined active scope and window for authorized tests", () => {
    const engagement = {
      ...base,
      capability: "authorized_security_testing" as const,
      authorizationReference: "approval-123",
      testWindow: { startsAt: "2026-01-01T00:00:00Z", endsAt: "2027-01-01T00:00:00Z" },
    };
    expect(assessSecurityEngagement(engagement, Date.parse("2026-12-01T00:00:00Z")).allowed).toBe(true);
    expect(assessSecurityEngagement(engagement, Date.parse("2028-01-01T00:00:00Z")).allowed).toBe(false);
  });
  it("blocks engagements without privacy/data handling safeguards", () => {
    expect(assessSecurityEngagement({ ...base, dataHandlingPlan: "" }).allowed).toBe(false);
  });
});
