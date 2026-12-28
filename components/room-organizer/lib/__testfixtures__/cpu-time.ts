/**
 * Run `run` and measure the CPU time this process spent on it, in
 * milliseconds (user + system, from `process.cpuUsage()`). Unlike a wall
 * clock it barely grows while the machine is busy, so a bound on it checks
 * the work done, not the load (#733). Vitest's default forks pool gives each
 * test file its own process; under the threads pool, other files' work in
 * the same process would count too.
 */
export function measureCpu<T>(run: () => T): { result: T; cpuMs: number } {
  const before = process.cpuUsage();
  const result = run();
  const spent = process.cpuUsage(before);
  return { result, cpuMs: (spent.user + spent.system) / 1000 };
}

/**
 * `measureCpu` for async work. The whole process is measured, so work done
 * meanwhile on libuv's pool (zlib streams) counts too, as it should.
 */
export async function measureCpuAsync<T>(run: () => Promise<T>): Promise<{ result: T; cpuMs: number }> {
  const before = process.cpuUsage();
  const result = await run();
  const spent = process.cpuUsage(before);
  return { result, cpuMs: (spent.user + spent.system) / 1000 };
}

/**
 * `measureCpu`, repeated and keeping the fastest run: the lowest reading is
 * the one least disturbed by GC, compilation or other work in the process.
 * Use it for loose bounds that guard against an algorithm turning quadratic,
 * not for precise budgets. `run` must do the whole work every time: when the
 * code under test caches per input object (`checkAccess` keeps a report per
 * layout), build the input inside `run`, or the later runs read the cache
 * and the fastest reading measures nothing.
 */
export function fastestCpu<T>(run: () => T, times = 3): { result: T; cpuMs: number } {
  let best = measureCpu(run);
  for (let i = 1; i < Math.max(1, times); i++) {
    const next = measureCpu(run);
    if (next.cpuMs < best.cpuMs) best = next;
  }
  return best;
}
