/** Only reports work that has happened. Unknown-duration stages stay indeterminate. */
export function createLoadingSplash(host: HTMLElement) {
  const page = host.ownerDocument;
  const panel = page.createElement('section');
  panel.className = 'loading-splash';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Loading OpenVice');
  const content = page.createElement('div');
  const heading = page.createElement('h2');
  heading.textContent = 'OpenVice';
  const status = page.createElement('p');
  status.role = 'status';
  const bar = page.createElement('progress');
  bar.setAttribute('aria-label', 'Map preparation progress');
  content.append(heading, status, bar);
  panel.append(content);
  host.append(panel);
  const show = (message: string) => {
    panel.hidden = false;
    status.textContent = message;
    bar.removeAttribute('value');
  };
  return {
    show,
    visible: () => !panel.hidden,
    tiles(ready: number, total: number) {
      if (panel.hidden || total < 1) return;
      const label = `Preparing nearby terrain · ${ready}/${total} tiles`;
      if (status.textContent !== label) status.textContent = label;
      bar.max = total; bar.value = ready;
    },
    hide() { panel.hidden = true; },
    dispose() { panel.remove(); },
  };
}
