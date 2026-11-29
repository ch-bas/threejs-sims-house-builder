'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useT } from '../hooks/use-t';
import type { MessageId } from '../lib/i18n';
import type { CameraPreset } from '../lib/types';

const PRESETS: ReadonlyArray<{ key: CameraPreset; label: MessageId }> = [
  { key: 'iso', label: 'aTools.presetIso' },
  { key: 'top', label: 'aTools.presetTop' },
  { key: 'front', label: 'aTools.presetFront' },
  { key: 'corner', label: 'aTools.presetCorner' },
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
        <CardTitle className="text-base">{t('aTools.cameraTitle')}</CardTitle>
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
              {t(preset.label)}
            </Button>
          ))}
        </div>
        <Button variant="outline" size="sm" disabled={disabled} onClick={onFit} className="w-full text-xs">
          {t('aTools.fitToRoom')}
        </Button>
        <Button variant="outline" size="sm" disabled={screenshotDisabled} onClick={onScreenshot} className="w-full text-xs">
          {t('aTools.screenshot')}
        </Button>
      </CardContent>
    </Card>
  );
}
