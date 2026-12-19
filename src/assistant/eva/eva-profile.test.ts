import { describe, expect, it } from 'vitest';
import { shouldEvaInitiateCheckIn } from './eva-profile';

describe('Eva proactive check-ins', () => {
  const base = {
    tone: 'gentle' as const,
    preferredLanguage: 'en',
    proactiveCheckIns: true,
    quietHours: { start: '22:00', end: '07:00' },
  };

  it('requires permission and respects quiet hours', () => {
    expect(shouldEvaInitiateCheckIn(base, '14:00', true)).toBe(true);
    expect(shouldEvaInitiateCheckIn(base, '23:00', true)).toBe(false);
    expect(shouldEvaInitiateCheckIn(base, '14:00', false)).toBe(false);
  });

  it('supports quiet hours that cross midnight', () => {
    expect(shouldEvaInitiateCheckIn({
      ...base, quietHours: { start: '22:00', end: '07:00' },
    }, '23:00', true)).toBe(false);
  });
});
