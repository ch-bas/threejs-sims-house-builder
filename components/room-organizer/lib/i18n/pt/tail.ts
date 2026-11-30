import { type MessageParams, type Translation, fill, plural } from '../core';
import type { tail as en } from '../en/tail';

/** `{count}` picks the form; the other slots fill after. */
const counted = (p: MessageParams, one: string, other: string): string => fill(plural(Number(p.count), { one, other }, 'pt'), p);

export const tail: Translation<typeof en> = {
  // Walls & floor
  wallsTitle: '🎨 Paredes e piso',
  floorPatternLabel: 'Padrão do piso',
  floorPatternAria: 'Padrão do piso',
  wallPatternLabel: 'Padrão da parede',
  wallPatternAria: 'Padrão da parede',
  wallNorth: 'Parede norte',
  wallSouth: 'Parede sul',
  wallEast: 'Parede leste',
  wallWest: 'Parede oeste',
  floorSolid: 'Liso',
  floorWood: 'Tábuas de madeira',
  floorTile: 'Cerâmica',
  floorCarpet: 'Carpete',
  floorConcrete: 'Concreto',
  wallSolid: 'Lisa',
  wallBrick: 'Tijolo',
  wallWallpaper: 'Papel de parede',
  wallPanel: 'Painel de madeira',
  wallPlaster: 'Reboco',
  wallSiding: 'Revestimento',
  wallTile: 'Azulejo',

  // Start chooser
  welcomeTitle: 'Boas-vindas ao jogo',
  welcomeTagline: 'Um construtor de casas em 3D para a web moderna',
  welcomeIntro:
    'Construa paredes e portas em PROJETAR, encha os cômodos em MOBILIAR e depois dê uma volta em EXPLORAR. Como você quer começar?',
  startEmpty: 'Começar do zero',
  surpriseTemplate: 'Me surpreenda com um modelo',
  pickTemplate: 'Ou escolha um modelo',

  // Zone chip
  zoneDrawTouch: 'Arraste para adicionar, toque para ajustar',
  zoneDrawHint: 'Arraste para adicionar uma zona · clique em uma para ajustar · Esc para parar',
  stopDrawingZones: 'Parar de desenhar zonas',
  done: 'Concluído',
  nameThisZone: 'Dê um nome a esta zona',
  zoneName: 'Nome da zona',
  save: 'Salvar',

  // Zones panel
  zonesTitle: '🏷️ Zonas',
  drawingZones: '✏️ Desenhando zonas — clique para parar',
  drawZone: '✏️ Desenhar zona',
  drawingHint: 'Arraste um retângulo na planta 2D e depois dê um nome a ele.',
  nameRoomsHint: 'Dê nomes aos cômodos deste andar para ver quanto cada um custa e mede.',
  tooManyWalls: 'Cômodos não são detectados em um andar com mais de {count} paredes.',
  roomsWithoutName: 'Cômodos sem nome',
  closedRoom: 'Cômodo fechado · {area}',
  nameThisRoom: 'Dê um nome a este cômodo',
  zonesOnFloor: 'Zonas deste andar',
  zoneColour: 'Cor de {zone}',
  renameZone: 'Renomear {zone}',
  rename: 'Renomear',
  deleteZone: 'Excluir {zone}',
  zoneStats: (p) => counted(p, '{count} item · {cost} · {area}', '{count} itens · {cost} · {area}'),
  zoneStatsFollows: (p) =>
    counted(p, '{count} item · {cost} · {area} · segue as paredes', '{count} itens · {cost} · {area} · segue as paredes'),
  zoneFloorPattern: 'Padrão do piso de {zone}',
  zoneFloorColour: 'Cor do piso de {zone}',
  storeyFloor: 'Piso do andar',
  reset: 'Redefinir',
  zoneDefaultName: 'Zona {number}',
};
