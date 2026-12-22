import './combat.css';

export type CombatSlot = 'hands' | 'pistol' | 'snowball';

const slots = [
  { id: 'hands', name: 'Empty hands', icon: 'M6 22v-6a2 2 0 0 1 4 0v2-9a2 2 0 0 1 4 0v6-9a2 2 0 0 1 4 0v9-7a2 2 0 0 1 4 0v9-4a2 2 0 0 1 4 0v9a8 8 0 0 1-8 8h-3a7 7 0 0 1-6-4z' },
  { id: 'pistol', name: 'Pistol', icon: 'M4 10h25v7h-8l-1 5h-5l-2 7H6l3-12H4z M17 17h4 M4 13h25' },
  { id: 'snowball', name: 'Snowball', icon: 'M17 7c7 0 11 5 11 11s-6 10-12 10S5 24 6 18 10 7 17 7z M12 14l2-2 M19 16l2 1 M13 22h2' },
] as const satisfies readonly { readonly id: CombatSlot; readonly name: string; readonly icon: string }[];

const namespace = 'http://www.w3.org/2000/svg';
const point = (angle: number, radius: number) => {
  const rad = angle * Math.PI / 180;
  return `${180 + Math.sin(rad) * radius} ${180 - Math.cos(rad) * radius}`;
};

function sector(angle: number) {
  const start = angle - 57, end = angle + 57;
  return `M${point(start, 175)} A175 175 0 0 1 ${point(end, 175)} L${point(end, 66)} A66 66 0 0 0 ${point(start, 66)}Z`;
}

export function createCombatView(host: HTMLElement, onSelect: (slot: CombatSlot) => void, onClose?: () => void) {
  const d = host.ownerDocument;
  const wheel = d.createElement('div');
  wheel.className = 'combat-wheel';
  wheel.hidden = true;
  wheel.setAttribute('role', 'dialog');
  wheel.setAttribute('aria-modal', 'true');
  wheel.setAttribute('aria-label', 'Weapon wheel');
  const dial = d.createElement('div');
  dial.className = 'combat-wheel-dial';
  const geometry = d.createElementNS(namespace, 'svg');
  geometry.setAttribute('viewBox', '0 0 360 360');
  geometry.setAttribute('aria-hidden', 'true');
  geometry.classList.add('combat-wheel-ring');
  const hub = d.createElement('div');
  hub.className = 'combat-wheel-hub';
  const kicker = d.createElement('small');
  kicker.textContent = 'Loadout';
  const activeName = d.createElement('strong');
  hub.append(kicker, activeName);
  dial.append(geometry, hub);
  wheel.append(dial);
  const close = onClose ? d.createElement('button') : null;
  if (close) {
    close.type = 'button';
    close.className = 'combat-wheel-close';
    close.textContent = 'Close';
    close.setAttribute('aria-label','Close weapon wheel');
    close.addEventListener('click',event=>{event.stopPropagation();onClose?.();});
    wheel.append(close);
  }
  const reticle = d.createElement('div');
  reticle.className = 'combat-reticle';
  reticle.hidden = true;
  reticle.setAttribute('aria-hidden', 'true');
  for (const axis of ['top', 'right', 'bottom', 'left']) {
    const arm = d.createElement('span');
    arm.dataset.arm = axis;
    reticle.append(arm);
  }
  const ammo = d.createElement('div');
  ammo.className = 'combat-ammo';
  ammo.hidden = true;
  ammo.setAttribute('aria-live', 'polite');
  host.append(wheel, reticle, ammo);

  let selection: CombatSlot = 'hands';
  let hovered: CombatSlot | null = null;
  let previousFocus: HTMLElement | null = null;
  let wantsReticle = false;
  const controls = slots.map((slot, index) => {
    const angle = 120 * index;
    const shape = d.createElementNS(namespace, 'path');
    shape.setAttribute('d', sector(angle));
    geometry.append(shape);
    const button = d.createElement('button');
    button.type = 'button';
    button.className = 'combat-wheel-option';
    button.dataset.slot = slot.id;
    const radians = angle * Math.PI / 180;
    button.style.left = `${50 + 34 * Math.sin(radians)}%`;
    button.style.top = `${50 - 34 * Math.cos(radians)}%`;
    const icon = d.createElementNS(namespace, 'svg');
    icon.setAttribute('viewBox', '0 0 34 34');
    icon.setAttribute('aria-hidden', 'true');
    const line = d.createElementNS(namespace, 'path');
    line.setAttribute('d', slot.icon);
    icon.append(line);
    const name = d.createElement('span');
    name.textContent = slot.name;
    button.append(icon, name);
    button.addEventListener('click', event => { event.stopPropagation(); onSelect(slot.id); });
    dial.append(button);
    return { slot, shape, button };
  });

  function paint() {
    activeName.textContent = slots.find(slot => slot.id === (hovered ?? selection))!.name;
    for (const { slot, shape, button } of controls) {
      shape.classList.toggle('is-equipped', selection === slot.id);
      shape.classList.toggle('is-highlighted', hovered === slot.id);
      button.classList.toggle('is-highlighted', hovered === slot.id);
      button.setAttribute('aria-pressed', String(selection === slot.id));
    }
  }

  function movePointer(clientX: number, clientY: number) {
    if (wheel.hidden || !Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
    const bounds = dial.getBoundingClientRect();
    const x = clientX - bounds.left - bounds.width / 2, y = clientY - bounds.top - bounds.height / 2;
    const distance = Math.hypot(x, y);
    let next: CombatSlot | null = null;
    if (distance >= bounds.width * .17 && distance < bounds.width * .53) {
      const degrees = Math.atan2(x, -y) * 180 / Math.PI;
      next = slots[Math.floor((degrees + 420) / 120) % slots.length]!.id;
    }
    if (next !== hovered) { hovered = next; paint(); }
  }

  function confirmWheel() {
    if (!wheel.hidden && hovered) onSelect(hovered);
  }

  wheel.addEventListener('pointermove', ({ clientX, clientY }) => movePointer(clientX, clientY));
  wheel.addEventListener('click', ({ clientX, clientY }) => { movePointer(clientX, clientY); confirmWheel(); });
  wheel.addEventListener('keydown', event => {
    const key = event.key;
    if (!['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'Tab'].includes(key)) return;
    if (key === 'Tab' && close) {
      const stops = [...controls.map(({ button })=>button), close];
      const index = stops.findIndex(button=>button === d.activeElement);
      stops[(index + stops.length + (event.shiftKey ? -1 : 1)) % stops.length]!.focus({ preventScroll: true });
      event.preventDefault();
      return;
    }
    const selected = controls.findIndex(control => control.button === d.activeElement);
    const offset = key === 'ArrowLeft' || key === 'ArrowUp' || (key === 'Tab' && event.shiftKey) ? -1 : 1;
    const next = controls[(selected + controls.length + offset) % controls.length]!;
    event.preventDefault();
    hovered = next.slot.id;
    next.button.focus({ preventScroll: true });
    paint();
  });
  paint();

  return {
    setSelection(slot: CombatSlot) {
      if (selection !== slot) { selection = slot; paint(); }
    },
    setWheel(open: boolean) {
      if (open === !wheel.hidden) return;
      wheel.hidden = !open;
      reticle.hidden = open || !wantsReticle;
      hovered = null;
      if (open) {
        previousFocus = d.activeElement as HTMLElement | null;
        controls.find(control => control.slot.id === selection)!.button.focus({ preventScroll: true });
      } else {
        if (previousFocus?.isConnected && (wheel.contains(d.activeElement) || d.activeElement === d.body)) {
          previousFocus.focus({ preventScroll: true });
        }
        previousFocus = null;
      }
      paint();
    },
    movePointer,
    confirmWheel,
    setReticle(visible: boolean, aiming: boolean, clientX: number, clientY: number, locked = false) {
      wantsReticle = visible && Number.isFinite(clientX) && Number.isFinite(clientY);
      reticle.hidden = !wantsReticle || !wheel.hidden;
      if (!wantsReticle) return;
      reticle.style.left = `${clientX}px`;
      reticle.style.top = `${clientY}px`;
      reticle.classList.toggle('is-aiming', aiming);
      reticle.classList.toggle('is-locked', locked);
    },
    setAmmo(text: string | null) {
      const hidden = text === null;
      if (ammo.hidden !== hidden) ammo.hidden = hidden;
      if (!hidden && ammo.textContent !== text) ammo.textContent = text;
    },
    dispose() { wheel.remove(); reticle.remove(); ammo.remove(); },
  };
}
