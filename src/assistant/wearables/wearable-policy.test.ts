import { describe, expect, it } from 'vitest';
import { createHealthInsight, hasWearableConsent, resolveWearableRoute, validateHealthObservation } from './wearable-policy';
import type { HealthObservation } from './wearable-types';

describe('wearable policy', () => {
  it('prefers local connectivity in hybrid mode', () => {
    expect(resolveWearableRoute({
      deviceId: 'watch-1', localAvailable: true, remoteAvailable: true, remoteConsentGranted: true,
    }).path).toBe('local');
  });

  it('requires explicit consent before remote connectivity', () => {
    expect(resolveWearableRoute({
      deviceId: 'watch-1', localAvailable: false, remoteAvailable: true, remoteConsentGranted: false,
    }).path).toBe('unavailable');
  });

  it('uses remote connectivity only after consent', () => {
    expect(resolveWearableRoute({
      deviceId: 'watch-1', localAvailable: false, remoteAvailable: true, remoteConsentGranted: true,
    }).path).toBe('remote');
  });

  it('checks permission expiry', () => {
    const now = new Date('2026-12-19T12:00:00Z');
    expect(hasWearableConsent([{
      deviceId: 'watch-1', permission: 'microphone', granted: true,
      grantedAt: '2026-12-19T11:00:00Z', expiresAt: '2026-12-19T13:00:00Z',
    }], 'watch-1', 'microphone', now)).toBe(true);
    expect(hasWearableConsent([{
      deviceId: 'watch-1', permission: 'microphone', granted: true,
      grantedAt: '2026-12-19T10:00:00Z', expiresAt: '2026-12-19T11:00:00Z',
    }], 'watch-1', 'microphone', now)).toBe(false);
  });

  it('rejects invalid and stale health measurements', () => {
    const now = new Date('2026-12-19T12:00:00Z');
    const base: HealthObservation = {
      metric: 'heart_rate', value: 72, unit: 'bpm',
      observedAt: '2026-12-19T11:55:00Z', sourceDeviceId: 'watch-1',
    };
    expect(validateHealthObservation(base, now)).toBe(true);
    expect(validateHealthObservation({ ...base, value: 400 }, now)).toBe(false);
    expect(validateHealthObservation({ ...base, observedAt: '2026-12-17T00:00:00Z' }, now)).toBe(false);
  });

  it('does not invent guidance when there is no valid recent data', () => {
    expect(createHealthInsight([]).level).toBe('unavailable');
  });
});
