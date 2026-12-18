import { describe, expect, it } from 'vitest';
import { dictationLocale } from './voice';

describe('dictationLocale', () => {
  it('uses the browser language in automatic mode', () => {
    expect(dictationLocale('auto', 'en-US')).toBe('en-GB');
    expect(dictationLocale('auto', 'ru-RU')).toBe('ru-RU');
    expect(dictationLocale('auto', 'de-DE')).toBe('ru-RU');
    expect(dictationLocale('auto', 'EN-au')).toBe('en-GB');
    expect(dictationLocale('auto')).toBe('ru-RU');
  });

  it('allows the reader to choose Russian or British English explicitly', () => {
    expect(dictationLocale('ru', 'en-US')).toBe('ru-RU');
    expect(dictationLocale('en', 'ru-RU')).toBe('en-GB');
  });
});
