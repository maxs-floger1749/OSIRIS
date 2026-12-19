import { describe, expect, it } from 'vitest';
import { assertRobotMissionAuthorized, validateRobotMissionPlan } from './robot-platform';
import type { DeviceOperationContext } from './device-types';
import type { RobotMissionPlan, RobotPlatformProfile } from './robot-platform';

const profile: RobotPlatformProfile = {
  id: 'lab-uav-1', name: 'Lab UAV', kind: 'uav',
  device: { id: 'lab-uav-1', name: 'Lab UAV', family: 'iot', transports: ['wifi'], capabilities: ['inspect'] },
  transports: ['wifi'], supportedMissions: ['inspection', 'mapping'], actuators: ['motor', 'propeller'],
  sensors: ['gnss', 'imu'], safety: {
    maxSpeedMps: 3, maxAltitudeM: 30, maxRangeM: 100, geofenceRequired: true,
    obstacleDetectionRequired: true, emergencyStopRequired: true, manualOverrideRequired: true,
  },
};
const plan: RobotMissionPlan = {
  id: 'mission-1', platformId: 'lab-uav-1', mission: 'inspection', objective: 'Inspect a roof',
  waypoints: [{ x: 0, y: 0, z: 5 }], constraints: profile.safety, requiresOperatorApproval: true,
};
const context = (scopes: string[], explicitApproval = false): DeviceOperationContext => ({
  userId: 'owner', taskId: 'task-1', signal: new AbortController().signal,
  grantedScopes: scopes, explicitApproval,
});
describe('robot platform safety contracts', () => {
  it('accepts a mission compatible with its platform profile', () => {
    expect(validateRobotMissionPlan(plan, profile)).toEqual([]);
  });
  it('rejects unsupported mission, mismatched target and invalid coordinates', () => {
    const invalid = { ...plan, platformId: 'other', mission: 'delivery' as const, waypoints: [{ x: Number.NaN, y: 0 }] };
    expect(validateRobotMissionPlan(invalid, profile).length).toBeGreaterThan(0);
  });
  it('requires both robot scope and fresh approval before physical movement', () => {
    expect(() => assertRobotMissionAuthorized(context(['robot:mission']), plan)).toThrow('Fresh owner approval');
    expect(() => assertRobotMissionAuthorized(context([], true), plan)).toThrow('robot:mission');
    expect(() => assertRobotMissionAuthorized(context(['robot:mission'], true), plan)).not.toThrow();
  });
});
