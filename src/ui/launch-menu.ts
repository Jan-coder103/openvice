import './launch-menu.css';
import { chooseLaunchValue, launchGroups, launchWarnings, QUICK_LAUNCHES } from '../debug/launch-options.ts';
import type { LaunchPlaces } from '../debug/launch-options.ts';

const validTime = (time: string) => /^(?:\d{1,3})(?:\.\d{1,3})?$/.test(time) && Number(time) < 480;

/** URL-only launcher: never mutates game settings or progress. */
export function createLaunchMenu(host: HTMLElement, places: () => LaunchPlaces, onVisibility: (open: boolean) => void) {
  const page = host.ownerDocument;
  const win = page.defaultView!;
  let ui: ReturnType<typeof mount> | undefined;
  let disposed = false;

  function mount() {
    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) => {
      const element = page.createElement(tag);
      if (text) element.textContent = text;
      return element;
    };
    const dialog = make('dialog');
    dialog.className = 'pause-menu launch-menu';
    dialog.setAttribute('aria-labelledby', 'launch-heading');
    const heading = make('h2', 'Test modes');
    heading.id = 'launch-heading';
    const intro = make('p', 'Choose a quick start or combine options below. The game reloads only when you launch.');
    const filterLabel = make('label', 'Find an option');
    filterLabel.className = 'launch-menu__filter';
    const search = make('input'); search.type = 'search'; search.placeholder = 'Try harbor, WebGL or time';
    filterLabel.append(search);
    const header = make('header');
    header.append(heading, intro, filterLabel);
    const scroll = make('div'); scroll.className = 'launch-menu__scroll';
    const shortcuts = make('section'); shortcuts.className = 'launch-menu__shortcuts';
    shortcuts.setAttribute('aria-label', 'Quick starts');
    const params = new URLSearchParams();
    const groups = launchGroups(places());
    const known = groups.flatMap(group => group.fields.map(field => field.key));
    function button(label: string, handler: () => void) {
      const el = make('button', label); el.type = 'button'; el.addEventListener('click', handler);
      return el;
    }
    for (const { label, description, values } of QUICK_LAUNCHES) {
      const shortcut = button(label, () => {
        for (const key of known) params.delete(key);
        for (const [key, value] of Object.entries(values)) params.set(key, value);
        sync();
      });
      shortcut.append(make('small', description)); shortcuts.append(shortcut);
    }
    const quickHeading = make('h3', 'Quick starts');
    scroll.append(quickHeading, shortcuts, make('h3', 'All options'));
    const noMatches = make('p', 'No matching options.'); noMatches.hidden = true;
    const sections = groups.map(({ label, fields }) => {
      const section = make('details');
      section.className = 'launch-menu__group';
      const summary = make('summary', label);
      section.append(summary);
      const rows = fields.map(field => {
        const { key, label: title, description, choices } = field;
        const row = make('div'); row.className = 'launch-menu__row';
        const label = make('label', title);
        const descriptionEl = make('small', description); descriptionEl.id = 'launch-description-' + key;
        label.append(make('code', key));
        const select = make('select');
        select.id = 'launch-option-' + key;
        label.htmlFor = select.id;
        select.setAttribute('aria-label', title);
        select.setAttribute('aria-describedby', descriptionEl.id);
        const options = new Map<string, HTMLOptGroupElement>();
        const addOption = (label: string, value: string, group?: string) => {
          const option = make('option', label); option.value = value;
          if (!group) select.append(option);
          else {
            let bucket = options.get(group);
            if (!bucket) { bucket = make('optgroup'); bucket.label = group; options.set(group,bucket); select.append(bucket); }
            bucket.append(option);
          }
          return option;
        };
        addOption('Game default', '');
        for (const v of choices) addOption(v.label, v.value, v.group);
        const seconds = make('input'); seconds.type = 'number';
        seconds.min = '0'; seconds.max = '479.999'; seconds.step = '.001';
        seconds.placeholder = 'Seconds from 0 to 479.999'; seconds.setAttribute('aria-label', 'Time offset in seconds');
        seconds.hidden = true;
        if ('type' in field && field.type === 'time') addOption('Custom offset…', ':custom');
        let extra: HTMLOptionElement | undefined;
        function read() {
          extra?.remove(); extra = undefined;
          const value = params.get(key) ?? '';
          if ('type' in field && field.type === 'time' && validTime(value)) {
            select.value = ':custom'; seconds.hidden = false; seconds.value = value;
          } else {
            seconds.hidden = true; seconds.value = '';
            if (value && !choices.some(option => option.value === value)) extra = addOption('From current link: ' + value, value);
            select.value = value;
          }
        }
        select.addEventListener('change', () => {
          if (select.value === ':custom') {
            chooseLaunchValue(params, field, seconds.value || '0'); sync(); seconds.focus();
          } else { chooseLaunchValue(params, field, select.value); sync(); }
        });
        seconds.addEventListener('input', () => {
          const value = seconds.value;
          if (validTime(value)) { chooseLaunchValue(params, field, value); seconds.setCustomValidity(''); }
          else seconds.setCustomValidity('Enter a number from 0 to 479.999, with up to 3 decimal places.');
          refreshLink();
        });
        row.append(label, select, seconds, descriptionEl); section.append(row);
        return { row, read, seconds,
          text: [title, key, description, ...choices.map(v => v.value + ' ' + v.label)].join(' ').toLowerCase() };
      });
      scroll.append(section);
      return { section, rows };
    });
    scroll.append(noMatches);

    const footer = make('footer'); footer.className = 'launch-menu__footer';
    const output = make('input'); output.readOnly = true; output.setAttribute('aria-label','Launch link');
    const status = make('p'); status.className = 'launch-menu__status'; status.setAttribute('role','status');
    const notices = make('p'); notices.className = 'launch-menu__warning'; notices.setAttribute('aria-live','polite');
    const actions = make('div'); actions.className = 'launch-menu__buttons';
    const close = button('Back', () => dialog.close());
    const copy = button('Copy link', () => {
      const url = target().href;
      void (async () => {
        try {
          await win.navigator.clipboard.writeText(url);
          status.textContent = 'Link copied.';
        } catch { output.focus(); output.select(); status.textContent = 'Copy the selected link.'; }
      })();
    });
    const launch = button('Launch', () => {
      const invalid = sections.flatMap(section => section.rows).find(r => !r.seconds.hidden && !r.seconds.validity.valid);
      if (invalid) {
        search.value = ''; filter();
        const owner = invalid.row.closest('details'); if (owner) owner.open = true;
        invalid.seconds.reportValidity(); return;
      }
      const url = target();
      if (url.href === win.location.href) win.location.reload();
      else win.location.assign(url.href);
    });
    launch.className = 'launch-menu__primary';
    actions.append(close, copy, launch); footer.append(notices, output, actions, status);
    dialog.append(header, scroll, footer);
    host.append(dialog);
    dialog.addEventListener('close', () => onVisibility(false));

    function target() {
      const url = new URL(win.location.href);
      url.search = params.toString();
      return url;
    }
    function refreshLink() {
      output.value = target().href;
      status.textContent = '';
      notices.textContent = launchWarnings(params).join(' ');
      copy.disabled = sections.some(section => section.rows.some(r => !r.seconds.hidden && !r.seconds.validity.valid));
    }
    function sync() {
      for (const { rows } of sections) for (const row of rows) {
        row.seconds.setCustomValidity('');
        row.read();
      }
      refreshLink();
    }
    function filter() {
      const needle = search.value.toLowerCase().trim();
      quickHeading.hidden = shortcuts.hidden = Boolean(needle);
      scroll.scrollTop = 0;
      let count = 0;
      for (const { section, rows } of sections) {
        for (const row of rows) {
          row.row.hidden = Boolean(needle) && !row.text.includes(needle);
          if (!row.row.hidden) count++;
        }
        section.hidden = rows.every(row => row.row.hidden);
        if (needle) section.open = !section.hidden;
      }
      noMatches.hidden = Boolean(count);
    }
    search.addEventListener('input', filter);
    return {
      dialog,
      open() {
        for (const key of [...params.keys()]) params.delete(key);
        for (const [key, val] of new URLSearchParams(win.location.search)) params.append(key,val);
        search.value = ''; filter(); sync();
        sections.forEach(({section}) => { section.open = false; });
        scroll.scrollTop = 0;
        onVisibility(true);
        dialog.showModal();
        // Keep the mobile keyboard closed until the search field is requested.
        close.focus();
      },
    };
  }
  return {
    isOpen: () => Boolean(ui?.dialog.open),
    open() { if (!disposed && !ui?.dialog.open) (ui ??= mount()).open(); },
    dispose() {
      disposed = true;
      ui?.dialog.remove();
    },
  };
}
