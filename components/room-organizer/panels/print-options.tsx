'use client';

import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useRoomEditor } from '../contexts';
import { useT } from '../hooks/use-t';
import { printInPopup } from '../lib/plan-export/print-popup';
import {
  DEFAULT_PRINT_OPTIONS,
  PAPER_SIZES,
  printScaleLabel,
  resolvePrintScale,
  SCALE_DENOMINATORS,
  type PaperSize,
  type PrintOptions,
  type PrintOrientation,
} from '../lib/plan-export/print-scale';
import { InlineIcon } from '../plotcraft/icon';
import { CutoutsPrintButton } from './cutouts-print-button';

/**
 * The print-to-scale button and its options (#435, #405, #424): paper,
 * orientation, scale, whether items outside the walls are drawn, an item
 * schedule, and every floor at once.
 * The button folds the options open under it; their Print button opens the
 * popup, inside that click's user gesture. Renders two cells of the Export
 * grid, each spanning both columns.
 */
export function PrintPlanControl(): JSX.Element {
  const t = useT();
  const { layout, activeFloor } = useRoomEditor();
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<PrintOptions>(DEFAULT_PRINT_OPTIONS);
  const id = useId();
  const formId = `${id}-form`;
  const multiStorey = layout.floors.length > 1;
  // A single-storey house has nothing else to print; don't carry a stale
  // "every floor" from before a floor was removed.
  const effective: PrintOptions = multiStorey ? options : { ...options, allFloors: false };
  // Cheap (a bounds pass over the items): recomputed each render while open.
  const scale = open ? resolvePrintScale(layout, activeFloor, effective) : null;

  const patch = (next: Partial<PrintOptions>): void => setOptions((current) => ({ ...current, ...next }));

  return (
    <>
      <Button
        onClick={() => setOpen((value) => !value)}
        variant="outline"
        size="sm"
        className="col-span-2 text-xs"
        aria-expanded={open}
        aria-controls={formId}
      >
        <InlineIcon name="printer" />{t('panelsBHouse.printButton')}
      </Button>
      {open && (
        <div id={formId} role="group" aria-label={t('panelsBHouse.printOptions')} className="col-span-2 space-y-2 rounded-md border p-2">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor={`${id}-paper`} className="text-xs">
                {t('panelsBHouse.paper')}
              </Label>
              <Select
                id={`${id}-paper`}
                className="h-8 text-xs"
                value={effective.paper}
                onValueChange={(value) => patch({ paper: value as PaperSize })}
              >
                {PAPER_SIZES.map((paper) => (
                  <option key={paper} value={paper}>
                    {paper}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${id}-orientation`} className="text-xs">
                {t('panelsBHouse.orientation')}
              </Label>
              <Select
                id={`${id}-orientation`}
                className="h-8 text-xs"
                value={effective.orientation}
                onValueChange={(value) => patch({ orientation: value as PrintOrientation | 'auto' })}
              >
                <option value="auto">{t('panelsBHouse.orientationAuto')}</option>
                <option value="portrait">{t('panelsBHouse.portrait')}</option>
                <option value="landscape">{t('panelsBHouse.landscape')}</option>
              </Select>
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-scale`} className="text-xs">
              {t('panelsBHouse.scale')}
            </Label>
            <Select
              id={`${id}-scale`}
              className="h-8 text-xs"
              value={String(effective.denominator)}
              onValueChange={(value) => patch({ denominator: value === 'auto' ? 'auto' : Number(value) })}
            >
              <option value="auto">{t('panelsBHouse.scaleAuto')}</option>
              {SCALE_DENOMINATORS.map((denominator) => (
                <option key={denominator} value={String(denominator)}>
                  1:{denominator}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <input
              id={`${id}-outdoor`}
              type="checkbox"
              checked={effective.includeOutdoor}
              onChange={(event) => patch({ includeOutdoor: event.target.checked })}
              className="h-4 w-4 rounded border-gray-300"
            />
            <Label htmlFor={`${id}-outdoor`} className="cursor-pointer text-xs">
              {t('panelsBHouse.includeOutdoor')}
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <input
              id={`${id}-schedule`}
              type="checkbox"
              checked={effective.schedule}
              onChange={(event) => patch({ schedule: event.target.checked })}
              className="h-4 w-4 rounded border-gray-300"
            />
            <Label htmlFor={`${id}-schedule`} className="cursor-pointer text-xs">
              {t('panelsBHouse.itemSchedule')}
            </Label>
          </div>
          {multiStorey && (
            <div className="flex items-center gap-2">
              <input
                id={`${id}-floors`}
                type="checkbox"
                checked={effective.allFloors}
                onChange={(event) => patch({ allFloors: event.target.checked })}
                className="h-4 w-4 rounded border-gray-300"
              />
              <Label htmlFor={`${id}-floors`} className="cursor-pointer text-xs">
                {t('panelsBHouse.everyFloor')}
              </Label>
            </div>
          )}
          {/* amber-400 on the drawer's dark card is 9.6:1 (WCAG AA needs 4.5:1). */}
          {scale && (
            <p className={`text-xs ${scale.fits ? 'text-muted-foreground' : 'text-amber-400'}`} aria-live="polite">
              {printScaleLabel(scale)}
            </p>
          )}
          <Button
            onClick={() =>
              printInPopup('plan', async () => {
                // The print document and the SVG emitter load on the click (#589).
                const { writePlanPrint } = await import('../lib/plan-export/print');
                return (popup) => writePlanPrint(popup, layout, activeFloor, effective);
              })
            }
            size="sm"
            className="w-full text-xs"
          >
            {t('panelsBHouse.print')}
          </Button>
          <CutoutsPrintButton options={effective} />
        </div>
      )}
    </>
  );
}
