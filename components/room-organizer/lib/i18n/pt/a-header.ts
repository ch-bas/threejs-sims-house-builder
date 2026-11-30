import { plural, type MessageParams, type Translation } from '../core';
import type { aHeader as en } from '../en/a-header';

const count = (p: MessageParams): number => Number(p.count);
const items = (n: number): string => plural(n, { one: '{count} item', other: '{count} itens' }, 'pt');
const ORDINALS = ['Primeiro andar', 'Segundo andar', 'Terceiro andar', 'Quarto andar'];

export const aHeader: Translation<typeof en> = {
  floor: 'Andar',
  floors: 'Andares',
  itemCount: (p) => items(count(p)),
  floorHint: (p) => `${p.name} · ${items(count(p))}`,
  addAFloor: 'Adicionar um andar',
  maxFloors: 'No máximo {max} andares',
  addFloor: 'Adicionar andar',
  all: 'Todos',
  showAllPill: 'Mostrar todos os andares de uma vez (os andares inferiores ficam translúcidos)',
  showAllPill2D: 'Mostrar todos os andares de uma vez (os andares inferiores ficam translúcidos) — volte para a vista 3D',
  allFloors: 'Todos os andares',
  showAllSwitcher:
    'Mostrar todos os andares de uma vez (os outros andares ficam translúcidos, ou sólidos com todas as paredes em pé)',
  showAllSwitcher2D:
    'Mostrar todos os andares de uma vez (os outros andares ficam translúcidos, ou sólidos com todas as paredes em pé) — volte para a vista 3D',
  duplicateFloor: 'Duplicar o andar ativo',
  clone: 'Clonar',
  addEmptyFloor: 'Adicionar um novo andar vazio',
  floorName: 'Nome do andar',
  renameFloor: 'Renomear {name}',
  rename: 'Renomear',
  removeFloorQuestion: (p) => {
    const n = count(p);
    const name = `“${p.name}”`;
    if (n === 0) return `Remover ${name}?`;
    return n === 1 ? `Remover ${name} e seu item?` : `Remover ${name} e seus ${n} itens?`;
  },
  undoBringsFloorBack: 'Desfazer traz o andar de volta.{note}',
  removeFloor: 'Remover andar',
  removeNamed: 'Remover {name}',
  moveNamedUp: 'Mover {name} para cima',
  moveUp: 'Mover para cima',
  moveNamedDown: 'Mover {name} para baixo',
  moveDown: 'Mover para baixo',
  floorsFooterTouch:
    'Toque em ✎ para renomear um andar. Cada andar empilha a sua altura sobre o andar de baixo — {height} até o beiral.',
  floorsFooter:
    'Clique duas vezes em um nome para renomear. Cada andar empilha a sua altura sobre o andar de baixo — {height} até o beiral.',
  items: 'Itens',
  room: 'Cômodo',
  cost: 'Custo',
  shareLink: 'Compartilhar um link desta casa',
  shareLinkHint: 'Compartilhar um link desta casa: ele abre como uma visita só para olhar',
  changedElsewhere: 'Alterado em outra aba',
  loadOtherHint: 'Carregar a versão da outra aba (Ctrl+Z desfaz)',
  load: 'Carregar',
  keepThisHint: 'Manter a versão desta aba',
  dismiss: 'Dispensar',
  quotaLabel: 'Armazenamento cheio — alterações não salvas',
  quotaDetail:
    'O armazenamento do navegador está cheio. Remova a imagem da planta, exclua layouts salvos ou exclua cópias recuperadas em Gerenciar → Layouts salvos → Histórico — ou guarde seu trabalho com Gerenciar → Exportar / compartilhar → JSON.',
  blockedLabel: 'O salvamento está bloqueado neste navegador — exporte um JSON para guardar seu trabalho',
  blockedDetail:
    'Este navegador bloqueia o armazenamento do site (modo privado, cookies bloqueados ou uma configuração de privacidade), então nada pode ser salvo aqui. Gerenciar → Exportar / compartilhar → JSON baixa a sua casa.',
  unknownLabel: 'Falha ao salvar — exporte um JSON para guardar seu trabalho',
  unknownDetail: 'O navegador se recusou a salvar a casa. Gerenciar → Exportar / compartilhar → JSON guarda seu trabalho.',
  newerLabel: 'Não salvo — uma versão mais recente salvou esta casa',
  newerDetail:
    'Uma versão mais recente do editor salvou esta casa por último. Salvar aqui pode descartar detalhes que só aquela versão conhece, então esta espera por você: Salvar aqui mesmo assim continua salvando nesta versão, e Gerenciar → Exportar / compartilhar → JSON guarda o que está na tela de qualquer forma.',
  autoSaveOn: 'Salvamento automático ativado',
  saving: 'Salvando…',
  savedAgo: 'Salvo {age}',
  hide: 'Ocultar',
  whatToDo: 'O que fazer',
  saveHereAnyway: 'Salvar aqui mesmo assim',
  // Default storey and house names (#1041).
  floorGround: 'Térreo',
  floorUpper: (p: MessageParams): string => ORDINALS[Number(p.level) - 1] ?? `${Number(p.level)}º andar`,
  houseDefault: 'Minha casa',
  houseUntitled: 'Sem título',
};
