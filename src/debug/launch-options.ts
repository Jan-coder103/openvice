export type Choice = { value: string; label: string; group?: string; implies?: Readonly<Record<string, string>> };
type Field = {
  key: string;
  label: string;
  description: string;
  choices: readonly Choice[];
  inspect?: boolean;
  type?: 'time';
};
const choice = (value: string, label: string, implies?: Choice['implies']): Choice => ({ value, label, ...(implies ? { implies } : {}) });
const labels = (values: string) => values.split('|').map(v => {
  const [value, label] = v.split(':');
  return choice(value!, label ?? humanize(value!));
});
const humanize = (value: string) => value.replace(/[-_]/g, ' ').replace(/^./, c => c.toUpperCase());
const toggle = (key: string, label: string, description: string, inspect = false): Field =>
  ({ key, label, description, inspect, choices: [choice('1', 'Enabled')] });
const reference = (key: string, label: string, description: string, inspect = false): Field =>
  ({ key, label, description, inspect, choices: [choice('original', 'Original implementation')] });

export type LaunchPlaces = {
  east: readonly string[];
  downtown: readonly string[];
  construction: readonly string[];
  buildings: readonly { id: string; name?: string }[];
  doors: readonly { id: string; name: string }[];
  retail: readonly { id: string }[];
  ambient: readonly { id: string }[];
  cars: readonly { id: string; definition: { id: string } }[];
};

export function launchGroups(places: LaunchPlaces) {
  const grouped = (group: string, items: readonly Choice[]) => items.map(item => ({ ...item, group }));
  const withFlag = (values: string, flag: string) => labels(values).map(v => ({ ...v, implies: { [flag]: '1' } }));
  const starts = [
    ...grouped('Roads and vehicles', labels('parking:Parked car|motorcycle|props:Breakable roadside props|boat:Boat boarding|helicopter|plane|airport:Airfield entrance|traffic:Traffic route|traffic-reactions:Blocked traffic bypass|pedestrians:Sidewalk residents|signals:Boulevard traffic lights|downtown-signals:Downtown traffic lights|junction:Lane junction|taxi|takeover:Vehicle takeover|bus-boulevard:Boulevard buses|bus-downtown:Downtown buses|crossing:Boulevard crossing|west:West bridge|east:East bridge|east-drive:Drive the east bridge|downtown-drive:Drive downtown|parking-deck:Parking garage|parking-walk:Parking garage pedestrian ramp|parking-drive:Parking garage car ramp')),
    ...grouped('Landmarks and viewpoints', [...labels('harbor:Harbor approach|quay:Harbor boardwalk|dock:Outer dock|beach:South beach|lighthouse|prison:Prison entrance|prison-yard:Prison yard|farm|wind-farm:North Ridge Wind Farm|quarry:Heron Pit Quarry|coast-guard:Coast guard base|village:Heron Village|courthouse:Courthouse and Police HQ|courthouse-yard:Police cruiser yard|palm-ridge:Palm Ridge viewpoint|reservoir:Heron Reservoir|reservoir-dam:Reservoir dam|reservoir-jetty:Reservoir jetty|skyline:Skyline arcade|skyline-street:Skyline street view|skyline-approach:Skyline arrival|skyline-rear:Skyline rear view|civic-square|pocket-park|bench:Bench sitting|waterfront:Waterfront promenade|waterfront-path:Waterfront footpath|sunset-lookout:Sunset lookout pier'),
      ...[...places.east, ...places.downtown, ...places.construction].map(id => choice(id, humanize(id)))]),
    ...grouped('Jobs and encounters', [...labels('dealer:Car dealership|marina-charter:Boat charter|motel:Palms Motel|hospital:Town Hospital|emergency:Emergency callouts|golden-palm:Golden palm collectible|market:Weekly market|portside:Portside Works|fishing|wildlife|lifeguard|breakdown:Roadside breakdown|oranges:Spilled oranges|angler:Harbor angler|cafe-shelter:Café rain shelter|pedestrian-reactions'),
      ...withFlag('vehicle-job:Vehicle delivery job|delivery:Parcel delivery job', 'missions'),
      ...withFlag('fuel:Fuel station service test', 'fuel'), ...withFlag('routine-parking:Overnight parking routine', 'routines'),
      ...withFlag('police-witness:Witnessed theft test', 'police')]),
    ...grouped('Shops and public spaces', places.retail.map(({ id }) => choice(id, humanize(id), { retail: '1' }))),
    ...grouped('Ambient scenes', places.ambient.map(({ id }) => choice(id, humanize(id), { 'street-life': '1' }))),
    ...grouped('Building exteriors', places.buildings.map(({ id, name }) => choice(id, (name ?? humanize(id)) + ' exterior'))),
    ...grouped('Interior entrances', places.doors.map(({ id, name }) => choice('door-' + id, name + ' door (' + id + ')'))),
  ];
  return [
    { label: 'Profiling and diagnostics', fields: [
      { key: 'profile', label: 'Profiler', description: 'Real-load benchmark walks Downtown, market and Portside with live traffic, residents and weather on the F3 trace; the stress tests compare scripted pedestrian or mixed-vehicle groups.', choices: labels('benchmark:Real-load route benchmark|resolution:100% vs 75% render resolution|resolution-drive:100% vs 75% while driving|upscaling-drive:Driving upscaling comparison (FSR 1)|ground-comparison:Ground shader comparison|npc-stress:NPC stress test|vehicle-stress:Vehicle stress test|rain-comparison:Rain comparison|ocean-comparison:Ocean comparison') },
      { key: 'tile-prep', label: 'Tile preparation reference', description: 'Build original-world tiles synchronously for a comparison; the default uses a background worker.', choices: labels('sync:Synchronous reference') },
      toggle('trace', 'Record at startup', 'Starts the 30-second F3 trace automatically. Not available in the real-load benchmark or overview.'),
      toggle('debug', 'Touch diagnostics button', 'Shows a touch shortcut to the F3 panel on mobile.'),
      { key: 'smoke', label: 'Backend startup probe', description: 'Runs an additional small GPU render/readback check after startup. Does not select the gameplay backend.', choices: labels('auto:Automatic selection|webgl2:WebGL 2') },
      toggle('inspect', 'Inspection mode', 'Enables scene diagnostics and preview settings. Some live systems are disabled; normal saves are isolated.'),
      toggle('title', 'Title screen with inspection', 'Shows the title/Play list even in inspection mode, so custom-map play keeps its diagnostics.'),
      toggle('save', 'Save inspection progress', 'Allows a separate inspection save when the wallet is enabled, never the normal game save.', true),
    ] },
    { label: 'Scene and camera', fields: [
      { key: 'start', label: 'Starting location', description: 'Choose a landmark, a scenario or a building entrance. Selecting one enables inspection mode.', choices: starts, inspect: true },
      toggle('overview', 'Overview camera', 'Loads the separate map view instead of ordinary play. Pick a compatible landmark for a local overview.'),
      { key: 'angle', label: 'Overview angle', description: 'Oblique angle for prison, skyline, civic square, parking garage and waterfront overviews.', choices: [choice('oblique', 'Oblique', { inspect: '1', overview: '1' })] },
      { key: 'camera', label: 'Calibrated play camera', description: 'Uses normal play zoom settings instead of the inspection framing.', choices: labels('calibrated:Player zoom'), inspect: true },
      { key: 'car', label: 'Parked vehicle', description: 'Selects the roadside vehicle for the parking, props, motorcycle and witnessed theft previews.', choices: places.cars.map(({ id, definition }) => choice(id, id + ' · ' + humanize(definition.id))), inspect: true },
    ] },
    { label: 'Time and weather', fields: [
      { key: 'time', label: 'Time of day', description: 'Preview dawn, day, dusk or night, or set a specific offset from 0 to less than 480 seconds.', type: 'time', choices: labels('dawn|day|dusk|night'), inspect: true },
      { key: 'clock', label: 'Preview clock', description: 'Advances time from the chosen time of day. No effect without a time selection.', choices: labels('run:Run from selected time'), inspect: true },
      { key: 'weather', label: 'Weather preset', description: 'Selects the inspection weather sequence. Leave at default for the ordinary weather system outside inspection.', choices: labels('rain:Rain|ending:Rain ending|cycle:Rain cycle|drying:Drying ground|storm:Thunderstorm|fog:Fog'), inspect: true },
      { key: 'lighting', label: 'Lighting reference', description: 'Uses neutral lighting and overrides the day/night preview.', choices: labels('neutral:Neutral lighting'), inspect: true },
    ] },
    { label: 'Graphics and comparisons', fields: [
      { key: 'backend', label: 'Graphics backend', description: 'Default tries WebGPU and falls back automatically. WebGL 2 forces the fallback for a matched comparison.', choices: labels('webgl2:Force WebGL 2') },
      { key: 'quality', label: 'Graphics quality override', description: 'Pin a preset for this launch instead of using the saved preference. Overviews use their own quality.', choices: labels('high|balanced|low') },
      { key: 'reflections', label: 'Rain reflections', description: 'Fast SSR is standard on High with WebGPU; wet surfaces fall back to sky on other tiers or WebGL 2.', choices: [choice('fast', 'Fast SSR in rain comparison', { quality: 'high' }), choice('off', 'Sky only (disable SSR)')] },
      toggle('wireframe', 'Wireframe view', 'Grey lit faces with dark triangle wireframe; no colors or textures. Same as Settings or the V key.'),
      { key: 'bubble', label: 'Occlusion bubble', description: 'Dither bubble that reveals the player behind buildings. Off is the A/B reference.', choices: labels('0:Off') },
      reference('rain-style', 'Rain style reference', 'Uses the earlier streaks, wet surfaces and outdoor rain mix.'),
      reference('shadows', 'Sun shadow reference', 'Uses the earlier shadow comparison path.'),
      { key: 'ground', label: 'Ground shader variant', description: 'Inspection only: compare the original procedural reference, default packed maps, and experimental material paths.', choices: labels('original:Original procedural|maps:Packed maps (default)|optimized:Packed maps + material paths'), inspect: true },
      reference('materials', 'Surface material reference', 'Disables the generated surface finishes.', true),
      reference('coast', 'Coast and terrain reference', 'Uses the older coast treatment.', true),
      reference('scenery', 'Scenery reference', 'Disables the added scenery set and dependent live systems.', true),
      reference('scenery-batches', 'Scenery batching reference', 'Disables the static scenery grouping for comparison.'),
      { key: 'npc-geometry', label: 'NPC stress detail', description: 'Pins a gameplay detail level for the same-camera NPC stress comparison; does not change ordinary play.', choices: [choice('near', 'Level 2 (near)', { profile: 'npc-stress' }), choice('far', 'Level 3 (far)', { profile: 'npc-stress' })] },
      reference('actor-visibility', 'Actor visibility reference', 'Submits animated skins as before, even when outside the view.'),
      { key: 'material-preparation', label: 'Material preparation comparison', description: 'Default prepares all requested model sources and the initial world. Variants is the earlier targeted wet/direct warm-up; legacy keeps direct-only templates; original disables preparation in inspection.', choices: [choice('variants', 'Previous targeted variants'), choice('legacy', 'Legacy template warm-up'), choice('original', 'No warm-up (inspection)', { inspect: '1' })] },
      reference('foundations', 'Foundation reference', 'Disables the building-to-ground visual treatment.', true),
    ] },
    { label: 'Gameplay in inspection', fields: [
      toggle('routines', 'Daily routines', 'Turns street schedules, traffic and residents back on in a preview.', true),
      toggle('signals', 'Traffic signals', 'Enables signal handling when preview traffic is active.', true),
      toggle('police', 'Police response', 'Enables the wanted and police systems in a preview.', true),
      toggle('interiors', 'Building interiors', 'Allows enterable doors in inspection without choosing a door start.', true),
      toggle('retail', 'Retail activity', 'Enables customers, vendors and roadside food stalls in inspection.', true),
      toggle('wildlife', 'Wildlife', 'Enables local wildlife and its usual admission rules in inspection.', true),
      toggle('street-life', 'Ambient street life', 'Enables authored scenes such as the harbor musician and boulevard market.', true),
      { key: 'street-reaction', label: 'Pedestrian scripted reaction', description: 'Triggers a phone-report or vehicle-dodge preview after a short delay.', choices: [
        choice('phone', 'Phone report', { start: 'pedestrian-reactions' }), choice('dodge', 'Dodge a vehicle', { start: 'pedestrian-reactions' }),
      ], inspect: true },
      toggle('missions', 'Wallet and delivery jobs', 'Enables the economy in inspection and unlocks the delivery test starts.', true),
      { ...toggle('workshop', 'Workshop and garage', 'Enables the garage in a preview with the economy enabled.', true), choices: [choice('1', 'Enabled', { missions: '1' })] },
      { ...toggle('dealer', 'Dealership', 'Enables the dealer with the workshop and economy enabled.', true), choices: [choice('1', 'Enabled', { missions: '1', workshop: '1' })] },
      { key: 'dealer-view', label: 'Dealership viewpoint', description: 'Sets the dealership preview start at its gate or its public entrance.', choices: [
        choice('gate', 'Yard gate', { start: 'dealer' }), choice('entrance', 'Showroom entrance', { start: 'dealer' }),
      ], inspect: true },
      { ...toggle('fuel', 'Fuel gameplay', 'Enables fuel service and the fuel test start in inspection.', true), choices: [choice('1', 'Enabled', { missions: '1' })] },
      { ...toggle('fuel-approach', 'Fuel test approach', 'Moves the fuel test car to the approach lane.', true), choices: [choice('1', 'Enabled', { start: 'fuel', fuel: '1' })] },
      { key: 'fuel-vehicle', label: 'Fuel test vehicle', description: 'Uses the delivery van instead of the default fuel test car.', choices: [choice('delivery-van', 'Delivery van', { start: 'fuel', fuel: '1' })], inspect: true },
      { key: 'fuel-start', label: 'Fuel test tank level', description: 'Starts the fuel test vehicle with a full tank or the emergency reserve. Default starts partially filled.', choices: [
        choice('full', 'Full tank', { start: 'fuel', fuel: '1' }), choice('reserve', 'Emergency reserve', { start: 'fuel', fuel: '1' }),
      ], inspect: true },
      { ...toggle('marina', 'Marina charter', 'Enables boat charter when the economy is enabled.', true), choices: [choice('1', 'Enabled', { missions: '1' })] },
      { ...toggle('motel', 'Palms Motel safehouse', 'Enables the motel purchase, suite and garage in inspection; owned grants ownership for testing.', true),
        choices: [choice('1', 'Enabled', { missions: '1' }), choice('owned', 'Owned', { start: 'motel' })] },
      { ...toggle('hospital', 'Town Hospital', 'Enables hospital treatment and death respawn in inspection.', true),
        choices: [choice('1', 'Enabled', { missions: '1' })] },
      { ...toggle('market', 'Weekly market', 'Forces the Saturday market open at the civic square in inspection.', true),
        choices: [choice('1', 'Enabled', { start: 'market' })] },
    ] },
  ] satisfies { label: string; fields: Field[] }[];
}

export const QUICK_LAUNCHES = [
  { label: 'Normal game', description: 'Clear all test options.', values: {} },
  { label: 'Startup trace', description: 'Record 30 seconds in the live game.', values: { trace: '1', debug: '1' } },
  { label: 'Real-load benchmark', description: 'Downtown, market, Portside and control with live traffic, residents and rain.', values: { profile: 'benchmark' } },
  { label: 'WebGL 2 real-load benchmark', description: 'Run the real-load route on the fallback backend.', values: { profile: 'benchmark', backend: 'webgl2' } },
  { label: 'Render resolution comparison', description: 'Automatically compare 100% and 75% at the same Downtown view on High.', values: { profile: 'resolution' } },
  { label: 'Driving resolution comparison', description: 'Drive the same Downtown route automatically at 100% and 75% on High.', values: { profile: 'resolution-drive' } },
  { label: 'Driving upscaling comparison', description: 'Compare native, 75% and 50%, with and without FSR 1 at reduced scales. Requires WebGPU.', values: { profile: 'upscaling-drive' } },
  { label: 'Ground shader comparison', description: 'Compare three ground paths on mirrored, full-resolution 20-second Downtown drives.', values: { profile: 'ground-comparison' } },
  { label: 'NPC stress test', description: 'Run 10, 20, 50 and 10 Level 2 pedestrians at the same Downtown plaza.', values: { profile: 'npc-stress' } },
  { label: 'Distant NPCs (stress test)', description: 'Run the same crowd and camera with Level 3 geometry.', values: { profile: 'npc-stress', 'npc-geometry': 'far' } },
  { label: 'Vehicle stress test', description: 'Compare 10, 20, 50 and 10 moving vehicles, including buses and vans.', values: { profile: 'vehicle-stress' } },
  { label: 'Ocean comparison', description: 'Fly along South Beach with both ocean finishes and download one trace.', values: { profile: 'ocean-comparison' } },
  { label: 'Rain comparison', description: 'Compare old and new steady rain in one automatic JSON trace.', values: { profile: 'rain-comparison' } },
  { label: 'Island overview', description: 'Open the north-up rendered map.', values: { overview: '1' } },
] as const;

export function launchWarnings(p: URLSearchParams): string[] {
  const messages = [];
  if (p.get('profile') === 'resolution' || p.get('profile') === 'resolution-drive' || p.get('profile') === 'upscaling-drive' || p.get('profile') === 'ground-comparison') {
    if (p.get('profile') === 'upscaling-drive' && p.get('backend') === 'webgl2')
      return ['FSR 1 comparison needs WebGPU. Use Driving resolution comparison on WebGL 2.'];
    return [...p.keys()].some(key => key !== 'profile' && key !== 'backend')
      ? ['The resolution comparison uses its fixed Downtown scene and ignores other test settings.'] : [];
  }
  if (p.get('profile') === 'ocean-comparison') {
    return [...p.keys()].some(key => key !== 'profile' && key !== 'backend')
      ? ['The ocean comparison uses a fixed South Beach flight and ignores other test settings.'] : [];
  }
  if (p.get('profile') === 'rain-comparison') {
    return [...p.keys()].some(key => key !== 'profile' && key !== 'backend' && key !== 'reflections' && key !== 'quality')
      ? ['The rain comparison uses a fixed gas-station view and ignores other test settings.'] : [];
  }
  if (p.get('profile') === 'vehicle-stress') {
    return [...p.keys()].some(key => key !== 'profile' && key !== 'backend')
      ? ['The vehicle stress test uses a fixed airstrip scene and ignores other test settings.'] : [];
  }
  if (p.get('profile') === 'npc-stress') {
    return [...p.keys()].some(key => key !== 'profile' && key !== 'backend' && key !== 'npc-geometry')
      ? ['The NPC stress test uses a fixed plaza scene and ignores other test settings.'] : [];
  }
  if (p.get('overview') === '1' && (p.has('profile') || p.has('trace'))) messages.push('Overview takes priority over profiling and recording.');
  if (p.get('profile') === 'benchmark' && (p.get('inspect') === '1' || p.has('trace'))) messages.push('Real-load benchmark records its own F3 traces; disable inspection and startup trace.');
  if (p.has('clock') && !p.has('time')) messages.push('Select a time of day to use the preview clock.');
  if (p.get('lighting') === 'neutral' && p.has('time')) messages.push('Neutral lighting overrides the selected time.');
  if (p.get('reflections') === 'fast' && (p.get('backend') === 'webgl2' || p.get('quality') !== 'high')) messages.push('Fast reflections need High graphics and WebGPU.');
  return messages;
}

export function chooseLaunchValue(params: URLSearchParams, field: Field, value: string): void {
  if (!value) { params.delete(field.key); return; }
  params.set(field.key, value);
  if (field.inspect) params.set('inspect', '1');
  for (const [key, val] of Object.entries(field.choices.find(c => c.value === value)?.implies ?? {})) {
    params.set(key, val);
  }
  if (field.key === 'angle' && !['prison', 'skyline', 'civic-square', 'parking-deck', 'waterfront'].includes(params.get('start') ?? '')) {
    params.set('start', 'skyline');
  }
}
