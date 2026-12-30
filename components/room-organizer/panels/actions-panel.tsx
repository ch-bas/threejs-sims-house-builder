'use client';

import { useEffect, useRef, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useLengthUnit, useRoomEditor } from '../contexts';
import { useSelection } from '../contexts';
import { useToolFilter } from '../hooks/use-app-mode';
import { useExploring, useNotWhileExploring } from '../hooks/use-exploring';
import { removeWallsWithNotice } from '../hooks/use-item-commands';
import { layoutStore } from '../hooks/use-layout-store';
import { useT } from '../hooks/use-t';
import { useUsdzExport } from '../hooks/use-usdz-export';
import { budgetOf, sellBackNoteFor } from '../lib/budget';
import { askConfirm } from '../lib/confirm-dialog';
import { newestUndoNotice, notify, notifyWithUndo, removedMessage, removedNames, type Notice } from '../lib/editor-notices';
import { downloadInventoryCsv, downloadLayoutAsJson, downloadScheduleCsv } from '../lib/file-io';
import { floorKeepOut } from '../lib/floor-keep-out';
import { type AutoOrganizeStrategy } from '../lib/geometry';
import { t as translate } from '../lib/i18n';
import { floorLabel } from '../lib/i18n/names';
import { isWallMounted } from '../lib/opening-snap';
import { buildingExportFileName, downloadTextFile, planExportFileName } from '../lib/plan-export/download';
import { printInPopup } from '../lib/plan-export/print-popup';
import { restingParent } from '../lib/stacking';
import { storeyHeight } from '../lib/storeys';
import { ENTRANCE_WALL_ID } from '../lib/street';
import { runSurprise } from '../lib/surprise';
import { countEvent } from '../lib/visit-count';
import { arrangeByZone } from '../lib/zones';
import { InlineIcon } from '../plotcraft/icon';
import { capsTracking } from '../plotcraft/type-floor';
import { PrintPlanControl } from './print-options';
import { ArHandoffButton, ShareQrButton } from './share-qr-entry';
import { focusNoticeAction } from './status-toast';
import { WebXrArEntry } from './webxr-ar-entry';
import type { FurnitureItem } from '../lib/types';

export interface ActionsPanelProps {
  /** Resolves true when the file replaced the current house. */
  onImport(file: File): Promise<boolean>;
  onExportGlb(): void;
  onShareLink(): void;
}

interface PlanFile {
  name: string;
  mime: string;
  text: string;
}

/**
 * Download a plan export whose emitter loads on the click (#589): the SVG
 * and DXF code isn't part of the editor's first load.
 */
function downloadPlanFile(make: () => Promise<PlanFile>): void {
  make().then(
    ({ name, mime, text }) => downloadTextFile(name, mime, text),
    (error: unknown) => {
      console.error('Plan export failed', error);
      notify(translate('aTools.exportFailed'), 'error');
    }
  );
}

/**
 * The nearest control that can hold focus once `asker` is disabled: within
 * its own group first, then anywhere in the panel; the one after it wins a tie.
 */
function usableNeighbour(asker: HTMLElement): HTMLElement | null {
  const group = asker.closest('[data-actions-group]');
  for (const scope of [group, group?.parentElement]) {
    if (!scope) continue;
    const controls = [...scope.querySelectorAll<HTMLElement>('button, a[href]')];
    const at = controls.indexOf(asker);
    const usable = (control: HTMLElement | undefined): control is HTMLElement =>
      control !== undefined && !control.matches(':disabled') && (control.checkVisibility?.() ?? true);
    for (let step = 1; step < controls.length; step++) {
      const after = controls[at + step];
      if (usable(after)) return after;
      const before = controls[at - step];
      if (usable(before)) return before;
    }
  }
  return null;
}

export function ActionsPanel(props: ActionsPanelProps): JSX.Element {
  const t = useT();
  const { layout, activeFloor, activeFloorIndex, actions, isReady, playCue, history } = useRoomEditor();
  const { selectOnly, setSelectedItemId, setExtraSelectedIds } = useSelection();
  const fileInputRef = useRef<HTMLInputElement>(null);
  // The imported file's name: the status line is worded at render, in the language shown.
  const [importedFile, setImportedFile] = useState<string | null>(null);
  // AR (#937): Quick Look where Safari offers it, a USDZ file elsewhere.
  const usdz = useUsdzExport(layout);
  // Game mode leaves the planning exports out (#1028).
  const shows = useToolFilter();

  const hasItems = activeFloor.items.length > 0;
  const buildingHasItems = hasItems || layout.floors.some((floor) => floor.items.length > 0);
  // The porch back wall is structure the reducer keeps on a clear (#357).
  const hasInteriorWalls = (activeFloor.interiorWalls ?? []).some((wall) => wall.id !== ENTRANCE_WALL_ID);
  const allLocked = hasItems && activeFloor.items.every((item) => item.locked === true);
  const multiStorey = layout.floors.length > 1;
  // DXF is CAD: metres whatever the editor shows, and it says so (#725).
  const imperial = useLengthUnit() === 'imperial';
  // EXPLORE never edits the house (#643): the edits here are off, the
  // exports stay.
  const exploring = useExploring();
  const exploreHint = useNotWhileExploring();
  const editHint = exploring ? exploreHint : undefined;

  // A confirmed clear leaves nothing for its own button to do, so the button
  // goes disabled under the focus the question had just handed back to it,
  // and the keyboard would be left on <body>. Focus moves to the nearest
  // Undo of the notice the clear raised, the one step that takes it back, or
  // else to the nearest usable control. Only when a key gave the answer, as
  // in #638: a click must not move focus anywhere.
  const focusOwedBy = useRef<{ asker: HTMLButtonElement; undo: Notice | null } | null>(null);
  useEffect(() => {
    const owed = focusOwedBy.current;
    if (!owed) return;
    focusOwedBy.current = null;
    const { asker, undo } = owed;
    if (!asker.matches(':disabled')) return;
    // Still ours to move: on the dead button, or already dropped to <body>.
    const active = document.activeElement;
    if (active && active !== document.body && active !== asker) return;
    if (undo && focusNoticeAction(undo, asker)) return;
    usableNeighbour(asker)?.focus({ preventScroll: true });
  });
  /** Follow a question from the click that asks it to the edit it allows. */
  const watchAsker = (event: React.MouseEvent<HTMLButtonElement>) => {
    const asker = event.currentTarget;
    // A click made by Enter or Space counts no presses.
    let keyed = event.detail === 0;
    const note = (input: Event) => {
      keyed = input.type === 'keydown';
    };
    document.addEventListener('keydown', note, true);
    document.addEventListener('pointerdown', note, true);
    let before: unknown;
    let undoBefore: Notice | null = null;
    return {
      /** The answer is in: the last input before it says how it was given. */
      answered(): void {
        document.removeEventListener('keydown', note, true);
        document.removeEventListener('pointerdown', note, true);
        // Read after the answer, like the edit itself.
        before = layoutStore.getState().layout;
        undoBefore = newestUndoNotice();
      },
      /** The edit ran; an edit that changed nothing renders nothing, and owes nothing. */
      edited(): void {
        if (!keyed || layoutStore.getState().layout === before) return;
        const undo = newestUndoNotice();
        focusOwedBy.current = { asker, undo: undo !== undoBefore ? undo : null };
      },
    };
  };

  // Doors/windows/cameras must stay on their walls and outdoor items must stay
  // outside the building — organizing them into the room grid tears openings
  // off their cutouts and drags garden items indoors as permanent collisions.
  const organize = (strategy: AutoOrganizeStrategy) => {
    const anchored: FurnitureItem[] = [];
    const movable: FurnitureItem[] = [];
    for (const item of activeFloor.items) {
      // What stands on a surface stays with it: the reducer carries it (#1115).
      if (isWallMounted(item.type) || item.category === 'outdoor' || restingParent(item, activeFloor.items)) anchored.push(item);
      else movable.push(item);
    }
    // The porch, the stairwell holes and the partitions are off limits, as
    // they are to every other placement (#577).
    const context = {
      keepOut: floorKeepOut(layout, activeFloorIndex),
      interiorWalls: activeFloor.interiorWalls,
      storeyHeight: storeyHeight(activeFloor),
    };
    // A floor with zones is arranged room by room (#629).
    const arranged = arrangeByZone(movable, layout.width, layout.height, strategy, { context, zones: activeFloor.zones });
    actions.replaceItems([...anchored, ...arranged]);
  };

  const handleFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    void props.onImport(file).then((imported) => {
      if (imported) setImportedFile(file.name);
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base"><InlineIcon name="gear" />{t('aTools.layoutActions')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <Section title={t('aTools.arrange')}>
          <div className="pc-fit-row pc-arrange-row grid grid-cols-3 gap-1">
            <Button onClick={() => organize('shelf')} disabled={!hasItems || exploring} title={editHint} size="sm" className="text-xs">
              <InlineIcon name="target" />{t('aTools.pack')}
            </Button>
            <Button
              onClick={() => organize('by-category')}
              variant="outline"
              disabled={!hasItems || exploring}
              title={editHint}
              size="sm"
              className="pc-fit-button text-xs"
            >
              <InlineIcon name="tag" />{t('aTools.byCategory')}
            </Button>
            <Button
              onClick={() => organize('by-size')}
              variant="outline"
              disabled={!hasItems || exploring}
              title={editHint}
              size="sm"
              className="pc-fit-button text-xs"
            >
              <InlineIcon name="ruler" />{t('aTools.bySize')}
            </Button>
          </div>
          <Button
            onClick={() => {
              // Surprise replaces the furniture on the floor — never wipe it
              // without asking (#105). Structure and garden stay (#448). It
              // spends what the rest of the building leaves of the budget: the
              // hard budget refuses before asking, the soft one asks before
              // going over (#136, #581).
              const house = layoutStore.getState().layout;
              void runSurprise(house, activeFloorIndex, budgetOf(house), {
                confirm: askConfirm,
                playCue,
                replaceItems: (items) => actions.replaceItems(items),
                // Read again after the question (another tab's version may have landed).
                current: () => layoutStore.getState().layout,
              }).then((replaced) => {
                if (!replaced) return;
                setSelectedItemId(null);
                setExtraSelectedIds(new Set());
              });
            }}
            variant="outline"
            className="w-full text-xs"
            size="sm"
            disabled={exploring}
            title={editHint}
          >
            <InlineIcon name="dice" />{t('aTools.surprise')}
          </Button>
        </Section>

        <Section title={t('aTools.floor')}>
          <div className="pc-fit-row grid grid-cols-2 gap-2">
            <Button
              onClick={() => actions.setLockAll(!allLocked)}
              variant="outline"
              size="sm"
              className="text-xs"
              disabled={!hasItems || exploring}
              title={editHint}
            >
              <InlineIcon name={allLocked ? 'unlock' : 'lock'} />
              {allLocked ? t('aTools.unlockAll') : t('aTools.lockAll')}
            </Button>
            <Button
              onClick={(event) => {
                const asker = watchAsker(event);
                // Same rule as Surprise: never wipe placed furniture without
                // asking (#105, #223).
                void askConfirm({
                  title: t('aTools.clearFloorQuestion'),
                  body: t('aTools.undoBringsThemBack', { note: sellBackNoteFor(layoutStore.getState().layout, activeFloor.items) }),
                  confirmLabel: t('aTools.clearFloorConfirm'),
                  danger: true,
                }).then((ok) => {
                  asker.answered();
                  if (!ok) return;
                  // Read after the answer: another tab's version may have
                  // been adopted while the question was open.
                  const before = layoutStore.getState();
                  const floor = before.layout.floors[before.activeFloorIndex];
                  // Its own undo step, so the toast's Undo takes back just this (#651).
                  history.commitNow();
                  actions.clearItems();
                  const cleared = layoutStore.getState();
                  const gone = removedNames(floor?.items ?? [], cleared.layout.floors[cleared.activeFloorIndex]?.items ?? []);
                  if (gone.length > 0) {
                    notifyWithUndo(removedMessage(gone, floor ? floorLabel(floor) : undefined), { current: () => layoutStore.getState().layout, undo: history.undo });
                  }
                  playCue('remove');
                  selectOnly(null);
                  asker.edited();
                });
              }}
              variant="outline"
              size="sm"
              className="text-xs pc-danger-ink"
              disabled={!hasItems || exploring}
              title={editHint}
            >
              <InlineIcon name="demolish" />{t('aTools.clearFloor')}
            </Button>
          </div>
          <Button
            onClick={(event) => {
              const asker = watchAsker(event);
              void askConfirm({
                title: t('aTools.clearWallsQuestion'),
                body: t('aTools.undoBringsThemBack', { note: '' }),
                confirmLabel: t('aTools.clearWallsConfirm'),
                danger: true,
              }).then((ok) => {
                asker.answered();
                if (!ok) return;
                removeWallsWithNotice(() => actions.clearInteriorWalls(), history, 'all', playCue);
                asker.edited();
              });
            }}
            variant="outline"
            size="sm"
            className="w-full text-xs"
            disabled={!hasInteriorWalls || exploring}
            title={editHint}
          >
            <InlineIcon name="wall" />{t('aTools.clearInteriorWalls')}
          </Button>
        </Section>

        <Section title={t('aTools.exportShare')}>
          <div className="pc-fit-row grid grid-cols-2 gap-2">
            <Button onClick={() => downloadLayoutAsJson(layout)} variant="outline" size="sm" className="text-xs">
              <InlineIcon name="save" />JSON
            </Button>
            <Button
              onClick={() => fileInputRef.current?.click()}
              variant="outline"
              size="sm"
              className="text-xs"
              disabled={exploring}
              title={editHint}
            >
              <InlineIcon name="folder" />{t('aTools.importFile')}
            </Button>
            {/* The inventory lists every floor's items, so it is gated on
                the building having any, not just this floor (#430). */}
            {shows('inventoryCsv') && (
            <Button
              onClick={() => downloadInventoryCsv(layout)}
              variant="outline"
              size="sm"
              className="text-xs"
              disabled={!buildingHasItems}
              title={t('aTools.csvHint')}
            >
              <InlineIcon name="chart" />CSV
            </Button>
            )}
            {shows('scheduleCsv') && (
            <Button
              onClick={() => downloadScheduleCsv(layout)}
              variant="outline"
              size="sm"
              className="text-xs"
              disabled={!buildingHasItems}
              title={t('aTools.scheduleHint')}
            >
              <InlineIcon name="list" />{t('aTools.schedule')}
            </Button>
            )}
            {shows('exportGlb') && (
            <Button
              onClick={props.onExportGlb}
              variant="outline"
              size="sm"
              className="text-xs"
              disabled={!isReady}
              title={t('aTools.glbHint')}
            >
              <InlineIcon name="box" />GLB
            </Button>
            )}
            {/* The plan exports of the active floor (#230). Not gated on
                hasItems: the walls, openings and zones alone are a valid
                plan — the blueprint included (#437). The SVG lists the
                floor's items under the plan (#424). */}
            {shows('printBlueprint') && (
            <Button
              onClick={() =>
                printInPopup('blueprint', async () => {
                  const { writeBlueprint } = await import('../lib/blueprint');
                  return (popup) => writeBlueprint(popup, layout, activeFloor);
                })
              }
              variant="outline"
              size="sm"
              className="text-xs"
            >
              <InlineIcon name="printer" />{t('aTools.print')}
            </Button>
            )}
            {shows('exportSvg') && (
            <Button
              onClick={() =>
                downloadPlanFile(async () => ({
                  name: planExportFileName(layout, activeFloor, 'svg'),
                  mime: 'image/svg+xml',
                  text: (await import('../lib/plan-export/svg')).layoutToSvg(layout, activeFloor, {
                    schedule: true,
                    openingDimensions: true,
                  }),
                }))
              }
              variant="outline"
              size="sm"
              className="text-xs"
              title={multiStorey ? t('aTools.svgFloorHint') : t('aTools.svgPlanHint')}
            >
              <InlineIcon name="painting" />SVG
            </Button>
            )}
            {shows('exportDxf') && (
            <Button
              onClick={() =>
                downloadPlanFile(async () => ({
                  name: planExportFileName(layout, activeFloor, 'dxf'),
                  mime: 'application/dxf',
                  text: (await import('../lib/plan-export/dxf')).layoutToDxf(layout, activeFloor, { openingDimensions: true }),
                }))
              }
              variant="outline"
              size="sm"
              className="text-xs"
              title={
                multiStorey
                  ? t(imperial ? 'aTools.dxfFloorHintImperial' : 'aTools.dxfFloorHint')
                  : t(imperial ? 'aTools.dxfPlanHintImperial' : 'aTools.dxfPlanHint')
              }
            >
              <InlineIcon name="ruler" />DXF
            </Button>
            )}
            {/* The whole building at one scale (#405): floors stacked down
                one SVG, side by side in one DXF on the same layers. */}
            {multiStorey && shows('exportSvg') && shows('exportDxf') && (
              <>
                <Button
                  onClick={() =>
                    downloadPlanFile(async () => ({
                      name: buildingExportFileName(layout, 'svg'),
                      mime: 'image/svg+xml',
                      text: (await import('../lib/plan-export/svg')).buildingToSvg(layout, {
                        schedule: true,
                        openingDimensions: true,
                      }),
                    }))
                  }
                  variant="outline"
                  size="sm"
                  className="text-xs"
                  title={t('aTools.svgAllHint')}
                >
                  <InlineIcon name="painting" />{t('aTools.svgAll')}
                </Button>
                <Button
                  onClick={() =>
                    downloadPlanFile(async () => ({
                      name: buildingExportFileName(layout, 'dxf'),
                      mime: 'application/dxf',
                      text: (await import('../lib/plan-export/dxf')).buildingToDxf(layout, { openingDimensions: true }),
                    }))
                  }
                  variant="outline"
                  size="sm"
                  className="text-xs"
                  title={t(imperial ? 'aTools.dxfAllHintImperial' : 'aTools.dxfAllHint')}
                >
                  <InlineIcon name="ruler" />{t('aTools.dxfAll')}
                </Button>
              </>
            )}
            {/* The house at 1:50 for AR (#937): Quick Look on iPhone and iPad
                opens from the player's own tap on a real rel="ar" link, once
                the model is built; elsewhere one tap saves the file. */}
            {usdz.state.kind === 'ready' ? (
              <a
                rel="ar"
                href={usdz.state.url}
                download={usdz.state.fileName}
                // Counted only (#1037): Quick Look opens from the tap itself.
                onClick={() => countEvent('ar-view')}
                // Only iPhone and iPad show it: as tall as the drawer's touch buttons (44px).
                className={buttonVariants({ variant: 'outline', size: null, className: 'col-span-2 h-11 gap-2 px-3 text-xs' })}
              >
                {/* Quick Look needs an <img> first child; a static export has no image optimiser. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={usdz.state.image} alt="" width={14} height={14} />
                {t('aTools.openInAr')}
              </a>
            ) : (
              <Button
                onClick={usdz.build}
                variant="outline"
                size="sm"
                // The file is for a desktop or tablet: a phone that can't open AR gets no button (.pc-usdz-file).
                className={usdz.arView ? 'col-span-2 text-xs' : 'pc-usdz-file col-span-2 text-xs'}
                // A second tap while it builds is ignored (the hook's guard): disabling would drop focus.
                disabled={!isReady}
                aria-busy={usdz.state.kind === 'building'}
                title={t('aTools.usdzHint')}
              >
                {usdz.state.kind !== 'building' && <InlineIcon name={usdz.arView ? 'phone' : 'box'} />}
                {usdz.state.kind === 'building' ? t('aTools.preparing') : usdz.arView ? t('aTools.viewInAr') : t('aTools.downloadUsdz')}
              </Button>
            )}
            {/* AR on Android (#1119): WebXR, where Quick Look isn't. */}
            {!usdz.arView && <WebXrArEntry />}
            <ArHandoffButton arView={usdz.arView} />
            {/* Print to scale with paper / scale / floor options (#435, #405). */}
            {shows('printToScale') && <PrintPlanControl />}
            <Button onClick={props.onShareLink} variant="outline" size="sm" className="col-span-2 text-xs">
              <InlineIcon name="link" />{t('aTools.link')}
            </Button>
            <ShareQrButton />
          </div>
          {importedFile !== null && (
            <p role="status" className="text-xs text-muted-foreground">
              {t('aTools.imported', { file: importedFile })}
            </p>
          )}
        </Section>

        <input ref={fileInputRef} type="file" accept=".json" onChange={handleFile} className="hidden" />
      </CardContent>
    </Card>
  );
}

interface SectionProps {
  title: string;
  children: React.ReactNode;
}

function Section({ title, children }: SectionProps): JSX.Element {
  return (
    <div className="space-y-2" data-actions-group="">
      <p className="text-[10px] uppercase text-muted-foreground font-semibold" style={{ letterSpacing: capsTracking(0.05) }}>{title}</p>
      {children}
    </div>
  );
}
