export interface InputHandlers {
  action: () => void;
  drop: () => void;
  pause: () => void;
  mute: () => void;
  isPlaying: () => boolean;
}

const MOVE: Record<string, [number, number]> = {
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};

/**
 * Keyboard + virtual stick. Uses physical key codes so it works with an Arabic keyboard layout.
 */
export class Input {
  private held = new Set<string>();
  private stick = { x: 0, z: 0 };
  private h: InputHandlers;

  constructor(handlers: InputHandlers) {
    this.h = handlers;
    window.addEventListener("keydown", this.onDown);
    window.addEventListener("keyup", this.onUp);
    window.addEventListener("blur", this.clear);
  }

  private onDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === "KeyM" && !e.repeat) return this.h.mute();
    if ((e.code === "KeyP" || e.code === "Escape") && !e.repeat) {
      e.preventDefault();
      return this.h.pause();
    }
    if (!this.h.isPlaying()) return;
    if (MOVE[e.code]) {
      e.preventDefault();
      this.held.add(e.code);
    } else if (["Space", "Enter", "NumpadEnter", "KeyE"].includes(e.code)) {
      e.preventDefault();
      if (!e.repeat) this.h.action();
    } else if (["KeyQ", "KeyX", "Backspace"].includes(e.code)) {
      e.preventDefault();
      if (!e.repeat) this.h.drop();
    }
  };

  private onUp = (e: KeyboardEvent) => {
    this.held.delete(e.code);
  };

  clear = () => {
    this.held.clear();
    this.stick = { x: 0, z: 0 };
  };

  setStick(x: number, z: number) {
    this.stick = { x, z };
  }

  axis() {
    let x = this.stick.x;
    let z = this.stick.z;
    for (const code of this.held) {
      x += MOVE[code][0];
      z += MOVE[code][1];
    }
    const len = Math.hypot(x, z);
    if (len > 1) {
      x /= len;
      z /= len;
    }
    return { x, z };
  }

  dispose() {
    window.removeEventListener("keydown", this.onDown);
    window.removeEventListener("keyup", this.onUp);
    window.removeEventListener("blur", this.clear);
  }
}
