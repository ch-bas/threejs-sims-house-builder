import { afterEach, describe, expect, it, vi } from 'vitest';
import { fastestCpu } from './cpu-time';

afterEach(() => vi.restoreAllMocks());

describe('fastestCpu', () => {
  it('runs three times and keeps the fastest reading', () => {
    const readings = [
      { user: 40_000, system: 10_000 },
      { user: 12_000, system: 3_000 },
      { user: 30_000, system: 8_000 },
    ];
    let measured = 0;
    vi.spyOn(process, 'cpuUsage').mockImplementation((previous) => {
      if (!previous) return { user: 0, system: 0 };
      return readings[measured++]!;
    });
    let calls = 0;
    const { result, cpuMs } = fastestCpu(() => ++calls);
    expect(calls).toBe(3);
    expect(result).toBe(2);
    expect(cpuMs).toBe(15);
  });
});
