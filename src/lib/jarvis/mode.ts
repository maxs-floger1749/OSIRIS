export const JARVIS_MODES = ['local', 'ollama', 'coop', 'api'] as const;

export type JarvisMode = (typeof JARVIS_MODES)[number];

/** Local-only is the safe default; unknown values must never enable cloud access. */
export function resolveJarvisMode(value: unknown): JarvisMode {
  return typeof value === 'string' && (JARVIS_MODES as readonly string[]).includes(value)
    ? (value as JarvisMode)
    : 'local';
}

/** Cloud fallback is available only in explicitly selected cloud-capable modes. */
export function allowsCloudFallback(mode: JarvisMode): boolean {
  return mode === 'api' || mode === 'coop';
}
