import { lazyComponent, lazyPart } from '../hooks/lazy-part';

/*
 * Drawer panels, popover rows and buttons that load on first
 * use (`hooks/lazy-part.ts`): chunks of their own, fetched when the page is
 * idle after the first frame, so they stay out of the editor's first
 * download. Each renders exactly what its module does once it is there.
 */

const designOptions = lazyPart(() => import('./design-options-panel'));
const planChecks = lazyPart(() => import('./plan-checks-panel'));
const myFurniture = lazyPart(() => import('./my-furniture-panel'));
const sunSite = lazyPart(() => import('./sun-site-panel'));
const cozyPrompts = lazyPart(() => import('./cozy-prompts-panel'));
const deliveryCheck = lazyPart(() => import('./delivery-check'));
const switchLinks = lazyPart(() => import('./switch-links'));
const itemRestRow = lazyPart(() => import('./item-rest-row'));
const cutoutsPrint = lazyPart(() => import('./cutouts-print-button'));
const eyedropperButton = lazyPart(() => import('./eyedropper-button'));

/** Design options (#1113), in the drawer. */
export const DesignOptionsPanel = lazyComponent(designOptions, (module) => module.DesignOptionsPanel);
/** The access and kitchen checks (#1107, #1108), in the drawer. */
export const PlanChecksPanel = lazyComponent(planChecks, (module) => module.PlanChecksPanel);
/** My furniture (#1110), in the drawer. */
export const MyFurniturePanel = lazyComponent(myFurniture, (module) => module.MyFurniturePanel);
/** The true sun's place and date (#1106), in the drawer. */
export const SunSitePanel = lazyComponent(sunSite, (module) => module.SunSitePanel);
/** The sun's date slider (#1106), under the time of day. */
export const SunDateSlider = lazyComponent(sunSite, (module) => module.SunDateSlider);
/** Cosy prompts (#1124), in the drawer. */
export const CozyPromptsPanel = lazyComponent(cozyPrompts, (module) => module.CozyPromptsPanel);
/** The delivery check (#1109), in the item popover. */
export const DeliveryCheck = lazyComponent(deliveryCheck, (module) => module.DeliveryCheck);
/** A light switch's links (#1112), in the item popover. */
export const SwitchLinks = lazyComponent(switchLinks, (module) => module.SwitchLinks);
/** What a small item stands on (#1115), in the item popover. */
export const ItemRestRow = lazyComponent(itemRestRow, (module) => module.ItemRestRow);
/** "Print furniture cut-outs" (#1126), in the print-to-scale options. */
export const CutoutsPrintButton = lazyComponent(cutoutsPrint, (module) => module.CutoutsPrintButton);
/** The colour popover's pipette (#1116); offered only once the editor's pipette layer is up. */
export const EyedropperButton = lazyComponent(eyedropperButton, (module) => module.EyedropperButton);
