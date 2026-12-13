/** R027/R035: logical actions contain no keys, engine handles or simulation timing. */
export type InputAction = 'moveUp' | 'moveDown' | 'moveLeft' | 'moveRight' | 'sprint';
export type InputSnapshot = Readonly<Record<InputAction, boolean>>;
export interface ActionState {
  setPressed(action: InputAction, pressed: boolean): void;
  getSnapshot(): InputSnapshot;
  reset(): void;
}

export function createActionState(): ActionState {
  const pressed = new Set<InputAction>();
  return {
    setPressed(action, down) { if (down) pressed.add(action); else pressed.delete(action); },
    getSnapshot: () => Object.freeze({ moveUp: pressed.has('moveUp'), moveDown: pressed.has('moveDown'),
      moveLeft: pressed.has('moveLeft'), moveRight: pressed.has('moveRight'), sprint: pressed.has('sprint') }),
    reset: () => pressed.clear(),
  };
}

export const DEFAULT_KEY_BINDINGS: Readonly<Record<string, InputAction>> = Object.freeze({
  KeyW: 'moveUp', KeyS: 'moveDown', KeyA: 'moveLeft', KeyD: 'moveRight', ShiftLeft: 'sprint', ShiftRight: 'sprint',
});

export interface KeyboardInput {
  getSnapshot(): InputSnapshot;
  takeInteract(): boolean;
  isLiftPressed(): boolean;
  cameraOrbit(): number;
  cameraCloseHeld(): boolean;
  reset(): void;
  dispose(): void;
}

/** Owns keyboard listeners for one scene session; polling never consumes held actions. */
export function createKeyboardInput(
  target: Window,
  page: Document,
  bindings: Readonly<Record<string, InputAction>> = DEFAULT_KEY_BINDINGS,
  suspended = () => false,
  flightControls = () => false,
): KeyboardInput {
  const mapping = new Map(Object.entries(bindings));
  const held = new Set<string>();
  const state = createActionState();
  let disposed = false;
  let interact = false, interactHeld = false, lift = false;
  const reset = (): void => { held.clear(); state.reset(); interact = interactHeld = lift = false; };
  const editable = (event: Event): boolean => event.composedPath().some(node => {
    const element = node as Element | null;
    return typeof element?.closest === 'function' && element.closest(
      'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]',
    ) !== null;
  });
  const update = (): void => {
    state.reset();
    for (const code of held) {
      const action = mapping.get(code);
      if (action) state.setPressed(action, true);
    }
  };
  const blocked = (event: KeyboardEvent): boolean => event.defaultPrevented || event.ctrlKey || event.metaKey
    || event.altKey || event.isComposing || page.hidden || suspended() || editable(event);
  const keydown = (event: KeyboardEvent): void => {
    if (disposed) return;
    if (blocked(event)) { reset(); return; }
    if (event.code === 'KeyE' && !mapping.has(event.code)) {
      if (!event.repeat && !interactHeld) interact = interactHeld = true;
      event.preventDefault();
      return;
    }
    if (event.code === 'Space' && flightControls()) {
      if (!event.repeat) lift = true;
      event.preventDefault();
      return;
    }
    if (!mapping.has(event.code) && event.code !== 'ArrowLeft' && event.code !== 'ArrowRight' && event.code !== 'KeyZ') return;
    event.preventDefault();
    // Repeats cannot reactivate a key after blur, editing, modifiers or a visibility reset.
    if (!event.repeat) { held.add(event.code); update(); }
  };
  const keyup = (event: KeyboardEvent): void => {
    if (disposed) return;
    if (event.code === 'KeyE') interactHeld = false;
    if (event.code === 'Space') lift = false;
    if (held.delete(event.code)) {
      update();
      if (!blocked(event)) event.preventDefault();
    }
  };
  const visibility = (): void => { if (page.hidden) reset(); };
  const focus = (event: Event): void => { if (editable(event)) reset(); };
  target.addEventListener('keydown', keydown);
  target.addEventListener('keyup', keyup);
  target.addEventListener('blur', reset);
  target.addEventListener('pagehide', reset);
  page.addEventListener('visibilitychange', visibility);
  page.addEventListener('focusin', focus);
  page.addEventListener('compositionstart', reset);
  return {
    getSnapshot: () => state.getSnapshot(),
    isLiftPressed: () => lift,
    cameraOrbit: () => Number(!mapping.has('ArrowRight') && held.has('ArrowRight'))
      - Number(!mapping.has('ArrowLeft') && held.has('ArrowLeft')),
    cameraCloseHeld: () => !mapping.has('KeyZ') && held.has('KeyZ'),
    reset,
    takeInteract() { const queued = interact; interact = false; return queued; },
    dispose() {
      if (disposed) return;
      disposed = true;
      target.removeEventListener('keydown', keydown);
      target.removeEventListener('keyup', keyup);
      target.removeEventListener('blur', reset);
      target.removeEventListener('pagehide', reset);
      page.removeEventListener('visibilitychange', visibility);
      page.removeEventListener('focusin', focus);
      page.removeEventListener('compositionstart', reset);
      reset();
    },
  };
}
