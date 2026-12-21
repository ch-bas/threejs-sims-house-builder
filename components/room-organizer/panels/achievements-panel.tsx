'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAppMode, useShowAllTools } from '../hooks/use-app-mode';
import { useT } from '../hooks/use-t';
import { ACHIEVEMENTS, type Achievement } from '../lib/achievements';
import { achievementShown } from '../lib/career/mode-tools';
import { InlineIcon } from '../plotcraft/icon';

export interface AchievementsPanelProps {
  unlocked: ReadonlySet<string>;
}

/** The achievements proper, and the challenge briefs' badges (#909) in a section of their own with their own count. */
const ALL_MAIN = ACHIEVEMENTS.filter((achievement) => achievement.challengeId === undefined);
const CHALLENGE_BADGES = ACHIEVEMENTS.filter((achievement) => achievement.challengeId !== undefined);

export function AchievementsPanel({ unlocked }: AchievementsPanelProps): JSX.Element {
  const t = useT();
  // A goal whose tool the mode leaves out (Wi-Fi in game mode) isn't listed, unless earned (#1134).
  const mode = useAppMode();
  const allTools = useShowAllTools();
  const main = ALL_MAIN.filter((achievement) => achievementShown(achievement, unlocked.has(achievement.id), mode, allTools));
  const count = (list: readonly Achievement[]) => list.reduce((sum, a) => sum + (unlocked.has(a.id) ? 1 : 0), 0);
  const unlockedCount = count(main);
  const challengesDone = count(CHALLENGE_BADGES);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center justify-between">
          <span><InlineIcon name="trophy" />{t('aGame.achievementsTitle')}</span>
          <span className="text-xs text-muted-foreground">
            {unlockedCount}/{main.length}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <Progress label={t('aGame.achievementsUnlocked')} done={unlockedCount} total={main.length} />
        <div
          role="region"
          aria-label={t('aGame.achievementsTitle')}
          tabIndex={0}
          className="max-h-56 overflow-y-auto rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <AchievementList list={main} unlocked={unlocked} />
        </div>
        {CHALLENGE_BADGES.length > 0 && (
          <section aria-labelledby="pc-challenge-badges" className="space-y-2 pt-1">
            <h3 className="text-sm font-semibold flex items-center justify-between">
              <span id="pc-challenge-badges">{t('aGame.challenges')}</span>
              <span className="text-xs font-normal text-muted-foreground">
                {challengesDone}/{CHALLENGE_BADGES.length}
              </span>
            </h3>
            <Progress label={t('aGame.challengesCompleted')} done={challengesDone} total={CHALLENGE_BADGES.length} />
            <AchievementList list={CHALLENGE_BADGES} unlocked={unlocked} />
          </section>
        )}
      </CardContent>
    </Card>
  );
}

function Progress({ label, done, total }: { label: string; done: number; total: number }): JSX.Element {
  const t = useT();
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      aria-valuetext={t('aGame.progressOf', { done, total })}
      className="h-1.5 w-full bg-muted rounded-full overflow-hidden"
    >
      <div className="h-full bg-emerald-500 transition-all motion-reduce:transition-none" style={{ width: `${total > 0 ? (done / total) * 100 : 0}%` }} />
    </div>
  );
}

function AchievementList({ list, unlocked, className = '' }: { list: readonly Achievement[]; unlocked: ReadonlySet<string>; className?: string }): JSX.Element {
  const t = useT();
  return (
    <ul className={`space-y-1.5 ${className}`}>
      {list.map((achievement) => {
        const isUnlocked = unlocked.has(achievement.id);
        return (
          <li
            key={achievement.id}
            className={`flex items-start gap-2 text-xs p-2 rounded border ${isUnlocked ? 'border-border bg-card' : 'border-dashed border-border'}`}
          >
            <span role="img" aria-label={isUnlocked ? t('aGame.unlocked') : t('aGame.locked')} className={`text-base ${isUnlocked ? '' : 'text-muted-foreground'}`}>
              {isUnlocked ? achievement.icon : <InlineIcon name="lock" gap={false} />}
            </span>
            <div className="flex-1">
              <p className="font-medium">{achievement.name}</p>
              <p className="text-muted-foreground">{achievement.description}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
