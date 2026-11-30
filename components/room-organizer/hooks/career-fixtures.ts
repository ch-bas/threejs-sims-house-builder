import { finishMoveIn, playMoveIn, skipMoveIn } from './move-in-reveal-store';
import { startQuickJob } from './use-quick-job';

/**
 * Test-only hooks into the career (#1029, #1030), for runtime checks
 * before the move-in day and the commissions are built: a fixture
 * commission and result go in from the test, nothing is bundled. Only a
 * build made with `NEXT_PUBLIC_CAREER_FIXTURES=1` has them; in any other
 * build the check below is a constant and the rest is dropped.
 */
export function installCareerFixtures(): void {
  if (process.env.NEXT_PUBLIC_CAREER_FIXTURES !== '1' || typeof window === 'undefined') return;
  (window as unknown as { __pcCareerFixtures?: unknown }).__pcCareerFixtures = { startQuickJob, playMoveIn, skipMoveIn, finishMoveIn };
}
