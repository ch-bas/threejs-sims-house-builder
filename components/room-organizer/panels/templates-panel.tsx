'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { openCommissionOffers } from '../hooks/commission-offers-store';
import { notWhileExploring, useExploring } from '../hooks/use-exploring';
import { useStartChallenge } from '../hooks/use-start-challenge';
import { useT } from '../hooks/use-t';
import { getAppMode, subscribeAppMode } from '../lib/career/app-mode';
import { CHALLENGES, challengeAchievementId, goalLabel, zoneHint } from '../lib/challenges';
import { ROOM_TEMPLATES, type RoomTemplateKey } from '../lib/constants';
import { formatMoney } from '../lib/format';
import { templateLabel } from '../lib/i18n/names';
import { subscribeHouseReplaced } from '../lib/restore-point';

// A Record, not a list, so a template added to ROOM_TEMPLATES without a label
// here fails the typecheck instead of silently missing from the select (#343).
export const TEMPLATE_LABELS: Readonly<Record<RoomTemplateKey, string>> = {
  bedroom: '🛏️ Bedroom',
  livingRoom: '🛋️ Living Room',
  office: '💼 Home Office',
  kitchen: '🍳 Kitchen',
  bathroom: '🛁 Bathroom',
  studio: '🏠 Studio Apartment',
  twoStory: '🏡 Two-Story Home',
};

/** Every template, in the select's order (the start chooser shows them too, #721). */
export const TEMPLATE_KEYS = Object.keys(TEMPLATE_LABELS) as RoomTemplateKey[];

/** A template's name without its emoji. */
export function templateName(key: RoomTemplateKey): string {
  return TEMPLATE_LABELS[key].replace(/^\S+\s/, '');
}

/** A template's emoji, which the select shows before its name. */
function templateIcon(key: RoomTemplateKey): string {
  return TEMPLATE_LABELS[key].split(' ')[0] ?? '';
}

export interface TemplatesPanelProps {
  /** Resolves false when the user declined replacing the current house. */
  /** Resolves true once the template replaced the house (after the in-app confirm, #649). */
  onLoadTemplate(template: (typeof ROOM_TEMPLATES)[RoomTemplateKey]): Promise<boolean>;
  /** The achievements unlocked: a brief completed once is marked done (#909). */
  unlocked?: ReadonlySet<string>;
}

export function TemplatesPanel({ onLoadTemplate, unlocked }: TemplatesPanelProps): JSX.Element {
  const t = useT();
  const [status, setStatus] = useState<string | null>(null);
  // A template replaces the house: not while exploring (#643).
  const exploring = useExploring();
  // "Undo brings back …" stops being true once another house replaces this one.
  useEffect(() => subscribeHouseReplaced(() => setStatus(null)), []);
  const startChallenge = useStartChallenge();
  const gameMode = useSyncExternalStore(subscribeAppMode, getAppMode, () => null) === 'game';
  const start = (index: number) => {
    const challenge = CHALLENGES[index];
    if (!challenge) return;
    void startChallenge(challenge).then((started) => {
      if (started) setStatus(`${t('panelsBHouse.startedChallenge', { name: challenge.name })} ${t('panelsBHouse.undoBringsBack')}`);
    });
  };
  const load = (key: RoomTemplateKey) => {
    void onLoadTemplate(ROOM_TEMPLATES[key]).then((loaded) => {
      if (loaded) setStatus(`${t('panelsBHouse.loadedTemplate', { name: templateLabel(key) })} ${t('panelsBHouse.undoBringsBack')}`);
    });
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t('panelsBHouse.templates')}</CardTitle>
      </CardHeader>
      <CardContent>
        {/* Controlled with an always-empty value so choosing the SAME template
            twice still fires onValueChange (a select only reports a change
            away from its current value) — re-applying a template after edits
            was a silent no-op (#122). */}
        <Select
          value=""
          onValueChange={(key) => load(key as RoomTemplateKey)}
          placeholder={t('panelsBHouse.loadTemplatePlaceholder')}
          aria-label={t('panelsBHouse.loadTemplate')}
          disabled={exploring}
          {...(exploring ? { title: notWhileExploring() } : {})}
        >
          {TEMPLATE_KEYS.map((key) => (
            <option key={key} value={key}>
              {`${templateIcon(key)} ${templateLabel(key)}`}
            </option>
          ))}
        </Select>
        {/* Challenge briefs (#909): an empty lot, funds and goals to meet. */}
        <h3 className="mt-3 text-sm font-semibold">{t('panelsBHouse.challenges')}</h3>
        <p className="text-xs text-muted-foreground">
          {t('panelsBHouse.challengesHelp')} {zoneHint()}
        </p>
        <ul className="mt-1 space-y-1.5" aria-label={t('panelsBHouse.challenges')}>
          {CHALLENGES.map((challenge, index) => (
            <li key={challenge.id}>
              <Button
                variant="outline"
                className="h-auto w-full flex-col items-start gap-0.5 whitespace-normal py-1.5 text-left"
                disabled={exploring}
                title={exploring ? notWhileExploring() : challenge.goals.map(goalLabel).join(' · ')}
                onClick={() => start(index)}
              >
                <span className="text-xs font-semibold">
                  {challenge.name} · {formatMoney(challenge.funds)}
                  {unlocked?.has(challengeAchievementId(challenge.id)) && (
                    <>
                      {' · '}
                      <span aria-hidden="true" className="mr-1">
                        {challenge.badge}
                      </span>{' '}
                      {t('panelsBHouse.challengeDone')}
                    </>
                  )}
                </span>
                <span className="text-xs font-normal text-muted-foreground">{challenge.brief}</span>
              </Button>
            </li>
          ))}
        </ul>
        {/* Clients' commissions (#1022): a household's lot, funds and wishes. Game mode only. */}
        {gameMode && (<>
        <h3 className="mt-3 text-sm font-semibold">{t('careerOffers.entry')}</h3>
        <p className="text-xs text-muted-foreground">{t('careerOffers.entryHelp')}</p>
        <Button
          variant="outline"
          className="mt-1 w-full"
          disabled={exploring}
          {...(exploring ? { title: notWhileExploring() } : {})}
          onClick={() => openCommissionOffers()}
        >
          {t('careerOffers.entry')}
        </Button>
        </>)}
        {status && (
          <p role="status" className="mt-2 text-xs text-muted-foreground">
            {status}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
