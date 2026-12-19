export type EnergyTechnology = "solar_pv" | "solar_thermal" | "wind" | "hydro" | "geothermal" | "battery_storage" | "fuel_cell" | "waste_heat_recovery" | "grid_hybrid" | "nuclear_generation";
export type EnergyProjectStage = "concept" | "feasibility" | "simulation" | "engineering_review" | "permitted" | "construction" | "commissioning" | "operational" | "decommissioned";
export interface EnergySite {
  id: string;
  locationDescription: string;
  annualDemandKwh: number;
  availableAreaM2?: number;
  gridConnected: boolean;
  environmentalConstraints: string[];
}
export interface EnergyProposal {
  id: string;
  technology: EnergyTechnology;
  stage: EnergyProjectStage;
  estimatedCapacityKw: number;
  estimatedAnnualOutputKwh: number;
  estimatedEfficiency?: number;
  assumptions: string[];
  hazards: string[];
  requiresLicensedEngineering: boolean;
}
export interface EnergyAssessment {
  feasibleForFurtherStudy: boolean;
  reasons: string[];
  requiredReviews: string[];
}
export interface EnergySystemAdapter {
  model(site: EnergySite, proposal: EnergyProposal): Promise<EnergyAssessment>;
}
