'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useT } from '../hooks/use-t';
import { askConfirm } from '../lib/confirm-dialog';
import { formatDateTime } from '../lib/format';
import { shownHouseName } from '../lib/i18n/names';
import {
  discardRecoveryCopy,
  downloadStoredHouse,
  downloadWithoutPlanImageText,
  isRecoveryKey,
  readRecoveryCopies,
  readRecoveryCopy,
} from '../lib/persistence';
import { resolvePlanImage } from '../lib/plan-image-ref';
import { confirmReplace } from '../lib/restore-point';
import { InlineIcon } from '../plotcraft/icon';
import { PlanThumb } from './plan-thumb';
import type { RecoveryCopy } from '../lib/persistence';
import type { RoomLayout } from '../lib/types';

export interface RecoveryEntryProps {
  currentLayout: RoomLayout;
  /** Applies a house the undoable way and takes the restore point first, like a library load. */
  onLoad(layout: RoomLayout): void;
}

function countItems(layout: RoomLayout): number {
  return layout.floors.reduce((total, floor) => total + floor.items.length, 0);
}

/**
 * The houses kept aside when a saved house couldn't be opened, or when the
 * error screen started fresh (#336). Listed in History so they can come
 * back; each is validated through the schema again on restore, never trusted.
 */
export function RecoveryEntry({ currentLayout, onLoad }: RecoveryEntryProps): JSX.Element | null {
  const t = useT();
  const [copies, setCopies] = useState<RecoveryCopy[]>([]);
  const [status, setStatus] = useState<(() => string) | null>(null);

  const refresh = useCallback(() => setCopies(readRecoveryCopies()), []);

  useEffect(() => {
    refresh();
    const onStorage = (event: StorageEvent): void => {
      if (event.key === null || isRecoveryKey(event.key)) refresh();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [refresh]);

  if (copies.length === 0 && !status) return null;

  // The copy as shown, read again: null (with the reason on screen) when it
  // is gone, unreadable, or another tab replaced it since this list was
  // drawn — never apply a house other than the one the user is looking at.
  const readShown = (shown: RecoveryCopy): RoomLayout | null => {
    const fresh = readRecoveryCopy(shown.key);
    if (!fresh?.layout) {
      setStatus(() => () => t('panelsBHouse.copyGone'));
      refresh();
      return null;
    }
    if (fresh.raw !== shown.raw) {
      setStatus(() => () => t('panelsBHouse.copyChanged'));
      refresh();
      return null;
    }
    return fresh.layout;
  };

  const handleRestore = async (shown: RecoveryCopy) => {
    if (!readShown(shown)) return;
    if (!(await confirmReplace(currentLayout, { title: t('notices.replaceTitleRecovered') }))) return;
    // Read once more: the question gave another tab time to change it.
    const layout = readShown(shown);
    if (!layout) return;
    // Its floor-plan image, when the copy names it by ref (#936).
    onLoad(await resolvePlanImage(layout));
    setStatus(() => () => t('panelsBHouse.restoredRecovered'));
  };

  const handleDiscard = async (copy: RecoveryCopy) => {
    const ok = await askConfirm({
      title: t('panelsBHouse.discardTitle'),
      body: t('panelsBHouse.discardBody'),
      confirmLabel: t('panelsBHouse.delete'),
      danger: true,
    });
    if (!ok) return;
    if (!discardRecoveryCopy(copy.key)) {
      setStatus(() => () => t('panelsBHouse.cantDiscard'));
      return;
    }
    setStatus(null);
    refresh();
  };

  return (
    <div className="space-y-1">
      {status && (
        <p role="status" className="text-xs text-muted-foreground">
          {status()}
        </p>
      )}
      {copies.map((copy) => (
        <RecoveryCopyRow
          key={copy.key}
          copy={copy}
          onRestore={() => void handleRestore(copy)}
          onDiscard={() => void handleDiscard(copy)}
          onDownloaded={(whole) => setStatus(whole ? null : () => downloadWithoutPlanImageText)}
        />
      ))}
    </div>
  );
}

interface RecoveryCopyRowProps {
  copy: RecoveryCopy;
  onRestore(): void;
  onDiscard(): void;
  /** `whole`: the file holds every floor-plan image the copy names (#936). */
  onDownloaded(whole: boolean): void;
}

function RecoveryCopyRow({ copy, onRestore, onDiscard, onDownloaded }: RecoveryCopyRowProps): JSX.Element {
  const t = useT();
  const { layout } = copy;
  const loadThumb = useCallback(() => layout, [layout]);
  return (
    <div className="flex items-center gap-2 rounded border border-dashed p-2 text-xs">
      {layout && (
        <PlanThumb layout={loadThumb} width={96} height={64} className="rounded border bg-muted shrink-0" />
      )}
      <div className="flex-1 min-w-0">
        <div className="font-medium">{t('panelsBHouse.recoveredCopy')}</div>
        {layout ? (
          <div className="text-muted-foreground truncate">
            {t('panelsBHouse.recoveredSummary', { name: shownHouseName(layout.name, layout.commission, layout.challenge, layout.cozy), count: countItems(layout) })}
          </div>
        ) : (
          <div className="text-muted-foreground">{t('panelsBHouse.cantOpenCopy')}</div>
        )}
        <div className="text-muted-foreground/80">
          {copy.savedAt === null
            ? t('panelsBHouse.keptEarlierWhen')
            : t('panelsBHouse.keptAtWhen', { date: formatDateTime(copy.savedAt) })}
        </div>
        <div className="flex flex-wrap gap-1 mt-1">
          {layout && (
            <Button size="sm" variant="ghost" className="h-6 px-2" onClick={onRestore}>
              <InlineIcon name="undo" />{t('panelsBHouse.restore')}
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-2"
            // The file stands alone: a stored image goes in it (#936).
            onClick={() => void downloadStoredHouse(copy.raw, 'recovered-house.json').then((whole) => onDownloaded(whole))}
          >
            {t('panelsBHouse.download')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-2"
            onClick={onDiscard}
            aria-label={t('panelsBHouse.deleteRecovered')}
          >
            {t('panelsBHouse.delete')}
          </Button>
        </div>
      </div>
    </div>
  );
}
