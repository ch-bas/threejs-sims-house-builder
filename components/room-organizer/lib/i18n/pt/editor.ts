import { type MessageParams, type Translation, plural } from '../core';
import type { editor as en } from '../en/editor';

/** “Sofá” or “3 itens”: the target of an undo label. */
const what = (p: MessageParams): string =>
  p.item !== undefined ? `“${p.item}”` : plural(Number(p.count), { one: '{count} item', other: '{count} itens' }, 'pt');
/** The storey, when the house has several. */
const on = (p: MessageParams): string => (p.floor !== undefined ? ` (${p.floor})` : '');
const SIDES: Readonly<Record<string, string>> = { north: 'norte', east: 'leste', south: 'sul', west: 'oeste' };
/** "parede leste", "parede leste do canto recortado" (a wall of the cut corner). */
const wallName = (p: MessageParams): string =>
  `parede ${SIDES[String(p.side)] ?? String(p.side)}${p.inner ? ' do canto recortado' : ''}`;

export const editor: Translation<typeof en> = {
  // lib/editor-notices.ts
  lockedNoteTouch: 'Travado no lugar. Toque em Destravar para mover ou girar.',
  lockedNotePointer: 'Travado no lugar. Pressione U ou Destravar para mover ou girar.',
  lockedOneTouch: 'O item “{item}” está travado. Toque em Destravar para mover ou girar.',
  lockedOnePointer: 'O item “{item}” está travado. Pressione U ou Destravar para mover ou girar.',
  lockedManyTouch: 'Estes {count} itens estão travados. Toque em Destravar para movê-los ou girá-los.',
  lockedManyPointer: 'Estes {count} itens estão travados. Pressione U ou Destravar para movê-los ou girá-los.',
  removedOne: 'Item removido: “{item}”',
  removedMany: '{count} itens removidos',
  removedOneFrom: 'Item removido de “{floor}”: “{item}”',
  removedManyFrom: '{count} itens removidos de “{floor}”',
  removedUnnamed: 'item',
  wallGoneWithOne: 'Parede removida junto com “{item}”',
  wallGoneWithMany: 'Parede removida junto com os {count} itens que estavam nela',
  wallsGoneWithOne: 'Paredes removidas junto com “{item}”',
  wallsGoneWithMany: 'Paredes removidas junto com os {count} itens que estavam nelas',
  undoStale: 'A casa mudou desde então. Use Desfazer na barra de ferramentas (Ctrl+Z) para voltar.',
  undoButton: 'Desfazer',

  // lib/history-label.ts: the phrase after "Desfazer: "
  stepMove: (p) => `mover ${what(p)}${on(p)}`,
  stepTurn: (p) => `girar ${what(p)}${on(p)}`,
  stepResize: (p) => `redimensionar ${what(p)}${on(p)}`,
  stepRecolour: (p) => `mudar a cor de ${what(p)}${on(p)}`,
  stepLock: (p) => `travar ${what(p)}${on(p)}`,
  stepUnlock: (p) => `destravar ${what(p)}${on(p)}`,
  stepGroup: (p) => `agrupar ${what(p)}${on(p)}`,
  stepUngroup: (p) => `desagrupar ${what(p)}${on(p)}`,
  stepEdit: (p) => `editar ${what(p)}${on(p)}`,
  stepAdd: (p) => `adicionar ${what(p)}${on(p)}`,
  stepRemove: (p) => `remover ${what(p)}${on(p)}`,
  stepWalls: (p) => `alterar as paredes${on(p)}`,
  stepWallShown: (p) => `mostrar ou ocultar uma parede${on(p)}`,
  stepZones: (p) => `alterar as zonas${on(p)}`,
  stepDimension: (p) => `fixar ou desafixar uma cota${on(p)}`,
  stepStoreyHeight: (p) => `alterar a altura do andar${on(p)}`,
  stepFinish: (p) => `alterar o acabamento${on(p)}`,
  stepFloorEdit: (p) => `editar o andar${on(p)}`,
  stepReorderFloors: 'reordenar os andares',
  stepAddFloor: 'adicionar o andar “{name}”',
  stepRemoveFloor: 'remover o andar “{name}”',
  stepChangeFloors: 'alterar os andares',
  stepRenameFloor: 'renomear o andar “{name}”',
  stepLoad: 'carregar “{name}”',
  stepHouseShape: 'alterar o formato da casa',
  stepSeveralFloors: 'alterar vários andares',
  stepRenameHouse: 'renomear a casa',
  stepResizeHouse: 'redimensionar a casa',
  stepRoof: 'alterar o telhado',
  stepGrounds: 'alterar as superfícies do jardim',
  stepHouse: 'alterar a casa',

  // lib/announce.ts
  placeInPorch: 'na varanda de entrada',
  placeInWall: (p) => `na ${wallName(p)}`,
  placeThroughWall: (p) => `atravessando a ${wallName(p)}`,
  placeFromWall: (p) => `a ${p.distance} da ${wallName(p)}`,
  placeGarden: 'no jardim',
  placeOutside: 'do lado de fora',
  placeGardenFromWall: (p) => `no jardim, a ${p.distance} da ${wallName(p)}`,
  placeOutsideFromWall: (p) => `do lado de fora, a ${p.distance} da ${wallName(p)}`,
  placeTurned: 'girado {degrees}°',
  groupTurned: (p) => {
    const turned = plural(Number(p.count), { one: '{count} item girado', other: '{count} itens girados' }, 'pt');
    const locked = Number(p.locked);
    const stayed =
      locked > 0
        ? `; ${plural(locked, { one: '{count} travado ficou no lugar', other: '{count} travados ficaram no lugar' }, 'pt')}`
        : '';
    return `${turned} ${p.degrees}°${stayed}.`;
  },
  lockedOne: 'Item travado: “{item}”.',
  unlockedOne: 'Item destravado: “{item}”.',
  lockedMany: '{count} itens travados.',
  unlockedMany: '{count} itens destravados.',
  undone: 'Desfeito.',
  redone: 'Refeito.',
  undoneStep: 'Desfeito: {label}.',
  redoneStep: 'Refeito: {label}.',
  // lib/item-cycle.ts: Tab selects an item
  selectedOf: 'Selecionado: “{item}”, {index} de {count}.',
  selectedOfLocked: 'Selecionado: “{item}”, {index} de {count}. Travado.',

  // three/roof.ts and lib/dormers.ts
  roofNone: 'Sem telhado',
  roofFlat: 'Plano',
  roofGable: 'Duas águas',
  roofHipped: 'Quatro águas',
  dormerRibbon: 'Janela em fita',
  dormerCasements: 'Par de janelas de abrir',
  dormerFrench: 'Portas francesas + janelas laterais',
  dormerJuliet: 'Portas francesas + balcão Julieta',
  // lib/modes.ts
  toolStructure: 'Aberturas',
  toolWalls: 'Paredes',
  toolSeating: 'Assentos',
  toolTables: 'Mesas',
  toolBedroom: 'Quarto',
  toolStorage: 'Armários',
  toolKitchen: 'Cozinha',
  toolBathroom: 'Banheiro',
  toolDecor: 'Decoração',
  toolElectronics: 'Aparelhos',
  toolSecurity: 'Câmeras',
  toolOutdoor: 'Jardim',
  toolPeople: 'Pessoas',
  toolsFurniture: 'Móveis',
  toolsBuild: 'Ferramentas de construção',

  // lib/cctv-models.ts
  cctvDome: 'Domo grande-angular',
  cctvBullet: 'Câmera bullet de longo alcance',
  cctvPtz: 'Domo PTZ (giro, inclinação e zoom)',
  cctvIndoor: 'Câmera interna compacta',
  cctvBattery: 'Câmera sem fio com holofote',
  cctvExample: 'ex.: {brand} {model}',

  // lib/message-lists.ts and lib/announce.ts
  listSeparator: ', ',
  listSemicolon: '; ',
  clauseSeparator: ', ',
  sentenceSeparator: ' ',
  sentenceEnd: '{text}.',
  placeWithCollision: '{where} {collision}',
};
