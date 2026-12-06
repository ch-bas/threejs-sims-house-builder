'use client';

import { useEffect, useId, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useEditorViewActions, useRoomEditor, useViewSettings } from '../contexts';
import { useExploring, useNotWhileExploring } from '../hooks/use-exploring';
import { type MessageId, useT } from '../hooks/use-t';
import { formatDayOfYear, formatSolarClock } from '../lib/format';
import {
  DAYS_IN_YEAR,
  MAX_LATITUDE,
  SITE_CITIES,
  SITE_CITY_LATITUDES,
  dayOfYearOf,
  isSiteCity,
  sunDay,
  type SiteCity,
} from '../lib/solar';
import { InlineIcon } from '../plotcraft/icon';
import type { SunSite } from '../lib/types';

const CITY_LABELS: Record<SiteCity, MessageId> = {
  oslo: 'sun.cityOslo',
  london: 'sun.cityLondon',
  berlin: 'sun.cityBerlin',
  paris: 'sun.cityParis',
  madrid: 'sun.cityMadrid',
  istanbul: 'sun.cityIstanbul',
  newYork: 'sun.cityNewYork',
  mexicoCity: 'sun.cityMexicoCity',
  saoPaulo: 'sun.citySaoPaulo',
  capeTown: 'sun.cityCapeTown',
  delhi: 'sun.cityDelhi',
  beijing: 'sun.cityBeijing',
  tokyo: 'sun.cityTokyo',
  jakarta: 'sun.cityJakarta',
  sydney: 'sun.citySydney',
};

/** The select's value for a latitude typed by hand. */
const OWN_LATITUDE = '';

/** A site without its city: the latitude no longer is the city's. */
function withoutCity(site: SunSite): SunSite {
  const { city: _city, ...rest } = site;
  return rest;
}

interface DegreeFieldProps {
  id: string;
  value: number;
  min: number;
  max: number;
  onCommit(value: number): void;
}

/** A number of degrees, committed on Enter or leaving the field; anything unreadable puts the value back. */
function DegreeField({ id, value, min, max, onCommit }: DegreeFieldProps): JSX.Element {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const parsed = Number.parseFloat(draft.replace(',', '.'));
    if (!Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    onCommit(Math.max(min, Math.min(max, parsed)));
    // The site stores the value cleaned (rounded, the bearing wrapped): when
    // that leaves it as it was, no new value comes back to reset the text.
    setDraft(String(value));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.repeat) return;
    if (event.key === 'Enter') commit();
  };
  return (
    <Input
      id={id}
      type="number"
      inputMode="decimal"
      min={min}
      max={max}
      step={id.endsWith('bearing') ? 1 : 0.1}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={onKeyDown}
      className="h-8 text-xs"
    />
  );
}

/**
 * The true sun (#1106): where the lot is, which way the street faces, and
 * the sun-hours overlay. Off, the house keeps the stylised sun exactly as
 * before; the date slider sits with the hour (`SunDateSlider`).
 */
export function SunSitePanel(): JSX.Element {
  const { layout, actions } = useRoomEditor();
  const t = useT();
  const view = useViewSettings('showSunHours');
  const { setView } = useEditorViewActions();
  const switchId = useId();
  const hoursId = useId();
  const cityId = useId();
  const latitudeId = `${useId()}-latitude`;
  const bearingId = `${useId()}-bearing`;
  const site = layout.sunSite;
  const showHours = view.showSunHours === true;

  const start = () =>
    actions.setSunSite({ latitude: SITE_CITY_LATITUDES.london, bearing: 0, day: dayOfYearOf(new Date()), city: 'london' });
  const day = site ? sunDay(site.latitude, site.day) : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base"><InlineIcon name="sun" />{t('sun.title')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <Label id={switchId} className="text-xs">{t('sun.trueSun')}</Label>
          <Button
            variant={site ? 'default' : 'outline'}
            size="sm"
            className="text-xs"
            role="switch"
            aria-checked={site !== undefined}
            aria-labelledby={switchId}
            onClick={() => (site ? actions.setSunSite(null) : start())}
          >
            {site ? t('panelsBBuild.on') : t('panelsBBuild.off')}
          </Button>
        </div>
        {!site && <p className="text-[10px] text-muted-foreground" role="note">{t('sun.offNote')}</p>}
        {site && (
          <>
            <div>
              <Label htmlFor={cityId} className="text-xs">{t('sun.city')}</Label>
              <Select
                id={cityId}
                value={site.city !== undefined && isSiteCity(site.city) ? site.city : OWN_LATITUDE}
                onValueChange={(value) => {
                  if (isSiteCity(value)) actions.setSunSite({ ...site, latitude: SITE_CITY_LATITUDES[value], city: value });
                  else actions.setSunSite(withoutCity(site));
                }}
                className="text-xs"
              >
                <option value={OWN_LATITUDE}>{t('sun.cityCustom')}</option>
                {SITE_CITIES.map((city) => (
                  <option key={city} value={city}>{t(CITY_LABELS[city])}</option>
                ))}
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label htmlFor={latitudeId} className="text-xs">{t('sun.latitude')}</Label>
                <DegreeField
                  id={latitudeId}
                  value={site.latitude}
                  min={-MAX_LATITUDE}
                  max={MAX_LATITUDE}
                  onCommit={(latitude) => {
                    if (latitude !== site.latitude) actions.setSunSite({ ...withoutCity(site), latitude });
                  }}
                />
              </div>
              <div>
                <Label htmlFor={bearingId} className="text-xs">{t('sun.bearing')}</Label>
                <DegreeField
                  id={bearingId}
                  value={site.bearing}
                  min={-360}
                  max={720}
                  onCommit={(bearing) => actions.setSunSite({ ...site, bearing })}
                />
              </div>
            </div>
            <p className="text-[10px] text-muted-foreground">{t('sun.latitudeHint')} {t('sun.bearingHint')}</p>
            <p className="text-[10px] text-muted-foreground" role="status">
              {day?.kind === 'day'
                ? t('sun.polarDay')
                : day?.kind === 'night'
                  ? t('sun.polarNight')
                  : t('sun.sunTimes', { rise: formatSolarClock(day?.sunrise ?? 6), set: formatSolarClock(day?.sunset ?? 18) })}
              {' · '}
              {formatDayOfYear(site.day)}
            </p>
            <div className="flex items-center justify-between gap-2">
              <Label id={hoursId} className="text-xs">{t('sun.sunHours')}</Label>
              <Button
                variant={showHours ? 'default' : 'outline'}
                size="sm"
                className="text-xs"
                role="switch"
                aria-checked={showHours}
                aria-labelledby={hoursId}
                onClick={() => setView((v) => ({ ...v, showSunHours: v.showSunHours !== true }))}
              >
                {showHours ? t('panelsBBuild.on') : t('panelsBBuild.off')}
              </Button>
            </div>
            {showHours && <p className="text-[10px] text-muted-foreground" role="note">{t('sun.sunHoursNote')}</p>}
          </>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * The date beside the hour (#1106): shown only for a house with a true-sun
 * site, and live in the 2D plan too, where the sun-hours overlay reads it.
 */
export function SunDateSlider(): JSX.Element | null {
  const { layout, actions } = useRoomEditor();
  const t = useT();
  // The date is the house's, and EXPLORE never edits the house (#643).
  const exploring = useExploring();
  const lockedHint = useNotWhileExploring();
  const site = layout.sunSite;
  if (!site) return null;
  const date = formatDayOfYear(site.day);
  return (
    <div>
      <div className="flex items-center justify-between text-xs">
        <span>{t('sun.date')}</span>
        <span className="font-mono text-muted-foreground">{date}</span>
      </div>
      <Input
        type="range"
        min={1}
        max={DAYS_IN_YEAR}
        step={1}
        value={site.day}
        aria-label={t('sun.dateAria')}
        aria-valuetext={date}
        disabled={exploring}
        {...(exploring ? { title: lockedHint } : {})}
        onChange={(event) => {
          if (!exploring) actions.setSunSite({ ...site, day: Number.parseInt(event.target.value, 10) });
        }}
        className="w-full"
      />
    </div>
  );
}
