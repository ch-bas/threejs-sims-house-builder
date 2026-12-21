'use client';

import { useBudgetRemaining } from '../hooks/use-layout-store';
import { useT } from '../hooks/use-t';
import { budgetBlockedReason } from '../lib/budget';
import {
  CCTV_TYPE_ORDER,
  CCTV_TYPE_BLURB,
  REPRESENTATIVE_MODEL_BY_TYPE,
  cctvExample,
  getCctvModel,
  modelsOfType,
  type CctvModelType,
} from '../lib/cctv-models';
import { FURNITURE_CATALOG } from '../lib/constants';
import { type MessageId, t } from '../lib/i18n';
import { Icon } from '../plotcraft/icon';
import { capsTracking, smallText, tightLine } from '../plotcraft/type-floor';
import type { CatalogItem } from '../lib/types';

const BASE_CAMERA = FURNITURE_CATALOG.find((entry) => entry.type === 'security-camera');

const CCTV_TYPE_LABELS: Readonly<Record<CctvModelType, MessageId>> = {
  Dome: 'aCatalogue.cctvDome',
  Bullet: 'aCatalogue.cctvBullet',
  PTZ: 'aCatalogue.cctvPTZ',
  Indoor: 'aCatalogue.cctvIndoor',
  Battery: 'aCatalogue.cctvBattery',
};

/** A camera form factor's name in the language shown ("Indoor"); a component calling it re-renders through `useT`. */
export function cctvTypeLabel(type: CctvModelType): string {
  return Object.hasOwn(CCTV_TYPE_LABELS, type) ? t(CCTV_TYPE_LABELS[type]) : type;
}

/** Build the catalog item placed when a camera type is chosen — the base camera
 *  carrying that type's representative model so the cone + silhouette are right. */
function catalogItemForType(type: CctvModelType): CatalogItem | null {
  const model = getCctvModel(REPRESENTATIVE_MODEL_BY_TYPE[type]);
  if (!BASE_CAMERA || !model) return null;
  return {
    ...BASE_CAMERA,
    name: `${type} Camera`,
    cctvModelId: model.id,
    visionFov: model.fov,
    visionRange: model.range,
  };
}

export interface CctvMenuProps {
  /** 'strip' = dark bottom catalog; 'panel' = light sidebar Buy tab. */
  variant: 'strip' | 'panel';
  onAdd(item: CatalogItem): void;
}

export function CctvMenu({ variant, onAdd }: CctvMenuProps): JSX.Element {
  return variant === 'strip' ? <StripMenu onAdd={onAdd} /> : <PanelMenu onAdd={onAdd} />;
}

/** Dark, horizontal row of five type tiles for the bottom catalog strip. */
function StripMenu({ onAdd }: { onAdd(item: CatalogItem): void }): JSX.Element {
  const t = useT();
  const remaining = useBudgetRemaining();
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6 }}>
      {CCTV_TYPE_ORDER.map((type) => {
        const item = catalogItemForType(type);
        if (!item) return null;
        const count = modelsOfType(type).length;
        // Hard budget (#463e): greyed out when the camera costs more than is left.
        const overBudget = budgetBlockedReason(item.price, remaining);
        return (
          <button
            key={type}
            type="button"
            onClick={() => onAdd(item)}
            disabled={overBudget !== null}
            title={
              overBudget ??
              t('aCatalogue.cameraTypeHint', {
                type: cctvTypeLabel(type),
                blurb: CCTV_TYPE_BLURB[type],
                models: t('aCatalogue.modelCount', { count }),
              })
            }
            className="pc-tile"
            style={{
              ...(overBudget ? { opacity: 0.35, cursor: 'not-allowed' } : {}),
              height: 64,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 3,
              padding: 4,
            }}
          >
            <Icon name="vision" size={20} />
            <span
              style={{
                fontFamily: 'var(--pc-font-display)',
                fontWeight: 700,
                fontSize: smallText(9),
                letterSpacing: capsTracking(0.04),
                textTransform: 'uppercase',
                lineHeight: tightLine(1),
              }}
            >
              {cctvTypeLabel(type)}
            </span>
            <span style={{ fontSize: smallText(8), opacity: 0.85, lineHeight: tightLine(1) }}>
              {overBudget ? t('aCatalogue.overBudget') : t('aCatalogue.modelCount', { count })}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Light, vertical list of five type rows for the sidebar Buy tab. */
function PanelMenu({ onAdd }: { onAdd(item: CatalogItem): void }): JSX.Element {
  const t = useT();
  const remaining = useBudgetRemaining();
  return (
    <div className="flex flex-col gap-2">
      {CCTV_TYPE_ORDER.map((type) => {
        const item = catalogItemForType(type);
        if (!item) return null;
        const models = modelsOfType(type);
        const rep = getCctvModel(REPRESENTATIVE_MODEL_BY_TYPE[type]);
        const overBudget = budgetBlockedReason(item.price, remaining);
        return (
          <button
            key={type}
            type="button"
            onClick={() => onAdd(item)}
            disabled={overBudget !== null}
            {...(overBudget ? { title: overBudget } : {})}
            className={`${overBudget ? 'opacity-40 cursor-not-allowed ' : ''}group flex items-center gap-3 rounded-xl border bg-gradient-to-b from-white to-slate-50 hover:from-amber-50 hover:to-amber-100 hover:border-amber-300 active:scale-[0.99] transition-all motion-reduce:transition-none p-2.5 text-left shadow-sm`}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-cyan-300">
              <Icon name="vision" size={18} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold leading-tight">{t('aCatalogue.typeCamera', { type: cctvTypeLabel(type) })}</span>
              <span className="block truncate text-[10px] text-muted-foreground">
                {CCTV_TYPE_BLURB[type]}
                {rep ? ` · ${cctvExample(rep)}` : ''}
              </span>
            </span>
            <span className="shrink-0 text-[10px] font-medium text-amber-700">
              {overBudget ? t('aCatalogue.overBudget') : t('aCatalogue.modelCount', { count: models.length })}
            </span>
          </button>
        );
      })}
      <p className="mt-1 text-center text-[10px] text-muted-foreground">
        {t('aCatalogue.dropsOnWall')}
      </p>
    </div>
  );
}
