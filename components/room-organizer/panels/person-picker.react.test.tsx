// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PersonPosePicker } from './person-picker';

afterEach(cleanup);

describe('PersonPosePicker for a sitter (#1216)', () => {
  const sitter = { id: 'p', sitsOn: 'c', seatPose: 'texting' as const };

  it('the arrow keys only move focus: nothing is picked until Enter or a click', () => {
    const onPick = vi.fn();
    const onPickSeated = vi.fn();
    render(<PersonPosePicker item={sitter} onPick={onPick} onPickSeated={onPickSeated} />);
    const texting = screen.getByRole('radio', { checked: true });
    expect(texting.getAttribute('data-seat-pose')).toBe('texting');
    texting.focus();
    fireEvent.keyDown(texting, { key: 'ArrowRight' });
    expect(document.activeElement).not.toBe(texting);
    expect(document.activeElement?.getAttribute('data-person-pose')).not.toBeNull();
    expect(onPick).not.toHaveBeenCalled();
    expect(onPickSeated).not.toHaveBeenCalled();
    fireEvent.click(document.activeElement!);
    expect(onPick).toHaveBeenCalledTimes(1);
  });
});
