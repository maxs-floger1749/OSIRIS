export type EvaLanguage = 'ru' | 'en' | 'auto';
export type EvaAudioInputMode = 'push_to_talk' | 'wake_word_local' | 'active_session';
export type EvaAudioOutput = 'earbuds' | 'phone' | 'watch' | 'speaker';
export type EvaHealthMetricKind = 'heart_rate' | 'resting_heart_rate' | 'heart_rate_variability' | 'blood_oxygen' | 'respiratory_rate' | 'skin_temperature' | 'sleep_duration' | 'sleep_stage' | 'steps' | 'activity' | 'workout' | 'blood_pressure' | 'glucose';
export type EvaDataPurpose = 'companion_personalization' | 'health_read' | 'health_reminders' | 'microphone_session' | 'notifications' | 'cloud_processing' | 'emergency_contact';

export interface EvaCompanionProfile {
  displayName: string;
  language: EvaLanguage;
  voiceId?: string;
  warmth: 'gentle' | 'balanced' | 'playful';
  initiative: 'low' | 'balanced' | 'proactive';
  memoryEnabled: boolean;
  discloseAiIdentity: true;
}
export interface EvaConsentGrant {
  purpose: EvaDataPurpose;
  granted: boolean;
  grantedAt?: string;
  expiresAt?: string;
  source: 'owner_settings' | 'device_permission' | 'session_confirmation';
}
export interface EvaWearableSource {
  id: string;
  platform: 'android_health_connect' | 'apple_health' | 'wear_os' | 'watchos' | 'vendor_api' | 'manual';
  deviceName?: string;
  capabilities: EvaHealthMetricKind[];
  connected: boolean;
  lastSyncAt?: string;
}
export interface EvaHealthObservation {
  id: string;
  metric: EvaHealthMetricKind;
  value: number;
  unit: string;
  observedAt: string;
  sourceId: string;
  quality: 'device_measured' | 'user_reported' | 'estimated' | 'unknown';
  context?: Record<string, string | number | boolean>;
}
export interface EvaAudioSession {
  id: string;
  inputMode: EvaAudioInputMode;
  output: EvaAudioOutput;
  startedAt: string;
  endsAt?: string;
  microphonePermissionGranted: boolean;
  visibleRecordingIndicator: boolean;
  rawAudioPersistence: 'disabled';
}
export interface EvaHealthSummary {
  generatedAt: string;
  periodStart: string;
  periodEnd: string;
  observations: EvaHealthObservation[];
  limitations: string[];
  requiresClinicalReview: boolean;
}
export interface EvaPrivacyPolicy {
  rawAudioPersistence: 'disabled';
  healthCloudProcessingDefault: false;
  requirePurposeSpecificConsent: true;
  allowOwnerExport: true;
  allowOwnerDeletion: true;
}
export const EVA_DEFAULT_PRIVACY_POLICY: EvaPrivacyPolicy = {
  rawAudioPersistence: 'disabled',
  healthCloudProcessingDefault: false,
  requirePurposeSpecificConsent: true,
  allowOwnerExport: true,
  allowOwnerDeletion: true,
};
export function hasEvaConsent(grants: readonly EvaConsentGrant[], purpose: EvaDataPurpose, now = Date.now()): boolean {
  return grants.some((grant) => grant.purpose === purpose && grant.granted
    && (!grant.expiresAt || Date.parse(grant.expiresAt) > now));
}
export function canStartEvaAudioSession(grants: readonly EvaConsentGrant[], session: EvaAudioSession): boolean {
  return session.microphonePermissionGranted && session.visibleRecordingIndicator
    && session.rawAudioPersistence === 'disabled' && hasEvaConsent(grants, 'microphone_session');
}
export function validateEvaHealthObservation(observation: EvaHealthObservation): string[] {
  const errors: string[] = [];
  if (!observation.id.trim()) errors.push('Observation id is required');
  if (!Number.isFinite(observation.value)) errors.push('Health observation value must be finite');
  if (!observation.unit.trim()) errors.push('Health observation unit is required');
  if (!Number.isFinite(Date.parse(observation.observedAt))) errors.push('Health observation timestamp is invalid');
  if (!observation.sourceId.trim()) errors.push('Health observation source is required');
  return errors;
}
