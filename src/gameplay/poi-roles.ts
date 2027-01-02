/** Functional roles, independent of decorative asset/placement profiles. */
export const POI_ROLES = ['shop','market','hospital','police','workshop','fuel','dealer','marina','motel','bus-stop','fishing','restricted'] as const;
export type PoiRole = typeof POI_ROLES[number];
export const POI_NAMES: Record<PoiRole,string> = {
  shop:'Shop',market:'Market',hospital:'Hospital',police:'Police station',workshop:'Workshop / garage',
  fuel:'Fuel station',dealer:'Vehicle dealership',marina:'Marina',motel:'Motel / safehouse',
  'bus-stop':'Bus stop',fishing:'Fishing spot',restricted:'Restricted area',
};
export const isPoiRole = (value:unknown):value is PoiRole => typeof value === 'string' && (POI_ROLES as readonly string[]).includes(value);
