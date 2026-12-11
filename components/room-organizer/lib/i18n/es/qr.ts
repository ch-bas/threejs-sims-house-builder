import type { Translation } from '../core';
import type { qr as en } from '../en/qr';

export const qr: Translation<typeof en> = {
  button: 'Código QR',
  buttonHint: 'Muestra un código QR del enlace de esta casa para abrirla en un teléfono',
  arButton: 'AR en tu teléfono',
  arButtonHint: 'Este equipo no puede mostrar AR: escanea un código para abrir la casa en tu teléfono, lista para AR',
  shareTitle: 'Compartir con un código QR',
  arTitle: 'Ver en AR en tu teléfono',
  shareHint: 'Escanea el código con la cámara de un teléfono para abrir esta casa.',
  arHint: 'Escanea el código con la cámara de tu teléfono. La casa se abre allí con «Ver en AR» listo para empezar.',
  preparing: 'Creando el código…',
  codeLabel: 'Código QR del enlace a esta casa',
  linkLabel: 'Enlace a esta casa',
  copyLink: 'Copiar enlace',
  linkCopied: 'Enlace copiado',
  planLeftOut: 'La imagen del plano no está en el enlace.',
  tooLong: 'El enlace de esta casa tiene {length} caracteres, demasiado largo para un código QR (como máximo {max}). Comparte el enlace o el archivo de la casa.',
  tooLargeForLink: 'Esta casa es demasiado grande para un enlace, así que tampoco puede ser un código QR. Comparte el archivo de la casa.',
  failed: 'No se pudo crear el código.',
  notLoaded: 'No se pudo cargar el creador de códigos QR. Revisa tu conexión e inténtalo de nuevo.',
  noArHere: 'Este navegador no puede iniciar AR. Abre el enlace en un iPhone, un iPad o un teléfono Android con AR.',
};
