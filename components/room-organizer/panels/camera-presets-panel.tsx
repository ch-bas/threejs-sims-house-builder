'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useT } from '../hooks/use-t';
import { InlineIcon, type PlotcraftIconName } from '../plotcraft/icon';
import type { MessageId } from '../lib/i18n';
import type { CameraPreset } from '../lib/types';

const PRESETS: ReadonlyArray<{ key: CameraPreset; label: MessageId; icon: PlotcraftIconName }> = [
  { key: 'iso', label: 'aTools.presetIso', icon: 'box' },
  { key: 'top', label: 'aTools.presetTop', icon: 'arrowD' },
  { key: 'front', label: 'aTools.presetFront', icon: 'arrowL' },
  { key: 'corner', label: 'aTools.presetCorner', icon: 'arrow-ne' },
];

export interface CameraPresetsPanelProps {
  /** The presets and Fit: 3D orbit only. */
  disabled: boolean;
  /** The screenshot also saves the 2D plan, so it has its own gate (#391). */
  screenshotDisabled: boolean;
  onApply(preset: CameraPreset): void;
  onFit(): void;
  onScreenshot(): void;
}

export function CameraPresetsPanel({ disabled, screenshotDisabled, onApply, onFit, onScreenshot }: CameraPresetsPanelProps): JSX.Element {
  const t = useT();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base"><InlineIcon name="camera" />{t('aTools.cameraTitle')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="grid grid-cols-2 gap-2">
          {PRESETS.map((preset) => (
            <Button
              key={preset.key}
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => onApply(preset.key)}
              className="text-xs"
            >
              <InlineIcon name={preset.icon} />
              {t(preset.label)}
            </Button>
          ))}
        </div>
        <Button variant="outline" size="sm" disabled={disabled} onClick={onFit} className="w-full text-xs">
          <InlineIcon name="search" />{t('aTools.fitToRoom')}
        </Button>
        <Button variant="outline" size="sm" disabled={screenshotDisabled} onClick={onScreenshot} className="w-full text-xs">
          <InlineIcon name="camera" />{t('aTools.screenshot')}
        </Button>
      </CardContent>
    </Card>
  );
}
