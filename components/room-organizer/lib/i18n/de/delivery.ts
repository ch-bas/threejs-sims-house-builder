import { plural, type MessageParams, type Translation } from '../core';
import type { delivery as en } from '../en/delivery';

export const delivery: Translation<typeof en> = {
  check: 'Lieferung prüfen',
  checkHint: 'Verfolgt den Weg von der Haustür hinein und findet Türen, Durchgänge oder Treppen, an denen es hängen bleiben könnte',
  fits: 'Passt wahrscheinlich: Der Weg von der Haustür sieht frei aus.',
  fitsTight: ({ count }: MessageParams) =>
    plural(
      Number(count),
      {
        one: 'Passt wahrscheinlich, aber eine Stelle auf dem Weg ist eng: Miss sie vor dem Liefertag nach.',
        other: 'Passt wahrscheinlich, aber {count} Stellen auf dem Weg sind eng: Miss sie vor dem Liefertag nach.',
      },
      'de'
    ),
  doorWidth: 'Prüf diese Tür: etwa {have} lichte Breite, „{item}“ braucht mindestens {need}.',
  doorHeight: 'Prüf diese Tür: etwa {have} hoch, „{item}“ braucht mindestens {need}.',
  doorTurn: 'Prüf diese Tür: Davor ist nur etwa {have} Platz, um „{item}“ zu drehen.',
  passage: 'Prüf diesen Durchgang: etwa {have} breit, „{item}“ braucht mindestens {need}.',
  stairWidth: 'Prüf die Treppe: etwa {have} breit innerhalb des Handlaufs, „{item}“ braucht mindestens {need}.',
  stairHeadroom: 'Prüf die Kopfhöhe über der Treppe: etwa {have}, „{item}“ braucht mindestens {need}.',
  stairTurn: 'Prüf die Wendung der Treppe: Für „{item}“ ist sie wahrscheinlich zu eng.',
  noStairs: 'Keine Treppe führt zur Etage „{floor}“, also lässt sich „{item}“ nicht dorthin tragen.',
  noWay: 'Von der Haustür führt kein Weg zu „{item}“: Eine Wand schließt ihn ab.',
  noDoor: 'Dieses Haus hat keine Außentür, durch die „{item}“ hereinkommen könnte.',
  markedOn: 'Die Engstelle ist im Grundriss der Etage „{floor}“ rot markiert.',
  caveat: 'Nur ein Anhaltspunkt: Miss das Objekt und jede Tür auf dem Weg, bevor du kaufst.',
  showOn: 'In „{floor}“ zeigen',
  loadFailed: 'Die Lieferprüfung konnte nicht geladen werden. Prüf deine Verbindung und versuch es noch einmal.',
};
