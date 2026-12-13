/**
 * The career's name pools (#1022): residents' first names and household
 * kinds, as keys. A commission stores keys only; the names shown come from
 * the `careerClients` dictionary at render time, so each language gives its
 * own names. Saved house names stay English, like every saved name.
 */
import { ENGLISH, t, type MessageId } from '../i18n';
import { listAnd } from '../message-lists';
import type { LotKind, Resident, ResidentTrait } from './types';

/** The women's first names (#1197: a resident's body follows the list its name is from). */
const WOMEN_NAMES = {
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
} as const satisfies Record<string, MessageId>;

/** The men's first names. */
const MEN_NAMES = {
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

/** Every first-name key and its message, the women's then the men's, so a household can mix them. */
const FIRST_NAMES = { ...WOMEN_NAMES, ...MEN_NAMES } as const satisfies Record<string, MessageId>;

export type FirstNameKey = keyof typeof FIRST_NAMES;

/** Every first-name key, in a fixed order (generation picks by index). */
export const FIRST_NAME_KEYS = Object.keys(FIRST_NAMES) as FirstNameKey[];

export function isFirstNameKey(key: string): key is FirstNameKey {
  return Object.hasOwn(FIRST_NAMES, key);
}

/** #1197: whose list a first name is from: 'female', 'male', or null for a key this version doesn't know. */
export function nameGender(key: string): 'female' | 'male' | null {
  if (Object.hasOwn(WOMEN_NAMES, key)) return 'female';
  if (Object.hasOwn(MEN_NAMES, key)) return 'male';
  return null;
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

// --- House names --------------------------------------------------------------

/** The English name the quick job's house is saved under. */
export const QUICK_JOB_HOUSE_NAME = 'Quick job';

const HOUSE_FOR = 'House for ';
const AND_FAMILY = ' & family';

/**
 * The English name a commission's house is saved under: "House for Ada &
 * Ben", "House for Ada & family", or the quick job's. Saved names stay
 * English; `houseNameShown` is the same name in the language shown.
 */
export function houseNameEnglish(residents: readonly Pick<Resident, 'nameKey'>[], quick = false): string {
  if (quick) return QUICK_JOB_HOUSE_NAME;
  const [first, second] = residents;
  const a = residentNameEnglish(first?.nameKey ?? '');
  if (residents.length === 2 && second) return `${HOUSE_FOR}${a} & ${residentNameEnglish(second.nameKey)}`;
  return `${HOUSE_FOR}${a}${AND_FAMILY}`;
}

/** `houseNameEnglish` in the language shown, with each resident's first name in that language. */
export function houseNameShown(residents: readonly Pick<Resident, 'nameKey'>[], quick = false): string {
  if (quick) return t('careerQuick.houseName');
  const [first, second] = residents;
  const a = residentName(first?.nameKey ?? '');
  if (residents.length === 2 && second) return t('careerClients.houseForTwo', { a, b: residentName(second.nameKey) });
  return t('careerClients.houseForFamily', { a });
}

let englishKeys: Map<string, FirstNameKey> | null = null;

/** The first-name key whose English name is `english`, or null. */
function firstNameKeyOf(english: string): FirstNameKey | null {
  if (!englishKeys) englishKeys = new Map(FIRST_NAME_KEYS.map((key) => [residentNameEnglish(key), key]));
  return englishKeys.get(english) ?? null;
}

/**
 * The residents and kind a saved English house name was generated from, or
 * null when it isn't one `houseNameEnglish` makes (a name the player typed).
 * Lets a name without its house (a library or restore-point list) be shown
 * in the language shown.
 */
export function parseHouseName(name: string): { residents: Pick<Resident, 'nameKey'>[]; quick: boolean } | null {
  if (name === QUICK_JOB_HOUSE_NAME) return { residents: [], quick: true };
  if (!name.startsWith(HOUSE_FOR)) return null;
  const rest = name.slice(HOUSE_FOR.length);
  if (rest.endsWith(AND_FAMILY)) {
    const key = firstNameKeyOf(rest.slice(0, -AND_FAMILY.length));
    // "& family" is also the name of a household of one or of three and more.
    return key === null ? null : { residents: [{ nameKey: key }], quick: false };
  }
  const parts = rest.split(' & ');
  if (parts.length !== 2) return null;
  const a = firstNameKeyOf(parts[0] ?? '');
  const b = firstNameKeyOf(parts[1] ?? '');
  return a === null || b === null ? null : { residents: [{ nameKey: a }, { nameKey: b }], quick: false };
}
