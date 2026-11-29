// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage } from '../lib/i18n';
import { useT } from './use-t';

afterEach(async () => {
  await act(() => setLanguage('en'));
});

describe('useT (#1038)', () => {
  it('keeps its identity within a language and changes it with the language', async () => {
    const { result, rerender } = renderHook(() => useT());
    const english = result.current;
    rerender();
    expect(result.current).toBe(english);
    await act(() => setLanguage('de'));
    expect(result.current).not.toBe(english);
    expect(result.current('common.close')).toBe('Schließen');
  });
});
