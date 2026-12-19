import {
  HEALTH_INSIGHT_DISCLAIMER,
  type HealthInsight,
  type HealthObservation,
  type WearableConnectionState,
  type WearableConsent,
  type WearablePermission,
  type WearableRoute,
} from './wearable-types';

export function resolveWearableRoute(state: WearableConnectionState): WearableRoute {
  if (state.localAvailable) {
    return { path: 'local', reason: 'Prefer the local connection to keep control and data on-device.' };
  }
  if (state.remoteAvailable && state.remoteConsentGranted) {
    return { path: 'remote', reason: 'Local path unavailable; remote path is explicitly permitted.' };
  }
  return {
    path: 'unavailable',
    reason: state.remoteAvailable
      ? 'Remote access requires explicit consent.'
      : 'No supported connection is currently available.',
  };
}

export function hasWearableConsent(
  consents: WearableConsent[],
  deviceId: string,
  permission: WearablePermission,
  now = new Date(),
): boolean {
  return consents.some((consent) => {
    if (consent.deviceId !== deviceId || consent.permission !== permission || !consent.granted) {
      return false;
    }
    if (!consent.expiresAt) return true;
    const expiry = Date.parse(consent.expiresAt);
    return Number.isFinite(expiry) && expiry > now.getTime();
  });
}

const METRIC_RANGES: Record<HealthObservation['metric'], [number, number]> = {
  heart_rate: [20, 250],
  hrv: [0, 500],
  sleep_duration: [0, 24],
  steps: [0, 200000],
  spo2: [50, 100],
  skin_temperature: [20, 45],
};

export function validateHealthObservation(
  observation: HealthObservation,
  now = new Date(),
  maxAgeMs = 24 * 60 * 60 * 1000,
): boolean {
  if (!Number.isFinite(observation.value) || !observation.sourceDeviceId.trim()) return false;
  const [min, max] = METRIC_RANGES[observation.metric];
  if (observation.value < min || observation.value > max) return false;
  const observedAt = Date.parse(observation.observedAt);
  if (!Number.isFinite(observedAt)) return false;
  if (observedAt > now.getTime() + 5 * 60 * 1000) return false;
  if (now.getTime() - observedAt > maxAgeMs) return false;
  if (observation.confidence !== undefined &&
      (!Number.isFinite(observation.confidence) || observation.confidence < 0 || observation.confidence > 1)) {
    return false;
  }
  return true;
}

export function createHealthInsight(observations: HealthObservation[]): HealthInsight {
  const valid = observations.filter((item) => validateHealthObservation(item));
  if (valid.length === 0) {
    return {
      level: 'unavailable',
      message: 'There is not enough recent, valid wearable data to make a useful observation.',
      basedOn: [],
      medicalDisclaimer: HEALTH_INSIGHT_DISCLAIMER,
    };
  }
  const metrics = [...new Set(valid.map((item) => item.metric))];
  return {
    level: 'info',
    message: 'Recent measurements are available. Review trends over several days before changing sleep, work, or activity plans.',
    basedOn: metrics,
    medicalDisclaimer: HEALTH_INSIGHT_DISCLAIMER,
  };
}
