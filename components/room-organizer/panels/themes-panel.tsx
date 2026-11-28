'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useT } from '../hooks/use-t';
import { themeDescription, themeLabel } from '../lib/i18n/names';
import { THEME_LIST, type ThemeMeta } from '../lib/themes';
import type { ThemeKey } from '../lib/types';

export interface ThemesPanelProps {
  onApply(theme: ThemeKey): void;
}

export function ThemesPanel({ onApply }: ThemesPanelProps): JSX.Element {
  const t = useT();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t('panelsBHouse.themes')}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 gap-2">
          {THEME_LIST.map((theme) => (
            <ThemeButton key={theme.key} theme={theme} onApply={onApply} />
          ))}
        </div>
        <p className="text-[10px] text-muted-foreground mt-2">{t('panelsBHouse.themesHelp')}</p>
      </CardContent>
    </Card>
  );
}

interface ThemeButtonProps {
  theme: ThemeMeta;
  onApply(theme: ThemeKey): void;
}

function ThemeButton({ theme, onApply }: ThemeButtonProps): JSX.Element {
  useT();
  return (
    <button
      type="button"
      onClick={() => onApply(theme.key)}
      className="text-left p-2 rounded border hover:bg-accent transition-colors text-xs"
    >
      <div className="flex items-center gap-2 font-medium">
        <span>{theme.icon}</span>
        {themeLabel(theme.key)}
      </div>
      <div className="text-muted-foreground mt-1">{themeDescription(theme.key)}</div>
    </button>
  );
}
