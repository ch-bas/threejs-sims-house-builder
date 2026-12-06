import { plural, type MessageParams, type Translation } from '../core';
import type { delivery as en } from '../en/delivery';

export const delivery: Translation<typeof en> = {
  check: 'Vérifier la livraison',
  checkHint: 'Suit le chemin depuis la porte d’entrée et repère une porte, un passage ou un escalier qui pourrait bloquer',
  fits: 'Passe probablement : le chemin depuis la porte d’entrée semble dégagé.',
  fitsTight: ({ count }: MessageParams) =>
    plural(
      Number(count),
      {
        one: 'Passe probablement, mais un endroit du chemin est étroit : mesurez-le avant le jour de la livraison.',
        other: 'Passe probablement, mais {count} endroits du chemin sont étroits : mesurez-les avant le jour de la livraison.',
      },
      'fr'
    ),
  doorWidth: 'Vérifiez cette porte : environ {have} de passage, et « {item} » demande au moins {need}.',
  doorHeight: 'Vérifiez cette porte : environ {have} de hauteur, et « {item} » demande au moins {need}.',
  doorTurn: 'Vérifiez cette porte : seulement environ {have} devant elle pour faire pivoter « {item} ».',
  passage: 'Vérifiez ce passage : environ {have} de large, et « {item} » demande au moins {need}.',
  stairWidth: 'Vérifiez l’escalier : environ {have} de large côté rampe, et « {item} » demande au moins {need}.',
  stairHeadroom: 'Vérifiez l’échappée au-dessus de l’escalier : environ {have}, et « {item} » demande au moins {need}.',
  stairTurn: 'Vérifiez le tournant de l’escalier : il est sans doute trop serré pour « {item} ».',
  noStairs: 'Aucun escalier ne mène à l’étage « {floor} » : impossible d’y monter « {item} ».',
  noWay: 'Aucun chemin depuis la porte d’entrée jusqu’à « {item} » : un mur le ferme.',
  noDoor: 'Cette maison n’a aucune porte extérieure pour faire entrer « {item} ».',
  markedOn: 'Le point de blocage est marqué en rouge sur le plan de l’étage « {floor} ».',
  caveat: 'Simple indication : mesurez l’objet et chaque porte du parcours avant d’acheter.',
  showOn: 'Afficher sur « {floor} »',
  loadFailed: 'La vérification de livraison n’a pas pu se charger. Vérifiez votre connexion et réessayez.',
};
