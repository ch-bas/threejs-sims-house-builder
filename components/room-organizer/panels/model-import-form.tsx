'use client';

import { useId, useRef, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useLengthUnit } from '../contexts';
import { useRefusal } from '../hooks/use-refusal';
import { useT } from '../hooks/use-t';
import {
  CUSTOM_CATEGORIES,
  MAX_PIECE_NAME_LENGTH,
  MAX_PIECE_PRICE,
  MAX_PIECE_SIDE,
  MIN_PIECE_SIDE,
  readPieceDraft,
  type PieceField,
} from '../lib/custom-furniture';
import { notify } from '../lib/editor-notices';
import { formatMetres, formatMoney, formatNumber, formatSize, parseLength } from '../lib/format';
import { categoryLabel } from '../lib/i18n/names';
import {
  MAX_MODEL_FILE_BYTES,
  MAX_MODEL_TEXTURES,
  MAX_MODEL_TEXTURE_EDGE,
  MAX_MODEL_TRIANGLES,
  firstModelSize,
  inspectGlb,
  proportionalSides,
  type ModelRefusal,
  type ModelSize,
} from '../lib/model-import';
import { hasRoomForPiece, saveMyPiece } from '../lib/my-furniture';
import { Icon } from '../plotcraft/icon';
import { retryImportedModel } from '../three/imported-models';
import type { FurnitureCategory } from '../lib/types';

/** The box a model's piece shows where the model can't be had. */
const MODEL_BOX_COLOUR = '#a1887f';
const SIDES = ['width', 'depth', 'height'] as const;
type Side = (typeof SIDES)[number];

const SIDE_LABELS = { width: 'furniture.width', depth: 'furniture.depth', height: 'furniture.height' } as const;
const SIDE_REFUSALS = { width: 'furniture.badWidth', depth: 'furniture.badDepth', height: 'furniture.badHeight' } as const;

interface ModelDraft {
  bytes: ArrayBuffer;
  /** The model's own size, metres: what "keep proportions" scales. */
  own: ModelSize;
  name: string;
  width: string;
  depth: string;
  height: string;
  keepProportions: boolean;
  category: FurnitureCategory;
  price: string;
}

/** A picked file's name without its extension, as the piece's first name. */
function nameOf(fileName: string): string {
  return fileName.replace(/\.[^.]*$/, '').replace(/[_-]+/g, ' ').trim().slice(0, MAX_PIECE_NAME_LENGTH);
}

/**
 * Import a 3D model as a piece of My furniture (#1179): pick a GLB, which is
 * checked before anything decodes it (`inspectGlb`) and refused with its
 * reason past the limits; then name it and set its real size (the model's
 * own to start with, its proportions kept unless unticked). Saving keeps the
 * model's bytes (`lib/model-store.ts`) and the piece; it is placed from My
 * furniture like any piece. GLTFLoader comes in with the first file.
 */
export function ModelImportSection(): JSX.Element {
  const t = useT();
  const unit = useLengthUnit();
  const refuse = useRefusal();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [draft, setDraft] = useState<ModelDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [invalid, setInvalid] = useState<PieceField | null>(null);
  const fieldRefs = useRef<Partial<Record<PieceField, HTMLInputElement | null>>>({});
  const formId = useId();

  const refusalText = (refusal: ModelRefusal): string => {
    switch (refusal) {
      case 'not-glb':
        return t('modelImport.notGlb');
      case 'too-large':
        return t('modelImport.tooLarge', { size: formatNumber(MAX_MODEL_FILE_BYTES / (1024 * 1024)) });
      case 'external-files':
        return t('modelImport.externalFiles');
      case 'unsupported':
        return t('modelImport.unsupported');
      case 'too-many-triangles':
        return t('modelImport.tooManyTriangles', { limit: formatNumber(MAX_MODEL_TRIANGLES) });
      case 'texture-too-large':
        return t('modelImport.textureTooLarge', { size: formatNumber(MAX_MODEL_TEXTURE_EDGE) });
      case 'too-many-textures':
        return t('modelImport.tooManyTextures', { limit: formatNumber(MAX_MODEL_TEXTURES) });
      case 'too-complex':
        return t('modelImport.tooComplex');
      case 'textures-too-large':
        return t('modelImport.texturesTooLarge');
      case 'no-geometry':
        return t('modelImport.noGeometry');
      default:
        return t('modelImport.unreadable');
    }
  };

  const pick = async (file: File) => {
    if (file.size > MAX_MODEL_FILE_BYTES) {
      refuse(refusalText('too-large'));
      return;
    }
    setBusy(true);
    try {
      const bytes = await file.arrayBuffer();
      const inspection = inspectGlb(new Uint8Array(bytes));
      if (!inspection.ok) {
        refuse(refusalText(inspection.refusal));
        return;
      }
      const [THREE, { parseModel }] = await Promise.all([import('../three/three-runtime'), import('../three/model-loader')]);
      let own: ModelSize;
      try {
        const model = await parseModel(THREE, bytes);
        const { min, max } = model.bounds;
        own = { width: max.x - min.x, depth: max.z - min.z, height: max.y - min.y };
        model.dispose();
      } catch {
        refuse(refusalText('unreadable'));
        return;
      }
      const size = firstModelSize(own);
      // The proportions kept are the model's, at the size the form starts from.
      const scale = Math.max(size.width, size.depth, size.height) / Math.max(own.width, own.depth, own.height);
      setInvalid(null);
      setDraft({
        bytes,
        own: { width: own.width * scale, depth: own.depth * scale, height: own.height * scale },
        name: nameOf(file.name),
        width: formatMetres(size.width, undefined, unit),
        depth: formatMetres(size.depth, undefined, unit),
        height: formatMetres(size.height, undefined, unit),
        keepProportions: true,
        category: 'decor',
        price: '0',
      });
    } catch {
      refuse(refusalText('unreadable'));
    } finally {
      setBusy(false);
    }
  };

  const edit = (patch: Partial<ModelDraft>) => {
    setDraft((current) => (current ? { ...current, ...patch } : current));
    if (invalid !== null && invalid in patch) setInvalid(null);
  };

  const editSide = (side: Side, text: string) => {
    if (!draft) return;
    const metres = parseLength(text, unit);
    const sides = draft.keepProportions && metres !== null ? proportionalSides(draft.own, side, metres) : null;
    const patch: Partial<ModelDraft> = {};
    for (const other of SIDES) {
      if (other === side) patch[other] = text;
      else if (sides) patch[other] = formatMetres(sides[other], undefined, unit);
    }
    edit(patch);
    if (sides) setInvalid(null);
  };

  const fieldRefusal = (field: PieceField): string => {
    if (field === 'name') return t('furniture.noName');
    if (field === 'price') return t('furniture.badPrice', { min: formatMoney(0), max: formatMoney(MAX_PIECE_PRICE) });
    return t(SIDE_REFUSALS[field], { min: formatMetres(MIN_PIECE_SIDE, undefined, unit), max: formatMetres(MAX_PIECE_SIDE, undefined, unit) });
  };

  const save = async () => {
    if (!draft || busy) return;
    const read = readPieceDraft(
      { ...draft, shape: 'box', color: MODEL_BOX_COLOUR },
      (text) => parseLength(text, unit)
    );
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
    setBusy(true);
    try {
      const [THREE, { keepModel }] = await Promise.all([import('../three/three-runtime'), import('../lib/model-store')]);
      const kept = await keepModel(draft.bytes);
      if (!kept) {
        refuse(t('modelImport.notKept'));
        return;
      }
      const saved = saveMyPiece({ ...read.spec, modelRef: kept.ref }, { idTag: Math.random().toString(36).slice(2, 8) });
      if (!saved) {
        refuse(t('furniture.notSaved'));
        return;
      }
      retryImportedModel(THREE, kept.ref);
      if (kept.stored) notify(t('furniture.saved', { name: saved.name }), 'success');
      else notify(t('modelImport.sessionOnly', { name: saved.name }), 'info');
      setDraft(null);
    } finally {
      setBusy(false);
    }
  };

  const fieldProps = (field: PieceField) => ({
    ref: (node: HTMLInputElement | null) => {
      fieldRefs.current[field] = node;
    },
    ...(invalid === field ? { 'aria-invalid': true as const } : {}),
  });

  return (
    <div className="space-y-2">
      <input
        ref={fileRef}
        type="file"
        accept=".glb,model/gltf-binary"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void pick(file);
        }}
      />
      {draft === null ? (
        <>
          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className="w-full rounded border border-dashed p-2 text-xs font-medium hover:bg-accent disabled:opacity-50"
          >
            {busy ? t('modelImport.reading') : t('modelImport.importButton')}
          </button>
          <p className="text-[10px] text-muted-foreground">{t('modelImport.hint', { size: formatNumber(MAX_MODEL_FILE_BYTES / (1024 * 1024)) })}</p>
        </>
      ) : (
        <form
          id={formId}
          className="space-y-2 rounded border p-2 text-xs"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <p className="font-medium">{t('modelImport.formTitle')}</p>
          <label className="block">
            <span className="block mb-1 font-medium">{t('furniture.name')}</span>
            <Input {...fieldProps('name')} value={draft.name} maxLength={MAX_PIECE_NAME_LENGTH} onChange={(event) => edit({ name: event.target.value })} className="h-8 text-xs aria-[invalid=true]:border-red-500" />
          </label>
          <div className="grid grid-cols-3 gap-1">
            {SIDES.map((side) => (
              <label key={side} className="block">
                <span className="block mb-1 font-medium">{t(SIDE_LABELS[side])}</span>
                <Input {...fieldProps(side)} value={draft[side]} onChange={(event) => editSide(side, event.target.value)} className="h-8 text-xs px-2 aria-[invalid=true]:border-red-500" inputMode="decimal" />
              </label>
            ))}
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={draft.keepProportions} onChange={(event) => edit({ keepProportions: event.target.checked })} />
            <span>{t('modelImport.keepProportions')}</span>
          </label>
          <p className="text-[10px] text-muted-foreground">
            {t('modelImport.ownSize', {
              size: formatSize(draft.own.width, draft.own.depth, undefined, unit),
              height: formatMetres(draft.own.height, undefined, unit),
            })}
          </p>
          <div className="grid grid-cols-2 gap-1">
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
          <div className="flex gap-1">
            <button type="submit" disabled={busy} className="flex-1 rounded bg-amber-300 px-2 py-1.5 font-medium text-slate-900 hover:bg-amber-200 disabled:opacity-50">
              {t('furniture.save')}
            </button>
            <button type="button" onClick={() => setDraft(null)} aria-label={t('furniture.closeForm')} className="rounded border px-2 hover:bg-accent">
              <Icon name="close" size={12} />
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
