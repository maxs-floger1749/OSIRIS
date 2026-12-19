import type { SecurityEngagement, SecurityGateResult } from "./security-types";

const capabilities = new Set([
  "cryptography_review", "key_management", "post_quantum_readiness",
  "secure_communications", "identity_access", "vulnerability_management",
  "authorized_security_testing", "incident_response", "digital_forensics",
  "spyware_detection", "privacy_protection", "threat_intelligence",
]);

export function assessSecurityEngagement(
  engagement: SecurityEngagement,
  now = Date.now(),
): SecurityGateResult {
  const reasons: string[] = [];
  if (!engagement.id.trim() || !engagement.purpose.trim()) reasons.push("A project identifier and protective purpose are required.");
  if (!capabilities.has(engagement.capability)) reasons.push("Unsupported security capability.");
  if (!engagement.assetOwner.trim()) reasons.push("The asset owner must be identified.");
  if (!engagement.humanApprover.trim()) reasons.push("A named human approver is required.");
  if (!engagement.dataHandlingPlan.trim()) reasons.push("A data handling and privacy plan is required.");

  if (engagement.capability === "authorized_security_testing") {
    if (!engagement.authorizationReference?.trim()) reasons.push("Written authorization is required for security testing.");
    if (!engagement.authorizedAssets.length || engagement.authorizedAssets.some(a => !a.trim())) reasons.push("Testing must be limited to explicitly listed assets.");
    if (!engagement.testWindow) reasons.push("A defined test window is required.");
    else {
      const start = Date.parse(engagement.testWindow.startsAt);
      const end = Date.parse(engagement.testWindow.endsAt);
      if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end || now < start || now > end) reasons.push("The authorized test window is invalid or inactive.");
    }
  }

  if (reasons.length) return { allowed: false, mode: "blocked", reasons };
  if (engagement.capability === "authorized_security_testing") {
    return { allowed: true, mode: "authorized_lab_testing", reasons: ["Testing is restricted to the documented assets and active authorization window."] };
  }
  return { allowed: true, mode: "defensive_analysis", reasons: ["Defensive analysis only; no permission to access third-party systems is implied."] };
}
