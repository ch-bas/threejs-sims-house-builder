import type { Translation } from '../core';
import type { webxr as en } from '../en/webxr';

export const webxr: Translation<typeof en> = {
  viewItem: "Este item em RA (1:1)",
  viewItemHint: "O item selecionado em tamanho real, para ver se cabe no seu cômodo",
  searching: "Mova o telefone devagar para encontrar uma mesa ou o chão.",
  tapToPlace: "Toque para colocá-lo no anel.",
  placed: "Toque em outro lugar para movê-lo.",
  startFailed: "Não foi possível iniciar a RA. Tente novamente e permita a câmera se for pedido.",
  itemFailed: "Não foi possível gerar o modelo de RA deste item.",
};
