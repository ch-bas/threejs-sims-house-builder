import { useCallback, useRef, type MutableRefObject, type RefObject } from 'react';
import { notify } from '../lib/editor-notices';
import {
  downloadCanvasAsPng,
  downloadLayoutAsGlb,
  readHouseFile,
} from '../lib/file-io';
import { t } from '../lib/i18n';
import { shownHouseName } from '../lib/i18n/names';
import { exportFileName } from '../lib/plan-export/download';
import { resolvePlanImage } from '../lib/plan-image-ref';
import { confirmReplace, snapshotBeforeReplace } from '../lib/restore-point';
import { encodeShareUrl } from '../lib/share';
import {
  browserFileChannels,
  browserShareChannels,
  deliverHouseFile,
  deliverShareLink,
  houseFile,
} from '../lib/share-delivery';
import { countEvent } from '../lib/visit-count';
import { renderStill } from '../three/settled-frame';
import { markLayoutLoaded } from './use-achievements';
import { markFirstStep } from './use-first-steps';
import { layoutStore } from './use-layout-store';
import type { LayoutActions } from './use-layout-state';
import type { RoomLayout } from '../lib/types';
import type * as ThreeNS from 'three';

export interface UseImportExportParams {
  layout: RoomLayout;
  /** Names a 2D screenshot after the floor it shows (#427). */
  activeFloorName: string;
  actions: LayoutActions;
  /**
   * `history.commitNow`: a load is a discrete step, so an edit still inside
   * the debounce window keeps an undo entry of its own (#555).
   */
  commitHistoryNow(): void;
  view2D: boolean;
  canvasRef: RefObject<HTMLCanvasElement>;
  canvas2DRef: RefObject<HTMLCanvasElement | null>;
  rendererRef: MutableRefObject<ThreeNS.WebGLRenderer | null>;
  sceneRef: MutableRefObject<ThreeNS.Scene | null>;
  cameraRef: MutableRefObject<ThreeNS.PerspectiveCamera | null>;
  /** Runs after a successful JSON import (e.g. clear the selection). */
  onImported(): void;
}

export interface UseImportExportResult {
  handleScreenshot(): void;
  handleExportGlb(): Promise<void>;
  handleShareLink(): Promise<void>;
  /** Resolves true when the file replaced the current house. */
  handleImport(file: File): Promise<boolean>;
}

/** Put a house file's images in the image store and say if some didn't make it (#1111). */
async function adoptFileImages(images: unknown): Promise<void> {
  const adopted = await import('../lib/user-image-store')
    .then(({ adoptUserImages }) => adoptUserImages(images))
    .catch(() => ({ stored: 0, sessionOnly: 0, refused: 1 }));
  if (adopted.refused > 0) notify(t('photos.importRefused'), 'error');
  else if (adopted.sessionOnly > 0) notify(t('photos.importSessionOnly'), 'info');
}

export function useImportExport({
  layout,
  activeFloorName,
  actions,
  commitHistoryNow,
  view2D,
  canvasRef,
  canvas2DRef,
  rendererRef,
  sceneRef,
  cameraRef,
  onImported,
}: UseImportExportParams): UseImportExportResult {
  const handleScreenshot = useCallback(() => {
    const canvas = view2D ? canvas2DRef.current : canvasRef.current;
    if (!canvas) return;
    // The renderer runs without preserveDrawingBuffer, so render a fresh
    // frame synchronously — the buffer is valid within the same task.
    if (!view2D && rendererRef.current && sceneRef.current && cameraRef.current) {
      // The settled frame (#760) where the tier draws one.
      renderStill(rendererRef.current, sceneRef.current, cameraRef.current);
    }
    // The plan shows one floor, so its file says which (#427). It is
    // transparent outside the house — the lawn is the canvas's CSS
    // background — so paint that behind it (#391).
    const fileName = view2D ? exportFileName(layout.name, 'png', activeFloorName) : exportFileName(layout.name, 'png');
    const background = view2D ? getComputedStyle(canvas).backgroundColor : undefined;
    void downloadCanvasAsPng(canvas, fileName, background).then((ok) => {
      if (!ok) notify(t('notices.screenshotFailed'), 'error');
    });
  }, [view2D, layout.name, activeFloorName, canvasRef, canvas2DRef, rendererRef, sceneRef, cameraRef]);

  // The whole building from the layout, whatever the view shows (#373).
  const handleExportGlb = useCallback(async () => {
    try {
      await downloadLayoutAsGlb(layout);
    } catch (exportError) {
      notify(exportError instanceof Error ? exportError.message : t('notices.glbFailed'), 'error');
    }
  }, [layout]);

  // A second tap while the sheet opens would fail, and read as a refusal.
  const sharing = useRef(false);
  const handleShareLink = useCallback(async () => {
    if (sharing.current) return;
    sharing.current = true;
    const origin = window.location.origin + window.location.pathname;
    // Nothing is awaited before this: the delivery starts inside the tap.
    const outcome = await deliverShareLink(encodeShareUrl(layout, origin), browserShareChannels()).finally(() => {
      sharing.current = false;
    });
    // The link left the page, or is there to copy: shared, as First steps count it (#721).
    if (outcome.kind !== 'cancelled' && outcome.kind !== 'too-large') {
      markFirstStep('share');
      countEvent('share-link');
    }
    // When the link can't carry the whole house, the notice offers the file
    // that does (#934): the share sheet where it takes files, else a download.
    const channels = browserFileChannels();
    const fileAction = {
      action: {
        label: t(channels.shareFile ? 'notices.shareFileButton' : 'notices.downloadFileButton'),
        name: channels.shareFile ? t('notices.shareFileName') : t('notices.downloadFileName'),
        run: () => {
          // Called in the click: the sheet opens inside the tap.
          void deliverHouseFile(houseFile(layout), channels).then((sent) => {
            if (sent === 'shared') notify(t('notices.houseFileSent'), 'success');
          });
        },
      },
    };
    switch (outcome.kind) {
      case 'cancelled':
        return;
      case 'too-large':
        notify(
          channels.shareFile ? t('notices.tooLargeShareFile') : t('notices.tooLargeDownloadFile'),
          'error',
          fileAction
        );
        return;
      case 'shared':
        if (outcome.strippedFloorPlan) notify(t('notices.linkSentPlanLeftOut'), 'success', fileAction);
        else notify(t('notices.linkSent'), 'success');
        return;
      case 'copied':
        if (outcome.strippedFloorPlan) notify(t('notices.linkCopiedPlanLeftOut'), 'success', fileAction);
        else notify(t('notices.linkCopied'), 'success');
        return;
      case 'manual': {
        // Nothing took it: hand the link over to copy by hand.
        // The notice and its link stay until the sheet has really taken it.
        const { url, share } = outcome;
        notify(t('notices.copyLink'), 'info', {
          copyText: url,
          ...(share
            ? {
                action: {
                  label: t('notices.shareAction'),
                  name: t('notices.shareActionName'),
                  keepOpen: true as const,
                  run: () =>
                    share().then(
                      () => {
                        notify(t('notices.linkSent'), 'success');
                        return true;
                      },
                      () => false
                    ),
                },
              }
            : {}),
        });
      }
    }
  }, [layout]);

  const handleImport = useCallback(
    async (file: File) => {
      try {
        // A file naming its floor-plan image by ref (a stored house's raw
        // download) gets it from this browser's image store, if it is there (#936).
        const read = await readHouseFile(file);
        const next = await resolvePlanImage(read.layout);
        if (!(await confirmReplace(layout, { title: t('notices.replaceTitleImported', { name: shownHouseName(next.name, next.commission, next.challenge, next.cozy) }) }))) return false;
        // The images the file carries (#1111) are kept only once the house is to open.
        if (read.images !== undefined) await adoptFileImages(read.images);
        // The house on screen after the answer, not when it asked.
        snapshotBeforeReplace(layoutStore.getState().layout);
        commitHistoryNow();
        actions.applyLayout(next);
        markLayoutLoaded();
        onImported();
        return true;
      } catch (importError) {
        const message =
          importError instanceof Error
            ? t('notices.importFailedBecause', { reason: importError.message })
            : t('notices.importFailed');
        notify(message, 'error');
        return false;
      }
    },
    [layout, actions, commitHistoryNow, onImported]
  );

  return { handleScreenshot, handleExportGlb, handleShareLink, handleImport };
}
