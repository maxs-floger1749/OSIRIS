import { describe, expect, it } from 'vitest';
import { canStartEvaAudioSession, hasEvaConsent, validateEvaHealthObservation } from './eva-types';
import type { EvaAudioSession, EvaConsentGrant, EvaHealthObservation } from './eva-types';

const micGrant: EvaConsentGrant = { purpose: 'microphone_session', granted: true, grantedAt: '2026-12-19T10:00:00.000Z', source: 'owner_settings' };
const session: EvaAudioSession = { id: 'audio-1', inputMode: 'active_session', output: 'earbuds', startedAt: '2026-12-19T10:01:00.000Z', microphonePermissionGranted: true, visibleRecordingIndicator: true, rawAudioPersistence: 'disabled' };
const observation: EvaHealthObservation = { id: 'hr-1', metric: 'heart_rate', value: 72, unit: 'bpm', observedAt: '2026-12-19T10:00:00.000Z', sourceId: 'watch-local', quality: 'device_measured' };

describe('EVA privacy and health contracts', () => {
  it('requires purpose-specific consent and respects expiry', () => {
    expect(hasEvaConsent([micGrant], 'microphone_session')).toBe(true);
    expect(hasEvaConsent([micGrant], 'health_read')).toBe(false);
    expect(hasEvaConsent([{ ...micGrant, expiresAt: '2020-01-01T00:00:00.000Z' }], 'microphone_session')).toBe(false);
  });
  it('starts audio only with permission, visible indicator and no raw-audio persistence', () => {
    expect(canStartEvaAudioSession([micGrant], session)).toBe(true);
    expect(canStartEvaAudioSession([], session)).toBe(false);
    expect(canStartEvaAudioSession([micGrant], { ...session, visibleRecordingIndicator: false })).toBe(false);
  });
  it('validates health observations without inferring a diagnosis', () => {
    expect(validateEvaHealthObservation(observation)).toEqual([]);
    expect(validateEvaHealthObservation({ ...observation, value: Number.NaN })).toContain('Health observation value must be finite');
  });
});
