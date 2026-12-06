/*
 * The editor's own overlays (#1106, #1107, #1108, #1109, #1112), one chunk
 * loaded on first use through `hooks/plan-overlays.ts`: the plan's sun
 * hours, electrical layer, plan checks and delivery route, and the sun
 * hours' tint in 3D. Of these, only the electrical layer is ever printed or
 * exported: the blueprint imports these drawers itself, SVG and DXF draw it
 * from lib/electrical.
 */
export { drawDeliveryRoute } from '../canvas-2d/delivery-overlay';
export { drawElectricalLayer, drawElectricalLegend, electricalLegendSize } from '../canvas-2d/electrical-plan';
export { drawPlanChecks } from '../canvas-2d/plan-checks';
export { drawSunHours, drawSunHoursLegend, sunHoursLabelBoxes } from '../canvas-2d/sun-hours-overlay';
export { cachedRoomSunHours, planSunHours } from '../lib/sun-hours';
export { buildSunHoursOverlay, removeSunHoursOverlay } from '../three/sun-hours-overlay';
