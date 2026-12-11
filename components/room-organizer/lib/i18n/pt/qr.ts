import type { Translation } from '../core';
import type { qr as en } from '../en/qr';

export const qr: Translation<typeof en> = {
  button: 'Código QR',
  buttonHint: 'Mostra um código QR do link desta casa para abri-la em um celular',
  arButton: 'RA no seu celular',
  arButtonHint: 'Este computador não consegue mostrar RA: escaneie um código para abrir a casa no seu celular, pronta para RA',
  shareTitle: 'Compartilhar com um código QR',
  arTitle: 'Ver em RA no seu celular',
  shareHint: 'Escaneie o código com a câmera de um celular para abrir esta casa.',
  arHint: 'Escaneie o código com a câmera do seu celular. A casa abre lá com “Ver em RA” pronto para começar.',
  preparing: 'Criando o código…',
  codeLabel: 'Código QR do link para esta casa',
  linkLabel: 'Link para esta casa',
  copyLink: 'Copiar link',
  linkCopied: 'Link copiado',
  planLeftOut: 'A imagem da planta não está no link.',
  tooLong: 'O link desta casa tem {length} caracteres, longo demais para um código QR (no máximo {max}). Compartilhe o link ou o arquivo da casa.',
  tooLargeForLink: 'Esta casa é grande demais para um link, então também não pode virar um código QR. Compartilhe o arquivo da casa.',
  failed: 'Não foi possível criar o código.',
  notLoaded: 'Não foi possível carregar o criador de código QR. Verifique sua conexão e tente de novo.',
  noArHere: 'Este navegador não consegue iniciar RA. Abra o link em um iPhone, iPad ou celular Android com RA.',
};
