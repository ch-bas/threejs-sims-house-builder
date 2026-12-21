import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');

function extractReducedMotionBlocks(source: string): Array<{ start: number; body: string }> {
  const blocks: Array<{ start: number; body: string }> = [];
  const header = /@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)\s*\{/g;
  let match: RegExpExecArray | null;
  while ((match = header.exec(source)) !== null) {
    let depth = 1;
    let i = match.index + match[0].length;
    const bodyStart = i;
    while (i < source.length && depth > 0) {
      if (source[i] === '{') depth += 1;
      else if (source[i] === '}') depth -= 1;
      i += 1;
    }
    blocks.push({ start: match.index, body: source.slice(bodyStart, i - 1) });
  }
  return blocks;
}

describe('PlotCraft tokens under reduced motion (#1281)', () => {
  it('keeps normal-motion tile lift and budget switch transition outside the media query', () => {
    expect(css).toMatch(/\.pc-tile:hover:not\(:disabled\)\s*\{[^}]*transform:\s*translateY\(-2px\)/);
    expect(css).toMatch(/\.pc-budget-switch__knob\s*\{[^}]*transition:\s*transform\s+120ms\s+ease-out/);
  });

  it('stops HUD tile transform motion and budget switch slide after their base rules', () => {
    const knobRuleIndex = css.indexOf('.pc-budget-switch__knob {');
    expect(knobRuleIndex).toBeGreaterThan(-1);

    const blocks = extractReducedMotionBlocks(css);
    expect(blocks.length).toBeGreaterThan(0);

    const lateBlocks = blocks.filter((b) => b.start > knobRuleIndex);
    const combinedLateBody = lateBlocks.map((b) => b.body).join('\n');

    expect(combinedLateBody).toMatch(/\.pc-funds-delta,\s*\.pc-halo-pulse\s*\{[^}]*animation:\s*none/);

    const tileRule = combinedLateBody.match(/\.pc-tile\s*\{([^}]*)\}/);
    expect(tileRule).not.toBeNull();
    expect(tileRule?.[1]).toContain('transition:');
    expect(tileRule?.[1]).not.toContain('transform');
    expect(tileRule?.[1]).toContain('background');
    expect(tileRule?.[1]).toContain('box-shadow');
    expect(tileRule?.[1]).toContain('border-color');

    expect(combinedLateBody).toMatch(
      /\.pc-tile:hover:not\(:disabled\)[\s\S]*?\.pc-tile--active:hover:not\(:disabled\)[\s\S]*?transform:\s*none/
    );
    expect(combinedLateBody).toMatch(/\.pc-tile:active:not\(:disabled\)[^{]*\{[^}]*transform:\s*none/);
    expect(combinedLateBody).toMatch(/\.pc-budget-switch__knob\s*\{[^}]*transition:\s*none/);
  });
});
