import { CITY_PRESETS, createCity, migrateIslandDraft } from './city.ts';
import { browserCityRepository } from './city-store.ts';
import type { CityRepository, CitySummary } from './city-store.ts';
import { createCityCompiler } from './city-compiler.ts';
import { readIslandJSON } from './map.ts';
import type { IslandDraft } from './map.ts';

/**
 * F133 city library: named v2 cities (512/1024/2048 m), v1 migration,
 * import/export, copy/rename/delete and a compile check. Editing the v2
 * document itself is F134's 3D shell; the v1 editor stays usable meanwhile.
 */
export function openCityLibrary(host: HTMLElement, options: {
  currentDraft(): IslandDraft;
  repository?: CityRepository;
  note(text: string, bad?: boolean): void;
}) {
  const repo = options.repository ?? browserCityRepository();
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const root = el('section');
  root.className = 'city-library';
  root.setAttribute('aria-label', 'City library');
  const heading = el('h3', 'Cities (Map Editor 2.0 data)');
  const list = el('ul'); list.className = 'city-library__list';
  const row = el('div'); row.className = 'map-editor__row';
  const nameInput = el('input'); nameInput.placeholder = 'New city name';
  nameInput.maxLength = 64; nameInput.setAttribute('aria-label', 'New city name');
  const sizeSelect = el('select'); sizeSelect.setAttribute('aria-label', 'City size');
  for (const extent of CITY_PRESETS) {
    const option = el('option', extent >= 1024 ? (extent / 1024) + ' × ' + (extent / 1024) + ' km'
      : extent + ' × ' + extent + ' m');
    option.value = String(extent);
    sizeSelect.append(option);
  }
  const file = el('input');
  file.type = 'file'; file.accept = '.json,application/json'; file.hidden = true;
  file.setAttribute('aria-label', 'City JSON file');
  let cities: CitySummary[] = [], selected: string | null = null;

  const button = (label: string, action: () => void | Promise<void>) => {
    const b = el('button', label); b.type = 'button';
    b.addEventListener('click', () => { void Promise.resolve(action()).catch(fail); });
    return b;
  };
  const fail = (error: unknown) =>
    options.note(error instanceof Error ? error.message : 'City library failed.', true);
  async function refresh() {
    cities = await repo.list();
    if (selected && !cities.some(c => c.id === selected)) selected = null;
    list.replaceChildren(...cities.map(city => {
      const item = el('li');
      const pick = button(
        city.name + ' · ' + city.extent + ' m · rev ' + city.revision,
        () => { selected = city.id; return refresh(); });
      pick.setAttribute('aria-pressed', String(selected === city.id));
      item.append(pick);
      return item;
    }));
    if (!cities.length) list.append(el('li', 'No cities yet. Create one or migrate this island.'));
  }
  const need = () => {
    if (!selected) throw new Error('Select a city first.');
    return selected;
  };
  row.append(nameInput, sizeSelect,
    button('Create city', async () => {
      const doc = await repo.create(createCity(
        Number(sizeSelect.value) as typeof CITY_PRESETS[number],
        nameInput.value.trim() || 'New city'));
      selected = doc.id; nameInput.value = '';
      await refresh();
      options.note('City "' + doc.name + '" (' + doc.extent + ' m) created in this browser.');
    }),
    button('Migrate this island', async () => {
      const doc = await repo.create(migrateIslandDraft(options.currentDraft()));
      selected = doc.id;
      await refresh();
      options.note('Migrated "' + doc.name + '" to a separate v2 city. The v1 slot is unchanged.');
    }),
    button('Import city JSON', () => file.click()),
    button('Export selected', async () => {
      const json = await repo.exportJSON(need());
      const city = cities.find(c => c.id === selected);
      const link = el('a');
      link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      link.download = (city?.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'city') + '.city.json';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
      options.note('City JSON exported.');
    }),
    button('Copy', async () => {
      const doc = await repo.copy(need());
      selected = doc.id; await refresh();
      options.note('Copied to "' + doc.name + '".');
    }),
    button('Rename', async () => {
      const name = window.prompt('City name', cities.find(c => c.id === selected)?.name ?? '');
      if (name === null) return;
      await repo.rename(need(), name); await refresh();
      options.note('City renamed.');
    }),
    button('Delete', async () => {
      const city = cities.find(c => c.id === selected);
      if (!window.confirm('Delete city "' + (city?.name ?? '') + '"? This cannot be undone.')) return;
      await repo.remove(need()); selected = null; await refresh();
      options.note('City deleted.');
    }),
    button('Compile check', async () => {
      const loaded = await repo.load(need());
      if (!loaded) throw new Error('City not found.');
      const compiler = createCityCompiler();
      const keys = loaded.doc.tiles.length
        ? loaded.doc.tiles.map(t => t.tx + ':' + t.tz)
        : ['0:0'];
      const started = performance.now();
      const installed = await compiler.compile(loaded.doc, keys.slice(0, 64));
      const stats = compiler.stats();
      options.note('Compiled ' + installed.length + ' chunks in ' +
        Math.round(performance.now() - started) + ' ms, ' +
        Math.round(stats.retainedBytes / 1024) + ' KB retained' +
        (loaded.recovered ? ' (recovered from backup)' : '') + '.');
    }),
    file);
  file.addEventListener('change', () => {
    const picked = file.files?.[0];
    file.value = '';
    if (!picked) return;
    void picked.text().then(async text => {
      try {
        const doc = await repo.importJSON(text);
        selected = doc.id;
        options.note('Imported city "' + doc.name + '".');
      } catch {
        // A v1 island file migrates instead of failing.
        const doc = await repo.create(migrateIslandDraft(readIslandJSON(text)));
        selected = doc.id;
        options.note('Migrated v1 island "' + doc.name + '" into a v2 city.');
      }
      await refresh();
    }).catch(fail);
  });
  root.append(heading, list, row);
  host.append(root);
  void refresh().catch(fail);
  return { dispose() { root.remove(); }, refresh };
}
