import { plural, type MessageParams, type Translation } from '../core';
import type { aCatalogue as en } from '../en/a-catalogue';

const count = (p: MessageParams): number => Number(p.count);

export const aCatalogue: Translation<typeof en> = {
  securityCameras: 'Câmeras de segurança',
  catalogue: 'Catálogo',
  catalogueSelection: 'Seleção do catálogo',
  all: 'Tudo',
  previous: 'Anterior',
  next: 'Próximo',
  showCatalogue: 'Mostrar catálogo',
  hideCatalogue: 'Ocultar catálogo',
  overBudget: 'Acima do orçamento',
  stripTileHint:
    '{item} — {price}. Clique para pegar e clique de novo para posicionar, arraste para a vista ou pressione Enter para posicionar e ajustar com o teclado.',
  panelTileHint:
    '{item} — clique para pegar e clique de novo para posicionar, arraste para a vista ou pressione Enter para posicionar e ajustar com o teclado',
  modelCount: (p) => plural(count(p), { one: '{count} modelo', other: '{count} modelos' }, 'pt'),
  cameraTypeHint: 'Câmera {type} — {blurb} ({models})',
  typeCamera: 'Câmera {type}',
  example: ' · ex.: {model}',
  dropsOnWall: 'Fixa na parede mais próxima · troque o modelo exato no painel dela',
  cctvDome: 'Dome',
  cctvBullet: 'Bullet',
  cctvPTZ: 'PTZ',
  cctvIndoor: 'Interna',
  cctvBattery: 'Bateria',
  itemCount: (p) => plural(count(p), { one: '{count} item', other: '{count} itens' }, 'pt'),
  searchFurniture: 'Buscar móveis',
  searchPlaceholder: '🔍 Buscar móveis…',
  noMatch: 'Nenhum item corresponde a este filtro.',
  tryBroader: 'Tente uma categoria mais ampla ou limpe a busca.',
  panelHint: 'Clique para pegar e clique para posicionar · arraste para a vista · Enter para posicionar com o teclado',
  dragToLay: (p) => `Arraste do lado de fora da casa para aplicar ${String(p.surface).toLowerCase()}`,
  dragToLayEsc: (p) => `Arraste do lado de fora da casa para aplicar ${String(p.surface).toLowerCase()} · Esc para parar`,
  stopLaying: 'Parar de aplicar superfícies de jardim',
  done: 'Concluído',
  gardenSurfaces: '🌿 Superfícies de jardim',
  layGround: 'Aplicar uma superfície de jardim',
  dragRectangle: 'Arraste um retângulo na planta 2D, do lado de fora da casa.',
  groundsFull: 'Um terreno comporta no máximo {max} superfícies de jardim.',
  groundsIntro: 'Faça um pátio, uma entrada de cascalho, um deck ou um gramado no terreno ao redor da casa.',
  groundsOnLot: 'Superfícies de jardim no terreno',
  groundKind: '{label}: tipo',
  groundNotShown: ' · não exibida: {reason}',
  removeGround: 'Remover {label}',
};
