import type { SecurityDecision, SecurityProject } from "./defence-types";

const allowedDomains = new Set([
  "situational_awareness", "resilient_communications", "cyber_defence",
  "critical_infrastructure", "protective_materials", "hazard_detection",
  "medical_evacuation", "disaster_logistics", "training_simulation",
]);

export function assessSecurityProject(project: SecurityProject): SecurityDecision {
  const reasons: string[] = [];
  if (!project.id.trim() || !project.purpose.trim()) reasons.push("A project identifier and non-empty protective purpose are required.");
  if (!allowedDomains.has(project.domain)) reasons.push("The requested domain is outside the approved protective-security scope.");
  if (!project.safetyCase.length || project.safetyCase.some(item => !item.trim())) reasons.push("A documented safety case is required.");
  if (!project.humanOversightRequired) reasons.push("Human oversight cannot be disabled.");
  if (!project.privacyImpactReviewed) reasons.push("A privacy impact review is required before field evaluation.");
  if (reasons.length) return { status: "expert_review_required", reasons };
  if (project.stage === "approved_pilot" || project.stage === "field_evaluation") {
    return { status: "expert_review_required", reasons: ["Field use requires independent legal, safety, privacy and operational approval."] };
  }
  return { status: "research_allowed", reasons: ["Research and simulation only; this policy does not authorize operational deployment."] };
}
