import placements from '../world/catalog-placement-data.json' with { type: 'json' };
/** Approved GLBs now own these fixed art families. The standalone bollard is
 * already included in the warehouse shell, not rendered a second time. */
export const canonicalCatalogIds: ReadonlySet<string> = new Set([
  ...placements.map(p=>p.id), 'procedural-warehouse-bollard', 'procedural-wind-turbine-tower',
  'procedural-market-fruit-stall','procedural-market-fish-stall','procedural-market-counter','procedural-market-schedule-board',
  'procedural-beach-umbrella-teal','procedural-beach-umbrella-coral','procedural-beach-umbrella-blue',
]);
