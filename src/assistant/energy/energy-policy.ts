import type { EnergyAssessment, EnergyProposal, EnergySite } from "./energy-types";

export function assessEnergyProposal(site: EnergySite, proposal: EnergyProposal): EnergyAssessment {
  const reasons: string[] = [];
  const requiredReviews = ["Independent engineering review", "Electrical and fire safety review", "Environmental and permitting review", "Grid interconnection review where applicable", "Commissioning and emergency-response plan"];
  if (!site.id.trim() || !proposal.id.trim()) reasons.push("Site and proposal identifiers are required.");
  if (!Number.isFinite(site.annualDemandKwh) || site.annualDemandKwh < 0) reasons.push("Annual demand must be a non-negative finite value.");
  if (!Number.isFinite(proposal.estimatedCapacityKw) || proposal.estimatedCapacityKw <= 0) reasons.push("Estimated capacity must be positive.");
  if (!Number.isFinite(proposal.estimatedAnnualOutputKwh) || proposal.estimatedAnnualOutputKwh < 0) reasons.push("Estimated annual output must be non-negative.");
  if (proposal.estimatedEfficiency !== undefined && (!Number.isFinite(proposal.estimatedEfficiency) || proposal.estimatedEfficiency <= 0 || proposal.estimatedEfficiency > 1)) reasons.push("Efficiency must be expressed as a fraction greater than zero and at most one.");
  if (!proposal.assumptions.length) reasons.push("Explicit modelling assumptions are required.");
  if (!proposal.requiresLicensedEngineering) reasons.push("Licensed engineering review cannot be waived for physical energy installations.");
  if (proposal.technology === "nuclear_generation") requiredReviews.push("Nuclear regulator authorization and specialist nuclear safety case");
  if (reasons.length) return { feasibleForFurtherStudy: false, reasons, requiredReviews };
  return { feasibleForFurtherStudy: true, reasons: ["Suitable for feasibility analysis only; this is not an engineering approval or construction authorization."], requiredReviews };
}
