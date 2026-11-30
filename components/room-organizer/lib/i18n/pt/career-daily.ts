/** The daily brief: its card, the result card and the tour's score to beat (#1027). */
import { plural, type MessageParams, type Translation } from '../core';
import type { careerDaily as en } from '../en/career-daily';

const n = (p: MessageParams, key = 'count'): number => Number(p[key]);

export const careerDaily: Translation<typeof en> = {
  // panels/daily-card.tsx
  title: 'Encomenda do dia',
  intro: 'Um cliente por dia, o mesmo para todo mundo. Construa a casa dele e depois compare a pontuação com os amigos.',
  residents: (p: MessageParams) => plural(n(p), { one: '{count} morador', other: '{count} moradores' }, 'pt'),
  lot: 'Terreno {size}',
  floors: (p: MessageParams) => plural(n(p), { one: '{count} andar', other: '{count} andares' }, 'pt'),
  budget: 'Orçamento {amount}',
  fee: 'Honorários {amount}',
  wishes: (p: MessageParams) => plural(n(p), { one: '{count} desejo', other: '{count} desejos' }, 'pt'),
  streak: (p: MessageParams) => plural(n(p), { one: '{count} dia seguido', other: '{count} dias seguidos' }, 'pt'),
  noStreak: 'Nenhuma sequência ainda: conclua a encomenda de hoje para começar uma.',
  start: 'Começar a encomenda de hoje',
  playAgain: 'Jogar de novo',
  doneToday: 'Concluída hoje: pontuação {score}. Um novo cliente chega amanhã.',
  notReady: 'A encomenda de hoje ainda não está pronta.',
  close: 'Fechar a encomenda do dia',
  fold: 'Recolher a encomenda do dia',
  show: 'Mostrar a encomenda do dia',
  // A daily brief played again (practice: never paid, never counted)
  practiceHint: 'Jogando de novo, é só treino: não é pago nem conta.',
  practiceCard: 'Treino: esta casa não é paga e não conta na sua carreira.',
  practiceNotPaid: 'Treino, sem pagamento',
  practiceDone: 'Treino concluído: nada foi pago nem contado.',
  // panels/daily-result-card.tsx
  resultTitle: 'Resultado da encomenda do dia',
  stars: (p: MessageParams) => plural(n(p), { one: '{count} de 3 estrelas', other: '{count} de 3 estrelas' }, 'pt'),
  score: 'Pontuação',
  leftover: 'Dinheiro restante',
  topReason: 'Principal motivo',
  thumbnailAlt: 'A casa que você construiu',
  beatIt: 'Você superou a pontuação a bater: {score}.',
  missedIt: 'Quase: a pontuação a bater era {score}.',
  share: 'Compartilhar resultado',
  continue: 'Continuar',
  shareText: 'Encomenda do dia {date}: {stars} de 3 estrelas, pontuação {score}, {leftover} restantes. Você consegue superar?',
  sent: 'Resultado enviado.',
  copied: 'Link do seu resultado copiado.',
  tooLarge: 'Esta casa é grande demais para um link, então o resultado não pode ser compartilhado.',
  // panels/daily-score-to-beat.tsx
  toBeat: 'Pontuação a bater',
  toBeatLine: 'Pontuação {score} · {leftover} restantes',
  toBeatBar: 'A bater: pontuação {score} · {leftover} restantes',
  toBeatToday: 'Encomenda do dia de hoje: você consegue superar?',
  toBeatOther: 'Encomenda do dia de {date}',
};
