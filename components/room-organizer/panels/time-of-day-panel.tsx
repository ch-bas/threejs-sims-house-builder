'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useEditorView, useEditorViewActions, useViewSettings } from '../contexts';
import { onRovingKeyDown } from '../hooks/roving-keys';
import { useLayoutStore } from '../hooks/use-layout-store';
import { useT } from '../hooks/use-t';
import { timePresetLabel, weatherLabel } from '../lib/i18n/names';
import { sitePresetHour } from '../lib/solar';
import { InlineIcon, type PlotcraftIconName } from '../plotcraft/icon';
import { TIME_PRESETS, type TimePresetKey } from '../three/lighting';
import { SeasonLine } from './season-line';
import { SunDateSlider } from './sun-site-panel';
import type { Weather } from '../lib/types';

const PRESETS: ReadonlyArray<{ key: TimePresetKey; icon: PlotcraftIconName }> = [
  { key: 'dawn', icon: 'sunrise' },
  { key: 'noon', icon: 'sun' },
  { key: 'dusk', icon: 'sunset' },
  { key: 'midnight', icon: 'moon' },
];

/** Weather over the lot (#189); view-only, like the hour. */
const WEATHERS: ReadonlyArray<{ key: Weather; icon: PlotcraftIconName }> = [
  { key: 'clear', icon: 'cloud-sun' },
  { key: 'rain', icon: 'rain' },
  { key: 'snow', icon: 'snow' },
];

export function TimeOfDayPanel(): JSX.Element {
  const view = useViewSettings('timeOfDay', 'view2D', 'weather');
  const t = useT();
  const { setView, setAutoCycleLighting } = useEditorViewActions();
  const autoCycleLighting = useEditorView((state) => state.autoCycleLighting);
  const timeOfDay = view.timeOfDay;
  // Dawn and Dusk at the true sunrise and sunset with a site (#1106).
  const sunSite = useLayoutStore((state) => state.layout.sunSite ?? null);
  const disabled = view.view2D;

  const hours = Math.floor(timeOfDay);
  const minutes = Math.floor((timeOfDay - hours) * 60);
  const clockLabel = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center justify-between">
          <span><InlineIcon name="clock" />{t('panelsBBuild.timeOfDayTitle')}</span>
          <span className="text-xs font-mono text-muted-foreground">{clockLabel}</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <Input
          type="range"
          min={0}
          max={24}
          step={0.25}
          value={timeOfDay}
          onChange={(event) => setView((v) => ({ ...v, timeOfDay: parseFloat(event.target.value) }))}
          disabled={disabled}
          className="w-full"
          aria-label={t('panelsBBuild.timeOfDayAria')}
        />
        <SunDateSlider />
        <SeasonLine />
        <div className="grid grid-cols-4 gap-1">
          {PRESETS.map((preset) => (
            <Button
              key={preset.key}
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => setView((v) => ({ ...v, timeOfDay: sitePresetHour(preset.key, TIME_PRESETS[preset.key], sunSite) }))}
              className="pc-fit-button pc-fit-button--sm text-[10px] h-8 px-1 flex flex-col"
            >
              <InlineIcon name={preset.icon} size={14} gap={false} />
              <span>{timePresetLabel(preset.key)}</span>
            </Button>
          ))}
        </div>
        <Button
          size="sm"
          variant={autoCycleLighting ? 'default' : 'outline'}
          data-selected={autoCycleLighting || undefined}
          onClick={() => setAutoCycleLighting((cur) => !cur)}
          disabled={disabled}
          className="w-full text-xs"
        >
          <InlineIcon name={autoCycleLighting ? 'pause' : 'play'} />
          {autoCycleLighting ? t('panelsBBuild.stopTime') : t('panelsBBuild.speedUpTime')}
        </Button>
        <div className="grid grid-cols-3 gap-1" role="radiogroup" aria-label={t('panelsBBuild.weatherAria')}>
          {WEATHERS.map((option) => {
            const active = view.weather === option.key;
            return (
              <Button
                key={option.key}
                size="sm"
                variant={active ? 'default' : 'outline'}
                role="radio"
                aria-checked={active}
                tabIndex={active ? 0 : -1}
                disabled={disabled}
                onClick={() => setView((v) => ({ ...v, weather: option.key }))}
                onKeyDown={(event) => onRovingKeyDown(event, (index) => {
                  const next = WEATHERS[index];
                  if (next) setView((v) => ({ ...v, weather: next.key }));
                })}
                className="pc-fit-button pc-fit-button--sm text-[10px] h-8 px-1 flex flex-col"
              >
                <InlineIcon name={option.icon} size={14} gap={false} />
                <span>{weatherLabel(option.key)}</span>
              </Button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
