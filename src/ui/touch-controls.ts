import { movementAxes, NEUTRAL_AXES, stickAxes } from '../input/movement.ts';
import { touchLiftValue } from '../input/touch-mode.ts';
import type { TouchMode } from '../input/touch-mode.ts';
import { cameraOrbitFromButtons } from '../rendering/camera.ts';
import type { Axes, Movement } from '../input/movement.ts';
import './touch-controls.css';

type Mode = TouchMode;
type Command = 'interact' | 'exit';
type Hold = 'sprint' | 'throttle' | 'brake' | 'zoom' | 'camera-left' | 'camera-right' | 'fire'
  | 'lift-up' | 'lift-down';
/** Weapon row state, driven by the game each frame; on foot only. */
export interface TouchCombatState {
  readonly fire: boolean; readonly aim: boolean;
  readonly reload: boolean; readonly reloadReady: boolean;
}

export function createTouchPause(host: HTMLElement, open: () => void) {
  const button = host.ownerDocument.createElement('button');
  button.type = 'button';
  button.className = 'touch-game__pause';
  button.setAttribute('aria-label','Pause game');
  button.hidden = true;
  button.addEventListener('click',open);
  host.append(button);
  return {
    show(visible: boolean) { button.hidden = !visible; },
    dispose() { button.remove(); },
  };
}

/** Fullscreen is optional on mobile browsers and requires a direct user gesture. */
export function createTouchFullscreen(host: HTMLElement) {
  const page = host.ownerDocument;
  if (!page.fullscreenEnabled || !host.requestFullscreen) return null;
  const button = page.createElement('button');
  button.type = 'button';
  button.className = 'touch-game__fullscreen';
  button.hidden = true;
  function sync() {
    const active = page.fullscreenElement === host;
    button.setAttribute('aria-label',active ? 'Exit fullscreen' : 'Enter fullscreen');
    button.setAttribute('aria-pressed',String(active));
  }
  async function toggle() {
    button.disabled = true;
    try {
      if (page.fullscreenElement === host) await page.exitFullscreen();
      else await host.requestFullscreen({navigationUI:'hide'});
    } catch {
      // The browser may refuse in an embed or while another transition is ongoing.
    } finally {
      if (button.hidden && page.fullscreenElement === host) {
        await page.exitFullscreen().catch(()=>{});
      }
      button.disabled = false;
      sync();
    }
  }
  button.addEventListener('click',toggle);
  page.addEventListener('fullscreenchange',sync);
  sync();
  host.append(button);
  return {
    show(visible: boolean) {
      button.hidden = !visible;
      if (!visible && page.fullscreenElement === host) void page.exitFullscreen().catch(()=>{});
    },
    dispose() {
      button.hidden = true;
      if (page.fullscreenElement === host) void page.exitFullscreen().catch(()=>{});
      page.removeEventListener('fullscreenchange',sync);
      button.remove();
    },
  };
}

/** Native touch pointer capture; all state is polled by the existing fixed-step loop. */
export function createTouchControls(host: HTMLElement, suspended: () => boolean, openWheel?: () => void, closeZoom = false) {
  const page = host.ownerDocument;
  const screen = page.defaultView!;
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const layer = page.createElement('section');
  layer.className = 'touch-controls';
  layer.setAttribute('aria-label','Touch controls');
  layer.dataset.mode = 'walk';
  const stick = page.createElement('div');
  stick.className = 'touch-controls__stick';
  stick.setAttribute('role','img');
  stick.setAttribute('aria-label','Movement stick');
  const knob = page.createElement('span');
  knob.className = 'touch-controls__knob';
  stick.append(knob);
  const buttons = page.createElement('div');
  buttons.className = 'touch-controls__actions';
  const row = () => {
    const item = page.createElement('div');
    item.className = 'touch-controls__row';
    buttons.append(item);
    return item;
  };
  // Right-thumb cluster, top to bottom: camera, weapon, context, base.
  // Rows keep every button right-aligned when contextual ones hide, so the
  // remaining targets never move under a resting thumb.
  const cameraRow = row(), weaponRow = row(), contextRow = row(),
    flightRow = row(), baseRow = row();
  flightRow.hidden = true;
  weaponRow.classList.add('touch-controls__row--weapon');
  weaponRow.hidden = true;
  layer.append(stick,buttons);
  host.append(layer);

  let mode: Mode = 'walk';
  let stickId: number | null = null;
  let axes: Axes = NEUTRAL_AXES;
  let anchor = {x:0,y:0,radius:1};
  let pending: Command | null = null;
  let pendingReload = false, aimOn = false;
  const aimPointers = new Set<number>();
  const held = new Map<number, Hold>();
  const holdButtons = new Map<Hold,HTMLButtonElement>();
  const pointerOwned = new Map<number,HTMLElement>();

  function release(id: number) {
    const target = pointerOwned.get(id);
    pointerOwned.delete(id);
    aimPointers.delete(id);
    if (stickId === id) {
      stickId = null;
      axes = NEUTRAL_AXES;
      knob.style.transform = '';
    }
    const key = held.get(id);
    held.delete(id);
    if (key && ![...held.values()].includes(key)) holdButtons.get(key)?.removeAttribute('data-held');
    if (target?.hasPointerCapture(id)) target.releasePointerCapture(id);
  }
  function setAim(on: boolean) {
    aimOn = on;
    aimButton.setAttribute('aria-pressed',String(on));
    if (on) aimButton.dataset.held = 'true'; else aimButton.removeAttribute('data-held');
  }
  function releaseHold(key: Hold) {
    for (const [id,value] of [...held]) if (value === key) release(id);
  }
  function reset() {
    pending = null;
    pendingReload = false;
    if (aimOn) setAim(false);
    for (const id of pointerOwned.keys()) release(id);
  }
  function available(event: PointerEvent) {
    return event.pointerType !== 'mouse' && !page.hidden && !suspended();
  }
  function own(target: HTMLElement,event: PointerEvent) {
    event.preventDefault();
    target.setPointerCapture(event.pointerId);
    pointerOwned.set(event.pointerId,target);
  }
  const motion = (event: PointerEvent) => {
    if (stickId !== event.pointerId) return;
    if (suspended()) { reset(); return; }
    const dx = event.clientX - anchor.x, dy = event.clientY - anchor.y;
    const clamp = Math.min(1,anchor.radius / (Math.hypot(dx,dy) || 1));
    knob.style.transform = 'translate(' + dx * clamp + 'px, ' + dy * clamp + 'px)';
    axes = stickAxes(dx,dy,anchor.radius);
  };
  function bindRelease(target: HTMLElement) {
    target.addEventListener('pointerup', event=>release(event.pointerId), options);
    target.addEventListener('pointercancel', reset, options);
    target.addEventListener('lostpointercapture', event=>release(event.pointerId), options);
  }
  stick.addEventListener('pointerdown', event=>{
    if (!available(event) || stickId !== null || mode === 'other') return;
    const rect = stick.getBoundingClientRect();
    anchor = {x:rect.left + rect.width/2,y:rect.top + rect.height/2,radius:rect.width*.31};
    own(stick,event);
    stickId = event.pointerId;
    motion(event);
  },options);
  stick.addEventListener('pointermove',motion,options);
  bindRelease(stick);
  function button(label: string, key: Hold | Command, parent: HTMLElement = baseRow) {
    const item = page.createElement('button');
    item.type = 'button';
    item.className = 'touch-controls__button';
    item.dataset.control = key;
    item.textContent = label;
    const command = key === 'interact' || key === 'exit';
    item.addEventListener('pointerdown',event=>{
      if (!available(event)) return;
      own(item,event);
      if (command) pending = key;
      else { held.set(event.pointerId,key); item.dataset.held = 'true'; }
    },options);
    if (command) item.addEventListener('click',event=>{
      if (event.detail === 0 && !suspended()) pending = key;
    },options);
    else holdButtons.set(key,item);
    bindRelease(item);
    parent.append(item);
    return item;
  }
  const cameraLeft = button('◀ Cam','camera-left',cameraRow);
  cameraLeft.setAttribute('aria-label','Hold to turn camera left');
  cameraLeft.title = 'Hold to turn camera left';
  const cameraRight = button('Cam ▶','camera-right',cameraRow);
  cameraRight.setAttribute('aria-label','Hold to turn camera right');
  cameraRight.title = 'Hold to turn camera right';
  // Aim is a toggle, not a hold: the right thumb stays free for camera and
  // fire while the left thumb strafes at aim pace.
  const aimButton = page.createElement('button');
  aimButton.type = 'button';
  aimButton.className = 'touch-controls__button';
  aimButton.dataset.control = 'aim';
  aimButton.textContent = 'Aim';
  aimButton.setAttribute('aria-label','Toggle aim');
  aimButton.setAttribute('aria-pressed','false');
  aimButton.hidden = true;
  aimButton.addEventListener('pointerdown',event=>{
    if (!available(event)) return;
    own(aimButton,event);
    if (aimPointers.size === 0) setAim(!aimOn);
    aimPointers.add(event.pointerId);
  },options);
  aimButton.addEventListener('click',event=>{
    if (event.detail === 0 && !suspended()) setAim(!aimOn);
  },options);
  bindRelease(aimButton);
  weaponRow.append(aimButton);
  const reloadButton = page.createElement('button');
  reloadButton.type = 'button';
  reloadButton.className = 'touch-controls__button';
  reloadButton.dataset.control = 'reload';
  reloadButton.textContent = 'Reload';
  reloadButton.setAttribute('aria-label','Reload pistol');
  reloadButton.hidden = true;
  reloadButton.addEventListener('pointerdown',event=>{
    if (!available(event) || reloadButton.disabled) return;
    own(reloadButton,event);
    pendingReload = true;
  },options);
  reloadButton.addEventListener('click',event=>{
    if (event.detail === 0 && !suspended() && !reloadButton.disabled) pendingReload = true;
  },options);
  bindRelease(reloadButton);
  weaponRow.append(reloadButton);
  const fireButton = button('Fire','fire',weaponRow);
  fireButton.setAttribute('aria-label','Hold to fire');
  button('Sprint','sprint');
  const gasButton = button('Gas','throttle');
  const brakeButton = button('Brake / reverse','brake');
  // F149 flight row: hold to climb/descend; the stick turns and the
  // pedals become Forward/Back, so both thumbs stay on the cluster.
  const liftUp = button('Lift ▲','lift-up',flightRow);
  liftUp.setAttribute('aria-label','Hold to lift up');
  const liftDown = button('Lift ▼','lift-down',flightRow);
  liftDown.setAttribute('aria-label','Hold to lift down');
  const alternate = button('Exit car','exit',contextRow);
  alternate.hidden = true;
  const action = button('Interact','interact',contextRow);
  if (closeZoom) {
    const zoom = button('','zoom');
    zoom.setAttribute('aria-label','Hold to zoom in');
    zoom.title = 'Hold to zoom in';
    layer.append(zoom);
  }
  const loadout = openWheel ? page.createElement('button') : null;
  if (loadout) {
    loadout.type = 'button';
    loadout.className = 'touch-controls__button';
    loadout.dataset.control = 'loadout';
    loadout.textContent = 'Loadout';
    loadout.setAttribute('aria-label','Open weapon wheel');
    loadout.setAttribute('aria-haspopup','dialog');
    loadout.hidden = true;
    loadout.addEventListener('click',()=>{ if (!suspended()) openWheel?.(); },options);
    baseRow.prepend(loadout);
  }
  screen.addEventListener('blur',reset,options);
  screen.addEventListener('pagehide',reset,options);
  screen.addEventListener('resize',reset,options);
  page.addEventListener('visibilitychange',reset,options);

  return {
    reset,
    zoomHeld: () => !suspended() && holdButtons.get('zoom')?.dataset.held === 'true',
    /** Held camera buttons as heading orbit input; separate pointers, so
     * they combine with the stick and pedals instead of stealing them. */
    cameraOrbit: () => suspended() ? 0 : cameraOrbitFromButtons(
      [...held.values()].includes('camera-left'), [...held.values()].includes('camera-right')),
    showLoadout(visible: boolean) { if (loadout && loadout.hidden === visible) loadout.hidden = !visible; },
    /** Show the weapon row only with a weapon in hand on foot; hiding it
     * releases fire and drops the aim toggle so nothing sticks. */
    setCombat(state: TouchCombatState) {
      const show = state.fire && mode === 'walk';
      if (weaponRow.hidden === show) weaponRow.hidden = !show;
      if (aimButton.hidden === state.aim) aimButton.hidden = !state.aim;
      if (reloadButton.hidden === state.reload) reloadButton.hidden = !state.reload;
      reloadButton.disabled = !state.reloadReady;
      if (!show || !state.aim) { if (aimOn) setAim(false); }
      if (!show) releaseHold('fire');
    },
    aimActive: () => !suspended() && aimOn && mode === 'walk',
    fireHeld: () => !suspended() && mode === 'walk' && [...held.values()].includes('fire'),
    /** Held Lift buttons as -1..1; flight mode only, both held cancels. */
    lift: () => suspended() || mode !== 'flight' ? 0 : touchLiftValue(
      [...held.values()].includes('lift-up'),
      [...held.values()].includes('lift-down')),
    takeReload() {
      const queued = pendingReload;
      pendingReload = false;
      return queued && !suspended();
    },
    update(nextMode: Mode, label: string, showExit = false) {
      if (nextMode !== mode) {
        reset();
        mode = nextMode;
        layer.dataset.mode = mode;
        stick.setAttribute('aria-label',mode === 'drive' ? 'Steering stick'
          : mode === 'flight' ? 'Flight stick' : 'Movement stick');
        flightRow.hidden = mode !== 'flight';
        gasButton.textContent = mode === 'flight' ? 'Forward' : 'Gas';
        brakeButton.textContent = mode === 'flight' ? 'Back' : 'Brake / reverse';
      }
      if (action.textContent !== label) action.textContent = label;
      if (alternate.hidden === showExit) alternate.hidden = !showExit;
    },
    movement(base: Movement): Movement {
      if (suspended()) { reset(); return base; }
      if (mode === 'other') return base;
      if (stickId === null && held.size === 0) return base;
      const snapshot = [...held.values()];
      const digital = movementAxes(base);
      if (mode === 'drive' || mode === 'flight') return {
        ...base, moveUp:base.moveUp || snapshot.includes('throttle'), moveDown:base.moveDown || snapshot.includes('brake'),
        axes: { horizontal:stickId === null ? digital.horizontal : axes.horizontal, forward:digital.forward },
      };
      return { ...base, sprint:!!base.sprint || snapshot.includes('sprint'), axes:stickId === null ? digital : axes };
    },
    takeCommand(): Command | null {
      const command = pending;
      pending = null;
      return suspended() ? null : command;
    },
    dispose() { reset(); listeners.abort(); layer.remove(); },
  };
}
