'use client';

import { useT } from '../hooks/use-t';

export interface DailyStarsProps {
  stars: 1 | 2 | 3;
  size?: number;
}

/** Three stars, the earned ones lit; read out as "2 of 3 stars". */
export function DailyStars({ stars, size = 18 }: DailyStarsProps): JSX.Element {
  const t = useT();
  return (
    <span role="img" aria-label={t('careerDaily.stars', { count: stars })} style={{ fontSize: size, letterSpacing: 2, lineHeight: 1, whiteSpace: 'nowrap' }}>
      {[1, 2, 3].map((index) => (
        <span key={index} aria-hidden style={{ color: index <= stars ? 'var(--pc-lampshade)' : 'rgba(255,255,255,0.5)' }}>
          {index <= stars ? '★' : '☆'}
        </span>
      ))}
    </span>
  );
}
