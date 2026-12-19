export type EvaTone = 'gentle' | 'balanced' | 'energetic';

export interface EvaPreferences {
  tone: EvaTone;
  preferredLanguage: string;
  proactiveCheckIns: boolean;
  quietHours?: { start: string; end: string };
}

export interface EvaContext {
  localTime: string;
  userRequestedSupport: boolean;
  recentHealthInsight?: string;
}

export interface EvaResponsePolicy {
  persona: 'warm_companion';
  acknowledgeFeelings: true;
  beTransparentAboutBeingAI: true;
  encourageHumanSupport: true;
  avoidEmotionalDependency: true;
  avoidMedicalDiagnosis: true;
}

export const EVA_DEFAULT_POLICY: EvaResponsePolicy = {
  persona: 'warm_companion',
  acknowledgeFeelings: true,
  beTransparentAboutBeingAI: true,
  encourageHumanSupport: true,
  avoidEmotionalDependency: true,
  avoidMedicalDiagnosis: true,
};

export function shouldEvaInitiateCheckIn(
  preferences: EvaPreferences,
  localTime: string,
  hasFreshPermission: boolean,
): boolean {
  if (!preferences.proactiveCheckIns || !hasFreshPermission) return false;
  if (!preferences.quietHours) return true;
  const { start, end } = preferences.quietHours;
  if (!/^([01]\\d|2[0-3]):[0-5]\\d$/.test(start) || !/^([01]\\d|2[0-3]):[0-5]\\d$/.test(end)) {
    return false;
  }
  if (start <= end) return localTime < start || localTime >= end;
  return localTime < start && localTime >= end;
}
