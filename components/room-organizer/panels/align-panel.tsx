'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useT } from '../hooks/use-t';
import { InlineIcon, type PlotcraftIconName } from '../plotcraft/icon';
import type { AlignEdge, DistributeAxis } from '../lib/alignment';
import type { MessageId } from '../lib/i18n';

const ALIGN_BUTTONS: ReadonlyArray<{ edge: AlignEdge; label: MessageId; icon: PlotcraftIconName }> = [
  { edge: 'min-x', label: 'aTools.alignLeft', icon: 'align-left' },
  { edge: 'center-x', label: 'aTools.alignCentreX', icon: 'align-centre-x' },
  { edge: 'max-x', label: 'aTools.alignRight', icon: 'align-right' },
  { edge: 'min-z', label: 'aTools.alignTop', icon: 'align-top' },
  { edge: 'center-z', label: 'aTools.alignCentreZ', icon: 'align-centre-z' },
  { edge: 'max-z', label: 'aTools.alignBottom', icon: 'align-bottom' },
];

export interface AlignPanelProps {
  selectionCount: number;
  onAlign(edge: AlignEdge): void;
  onDistribute(axis: DistributeAxis): void;
}

export function AlignPanel({ selectionCount, onAlign, onDistribute }: AlignPanelProps): JSX.Element {
  const t = useT();
  const canDistribute = selectionCount >= 3;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base"><InlineIcon name="ruler" />{t('aTools.alignTitle', { count: selectionCount })}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-3 gap-1">
          {ALIGN_BUTTONS.map((button) => (
            <Button
              key={button.edge}
              size="sm"
              variant="outline"
              className="text-[10px] h-8"
              onClick={() => onAlign(button.edge)}
            >
              <InlineIcon name={button.icon} />{t(button.label)}
            </Button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-1">
          <Button
            size="sm"
            variant="outline"
            className="text-[10px] h-8"
            disabled={!canDistribute}
            onClick={() => onDistribute('x')}
            title={t('aTools.distributeXHint')}
          >
            <InlineIcon name="arrows-h" />{t('aTools.distributeX')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="text-[10px] h-8"
            disabled={!canDistribute}
            onClick={() => onDistribute('z')}
            title={t('aTools.distributeZHint')}
          >
            <InlineIcon name="arrows-v" />{t('aTools.distributeZ')}
          </Button>
        </div>
        {!canDistribute && (
          <p className="text-[10px] text-muted-foreground">{t('aTools.distributeNeedsThree')}</p>
        )}
      </CardContent>
    </Card>
  );
}
