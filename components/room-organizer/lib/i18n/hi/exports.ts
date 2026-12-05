import type { MessageParams, Translation } from '../core';
import type { exports as en } from '../en/exports';

/** Hindi "सामान" is the same in singular and plural. */
const items = (p: MessageParams): string => `${p.count} सामान`;

export const exports: Translation<typeof en> = {
  scheduleTitle: 'सामान की सूची',
  scheduleItem: 'सामान',
  scheduleSizeMetric: 'चौ × गह × ऊँ (मी)',
  scheduleSizeImperial: 'चौ × गह × ऊँ',
  scheduleQty: 'मात्रा',
  schedulePrice: 'कीमत',
  scheduleTotal: 'कुल',
  north: 'उ',
  printTitle: '{title} — फ़्लोर प्लान',
  allFloors: '{house} — सभी मंज़िलें',
  floorOfFloors: '{floor} ({count} में से {index})',
  itemsDrawn: items,
  itemsDrawnOmitted: (p) => `${items(p)} (दीवारों के बाहर के ${p.omitted} नहीं दिखाए गए)`,
  project: 'प्रोजेक्ट',
  floor: 'मंज़िल',
  footprint: 'बाहरी माप',
  scale: 'पैमाना',
  date: 'तारीख़',
  drawnBy: 'बनाया गया',
  blueprintTitle: '{title} — ब्लूप्रिंट',
  planImage: 'फ़्लोर प्लान',
  blueprintSubtitle: '{size} · {count} सामान · {cost}',
  statistics: 'आँकड़े',
  statItems: 'सामान: {count}',
  statFloorArea: 'फ़र्श का क्षेत्रफल: {area}',
  statFootprint: 'फ़र्नीचर द्वारा घेरी जगह: {area}',
  statCost: 'लागत: {cost}',
  byCategory: 'श्रेणी के अनुसार',
  categoryCount: '{category}: {count}',
  byZone: 'ज़ोन के अनुसार',
  zoneLine: '{zone}: {count} सामान · {cost} · {area}',
  offThePlan: 'नक्शे से बाहर (दिखाने के लिए बहुत दूर)',
  outsideTheWalls: '{icon} {item}: दीवारों से {distance} बाहर',
};
