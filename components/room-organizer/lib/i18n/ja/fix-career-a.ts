import { fill, type MessageParams, type Translation } from '../core';
import type { fixCareerA as en } from '../en/fix-career-a';

export const fixCareerA: Translation<typeof en> = {
  levelLost: '建築家レベル {level} に戻りました。レベル {next} に再び上がると解放されます：{list}。',
  otherClientsPrice: 'ほかの依頼主（{amount}）',
  otherClientsHelp: '新しい依頼主は 1 回まで無料です。その後は 1 回ごとにキャリア収入から {amount} かかります。',
  rerollTooPoor: 'ほかの依頼主には {amount} かかりますが、キャリア収入は {money} です。',
  ateStandingPerDay: (p: MessageParams) => fill('1 日に {count} 回の食事を立ったまま食べました', p),
  stairsForAvoiderPerDay: (p: MessageParams) => fill('{resident}：階段が苦手なのに 1 日に {count} 回階段を使いました', p),
};
