import { plural, type MessageParams, type Translation } from '../core';
import type { aHeader as en } from '../en/a-header';

const count = (p: MessageParams): number => Number(p.count);
const items = (n: number): string => plural(n, { one: '{count} objet', other: '{count} objets' }, 'fr');

export const aHeader: Translation<typeof en> = {
  floor: 'Étage',
  floors: 'Étages',
  itemCount: (p) => items(count(p)),
  floorHint: (p) => `${p.name} · ${items(count(p))}`,
  addAFloor: 'Ajouter un étage',
  maxFloors: '{max} étages au maximum',
  addFloor: 'Ajouter un étage',
  all: 'Tous',
  showAllPill: 'Afficher tous les étages à la fois (les étages inférieurs sont translucides)',
  showAllPill2D: 'Afficher tous les étages à la fois (les étages inférieurs sont translucides) — revenez à la vue 3D',
  allFloors: 'Tous les étages',
  showAllSwitcher: 'Afficher tous les étages à la fois (les autres étages sont translucides, ou pleins avec tous les murs montés)',
  showAllSwitcher2D:
    'Afficher tous les étages à la fois (les autres étages sont translucides, ou pleins avec tous les murs montés) — revenez à la vue 3D',
  duplicateFloor: 'Dupliquer l’étage actif',
  clone: 'Copier',
  addEmptyFloor: 'Ajouter un nouvel étage vide',
  floorName: 'Nom de l’étage',
  renameFloor: 'Renommer « {name} »',
  rename: 'Renommer',
  removeFloorQuestion: (p) => {
    const n = count(p);
    const name = `« ${p.name} »`;
    if (n === 0) return `Supprimer ${name} ?`;
    return n === 1 ? `Supprimer ${name} et son objet ?` : `Supprimer ${name} et ses ${n} objets ?`;
  },
  undoBringsFloorBack: 'Annuler rétablit l’étage.{note}',
  removeFloor: 'Supprimer l’étage',
  removeNamed: 'Supprimer « {name} »',
  moveNamedUp: 'Monter « {name} »',
  moveUp: 'Monter',
  moveNamedDown: 'Descendre « {name} »',
  moveDown: 'Descendre',
  floorsFooterTouch: 'Touchez ✎ pour renommer un étage. Chaque étage empile sa hauteur sur celui du dessous — {height} jusqu’à l’égout du toit.',
  floorsFooter: 'Double-cliquez sur un nom pour le renommer. Chaque étage empile sa hauteur sur celui du dessous — {height} jusqu’à l’égout du toit.',
  items: 'Objets',
  room: 'Pièce',
  cost: 'Coût',
  shareLink: 'Partager un lien vers cette maison',
  shareLinkHint: 'Partager un lien vers cette maison : il s’ouvre en visite',
  changedElsewhere: 'Modifiée dans un autre onglet',
  loadOtherHint: 'Charger la version de l’autre onglet (Ctrl+Z l’annule)',
  load: 'Charger',
  keepThisHint: 'Garder la version de cet onglet',
  dismiss: 'Fermer',
  quotaLabel: 'Stockage plein — modifications non enregistrées',
  quotaDetail:
    'Le stockage du navigateur est plein. Retirez l’image du plan, supprimez des agencements enregistrés ou des copies récupérées dans Gérer → Agencements enregistrés → Historique — ou gardez votre travail avec Gérer → Exporter / partager → JSON.',
  blockedLabel: 'L’enregistrement est bloqué dans ce navigateur — exportez un JSON pour garder votre travail',
  blockedDetail:
    'Ce navigateur bloque le stockage des sites (navigation privée, cookies bloqués ou réglage de confidentialité) : rien ne peut être enregistré ici. Gérer → Exporter / partager → JSON télécharge votre maison.',
  unknownLabel: 'Échec de l’enregistrement — exportez un JSON pour garder votre travail',
  unknownDetail: 'Le navigateur a refusé d’enregistrer la maison. Gérer → Exporter / partager → JSON garde votre travail.',
  newerLabel: 'Non enregistrée — une version plus récente a enregistré cette maison',
  newerDetail:
    'Une version plus récente de l’éditeur a enregistré cette maison en dernier. Enregistrer ici peut perdre des détails que seule cette version connaît, donc celle-ci attend votre accord : Enregistrer ici quand même continue d’enregistrer dans cette version, et Gérer → Exporter / partager → JSON garde ce qui est à l’écran dans tous les cas.',
  autoSaveOn: 'Enregistrement auto activé',
  saving: 'Enregistrement…',
  savedAgo: 'Enregistrée {age}',
  hide: 'Masquer',
  whatToDo: 'Que faire',
  saveHereAnyway: 'Enregistrer ici quand même',
  floorGround: 'Rez-de-chaussée',
  floorUpper: (p: MessageParams): string => (Number(p.level) === 1 ? '1er étage' : `${Number(p.level)}e étage`),
  houseDefault: 'Ma maison',
  houseUntitled: 'Sans titre',
};
