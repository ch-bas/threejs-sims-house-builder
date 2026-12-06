import { plural, type MessageParams, type Translation } from '../core';
import type { delivery as en } from '../en/delivery';

export const delivery: Translation<typeof en> = {
  check: 'Comprobar la entrega',
  checkHint: 'Sigue el camino desde la puerta principal y busca una puerta, un paso o una escalera por donde quizá no pase',
  fits: 'Probablemente cabe: el camino desde la puerta principal parece despejado.',
  fitsTight: ({ count }: MessageParams) =>
    plural(
      Number(count),
      {
        one: 'Probablemente cabe, pero hay un punto estrecho en el camino: mídelo antes del día de la entrega.',
        other: 'Probablemente cabe, pero hay {count} puntos estrechos en el camino: mídelos antes del día de la entrega.',
      },
      'es'
    ),
  doorWidth: 'Revisa esta puerta: tiene unos {have} de paso libre y «{item}» necesita al menos {need}.',
  doorHeight: 'Revisa esta puerta: tiene unos {have} de alto y «{item}» necesita al menos {need}.',
  doorTurn: 'Revisa esta puerta: delante solo hay unos {have} para girar «{item}».',
  passage: 'Revisa este paso: tiene unos {have} de ancho y «{item}» necesita al menos {need}.',
  stairWidth: 'Revisa la escalera: tiene unos {have} de ancho dentro del pasamanos y «{item}» necesita al menos {need}.',
  stairHeadroom: 'Revisa la altura libre sobre la escalera: unos {have}, y «{item}» necesita al menos {need}.',
  stairTurn: 'Revisa el giro de la escalera: probablemente es demasiado estrecho para «{item}».',
  noStairs: 'Ninguna escalera llega a «{floor}», así que no se puede llevar «{item}» hasta allí.',
  noWay: 'No hay camino desde la puerta principal hasta «{item}»: una pared lo cierra.',
  noDoor: 'Esta casa no tiene ninguna puerta exterior para meter «{item}».',
  markedOn: 'El punto conflictivo está marcado en rojo en el plano de «{floor}».',
  caveat: 'Solo es una guía: mide el objeto y cada puerta del camino antes de comprar.',
  showOn: 'Mostrar en «{floor}»',
  loadFailed: 'No se pudo cargar la comprobación de la entrega. Revisa tu conexión y vuelve a intentarlo.',
};
