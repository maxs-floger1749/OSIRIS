/**
 * One OSIRIS intelligence authority. A request is routed to one provider at a
 * time; cooperative mode permits a sequential fallback, never an ensemble.
 */
export const INTELLIGENCE_MODES = ['local', 'ollama', 'coop', 'api'] as const;
export type IntelligenceMode = (typeof INTELLIGENCE_MODES)[number];

export interface IntelligencePlan {
  mode: IntelligenceMode;
  primary: 'ollama' | 'cloud';
  fallback: 'none' | 'cloud';
  webTools: boolean;
}

export function resolveIntelligenceMode(value: unknown): IntelligenceMode {
  return typeof value === 'string' &&
    (INTELLIGENCE_MODES as readonly string[]).includes(value)
    ? value as IntelligenceMode
    : 'local';
}

/** The local model is the default and sole primary intelligence. */
export function createIntelligencePlan(
  modeValue: unknown,
  explicitWebOptIn = false,
): IntelligencePlan {
  const mode = resolveIntelligenceMode(modeValue);
  if (mode === 'api') {
    return { mode, primary: 'cloud', fallback: 'none', webTools: explicitWebOptIn };
  }
  if (mode === 'coop') {
    return { mode, primary: 'ollama', fallback: 'cloud', webTools: explicitWebOptIn };
  }
  return {
    mode,
    primary: 'ollama',
    fallback: 'none',
    webTools: mode === 'ollama' && explicitWebOptIn,
  };
}

/** A cloud fallback is attempted only after the one primary provider fails. */
export function mayUseCloudFallback(plan: IntelligencePlan, primaryFailed: boolean): boolean {
  return plan.fallback === 'cloud' && primaryFailed;
}
