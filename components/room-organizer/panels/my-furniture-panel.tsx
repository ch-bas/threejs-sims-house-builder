'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useLengthUnit } from '../contexts';
import { onRovingKeyDown } from '../hooks/roving-keys';
import { useAppMode } from '../hooks/use-app-mode';
import { armGhostPlacement, armKeyboardPlacement } from '../hooks/use-keyboard-placement';
import { useActiveFloorIndex, useBudgetRemaining } from '../hooks/use-layout-store';
import { useRefusal } from '../hooks/use-refusal';
import { useT } from '../hooks/use-t';
import { useTourPhase } from '../hooks/use-tour-phase';
import { budgetBlockedReason } from '../lib/budget';
import { careerGates } from '../lib/career/unlocks';
import { catalogTileBlockedReason } from '../lib/catalog-drag';
import { askConfirm } from '../lib/confirm-dialog';
import {
  CUSTOM_CATEGORIES,
  CUSTOM_SHAPES,
  MAX_PIECE_NAME_LENGTH,
  MAX_PIECE_PRICE,
  MAX_PIECE_SIDE,
  MIN_PIECE_SIDE,
  pieceToCatalogItem,
  readPieceDraft,
  type PieceDraft,
  type PieceField,
} from '../lib/custom-furniture';
import { notify } from '../lib/editor-notices';
import { formatMetres, formatMoney, formatSize, parseLength } from '../lib/format';
import { categoryLabel } from '../lib/i18n/names';
import {
  MY_FURNITURE_STORAGE_KEY,
  deleteMyPiece,
  hasRoomForPiece,
  listMyFurniture,
  saveMyPiece,
  subscribeMyFurniture,
  type MyPiece,
} from '../lib/my-furniture';
import { Icon, InlineIcon } from '../plotcraft/icon';
import { ModelImportSection } from './model-import-form';
import type { CatalogItem, CustomShape } from '../lib/types';

export interface MyFurniturePanelProps {
  /** The catalogue's own add: ghost, keyboard placement, budget and undo (#1110). */
  onAdd(item: CatalogItem): void;
}

const SHAPE_KEYS = {
  box: 'furniture.shapeBox',
  'l-shape': 'furniture.shapeLShape',
  cylinder: 'furniture.shapeCylinder',
} as const satisfies Record<CustomShape, string>;

const SIDE_LABELS = {
  width: 'furniture.width',
  depth: 'furniture.depth',
  height: 'furniture.height',
} as const;

const FIELD_KEYS = {
  width: 'furniture.badWidth',
  depth: 'furniture.badDepth',
  height: 'furniture.badHeight',
} as const;

/** A fresh form, its lengths shown in the unit the editor shows. */
function blankDraft(unit: ReturnType<typeof useLengthUnit>): PieceDraft {
  return {
    name: '',
    shape: 'box',
    width: formatMetres(1, undefined, unit),
    depth: formatMetres(0.6, undefined, unit),
    height: formatMetres(0.75, undefined, unit),
    color: '#8d6e63',
    category: 'storage',
    price: '0',
  };
}

/**
 * My furniture (#1110): the player's own pieces, saved under their own key,
 * each placed through the catalogue's add like any tile. Nothing shows in a
 * tour (it reads none of the visitor's storage) nor in Game mode, where a
 * priced-to-taste piece would sidestep the career's catalogue.
 */
export function MyFurniturePanel({ onAdd }: MyFurniturePanelProps): JSX.Element | null {
  const touring = useTourPhase() === 'touring';
  const mode = useAppMode();
  if (touring || careerGates(mode)) return null;
  return <MyFurnitureCard onAdd={onAdd} />;
}

function MyFurnitureCard({ onAdd }: MyFurniturePanelProps): JSX.Element {
  const t = useT();
  const unit = useLengthUnit();
  const refuse = useRefusal();
  const activeFloorIndex = useActiveFloorIndex();
  const remaining = useBudgetRemaining();
  const [pieces, setPieces] = useState<MyPiece[]>(() => listMyFurniture());
  useEffect(() => {
    const reread = () => setPieces(listMyFurniture());
    const unsubscribe = subscribeMyFurniture(reread);
    // Another tab saved or deleted a piece.
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === MY_FURNITURE_STORAGE_KEY) reread();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      unsubscribe();
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  const [draft, setDraft] = useState<PieceDraft | null>(null);
  // The field the last save refused: marked invalid and focused, cleared by an edit.
  const [invalid, setInvalid] = useState<PieceField | null>(null);
  const fieldRefs = useRef<Partial<Record<PieceField, HTMLInputElement | null>>>({});
  const formId = useId();

  const save = () => {
    if (!draft) return;
    const read = readPieceDraft(draft, (text) => parseLength(text, unit));
    if (!read.ok) {
      setInvalid(read.field);
      fieldRefs.current[read.field]?.focus();
      refuse(fieldRefusal(read.field));
      return;
    }
    if (!hasRoomForPiece()) {
      refuse(t('furniture.full'));
      return;
    }
    const saved = saveMyPiece(read.spec, { idTag: Math.random().toString(36).slice(2, 8) });
    if (!saved) {
      refuse(t('furniture.notSaved'));
      return;
    }
    notify(t('furniture.saved', { name: saved.name }), 'success');
    setInvalid(null);
    setDraft(null);
  };

  const fieldRefusal = (field: PieceField): string => {
    if (field === 'name') return t('furniture.noName');
    if (field === 'price') return t('furniture.badPrice', { min: formatMoney(0), max: formatMoney(MAX_PIECE_PRICE) });
    return t(FIELD_KEYS[field], { min: formatMetres(MIN_PIECE_SIDE, undefined, unit), max: formatMetres(MAX_PIECE_SIDE, undefined, unit) });
  };

  const remove = (piece: MyPiece) => {
    void askConfirm({
      title: t('furniture.deleteTitle', { name: piece.name }),
      body: t('furniture.deleteBody'),
      confirmLabel: t('furniture.delete'),
      danger: true,
    }).then((ok) => {
      if (ok) deleteMyPiece(piece.id);
    });
  };

  const edit = (patch: Partial<PieceDraft>) => {
    setDraft((current) => (current ? { ...current, ...patch } : current));
    if (invalid !== null && invalid in patch) setInvalid(null);
  };
  const fieldProps = (field: PieceField) => ({
    ref: (node: HTMLInputElement | null) => {
      fieldRefs.current[field] = node;
    },
    ...(invalid === field ? { 'aria-invalid': true as const } : {}),
  });
  const editSide = (side: keyof typeof SIDE_LABELS, value: string) => {
    if (side === 'width') edit({ width: value });
    else if (side === 'depth') edit({ depth: value });
    else edit({ height: value });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          <InlineIcon name="box" />
          {t('furniture.title')}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-[11px] text-muted-foreground">{t('furniture.intro')}</p>
        {pieces.length === 0 ? (
          <p className="text-xs text-muted-foreground">{t('furniture.empty')}</p>
        ) : (
          <ul className="grid grid-cols-1 gap-2">
            {pieces.map((piece) => {
              const item = pieceToCatalogItem(piece);
              const blockedReason = catalogTileBlockedReason(item, activeFloorIndex) ?? budgetBlockedReason(item.price, remaining);
              const line = t('furniture.pieceLine', {
                shape: piece.modelRef ? t('modelImport.pieceShape') : t(SHAPE_KEYS[piece.shape]),
                size: formatSize(piece.width, piece.depth, undefined, unit),
                height: formatMetres(piece.height, undefined, unit),
                price: formatMoney(piece.price),
              });
              return (
                <li key={piece.id} className="relative">
                  <button
                    type="button"
                    aria-disabled={blockedReason !== null || undefined}
                    title={blockedReason ?? t('furniture.placeHint', { name: piece.name })}
                    onClick={(event) => {
                      if (blockedReason !== null) {
                        refuse(blockedReason);
                        return;
                      }
                      // Enter or Space on the button: place and position from the keyboard, as a tile does (#168);
                      // a click or tap picks it up as a ghost (#463 d).
                      if (event.detail === 0) armKeyboardPlacement();
                      else {
                        armGhostPlacement();
                        event.currentTarget.blur();
                      }
                      onAdd(item);
                    }}
                    className={`w-full text-left p-2 pr-8 rounded border text-xs transition-colors ${
                      blockedReason !== null ? 'opacity-40 cursor-not-allowed' : 'hover:bg-accent'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <span aria-hidden="true" className="inline-block h-3 w-3 shrink-0 rounded-sm border" style={{ background: piece.color }} />
                      <span className="truncate">{piece.name}</span>
                    </span>
                    <span className="block text-muted-foreground mt-0.5">
                      {line}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(piece)}
                    aria-label={t('furniture.deleteNamed', { name: piece.name })}
                    className="absolute top-1 right-1 h-5 w-5 rounded text-xs text-muted-foreground hover:text-destructive hover:bg-accent"
                  >
                    <Icon name="close" size={12} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {draft === null ? (
          <button
            type="button"
            onClick={() => setDraft(blankDraft(unit))}
            className="w-full rounded border border-dashed p-2 text-xs font-medium hover:bg-accent"
          >
            {t('furniture.newPiece')}
          </button>
        ) : (
          <form
            id={formId}
            className="space-y-2 rounded border p-2 text-xs"
            // The form's own refusals, with their reasons and the field marked (not the browser's bubbles).
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
          >
            <label className="block">
              <span className="block mb-1 font-medium">{t('furniture.name')}</span>
              <Input {...fieldProps('name')} value={draft.name} maxLength={MAX_PIECE_NAME_LENGTH} onChange={(event) => edit({ name: event.target.value })} className="h-8 text-xs aria-[invalid=true]:border-red-500" />
            </label>
            <div>
              <span id={`${formId}-shape`} className="block mb-1 font-medium">
                {t('furniture.shape')}
              </span>
              <div role="radiogroup" aria-labelledby={`${formId}-shape`} className="grid grid-cols-3 gap-1">
                {CUSTOM_SHAPES.map((shape, index) => (
                  <button
                    key={shape}
                    type="button"
                    role="radio"
                    aria-checked={draft.shape === shape}
                    tabIndex={draft.shape === shape ? 0 : -1}
                    onClick={() => edit({ shape })}
                    onKeyDown={(event) => onRovingKeyDown(event, (next) => edit({ shape: CUSTOM_SHAPES[next] ?? CUSTOM_SHAPES[index]! }))}
                    className={`rounded border px-1 py-1 ${draft.shape === shape ? 'bg-amber-300 text-slate-900' : 'hover:bg-accent'}`}
                  >
                    {t(SHAPE_KEYS[shape])}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(['width', 'depth', 'height'] as const).map((side) => (
                <label key={side} className="block">
                  <span className="block mb-1 font-medium">{t(SIDE_LABELS[side])}</span>
                  <Input {...fieldProps(side)} value={draft[side]} onChange={(event) => editSide(side, event.target.value)} className="h-8 text-xs px-2 aria-[invalid=true]:border-red-500" inputMode="decimal" />
                </label>
              ))}
            </div>
            <p className="text-[10px] text-muted-foreground">{t('furniture.sizeHint')}</p>
            <div className="grid grid-cols-2 gap-1">
              <label className="block">
                <span className="block mb-1 font-medium">{t('furniture.colour')}</span>
                <input
                  type="color"
                  value={draft.color}
                  onChange={(event) => edit({ color: event.target.value })}
                  className="h-8 w-full cursor-pointer rounded border"
                />
              </label>
              <label className="block">
                <span className="block mb-1 font-medium">{t('furniture.price')}</span>
                <Input
                  {...fieldProps('price')}
                  type="number"
                  min={0}
                  max={MAX_PIECE_PRICE}
                  step={1}
                  value={draft.price}
                  onChange={(event) => edit({ price: event.target.value })}
                  className="h-8 text-xs px-2 aria-[invalid=true]:border-red-500"
                />
              </label>
            </div>
            <label className="block">
              <span className="block mb-1 font-medium">{t('furniture.category')}</span>
              <Select value={draft.category} onValueChange={(value) => edit({ category: CUSTOM_CATEGORIES.find((key) => key === value) ?? draft.category })} className="h-8 text-xs">
                {CUSTOM_CATEGORIES.map((key) => (
                  <option key={key} value={key}>
                    {categoryLabel(key)}
                  </option>
                ))}
              </Select>
            </label>
            <div className="flex gap-1">
              <button type="submit" className="flex-1 rounded bg-amber-300 px-2 py-1.5 font-medium text-slate-900 hover:bg-amber-200">
                {t('furniture.save')}
              </button>
              <button
                type="button"
                onClick={() => setDraft(null)}
                aria-label={t('furniture.closeForm')}
                className="rounded border px-2 hover:bg-accent"
              >
                <Icon name="close" size={12} />
              </button>
            </div>
          </form>
        )}
        <ModelImportSection />
      </CardContent>
    </Card>
  );
}
