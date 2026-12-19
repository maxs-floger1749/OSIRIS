import type { DeviceDescriptor, DeviceOperationContext, DeviceTransport } from './device-types';

export type RobotPlatformKind = 'uav' | 'ugv' | 'manipulator' | 'mobile_base' | 'humanoid' | 'modular_robot';
export type MissionClass = 'inspection' | 'mapping' | 'delivery' | 'research' | 'assistance' | 'education' | 'maintenance';
export type ActuatorKind = 'motor' | 'servo' | 'gripper' | 'wheel' | 'propeller' | 'linear_actuator' | 'pump' | 'custom';

export interface SafetyEnvelope {
  maxSpeedMps?: number;
  maxAltitudeM?: number;
  maxRangeM?: number;
  maxForceN?: number;
  maxPayloadKg?: number;
  geofenceRequired: boolean;
  obstacleDetectionRequired: boolean;
  emergencyStopRequired: boolean;
  manualOverrideRequired: boolean;
}

export interface RobotPlatformProfile {
  id: string;
  name: string;
  kind: RobotPlatformKind;
  device: DeviceDescriptor;
  transports: DeviceTransport[];
  supportedMissions: MissionClass[];
  actuators: ActuatorKind[];
  sensors: string[];
  safety: SafetyEnvelope;
  simulationOnly?: boolean;
}

export interface RobotMissionPlan {
  id: string;
  platformId: string;
  mission: MissionClass;
  objective: string;
  waypoints?: Array<{ x: number; y: number; z?: number }>;
  constraints: SafetyEnvelope;
  requiresOperatorApproval: true;
}

export interface RobotTelemetry {
  platformId: string;
  timestamp: string;
  position?: { x: number; y: number; z?: number };
  speedMps?: number;
  batteryPercent?: number;
  emergencyStopActive?: boolean;
  health: 'ok' | 'degraded' | 'fault' | 'unknown';
}

export interface RobotAdapter {
  readonly id: string;
  readonly kind: RobotPlatformKind;
  inspect(signal: AbortSignal): Promise<RobotPlatformProfile>;
  readTelemetry(signal: AbortSignal): Promise<RobotTelemetry>;
  simulate?(plan: RobotMissionPlan, signal: AbortSignal): Promise<{ safe: boolean; findings: string[] }>;
  executeMission?(plan: RobotMissionPlan, context: DeviceOperationContext): Promise<void>;
  stop?(context: DeviceOperationContext): Promise<void>;
}

export function validateRobotMissionPlan(plan: RobotMissionPlan, profile: RobotPlatformProfile): string[] {
  const errors: string[] = [];
  if (plan.platformId !== profile.id) errors.push('Mission target does not match the selected platform');
  if (!profile.supportedMissions.includes(plan.mission)) errors.push('Mission class is not supported by this platform');
  if (plan.constraints.emergencyStopRequired && !profile.safety.emergencyStopRequired) {
    errors.push('Platform does not declare a required emergency-stop capability');
  }
  if (plan.constraints.geofenceRequired && !profile.safety.geofenceRequired) {
    errors.push('Platform does not declare geofence support');
  }
  if (plan.constraints.manualOverrideRequired && !profile.safety.manualOverrideRequired) {
    errors.push('Platform does not declare manual override support');
  }
  if (plan.waypoints?.some((point) => ![point.x, point.y, point.z ?? 0].every(Number.isFinite))) {
    errors.push('Mission contains invalid waypoint coordinates');
  }
  if (!plan.objective.trim()) errors.push('Mission objective is required');
  return errors;
}

/** Physical movement is always an explicitly approved operation. */
export function assertRobotMissionAuthorized(context: DeviceOperationContext, plan: RobotMissionPlan): void {
  if (!context.grantedScopes.includes('robot:mission')) throw new Error('Missing required scope: robot:mission');
  if (context.explicitApproval !== true) throw new Error('Fresh owner approval is required for physical robot movement');
  if (plan.requiresOperatorApproval !== true) throw new Error('Mission must require operator approval');
}
