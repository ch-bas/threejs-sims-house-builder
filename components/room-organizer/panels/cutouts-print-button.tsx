'use client';

import { Button } from '@/components/ui/button';
import { useLengthUnit, useRoomEditor, useSelection } from '../contexts';
import { useT } from '../hooks/use-t';
import { cutoutItems, cutoutsDocument } from '../lib/plan-export/cutouts';
import { printInPopup, printWhenLoaded } from '../lib/plan-export/print-popup';
import { printableArea, printedFloor, resolvePrint, sheetMm, shrinkFactor, type PrintOptions } from '../lib/plan-export/print-scale';
import { InlineIcon } from '../plotcraft/icon';

/**
 * "Print furniture cut-outs" (#1126), inside the print-to-scale options: the
 * selected items' footprints, or every item on the floors the plan prints,
 * on the same paper and at the same scale as the plan.
 */
export function CutoutsPrintButton({ options }: { options: PrintOptions }): JSX.Element {
  const t = useT();
  const unit = useLengthUnit();
  const { layout, activeFloor } = useRoomEditor();
  const { selectedItemId, extraSelectedIds } = useSelection();
  const selectedIds = new Set([...(selectedItemId ? [selectedItemId] : []), ...extraSelectedIds]);
  const selected = cutoutItems(activeFloor.items.filter((item) => selectedIds.has(item.id)));
  const floors = options.allFloors ? layout.floors : [activeFloor];
  const items = selected.length > 0 ? selected : cutoutItems(floors.flatMap((floor) => printedFloor(layout, floor, options.includeOutdoor).items));
  const hint = items.length === 0 ? t('takeoff.cutoutsNone') : selected.length > 0 ? t('takeoff.cutoutsHintSelected') : t('takeoff.cutoutsHintAll');

  return (
    <Button
      variant="outline"
      size="sm"
      className="w-full text-xs"
      disabled={items.length === 0}
      title={hint}
      onClick={() =>
        printInPopup('cutouts', () =>
          Promise.resolve((popup: Window) => {
            const { scale, contentWidthM, contentHeightM } = resolvePrint(layout, activeFloor, options);
            // The plan's own shrink when it doesn't fit the paper, so the pieces match it.
            const shrink = shrinkFactor(sheetMm(contentWidthM, contentHeightM, scale.denominator), printableArea(scale.paper, scale.orientation));
            popup.document.write(cutoutsDocument(layout, items, scale, unit, shrink));
            popup.document.close();
            printWhenLoaded(popup);
          })
        )
      }
    >
      <InlineIcon name="printer" />
      {t('takeoff.cutoutsButton')}
    </Button>
  );
}
