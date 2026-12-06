'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useLengthUnit } from '../contexts';
import { notWhileExploring, useExploring } from '../hooks/use-exploring';
import { useStartCozyPrompt } from '../hooks/use-start-cozy-prompt';
import { useT } from '../hooks/use-t';
import { getCozyFinished, subscribeCozyFinished } from '../lib/cozy-finished';
import { COZY_PROMPT_LIST, cozyLine, cozyName, type CozyPrompt } from '../lib/cozy-prompts';
import { subscribeHouseReplaced } from '../lib/restore-point';

const NONE: ReadonlySet<string> = new Set();

/**
 * Cosy prompts (#1124), in the drawer under the templates and challenges, in
 * both modes: short decorating prompts in a ready-made room, no money, no
 * stars, no clock. Each starts through the whole-house load path; the
 * prompts finished in this browser carry a tick.
 */
export function CozyPromptsPanel(): JSX.Element {
  const t = useT();
  const unit = useLengthUnit();
  const exploring = useExploring();
  const finished = useSyncExternalStore(subscribeCozyFinished, getCozyFinished, () => NONE);
  const startPrompt = useStartCozyPrompt();
  const [status, setStatus] = useState<string | null>(null);
  // "Undo brings back …" stops being true once another house replaces this one.
  useEffect(() => subscribeHouseReplaced(() => setStatus(null)), []);
  const start = (prompt: CozyPrompt) => {
    void startPrompt(prompt).then((started) => {
      if (started) setStatus(`${t('cozy.started', { name: cozyName(prompt) })} ${t('panelsBHouse.undoBringsBack')}`);
    });
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t('cozy.title')}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-xs text-muted-foreground">
          {t('cozy.help')} {t('cozy.versusChallenges')}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{t('cozy.finishedCount', { done: finished.size, total: COZY_PROMPT_LIST.length })}</p>
        <ul className="mt-1 space-y-1.5" aria-label={t('cozy.title')}>
          {COZY_PROMPT_LIST.map((prompt) => (
            <li key={prompt.id}>
              <Button
                variant="outline"
                className="h-auto w-full flex-col items-start gap-0.5 whitespace-normal py-1.5 text-left"
                disabled={exploring}
                {...(exploring ? { title: notWhileExploring() } : {})}
                onClick={() => start(prompt)}
              >
                <span className="text-xs font-semibold">
                  <span aria-hidden="true" className="mr-1">
                    {prompt.icon}
                  </span>
                  {cozyName(prompt)}
                  {finished.has(prompt.id) && (
                    <>
                      {' · '}
                      <span aria-hidden="true">✓ </span>
                      {t('cozy.finished')}
                    </>
                  )}
                </span>
                <span className="text-xs font-normal text-muted-foreground">{cozyLine(prompt, unit)}</span>
              </Button>
            </li>
          ))}
        </ul>
        {status && (
          <p role="status" className="mt-2 text-xs text-muted-foreground">
            {status}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
