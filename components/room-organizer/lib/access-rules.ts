/**
 * The access check's rule sets (#1107): the widths each asks for. Small and
 * loaded with the editor; the check itself (`lib/access-check`) loads only
 * when it is first switched on.
 */
export type AccessRuleSetId = 'simple' | 'iso' | 'ada';

/** The widths a rule set asks for, in metres. */
export interface AccessRules {
  /** A door's clear opening. */
  door: number;
  /** A corridor's clear width. */
  corridor: number;
  /** The turning circle's diameter. */
  turning: number;
}

/**
 * Presets, not codes: exact numbers differ between countries and editions.
 * "Simple" is a plain rule of thumb; the ISO-like set follows ISO 21542's
 * usual figures; the ADA-like set the US figures (32 in doors, 36 in
 * routes, a 60 in circle).
 */
export const ACCESS_RULES: Readonly<Record<AccessRuleSetId, AccessRules>> = {
  simple: { door: 0.75, corridor: 0.9, turning: 1.5 },
  iso: { door: 0.8, corridor: 1.2, turning: 1.5 },
  ada: { door: 0.815, corridor: 0.915, turning: 1.525 },
};

export const ACCESS_RULE_SETS: readonly AccessRuleSetId[] = ['simple', 'iso', 'ada'];

export function isAccessRuleSet(value: unknown): value is AccessRuleSetId {
  return typeof value === 'string' && Object.hasOwn(ACCESS_RULES, value);
}
