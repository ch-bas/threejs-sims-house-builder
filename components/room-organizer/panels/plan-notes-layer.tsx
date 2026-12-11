'use client';

import { useEffect, useState, type RefObject } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { hitPlanNote } from '../canvas-2d/plan-notes';
import { useRoomEditor, useViewSettings } from '../contexts';
import { useGroundDrawKind } from '../hooks/ground-draw';
import { usePlanCalibration } from '../hooks/plan-calibration';
import { getPlanNoteTool, openNoteEditor, resetPlanNoteTool, setNoteDrag, setPlanNotesArmed, usePlanNoteTool, type NoteDraft } from '../hooks/plan-note-tool';
import { useExploring } from '../hooks/use-exploring';
import { layoutStore } from '../hooks/use-layout-store';
import { useMediaQuery } from '../hooks/use-media-query';
import { useRefusal } from '../hooks/use-refusal';
import { useT } from '../hooks/use-t';
import { announce } from '../lib/announce';
import { notifyWithUndo } from '../lib/editor-notices';
import { isInsideBuilding } from '../lib/footprint';
import { formatNumber } from '../lib/format';
import { COARSE_POINTER_QUERY } from '../lib/hud-layout';
import { t } from '../lib/i18n';
import { EDIT_KEYS } from '../lib/keymap';
import { invertClientToWorld } from '../lib/placement-ghost';
import { MAX_NOTE_LENGTH, MAX_NOTES_PER_FLOOR } from '../lib/plan-notes';
import { isComposingKey, isTypingTarget } from '../lib/walk-input';
import { Icon } from '../plotcraft/icon';
import { dragThresholdPx, pointerOnCanvas } from '../three/drag-handlers';
import { ChipButton } from './chip-controls';
import type { Vec2 } from '../lib/types';

export interface PlanNotesLayerProps {
  canvas2DRef: RefObject<HTMLCanvasElement | null>;
  /** The plan's own client → world mapping (`useCanvas2DInteraction`). */
  clientToWorld2D(clientX: number, clientY: number): Vec2 | null;
}

/** The click that follows a press the note tool took is the tool's too (as the pipette's). */
function swallowNextClick(): void {
  const click = (event: MouseEvent): void => {
    event.stopImmediatePropagation();
    window.removeEventListener('click', click, true);
  };
  window.addEventListener('click', click, true);
  window.setTimeout(() => window.removeEventListener('click', click, true), 300);
}

/** Plan metres a CSS pixel spans at the plan's current scale; 0 when it can't be measured. */
function metresPerPx(toWorld: PlanNotesLayerProps['clientToWorld2D'], x: number, y: number): number {
  const a = toWorld(x, y);
  const b = toWorld(x + 100, y);
  return a && b ? Math.hypot(b.x - a.x, b.z - a.z) / 100 : 0;
}

interface HeldNote {
  pointerId: number;
  downX: number;
  downY: number;
  threshold: number;
  world: Vec2;
  /** The note pressed, and its anchor minus the press point; null on empty floor. */
  note: { id: string; text: string; x: number; z: number } | null;
  grab: Vec2;
  started: boolean;
}

/**
 * Text notes on the plan (#1181): while the tool is on, it takes the presses
 * on the 2D plan before the plan's own handlers (as the pipette does). A tap
 * on empty floor inside the walls opens the editor for a new note there, a
 * tap on a note opens it, and a drag moves it: the plan repaints the card
 * once a frame and the release dispatches once. Also the tool's chip and the
 * note editor. The tool ends when the plan goes, EXPLORE or another drawing
 * tool starts, or the storey changes under an open editor.
 */
export function PlanNotesLayer({ canvas2DRef, clientToWorld2D }: PlanNotesLayerProps): JSX.Element | null {
  const translate = useT();
  const { actions, activeFloorIndex, history } = useRoomEditor();
  const view = useViewSettings('view2D', 'drawWallMode', 'drawZoneMode', 'measurementMode', 'walkthroughMode');
  const exploring = useExploring();
  const groundKind = useGroundDrawKind();
  const calibrating = usePlanCalibration() !== null;
  const touch = useMediaQuery(COARSE_POINTER_QUERY);
  const refuse = useRefusal();
  const tool = usePlanNoteTool();

  const otherTool = view.drawWallMode || view.drawZoneMode || view.measurementMode || groundKind !== null || calibrating;
  const away = !view.view2D || exploring || view.walkthroughMode;
  useEffect(() => {
    if (tool.armed && (away || otherTool)) setPlanNotesArmed(false);
    else if (tool.editor && away) openNoteEditor(null);
  }, [tool.armed, tool.editor, away, otherTool]);
  // A storey change closes the editor: its note is on the storey left.
  useEffect(() => {
    openNoteEditor(null);
    setNoteDrag(null);
  }, [activeFloorIndex]);
  useEffect(() => () => resetPlanNoteTool(), []);

  useEffect(() => {
    if (!tool.armed) return undefined;
    let held: HeldNote | null = null;
    let frame: number | null = null;
    let pending: Vec2 | null = null;

    const storey = () => {
      const { layout, activeFloorIndex: index } = layoutStore.getState();
      return { layout, floor: layout.floors[index] };
    };
    const flushDrag = (): void => {
      frame = null;
      if (held?.started && held.note && pending) setNoteDrag({ id: held.note.id, at: pending });
    };

    const onPointerDown = (event: PointerEvent): void => {
      const canvas = canvas2DRef.current;
      if (held) {
        // A second pointer calls the first one's gesture off.
        if (event.pointerId !== held.pointerId) {
          held = null;
          setNoteDrag(null);
        }
        return;
      }
      if (!canvas || event.target !== canvas || event.button !== 0 || event.isPrimary === false) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      // With the editor open, a press on the plan only closes it.
      if (getPlanNoteTool().editor) {
        openNoteEditor(null);
        swallowNextClick();
        return;
      }
      const world = clientToWorld2D(event.clientX, event.clientY);
      const { floor } = storey();
      if (!world || !floor) return;
      const reach = metresPerPx(clientToWorld2D, event.clientX, event.clientY);
      const hit = hitPlanNote(floor, world, reach, event.pointerType === 'touch' ? 10 : 4);
      held = {
        pointerId: event.pointerId,
        downX: event.clientX,
        downY: event.clientY,
        threshold: dragThresholdPx(event.pointerType),
        world,
        note: hit ? { id: hit.id, text: hit.text, x: hit.x, z: hit.z } : null,
        grab: hit ? { x: hit.x - world.x, z: hit.z - world.z } : { x: 0, z: 0 },
        started: false,
      };
    };

    const onPointerMove = (event: PointerEvent): void => {
      if (held?.pointerId !== event.pointerId) return;
      event.stopImmediatePropagation();
      if (!held.note) return;
      if (!held.started && Math.hypot(event.clientX - held.downX, event.clientY - held.downY) < held.threshold) return;
      const world = clientToWorld2D(event.clientX, event.clientY);
      if (!world) return;
      held.started = true;
      pending = { x: world.x + held.grab.x, z: world.z + held.grab.z };
      frame ??= requestAnimationFrame(flushDrag);
    };

    const onPointerUp = (event: PointerEvent): void => {
      if (held?.pointerId !== event.pointerId) return;
      event.stopImmediatePropagation();
      const press = held;
      held = null;
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      swallowNextClick();
      const canvas = canvas2DRef.current;
      const { layout, floor } = storey();
      if (press.started && press.note) {
        setNoteDrag(null);
        // Let go over the HUD: the note stays where it was.
        const world = canvas && pointerOnCanvas(canvas, event.clientX, event.clientY) ? clientToWorld2D(event.clientX, event.clientY) : null;
        if (!world) return;
        const at = { x: world.x + press.grab.x, z: world.z + press.grab.z };
        if (!isInsideBuilding(layout, at.x, at.z)) {
          refuse(t('planNotes.outside'));
          return;
        }
        actions.updateNote(press.note.id, at);
        announce(t('planNotes.moved'));
        return;
      }
      if (press.note) {
        openNoteEditor({ id: press.note.id, x: press.note.x, z: press.note.z, text: press.note.text });
        return;
      }
      if (!floor) return;
      if (!isInsideBuilding(layout, press.world.x, press.world.z)) {
        refuse(t('planNotes.outside'));
        return;
      }
      if ((floor.notes?.length ?? 0) >= MAX_NOTES_PER_FLOOR) {
        refuse(t('planNotes.full', { max: formatNumber(MAX_NOTES_PER_FLOOR) }));
        return;
      }
      openNoteEditor({ id: null, x: press.world.x, z: press.world.z, text: '' });
    };

    const onPointerCancel = (event: PointerEvent): void => {
      if (held?.pointerId !== event.pointerId) return;
      event.stopImmediatePropagation();
      held = null;
      setNoteDrag(null);
    };

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== EDIT_KEYS.escape || isTypingTarget(event.target) || getPlanNoteTool().editor) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat) return;
      setPlanNotesArmed(false);
    };

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointermove', onPointerMove, true);
    window.addEventListener('pointerup', onPointerUp, true);
    window.addEventListener('pointercancel', onPointerCancel, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointermove', onPointerMove, true);
      window.removeEventListener('pointerup', onPointerUp, true);
      window.removeEventListener('pointercancel', onPointerCancel, true);
      window.removeEventListener('keydown', onKeyDown, true);
      if (frame !== null) cancelAnimationFrame(frame);
      if (held?.started) setNoteDrag(null);
    };
  }, [tool.armed, canvas2DRef, clientToWorld2D, actions, refuse]);

  const deleteNote = (id: string): void => {
    actions.removeNote(id);
    openNoteEditor(null);
    notifyWithUndo(t('planNotes.deleted'), { current: () => layoutStore.getState().layout, undo: history.undo });
  };

  const saveNote = (draft: NoteDraft, text: string): void => {
    openNoteEditor(null);
    if (draft.id !== null) {
      if (text.trim() === '') {
        deleteNote(draft.id);
        return;
      }
      actions.updateNote(draft.id, { text });
      announce(t('planNotes.saved'));
      return;
    }
    if (text.trim() === '') return;
    const id = actions.addNote({ x: draft.x, z: draft.z, text });
    const { layout, activeFloorIndex: index } = layoutStore.getState();
    const notes = layout.floors[index]?.notes ?? [];
    if (notes.some((note) => note.id === id)) announce(t('planNotes.added'));
    else refuse(notes.length >= MAX_NOTES_PER_FLOOR ? t('planNotes.full', { max: formatNumber(MAX_NOTES_PER_FLOOR) }) : t('planNotes.outside'));
  };

  if (!view.view2D) return null;
  return (
    <>
      {tool.armed && (
        <div className="pc-top-chip" style={CHIP_SLOT} role="status">
          <div className="pc-glass pc-glass--dark" style={{ ...CHIP_BODY, color: 'var(--pc-sky)' }}>
            <Icon name="tag" size={14} />
            {touch ? translate('planNotes.chipTouch') : `${translate('planNotes.chipPointer')} · ${translate('wiring.escToStop')}`}
            <ChipButton title={translate('planNotes.stopAdding')} onClick={() => setPlanNotesArmed(false)}>
              {translate('aCatalogue.done')}
            </ChipButton>
          </div>
        </div>
      )}
      {tool.editor && (
        <NoteEditor
          key={tool.editor.id ?? `${tool.editor.x},${tool.editor.z}`}
          draft={tool.editor}
          anchor={anchorOnScreen(canvas2DRef.current, clientToWorld2D, tool.editor)}
          onSave={saveNote}
          onDelete={deleteNote}
        />
      )}
    </>
  );
}

/** Where the note's anchor is on screen, or the plan's middle when the mapping isn't there. */
function anchorOnScreen(canvas: HTMLCanvasElement | null, toWorld: PlanNotesLayerProps['clientToWorld2D'], at: Vec2): { x: number; y: number } {
  const rect = canvas?.getBoundingClientRect();
  const origin = { x: rect?.left ?? 0, y: rect?.top ?? 0 };
  const toClient = invertClientToWorld(toWorld, origin);
  if (toClient) return toClient(at);
  return { x: (rect?.left ?? 0) + (rect?.width ?? 0) / 2, y: (rect?.top ?? 0) + (rect?.height ?? 0) / 2 };
}

const EDITOR_WIDTH = 260;

function NoteEditor({
  draft,
  anchor,
  onSave,
  onDelete,
}: {
  draft: NoteDraft;
  anchor: { x: number; y: number };
  onSave(draft: NoteDraft, text: string): void;
  onDelete(id: string): void;
}): JSX.Element {
  const translate = useT();
  const [text, setText] = useState(draft.text);
  const viewWidth = typeof window === 'undefined' ? 1024 : window.innerWidth;
  const viewHeight = typeof window === 'undefined' ? 768 : window.innerHeight;
  const left = Math.max(8, Math.min(viewWidth - EDITOR_WIDTH - 8, anchor.x - EDITOR_WIDTH / 2));
  // Below the note, or above it near the bottom of the window.
  const top = anchor.y + 150 > viewHeight ? Math.max(8, anchor.y - 150) : anchor.y + 24;
  const title = translate(draft.id === null ? 'planNotes.newNote' : 'planNotes.editTitle');
  return (
    <div
      role="dialog"
      aria-label={title}
      data-plan-note-editor=""
      className="rounded-lg border bg-background p-3 shadow"
      style={{ position: 'fixed', left, top, width: EDITOR_WIDTH, zIndex: 40 }}
    >
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          onSave(draft, text);
        }}
      >
        <label className="block text-xs font-semibold">
          {title}
          <Input
            autoFocus
            value={text}
            maxLength={MAX_NOTE_LENGTH}
            placeholder={translate('planNotes.placeholder')}
            aria-label={translate('planNotes.textLabel')}
            className="mt-1 h-9 text-xs"
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== EDIT_KEYS.escape || isComposingKey(event)) return;
              event.preventDefault();
              event.stopPropagation();
              if (event.repeat) return;
              openNoteEditor(null);
            }}
          />
        </label>
        <div className="flex items-center gap-2">
          <Button type="submit" size="sm" className="h-7 px-2 text-xs">
            {translate('planNotes.save')}
          </Button>
          <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={() => openNoteEditor(null)}>
            {translate('planNotes.cancel')}
          </Button>
          {draft.id !== null && (
            <Button type="button" variant="ghost" size="sm" className="ml-auto h-7 px-2 text-xs" onClick={() => onDelete(draft.id!)}>
              {translate('planNotes.delete')}
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}

const CHIP_SLOT: React.CSSProperties = {
  position: 'absolute',
  top: 104,
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: 31,
  maxWidth: 'calc(100vw - 32px)',
};

const CHIP_BODY: React.CSSProperties = {
  padding: '6px 8px 6px 12px',
  display: 'inline-flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 8,
  borderRadius: 999,
  fontFamily: 'var(--pc-font-display)',
  fontWeight: 600,
  fontSize: 11,
};
