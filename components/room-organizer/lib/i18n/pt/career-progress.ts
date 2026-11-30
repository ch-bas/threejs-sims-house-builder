/** The architect career's progress (#1025, #1026): the career panel, locked catalogue tiles and storeys, the career save's notices. */
import { type MessageParams, plural, type Translation } from '../core';
import type { careerProgress as en } from '../en/career-progress';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);
const signed = (p: MessageParams): string => {
  const delta = n(p, 'delta');
  return delta < 0 ? `−${Math.abs(delta)}` : `+${delta}`;
};

export const careerProgress: Translation<typeof en> = {
  // Unlocks (#1026)
  itemLocked: 'Desbloqueia no nível {level} de arquiteto. Conclua encomendas para ganhar reputação.',
  lockedBadge: 'Nv. {level}',
  floorsLocked: 'Mais andares no nível {level} de arquiteto.',
  // The career save (#1025)
  alreadyHandedOver: 'Esta casa já foi entregue: ela está no histórico da sua carreira.',
  notWhileTouring: 'Sua carreira não é salva enquanto você visita uma casa compartilhada.',
  newerCareer: 'Sua carreira foi salva por uma versão mais nova do app, então esta versão não vai alterá-la. Recarregue para atualizar.',
  noRoom: 'Não foi possível salvar sua carreira: o armazenamento deste navegador está cheio. Exclua um layout salvo ou um ponto de restauração antigo e tente novamente.',
  invalidCareer: 'Não foi possível registrar esta entrega: o resultado não fechou. Nada foi pago nem salvo.',
  storageBlocked: 'Não foi possível salvar sua carreira: este navegador bloqueia o armazenamento do site.',
  backupHoldsCareer: (p: MessageParams) =>
    plural(n(p), { one: 'sua carreira de arquiteto ({count} casa concluída)', other: 'sua carreira de arquiteto ({count} casas concluídas)' }, 'pt'),
  restoredCareer: (p: MessageParams) =>
    plural(n(p), { one: '{count} casa concluída para sua carreira', other: '{count} casas concluídas para sua carreira' }, 'pt'),
  failedCareer: 'sua carreira',
  // The career panel
  title: 'Carreira de arquiteto',
  level: 'Nível {level}',
  earnings: 'Ganhos',
  reputation: 'Reputação',
  towardsNext: 'Progresso até o próximo nível',
  progressText: '{into} de {span} de reputação até o nível {level}',
  topLevel: 'Nível máximo alcançado',
  nextOpens: 'O nível {level} libera: {list}',
  lotStarter: 'terrenos iniciais',
  lotNarrow: 'terrenos estreitos geminados',
  lotCorner: 'terrenos de esquina',
  lotSloped: 'terrenos em declive',
  lotWideGarden: 'terrenos com jardim amplo',
  unlockTier2: 'mais itens do catálogo',
  unlockTier3: 'peças premium',
  unlockFloors: (p: MessageParams) => plural(n(p), { one: 'até {count} andar', other: 'até {count} andares' }, 'pt'),
  unlockWishes: (p: MessageParams) => plural(n(p), { one: 'clientes com {count} desejo', other: 'clientes com {count} desejos' }, 'pt'),
  levelReached: 'Nível {level} de arquiteto! Novidades: {list}.',
  history: 'Casas concluídas',
  historyEmpty: 'Nenhuma casa entregue ainda. Cada uma paga seus honorários e aumenta sua reputação.',
  starsLabel: (p: MessageParams) => plural(n(p), { one: '{count} de 3 estrelas', other: '{count} de 3 estrelas' }, 'pt'),
  paid: 'Pago: {amount}',
  reputationChange: (p: MessageParams) => `${signed(p)} de reputação`,
  dailyTag: 'Encomenda do dia',
  quickTag: 'Trabalho rápido',
  commissionFallback: 'Encomenda',
  houseGone: 'A casa salva desta entrega foi excluída.',
  noNewTab: 'O navegador não abriu uma nova aba. Permita pop-ups para este site e tente novamente.',
  tooBigToView: 'Esta casa é grande demais para abrir como link.',
  view: 'Ver',
  viewHint: 'Abrir somente para leitura em uma nova aba',
  viewNamed: 'Ver “{name}”',
  copy: 'Abrir uma cópia',
  copyHint: 'Salvar uma cópia nos seus layouts salvos e abri-la para continuar construindo',
  copyNamed: 'Abrir uma cópia de “{name}”',
  copyQuestion: 'Abrir uma cópia de “{name}”?',
  copyName: '{name} (cópia)',
  openedCopy: 'Cópia de “{name}” aberta. Desfazer traz de volta a casa que você tinha.',
};
