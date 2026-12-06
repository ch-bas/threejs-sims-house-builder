import type { Translation } from '../core';
import type { photos as en } from '../en/photos';

export const photos: Translation<typeof en> = {
  title: "Sua foto",
  choose: "Usar minha foto…",
  change: "Trocar foto…",
  remove: "Remover foto",
  floorImage: "Imagem do piso",
  wallImage: "Imagem das paredes",
  chooseImage: "Usar minha imagem…",
  changeImage: "Trocar imagem…",
  removeImage: "Remover imagem",
  tileWidth: "Largura do ladrilho",
  tileHeight: "Altura do ladrilho",
  tileHint: "O tamanho real de um ladrilho, por exemplo {example}.",
  tileRange: "Um ladrilho mede entre {min} e {max} de lado.",
  working: "Lendo a imagem…",
  notImage: "Esse arquivo não é uma imagem.",
  unreadable: "Não foi possível ler essa imagem.",
  sessionOnly: "Este navegador não conseguiu guardar a imagem, então ela só aparece até a página ser fechada.",
  shareNote: "Links compartilhados não levam suas imagens: lá aparecem as cores delas.",
};
