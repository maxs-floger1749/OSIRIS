export type WearableKind = 'watch' | 'audio' | 'glasses';
export type WearableTransport = 'bluetooth' | 'wifi' | 'lte' | 'usb';
export type WearableCapability =
  | 'voice_input'
  | 'audio_output'
  | 'health_read'
  | 'notification'
  | 'display'
  | 'camera'
  | 'location';

export type WearableConnectionPath = 'local' | 'remote' | 'unavailable';

export interface WearableDescriptor {
  id: string;
  kind: WearableKind;
  name: string;
  transports: WearableTransport[];
  capabilities: WearableCapability[];
}

export interface WearableConnectionState {
  deviceId: string;
  localAvailable: boolean;
  remoteAvailable: boolean;
  remoteConsentGranted: boolean;
}

export interface WearableRoute {
  path: WearableConnectionPath;
  reason: string;
}

export type HealthMetric =
  | 'heart_rate'
  | 'hrv'
  | 'sleep_duration'
  | 'steps'
  | 'spo2'
  | 'skin_temperature';

export interface HealthObservation {
  metric: HealthMetric;
  value: number;
  unit: string;
  observedAt: string;
  sourceDeviceId: string;
  confidence?: number;
}

export type WearablePermission =
  | 'microphone'
  | 'camera'
  | 'health_read'
  | 'location'
  | 'notifications'
  | 'remote_sync';

export interface WearableConsent {
  deviceId: string;
  permission: WearablePermission;
  granted: boolean;
  grantedAt: string;
  expiresAt?: string;
}

export type WearableCommand =
  | { type: 'speak'; text: string }
  | { type: 'display_card'; title: string; body: string }
  | { type: 'notification'; title: string; body: string };

export interface WearableAdapter {
  readonly kind: WearableKind;
  discover(): Promise<WearableDescriptor[]>;
  send(deviceId: string, command: WearableCommand): Promise<void>;
  readHealth?(deviceId: string): Promise<HealthObservation[]>;
}

export interface HealthInsight {
  level: 'info' | 'caution' | 'unavailable';
  message: string;
  basedOn: HealthMetric[];
  medicalDisclaimer: string;
}

export const HEALTH_INSIGHT_DISCLAIMER =
  'Informational only; not a diagnosis or a substitute for professional medical care.';
