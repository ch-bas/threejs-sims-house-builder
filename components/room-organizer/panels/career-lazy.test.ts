import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/*
 * The career loads on demand (#1036): the editor's first load must reach
 * none of its heavy modules through a static import. Only `import()` (and
 * type-only imports, which leave no code) may lead there; this walks the
 * static import graph from the editor's entry and fails on any of them.
 */

const ROOT = resolve(__dirname, '..');

const LAZY = [
  'panels/career-layer.tsx',
  'panels/career-panel.tsx',
  'panels/career-hud.tsx',
  'panels/commission-offers.tsx',
  'panels/commission-card.tsx',
  'panels/daily-card.tsx',
  'panels/move-in-reveal.tsx',
  'panels/move-in-card.tsx',
  'panels/quick-job-hints.tsx',
  'hooks/use-move-in-reveal.ts',
  'hooks/use-hand-over.ts',
  'hooks/use-start-commission.ts',
  'lib/career/move-in.ts',
  'lib/career/critic.ts',
  'lib/career/house-world.ts',
  'lib/career/move-in-reveal.ts',
  'lib/career/move-in-text.ts',
  'lib/career/wishes.ts',
  'lib/career/quick-job.ts',
  'lib/career/daily.ts',
];

// `import x from '…'`, `import { … } from '…'`, `export … from '…'`, `import '…'`; not `import type`.
const STATIC_IMPORT = /^\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/gm;

function resolveImport(from: string, spec: string): string | null {
  if (!spec.startsWith('.')) return null;
  const base = resolve(dirname(from), spec);
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) {
    if (/\.tsx?$/.test(candidate) && existsSync(candidate)) return candidate;
  }
  return null;
}

/** Every file the entry reaches through static imports, each with the file that imported it first. */
function staticGraph(entry: string): Map<string, string | null> {
  const seen = new Map<string, string | null>([[entry, null]]);
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.shift()!;
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(STATIC_IMPORT)) {
      const target = resolveImport(file, match[1]!);
      if (!target || seen.has(target)) continue;
      seen.set(target, file);
      queue.push(target);
    }
  }
  return seen;
}

function chain(graph: Map<string, string | null>, file: string): string {
  const steps: string[] = [];
  for (let at: string | null | undefined = file; at; at = graph.get(at)) steps.unshift(relative(ROOT, at));
  return steps.join(' → ');
}

describe('the career loads on demand (#1036)', () => {
  it('the editor reaches none of its heavy modules through a static import', () => {
    const graph = staticGraph(join(ROOT, 'index.ts'));
    // The walk itself works: the orchestrator and the reveal's small store are in it.
    expect(graph.has(join(ROOT, 'room-organizer.tsx'))).toBe(true);
    expect(graph.has(join(ROOT, 'hooks/move-in-reveal-store.ts'))).toBe(true);
    const reached = LAZY.map((file) => join(ROOT, file)).filter((file) => graph.has(file));
    expect(reached.map((file) => chain(graph, file))).toEqual([]);
  });

  it('every lazy module exists (the list keeps up with renames)', () => {
    expect(LAZY.filter((file) => !existsSync(join(ROOT, file)))).toEqual([]);
  });
});
