import type { MessageParams, Translation } from '../core';
import type { refusals as en } from '../en/refusals';

/** Como as portas abrem: [uma porta, várias]. */
const OPENS: Readonly<Record<string, readonly [string, string]>> = {
  swing: ['abre', 'abrem'],
  slide: ['desliza', 'deslizam'],
  fold: ['dobra', 'dobram'],
  lift: ['sobe', 'sobem'],
  mixed: ['abre', 'abrem'],
};

function opens(how: MessageParams[string] | undefined, many: boolean): string {
  const forms = OPENS[String(how)] ?? OPENS.mixed!;
  return forms[many ? 1 : 0];
}

export const refusals: Translation<typeof en> = {
  // Why an item shows red (lib/collision-reason)
  collisionBounds: 'Parte deste item está fora do cômodo.',
  collisionBuilding: 'Itens externos ficam fora da casa.',
  collisionPorch: 'Este item está na varanda, que fica fora da casa.',
  collisionStairwell: 'Este item está sobre o vão da escada.',
  collisionPartition: 'Este item está dentro de uma parede interna.',
  collisionItem: 'Este item se sobrepõe a “{item}”.',
  collisionAnotherItem: 'Este item se sobrepõe a outro item.',

  // Barn and pocket door tracks (lib/opening-walls)
  pocketInOuterWall: 'Uma porta embutida desliza para dentro de uma divisória: coloque-a em uma parede interna.',
  railPastEnd: 'O trilho da porta de celeiro passaria do fim da parede.',
  pocketPastEnd: 'A caixa da porta embutida passaria do fim da parede.',
  railAcrossPorch: 'O trilho da porta de celeiro atravessaria a varanda.',
  pocketAcrossPorch: 'A caixa da porta embutida atravessaria a varanda.',
  railAcrossItem: 'O trilho da porta de celeiro atravessaria “{item}”.',
  pocketAcrossItem: 'A caixa da porta embutida atravessaria “{item}”.',
  railIntoWall: 'O trilho da porta de celeiro bateria em uma parede.',
  pocketIntoWall: 'A caixa da porta embutida bateria em uma parede.',
  itemInRail: 'O item “{item}” ficaria no trilho da porta de celeiro.',
  itemInPocket: 'O item “{item}” ficaria na caixa da porta embutida.',

  // Funds and the hard budget (lib/budget)
  fundsPlainAmount: 'Os fundos aceitam apenas um valor simples, como {amount}',
  fundsUpTo: 'Os fundos vão até {amount}',
  fundsStartAt: 'Os fundos começam em {amount}',
  floorCloneOverBudget: 'Duplicar “{floor}” compra {amount} em móveis. {reason}',
  templateOverBudget: 'Acima do orçamento: {template} custa {price}, e restam {left} depois que esta casa for vendida de volta',
  overBudget: 'Acima do orçamento: restam {left}',

  // Door swings (lib/door-clearance). `names` is the joined list, `count` how many, `how` swing/slide/fold/lift/mixed.
  doorSwingBlocked: (p: MessageParams) => `Onde a porta ${opens(p.how, false)}, há: ${String(p.names)}.`,
  itemInDoorSwing: (p: MessageParams) =>
    `Este item ${p.hung ? 'está pendurado' : 'está'} onde ${
      Number(p.count) > 1 ? `estas portas ${opens(p.how, true)}` : `esta porta ${opens(p.how, false)}`
    }: ${String(p.names)}.`,

  // The corner cut-out (lib/cutout)
  dormersOnL: 'Águas-furtadas só ficam no telhado de uma casa retangular. Remova as águas-furtadas antes de recortar o canto.',
  dormersNeedRectangle: 'Águas-furtadas só ficam no telhado de uma casa retangular: preencha o recorte do canto para adicionar uma.',
  cutoutThroughEntrance: 'Esse canto cortaria a entrada recuada. Mova a entrada primeiro.',
  stairsInCorner: 'O item “{item}” está nesse canto. Mova-o primeiro.',
  noClearSpot: 'Não há mais nenhum lugar livre para o item “{item}”. Abra espaço ou remova-o primeiro.',
  wouldLandOn: 'O item “{item}” ficaria em cima de “{other}”. Mova um dos dois primeiro.',
  lockedWouldMove: 'O item “{item}” está travado e teria que ser movido. Destrave-o primeiro.',
  cutoutWings: 'Um recorte tem que deixar {length} de casa em cada ala.',
  resizeWings: 'A casa tem que manter {length} em cada ala ao lado do canto recortado.',

  // Garden surfaces (lib/grounds): why one isn't shown, and why one isn't laid
  groundNoteTooSmall: 'sobra muito pouco dela livre',
  groundNoteOnHouse: 'a casa a cobre',
  groundNoteOnSteps: 'os degraus da varanda a cobrem',
  groundNoteByNeighbour: 'a casa vizinha fica ali',
  groundNoteOffLot: 'ela passa do terreno, {margin} m em volta da casa',
  groundNoteOnPavement: 'ela fica sobre a calçada',
  groundNoteOnSurface: 'ali já há outra superfície de jardim',
  groundTooSmall: 'Pequena demais para uma superfície de jardim: arraste pelo menos 30 cm em cada direção.',
  groundOnHouse: 'Superfícies de jardim vão no terreno em volta da casa, não sobre ela.',
  groundOnSteps: 'Esses são os degraus da varanda: coloque a superfície ao lado deles.',
  groundByNeighbour: 'A casa vizinha fica ali.',
  groundOffLot: 'Superfícies de jardim ficam no terreno, a até {margin} m da casa.',
  groundOnPavement: 'A calçada chega até a parede da frente: não há jardim na frente para colocá-la.',
  groundOnSurface: 'Isso se sobrepõe a outra superfície de jardim.',
  groundTooMany: 'Um terreno comporta no máximo {max} superfícies de jardim: remova uma primeiro.',

  // Room stamps (lib/room-stamp)
  stampWallsThere: 'Essas paredes já existem.',
  stampAcrossPorch: 'Um cômodo não pode atravessar a varanda: ela fica fora da casa.',
  stampAcrossCorner: 'Um cômodo não pode atravessar o canto recortado: ele fica fora da casa.',
  floorWallsFull: 'Este andar já tem todas as paredes que pode comportar.',

  // Moving, copying and mirroring a room (lib/room-transfer)
  noRoomHere: 'Não há nenhum cômodo fechado ali.',
  roomWithHoles: 'Um cômodo com um vão de escada ou outro cômodo dentro dele ainda não pode ser movido.',
  roomAgainstPorch: 'Um cômodo encostado na varanda ou em um vão de escada fica onde está.',
  stairsStayWithRoom: 'O item “{item}” não pode se mover com um cômodo: mova a escada separadamente.',
  lockedInRoom: 'O item “{item}” está travado: destrave-o para mover o cômodo.',
  roomWontFit: 'O cômodo não caberia dentro da casa ali.',
  roomOnPorch: 'Um cômodo não pode ficar sobre a varanda nem sobre um vão de escada.',
  roomOnZone: 'O cômodo ficaria em cima da zona “{zone}”.',
  copyOnItself: 'A cópia ficaria em cima do próprio cômodo.',
  wallThroughRoom: 'Outra parede atravessaria o cômodo ali.',
  storeyWallsFull: 'Este andar já tem todas as paredes que pode comportar.',
  storeyItemsFull: 'Este andar já tem todos os itens que pode comportar.',
  storeyZonesFull: 'Este andar já tem todas as zonas que pode comportar.',
  itemLeavesWall: 'O item “{item}” sairia da sua parede ali.',
  itemInOuterWall: 'O item “{item}” acabaria dentro de uma parede externa ali.',
  itemOutsideHouse: 'O item “{item}” acabaria fora da casa ali.',
  zoneWontFit: 'A zona “{zone}” não caberia ali.',
  itemWouldOverlap: 'O item “{item}” se sobreporia a algo ali.',
  decorOverOpening: '“{decor}” acabaria na frente de “{opening}”.',
  noFreeSpot: 'Não há lugar livre para a cópia, nem aqui nem ao lado.',
  noFreeSpotBecause: 'Não há lugar livre para a cópia, nem aqui nem ao lado. {reason}',

  // Moving walls (lib/wall-edit, hooks/use-wall-edit, hooks/use-wall-draft)
  openingOnWallAxis: 'O item “{item}” fica alinhado com a parede: só pode ser virado ao contrário.',
  wallItemWontFit: 'O item “{item}” não caberia mais nessa parede: mova-o primeiro.',
  wallBothWontFit: '“{first}” e “{second}” não caberiam mais juntos nessa parede: mova um dos dois primeiro.',
  wallDecorOverOpening: '“{decor}” acabaria na frente de “{opening}”: mova um dos dois primeiro.',
  porchWallMoves: 'A parede do fundo da varanda se move com a entrada.',
  wallTooShort: 'Isso deixaria uma parede curta demais para ficar de pé.',
  wallThroughPorch: 'Uma parede não pode atravessar a varanda: ela fica fora da casa.',
  wallThroughCorner: 'Uma parede não pode atravessar o canto recortado: ele fica fora da casa.',
  wallOnWall: 'Isso colocaria uma parede em cima de outra.',
  wallPastOutside: 'Uma parede de {length} a partir daqui passa da parede externa.',
  porchWallGoes: 'A parede do fundo da varanda acompanha a entrada: remova a entrada em vez disso.',

  // The recessed entrance (lib/street)
  entranceTooNarrow: 'O recuo não cabe nesta parede da frente — alargue a casa.',
  entranceTooShallow: 'O recuo não cabe nesta casa — aumente a profundidade da casa.',
  entranceNoStreetStorey: 'Não há andar no nível da rua — abaixe a rua ou adicione um andar acima dela.',
  entranceTooLow: 'O andar no nível da rua é baixo demais para uma varanda.',
  entranceCutoutClash: 'O recuo invade o canto recortado da casa — mova-o ao longo da parede.',

  // The catalogue, files and EXPLORE
  gardenOnGround: 'Itens de jardim vão no térreo',
  closeDialogFirst: 'Feche primeiro a caixa de diálogo aberta e tente o arquivo novamente.',
  backupTooLarge: 'Este backup é grande demais para ser aberto aqui ({size} MB; backups abrem até {limit} MB).',
  dropOneFile: 'Solte um arquivo de cada vez.',
  openOneFile: 'Abra um arquivo de cada vez.',
  dropNotHouseFile: '“{file}” não é um arquivo de casa. Solte uma casa ou um backup em .json.',
  openNotHouseFile: '“{file}” não é um arquivo de casa. Abra uma casa ou um backup em .json.',
  notWhileExploring: 'Não durante a exploração — mude para PROJETAR ou MOBILIAR para alterar a casa',
  notWhileTouring: 'Uma casa compartilhada — use Ficar com uma cópia para editá-la',

  // Zones drawn on the plan (hooks/use-canvas-2d-interaction)
  zoneOnPorch: 'A varanda fica fora da casa, então não pode ser uma zona.',
  zoneInCorner: 'Esse canto fica fora da casa, então não pode ser uma zona.',

  // Pinned dimensions (hooks/use-measure-tool)
  dimensionsFull: 'Um andar mantém no máximo {max} cotas fixadas: desafixe uma primeiro.',
  dimensionCantPin: 'Essa medida não pode ser fixada.',
  dimensionPinned: 'Cota de {length} fixada na planta',
  dimensionUnpinned: 'Cota desafixada.',

  // A run of items in the placement ghost (hooks/use-placement-ghost)
  runLabel: '{length} · {count} × {item}',
  runBlocked: '“{item}” no caminho',
};
