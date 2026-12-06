/** My furniture (#1110). */
import { type MessageParams, type Translation, plural } from '../core';
import type { furniture as en } from '../en/furniture';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

export const furniture: Translation<typeof en> = {
  title: "Meus móveis",
  intro: "Adicione um móvel que você já tem, no tamanho real. Os móveis salvos são colocados como qualquer item.",
  empty: "Nenhum móvel ainda.",
  newPiece: "Novo móvel",
  closeForm: "Fechar o formulário",
  name: "Nome",
  shape: "Formato",
  shapeBox: "Caixa",
  shapeLShape: "Em L",
  shapeCylinder: "Cilindro",
  width: "Largura",
  depth: "Profundidade",
  height: "Altura",
  colour: "Cor",
  category: "Categoria",
  price: "Preço",
  sizeHint: "Digite metros ou pés e polegadas, por exemplo 2,1 m ou 6' 11\".",
  save: "Salvar em Meus móveis",
  placeHint: "{name} — clique para pegar e clique de novo para colocar, ou pressione Enter para colocar e posicionar com o teclado",
  deleteNamed: "Excluir {name}",
  deleteTitle: "Excluir “{name}”?",
  deleteBody: "Ele sai de Meus móveis. Os que você já colocou continuam na casa.",
  delete: "Excluir",
  saved: "“{name}” salvo em Meus móveis.",
  noName: "Dê um nome ao móvel.",
  badWidth: "Digite uma largura entre {min} e {max}.",
  badDepth: "Digite uma profundidade entre {min} e {max}.",
  badHeight: "Digite uma altura entre {min} e {max}.",
  badPrice: "Digite um preço entre {min} e {max}.",
  full: "Meus móveis está cheio: exclua um móvel primeiro.",
  notSaved: "Não há mais espaço no armazenamento deste navegador para o móvel.",
  pieceLine: "{shape} · {size} × {height} · {price}",
  countPieces: (p) => plural(n(p), { one: "{count} móvel de Meus móveis", other: "{count} móveis de Meus móveis" }),
  skippedPieces: (p) => plural(n(p), { one: "{count} móvel de Meus móveis: a lista está cheia", other: "{count} móveis de Meus móveis: a lista está cheia" }),
  failedPieces: "Meus móveis",
  notInGame: 'Seus próprios móveis não podem ser colocados no modo de jogo.',
};
