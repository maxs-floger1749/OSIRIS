import { describe, expect, it } from "vitest";
import { assessEnergyProposal } from "./energy-policy";
import type { EnergyProposal, EnergySite } from "./energy-types";

const site: EnergySite = { id: "site-1", locationDescription: "test site", annualDemandKwh: 12000, gridConnected: true, environmentalConstraints: [] };
const proposal: EnergyProposal = { id: "pv-1", technology: "solar_pv", stage: "feasibility", estimatedCapacityKw: 8, estimatedAnnualOutputKwh: 9000, estimatedEfficiency: 0.2, assumptions: ["indicative yield"], hazards: [], requiresLicensedEngineering: true };

describe("energy project policy", () => {
  it("allows valid proposals to proceed to feasibility study only", () => {
    expect(assessEnergyProposal(site, proposal).feasibleForFurtherStudy).toBe(true);
  });
  it("requires licensed engineering for physical installations", () => {
    expect(assessEnergyProposal(site, { ...proposal, requiresLicensedEngineering: false }).feasibleForFurtherStudy).toBe(false);
  });
  it("adds nuclear regulator review for nuclear generation", () => {
    expect(assessEnergyProposal(site, { ...proposal, technology: "nuclear_generation" }).requiredReviews).toContain("Nuclear regulator authorization and specialist nuclear safety case");
  });
  it("rejects invalid capacity and efficiency", () => {
    expect(assessEnergyProposal(site, { ...proposal, estimatedCapacityKw: -1, estimatedEfficiency: 2 }).feasibleForFurtherStudy).toBe(false);
  });
});
