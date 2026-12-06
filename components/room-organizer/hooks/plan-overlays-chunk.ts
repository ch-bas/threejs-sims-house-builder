/*
 * The editor's own overlays (#1106, #1107, #1108, #1109, #1112), one chunk
 * loaded on first use through `hooks/plan-overlays.ts`: the plan's sun
 * hours, electrical layer, plan checks and delivery route, and the sun
 * hours' tint in 3D. Prints, exports and thumbnails draw none of them.
 */
export { drawDeliveryRoute } from '../canvas-2d/delivery-overlay';
export { drawElectricalLayer, drawElectricalLegend, electricalLegendSize } from '../canvas-2d/electrical-plan';
export { drawPlanChecks } from '../canvas-2d/plan-checks';
export { drawSunHours, drawSunHoursLegend } from '../canvas-2d/sun-hours-overlay';
export { cachedRoomSunHours, planSunHours } from '../lib/sun-hours';
export { buildSunHoursOverlay, removeSunHoursOverlay } from '../three/sun-hours-overlay';
