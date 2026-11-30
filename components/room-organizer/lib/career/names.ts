/**
 * The career's name pools (#1022): residents' first names and household
 * kinds, as keys. A commission stores keys only; the names shown come from
 * the `careerClients` dictionary at render time, so each language gives its
 * own names. Saved house names stay English, like every saved name.
 */
import { ENGLISH, t, type MessageId } from '../i18n';
import { listAnd } from '../message-lists';
import type { LotKind, Resident, ResidentTrait } from './types';

/** Every first-name key and its message; split in two halves so a household can mix them. */
const FIRST_NAMES = {
  ada: 'careerClients.nameAda',
  clara: 'careerClients.nameClara',
  emma: 'careerClients.nameEmma',
  hana: 'careerClients.nameHana',
  ines: 'careerClients.nameInes',
  lena: 'careerClients.nameLena',
  maya: 'careerClients.nameMaya',
  nora: 'careerClients.nameNora',
  rosa: 'careerClients.nameRosa',
  sofia: 'careerClients.nameSofia',
  yara: 'careerClients.nameYara',
  zoe: 'careerClients.nameZoe',
  ben: 'careerClients.nameBen',
  david: 'careerClients.nameDavid',
  elias: 'careerClients.nameElias',
  felix: 'careerClients.nameFelix',
  hugo: 'careerClients.nameHugo',
  jonas: 'careerClients.nameJonas',
  leo: 'careerClients.nameLeo',
  marco: 'careerClients.nameMarco',
  omar: 'careerClients.nameOmar',
  sam: 'careerClients.nameSam',
  theo: 'careerClients.nameTheo',
  yusuf: 'careerClients.nameYusuf',
} as const satisfies Record<string, MessageId>;

export type FirstNameKey = keyof typeof FIRST_NAMES;

/** Every first-name key, in a fixed order (generation picks by index). */
export const FIRST_NAME_KEYS = Object.keys(FIRST_NAMES) as FirstNameKey[];

export function isFirstNameKey(key: string): key is FirstNameKey {
  return Object.hasOwn(FIRST_NAMES, key);
}

/** A resident's first name in the language shown; the key itself for one this version doesn't know. */
export function residentName(key: string): string {
  return isFirstNameKey(key) ? t(FIRST_NAMES[key]) : key;
}

/** A resident's first name in English, for saved house names. */
export function residentNameEnglish(key: string): string {
  if (!isFirstNameKey(key)) return key;
  const id = FIRST_NAMES[key].slice('careerClients.'.length) as keyof typeof ENGLISH.careerClients;
  const message = ENGLISH.careerClients[id];
  return typeof message === 'string' ? message : key;
}

/** What kind of household a client is. */
export type HouseholdKey = 'couple' | 'family' | 'singleParent' | 'flatmates' | 'grandparents' | 'threeGenerations';

export const HOUSEHOLD_KEYS: readonly HouseholdKey[] = ['couple', 'family', 'singleParent', 'flatmates', 'grandparents', 'threeGenerations'];

export function isHouseholdKey(key: string): key is HouseholdKey {
  return (HOUSEHOLD_KEYS as readonly string[]).includes(key);
}

/** "A family of 4": the household in the language shown. */
export function householdLabel(key: string, residents: number): string {
  switch (isHouseholdKey(key) ? key : 'couple') {
    case 'couple':
      return t('careerClients.householdCouple');
    case 'family':
      return t('careerClients.householdFamily', { count: residents });
    case 'singleParent':
      return t('careerClients.householdSingleParent', { count: Math.max(1, residents - 1) });
    case 'flatmates':
      return t('careerClients.householdFlatmates', { count: residents });
    case 'grandparents':
      return t('careerClients.householdGrandparents');
    case 'threeGenerations':
      return t('careerClients.householdThreeGenerations');
    default:
      return t('careerClients.householdCouple');
  }
}

const TRAIT_IDS: Readonly<Record<ResidentTrait, MessageId>> = {
  cook: 'careerClients.traitCook',
  worksFromHome: 'careerClients.traitWorksFromHome',
  avoidsStairs: 'careerClients.traitAvoidsStairs',
  child: 'careerClients.traitChild',
  hostsDinners: 'careerClients.traitHostsDinners',
  gardener: 'careerClients.traitGardener',
  bookworm: 'careerClients.traitBookworm',
  nightOwl: 'careerClients.traitNightOwl',
  earlyRiser: 'careerClients.traitEarlyRiser',
  musician: 'careerClients.traitMusician',
};

/** "Loves cooking": a trait in the language shown. */
export function traitLabel(trait: ResidentTrait): string {
  return t(TRAIT_IDS[trait]);
}

const LOT_IDS: Readonly<Record<LotKind, MessageId>> = {
  starter: 'careerClients.lotStarter',
  narrow: 'careerClients.lotNarrow',
  corner: 'careerClients.lotCorner',
  sloped: 'careerClients.lotSloped',
  wideGarden: 'careerClients.lotWideGarden',
};

/** "Narrow terrace": a lot kind in the language shown. */
export function lotLabel(kind: LotKind): string {
  return t(LOT_IDS[kind]);
}

/** "Ada, 34": a resident and their age in the language shown. */
export function residentLine(resident: Pick<Resident, 'nameKey' | 'age'>): string {
  return t('careerClients.residentAge', { name: residentName(resident.nameKey), age: resident.age });
}

/** "Lena and Leo", "Maya, Theo and Ben": a household's first names in the language shown. */
export function residentNames(residents: readonly Pick<Resident, 'nameKey'>[]): string {
  return listAnd(residents.map((resident) => residentName(resident.nameKey)));
}
