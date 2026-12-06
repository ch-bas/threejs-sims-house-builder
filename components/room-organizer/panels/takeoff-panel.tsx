'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useLengthUnit, useRoomEditor } from '../contexts';
import { useExploring, useNotWhileExploring } from '../hooks/use-exploring';
import { useT } from '../hooks/use-t';
import { announce } from '../lib/announce';
import { areaUnitSymbol, formatMoney, localiseDecimal, type LengthUnit } from '../lib/format';
import { floorLabel } from '../lib/i18n/names';
import { printInPopup } from '../lib/plan-export/print-popup';
import { houseTakeoff, type TakeoffLine } from '../lib/takeoff';
import { MATERIAL_UNIT, RATE_LIMITS, TAKEOFF_MATERIALS, withTakeoffRates, type TakeoffMaterial, type TakeoffRatesEdit } from '../lib/takeoff-rates';
import {
  coverageFromUnit,
  coverageInUnit,
  downloadTakeoffCsv,
  formatQuantity,
  lineRoomLabel,
  materialLabel,
  parseRate,
  priceFromUnit,
  priceInUnit,
  unitSymbol,
  writeTakeoffSheet,
} from '../lib/takeoff-sheet';
import { InlineIcon } from '../plotcraft/icon';

/** A number as an input shows it: at most two decimals, the shown decimal mark. */
function inputText(value: number): string {
  return localiseDecimal(String(Math.round(value * 100) / 100));
}

interface RateInputProps {
  label: string;
  value: number;
  disabled: boolean;
  hint: string | undefined;
  onCommit(value: number): void;
}

/**
 * A rate typed in place: committed on blur or Enter, so a price typed digit
 * by digit is one undo step; Escape or a non-number puts the stored value back.
 */
function RateInput({ label, value, disabled, hint, onCommit }: RateInputProps): JSX.Element {
  const id = useId();
  const [text, setText] = useState(() => inputText(value));
  useEffect(() => setText(inputText(value)), [value]);
  const commit = (): void => {
    const typed = parseRate(text);
    if (typed !== null && typed !== Math.round(value * 100) / 100) onCommit(typed);
    // The stored value, as stored: a clamped or refused entry shows what holds (a change arrives through `value`).
    setText(inputText(value));
  };
  return (
    <div className="flex items-center justify-between gap-2">
      <Label htmlFor={id} className="text-xs font-normal text-muted-foreground">
        {label}
      </Label>
      <Input
        id={id}
        type="text"
        inputMode="decimal"
        className="h-7 w-20 shrink-0 px-2 text-right text-xs"
        value={text}
        disabled={disabled}
        title={hint}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.repeat) return;
          if (event.key === 'Enter') commit();
          // Escape takes back an edit first (the drawer leaves it alone); with none, it closes the drawer.
          if (event.key === 'Escape' && text !== inputText(value)) {
            event.preventDefault();
            setText(inputText(value));
          }
        }}
      />
    </div>
  );
}

/** One line under its room: material, measured → to buy, cost. */
function LineRow({ line, unit }: { line: TakeoffLine; unit: LengthUnit }): JSX.Element {
  const measuredUnit = line.surface === 'skirting' ? 'm' : 'm2';
  const measured = formatQuantity(line.measured, measuredUnit, unit);
  const toBuy = formatQuantity(line.quantity, line.unit, unit);
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="min-w-0 text-muted-foreground">{materialLabel(line.material)}</span>
      <span className="shrink-0 text-right font-medium">
        {measured === toBuy ? measured : `${measured} → ${toBuy}`} · {formatMoney(line.cost)}
      </span>
    </div>
  );
}

/**
 * The materials estimate (#1105), under Statistics: per room floor area,
 * net wall area, skirting, coverings with the cutting allowance and paint
 * litres, priced at the house's own rates, with a total, a CSV and a
 * printable sheet. Always called an estimate.
 */
export function TakeoffPanel(): JSX.Element {
  const t = useT();
  const unit = useLengthUnit();
  // The held editor: a closed drawer pays nothing on an edit.
  const { layout, actions } = useRoomEditor();
  const exploring = useExploring();
  const exploreHint = useNotWhileExploring();
  const hint = exploring ? exploreHint : undefined;
  const takeoff = useMemo(() => houseTakeoff(layout), [layout]);
  const several = layout.floors.length > 1;

  const groups = useMemo(() => {
    const byKey = new Map<string, { key: string; floorIndex: number; label: string; lines: TakeoffLine[] }>();
    for (const line of takeoff.lines) {
      const key = `${line.floorIndex}:${line.roomNumber}`;
      const group = byKey.get(key) ?? { key, floorIndex: line.floorIndex, label: lineRoomLabel(line), lines: [] };
      group.lines.push(line);
      byKey.set(key, group);
    }
    return [...byKey.values()];
  }, [takeoff]);

  const rates = takeoff.rates;
  // A rate edit is one reducer step; the new total is said once, not live on every repaint.
  const setRates = (edit: TakeoffRatesEdit | null): void => {
    const next = withTakeoffRates(layout, edit);
    if (next === layout) return;
    actions.setTakeoffRates(edit);
    announce(t('takeoff.totalSaid', { amount: formatMoney(houseTakeoff(next).total) }), { tag: 'takeoff-total' });
  };
  const priceUnit = (material: TakeoffMaterial): string => unitSymbol(MATERIAL_UNIT[material], unit);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          <InlineIcon name="ruler" />
          {t('takeoff.title')}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-xs">
        <p className="text-muted-foreground">{t('takeoff.estimateNote')}</p>
        {groups.length === 0 && <p>{t('takeoff.nothingToMeasure')}</p>}
        {groups.map((group, index) => (
          <div key={group.key} className="space-y-0.5">
            {several && groups[index - 1]?.floorIndex !== group.floorIndex && (
              <p className="pt-1 font-semibold">{floorLabel(layout.floors[group.floorIndex] ?? { name: '' })}</p>
            )}
            <p className="font-medium">{group.label}</p>
            {group.lines.map((line) => (
              <LineRow key={`${line.surface}:${line.material}`} line={line} unit={unit} />
            ))}
          </div>
        ))}
        <div className="flex items-baseline justify-between border-t pt-2 font-semibold">
          <span>{t('takeoff.total')}</span>
          <span>{formatMoney(takeoff.total)}</span>
        </div>

        <details className="rounded-md border p-2">
          <summary className="cursor-pointer font-medium">{t('takeoff.rates')}</summary>
          <div className="mt-2 space-y-1.5">
            <RateInput
              label={t('takeoff.coverage', { unit: areaUnitSymbol(unit) })}
              value={coverageInUnit(rates.coverage, unit)}
              disabled={exploring}
              hint={hint}
              onCommit={(value) => setRates({ coverage: coverageFromUnit(value, unit) })}
            />
            <RateInput
              label={t('takeoff.coats')}
              value={rates.coats}
              disabled={exploring}
              hint={hint}
              onCommit={(value) => setRates({ coats: value })}
            />
            <RateInput
              label={t('takeoff.waste')}
              value={rates.waste}
              disabled={exploring}
              hint={hint}
              onCommit={(value) => setRates({ waste: value })}
            />
            {TAKEOFF_MATERIALS.map((material) => (
              <RateInput
                key={material}
                label={t('takeoff.priceLabel', { material: materialLabel(material), unit: priceUnit(material) })}
                value={priceInUnit(rates.prices[material], material, unit)}
                disabled={exploring}
                hint={hint}
                onCommit={(value) =>
                  setRates({
                    prices: { [material]: Math.min(RATE_LIMITS.price.max, priceFromUnit(value, material, unit)) },
                  })
                }
              />
            ))}
            <Button
              variant="outline"
              size="sm"
              className="w-full text-xs"
              disabled={exploring || layout.takeoff === undefined}
              title={hint}
              onClick={() => setRates(null)}
            >
              {t('takeoff.resetRates')}
            </Button>
          </div>
        </details>

        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            size="sm"
            className="text-xs"
            disabled={groups.length === 0}
            title={t('takeoff.csvHint')}
            onClick={() => downloadTakeoffCsv(layout)}
          >
            <InlineIcon name="chart" />
            CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="text-xs"
            disabled={groups.length === 0}
            title={t('takeoff.printEstimateHint')}
            onClick={() =>
              printInPopup('estimate', () => Promise.resolve((popup: Window) => writeTakeoffSheet(popup, layout, unit)))
            }
          >
            <InlineIcon name="printer" />
            {t('takeoff.print')}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
