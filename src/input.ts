export type Action = 'raise' | 'lower' | 'confirm' | 'pause' | 'mute';

export interface Press {
  action: Action;
  pointer: boolean;
}

const KEYS: Record<string, Action> = {
  ArrowUp: 'raise',
  KeyW: 'raise',
  ArrowDown: 'lower',
  KeyS: 'lower',
  Space: 'confirm',
  Enter: 'confirm',
  KeyP: 'pause',
  Escape: 'pause',
  KeyM: 'mute',
};

/**
 * Buffers presses so the game loop can deal with them on its own schedule.
 * `onGesture` fires synchronously inside the real event handler, which is the
 * only place some browsers (looking at you, iOS) let audio start.
 */
export class Input {
  private queue: Press[] = [];

  constructor(target: HTMLElement, onGesture: () => void) {
    window.addEventListener('keydown', (e) => {
      const action = KEYS[e.code];
      if (!action || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      if (e.repeat) return;
      onGesture();
      this.queue.push({ action, pointer: false });
    });

    target.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      onGesture();
      const rect = target.getBoundingClientRect();
      const rightSide = e.clientX - rect.left > rect.width / 2;
      this.queue.push({ action: rightSide ? 'raise' : 'lower', pointer: true });
    });

    target.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  drain(): Press[] {
    const presses = this.queue;
    this.queue = [];
    return presses;
  }
}
