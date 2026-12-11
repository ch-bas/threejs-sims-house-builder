import type { Translation } from '../core';
import type { halfWalls as en } from '../en/half-walls';

export const halfWalls: Translation<typeof en> = {
  title: 'दीवार की ऊँचाई',
  full: 'पूरी',
  half: 'आधी',
  top: 'ऊपरी सिरा',
  itemTooTall: 'इस दीवार पर लगा {item} उस ऊँचाई के नीचे नहीं समाएगा। पहले उसे हटाएँ।',
  openingTooTall: '{item} उस आधी दीवार से ऊपर निकल जाएगा जिसमें यह लगा है।',
  decorAbove: 'यह उस आधी दीवार से ऊपर निकल जाएगा जिस पर यह टँगा है।',
};
