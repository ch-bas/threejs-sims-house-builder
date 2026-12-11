'use client';

import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useEditorViewActions, useRoomEditor } from '../contexts';
import { setGroundDrawKind } from '../hooks/ground-draw';
import { setPlanNotesArmed, setPlanNotesShown, usePlanNoteTool } from '../hooks/plan-note-tool';
import { notWhileExploring, useExploring } from '../hooks/use-exploring';
import { layoutStore } from '../hooks/use-layout-store';
import { useT } from '../hooks/use-t';
import { notifyWithUndo } from '../lib/editor-notices';
import { EDIT_KEYS } from '../lib/keymap';
import { MAX_NOTE_LENGTH } from '../lib/plan-notes';
import { isComposingKey } from '../lib/walk-input';
import { InlineIcon } from '../plotcraft/icon';
import type { PlanNote } from '../lib/types';

export interface PlanNotesPanelProps {
  /** The tool was switched on: the drawer covering the plan folds away, as for zones (#323). */
  onDrawStart?(): void;
}

/**
 * Text notes on the active storey's plan (#1181): the tool's switch (a tap
 * on the plan adds a note, a drag moves one), the Show notes switch, and the
 * notes as a list to edit or delete from the keyboard.
 */
export function PlanNotesPanel({ onDrawStart }: PlanNotesPanelProps = {}): JSX.Element {
  const t = useT();
  const { activeFloor, actions, history } = useRoomEditor();
  const { setView } = useEditorViewActions();
  const tool = usePlanNoteTool();
  const exploring = useExploring();
  const notes = activeFloor.notes ?? [];

  const toggleTool = (): void => {
    if (tool.armed) {
      setPlanNotesArmed(false);
      return;
    }
    // The plan takes the presses: the other drawing tools step aside.
    setView((v) => ({ ...v, view2D: true, drawZoneMode: false, drawWallMode: false, measurementMode: false }));
    setGroundDrawKind(null);
    setPlanNotesArmed(true);
    onDrawStart?.();
  };

  const remove = (note: PlanNote): void => {
    const before = layoutStore.getState().layout;
    actions.removeNote(note.id);
    // A refused removal (the note already gone) says nothing.
    if (layoutStore.getState().layout === before) return;
    notifyWithUndo(t('planNotes.deleted'), { current: () => layoutStore.getState().layout, undo: history.undo });
  };

  // Inline edit, like a zone's rename: Enter or leaving the field keeps the
  // text, Escape drops it, a blank text keeps the old one.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const openRef = useRef<string | null>(null);
  const startEdit = (note: PlanNote): void => {
    openRef.current = note.id;
    setEditingId(note.id);
    setDraft(note.text);
  };
  const endEdit = (note: PlanNote, commit: boolean): void => {
    if (openRef.current !== note.id) return;
    openRef.current = null;
    setEditingId(null);
    if (commit && draft.trim() !== '' && draft !== note.text) actions.updateNote(note.id, { text: draft });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          <InlineIcon name="tag" />
          {t('planNotes.title')}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <Button
          variant={tool.armed ? 'default' : 'outline'}
          size="sm"
          className="w-full text-xs"
          aria-pressed={tool.armed}
          disabled={exploring}
          title={exploring ? notWhileExploring() : undefined}
          onClick={toggleTool}
        >
          {tool.armed ? t('planNotes.stopAdding') : t('planNotes.addNotes')}
        </Button>
        <p className="text-xs text-muted-foreground">{t('planNotes.intro')}</p>
        <label className="flex items-center gap-1 text-xs text-muted-foreground">
          <input type="checkbox" checked={!tool.hidden} onChange={(event) => setPlanNotesShown(event.target.checked)} />
          {t('planNotes.showNotes')}
        </label>
        {notes.length === 0 ? (
          <p className="border-t pt-2 text-xs text-muted-foreground">{t('planNotes.none')}</p>
        ) : (
          <ul className="space-y-1 border-t pt-2" aria-label={t('planNotes.title')}>
            {notes.map((note) => (
              <li key={note.id} className="flex items-center gap-2 text-xs">
                <div className="min-w-0 flex-1">
                  {editingId === note.id ? (
                    <Input
                      autoFocus
                      aria-label={t('planNotes.editNote', { text: note.text })}
                      value={draft}
                      maxLength={MAX_NOTE_LENGTH}
                      onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (isComposingKey(event) || event.repeat) return;
                        if (event.key === EDIT_KEYS.confirm) {
                          endEdit(note, true);
                        } else if (event.key === EDIT_KEYS.escape) {
                          // Drop the edit without also closing the drawer (#152).
                          event.preventDefault();
                          event.stopPropagation();
                          endEdit(note, false);
                        }
                      }}
                      onBlur={() => endEdit(note, true)}
                      className="h-6 text-xs"
                    />
                  ) : (
                    <button
                      type="button"
                      className="block max-w-full truncate text-left hover:underline"
                      aria-label={t('planNotes.editNote', { text: note.text })}
                      disabled={exploring}
                      onClick={() => startEdit(note)}
                    >
                      {note.text}
                    </button>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  aria-label={t('planNotes.deleteNote', { text: note.text })}
                  disabled={exploring}
                  title={exploring ? notWhileExploring() : undefined}
                  onClick={() => remove(note)}
                >
                  {t('planNotes.delete')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
