export function isCoarsePointer(): boolean {
  if (typeof window === "undefined") return false;
  if ("ontouchstart" in window) return true;
  return window.matchMedia("(pointer: coarse)").matches;
}

export interface MobileHandlers {
  onMove: (dir: { x: number; z: number }) => void;
  onAim: (active: boolean) => void;
  onFireRelease: () => void;
  onDodge: () => void;
  onParry: () => void;
  onAstra: () => void;
  onAstraSelect: (id: 1 | 2 | 3) => void;
}

export class MobileControls {
  readonly root: HTMLElement;
  private stickCenter = { x: 0, y: 0 };
  private stickActive = false;
  private aimActive = false;

  constructor(host: HTMLElement, handlers: MobileHandlers) {
    this.root = document.createElement("div");
    this.root.className = "mobile-controls";
    this.root.dataset.testid = "mobile-controls";
    this.root.hidden = !isCoarsePointer();

    const stick = document.createElement("div");
    stick.className = "touch-stick-zone";
    const knob = document.createElement("div");
    knob.className = "touch-stick-knob";
    stick.append(knob);

    const aimPad = document.createElement("div");
    aimPad.className = "touch-aim-pad";
    aimPad.textContent = "AIM";

    const row = document.createElement("div");
    row.className = "touch-buttons";
    const dodge = mkBtn("Dodge", () => handlers.onDodge());
    const parry = mkBtn("Parry", () => handlers.onParry());
    const astra = mkBtn("Astra", () => handlers.onAstra());
    row.append(dodge, parry, astra);

    const astraRow = document.createElement("div");
    astraRow.className = "touch-astra-row";
    for (const id of [1, 2, 3] as const) {
      const b = mkBtn(String(id), () => handlers.onAstraSelect(id));
      astraRow.append(b);
    }

    this.root.append(stick, aimPad, row, astraRow);
    host.append(this.root);

    const resetKnob = () => {
      knob.style.transform = "translate(-50%, -50%)";
      handlers.onMove({ x: 0, z: 0 });
    };

    stick.addEventListener(
      "pointerdown",
      (ev) => {
        this.stickActive = true;
        const rect = stick.getBoundingClientRect();
        this.stickCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        stick.setPointerCapture(ev.pointerId);
      },
      { passive: true },
    );
    stick.addEventListener(
      "pointermove",
      (ev) => {
        if (!this.stickActive) return;
        const dx = ev.clientX - this.stickCenter.x;
        const dy = ev.clientY - this.stickCenter.y;
        const len = Math.hypot(dx, dy);
        const max = 42;
        const scale = len > max ? max / len : 1;
        const sx = dx * scale;
        const sy = dy * scale;
        knob.style.transform = `translate(calc(-50% + ${sx}px), calc(-50% + ${sy}px))`;
        handlers.onMove({ x: sx / max, z: sy / max });
      },
      { passive: true },
    );
    const endStick = () => {
      this.stickActive = false;
      resetKnob();
    };
    stick.addEventListener("pointerup", endStick);
    stick.addEventListener("pointercancel", endStick);

    aimPad.addEventListener("pointerdown", (ev) => {
      this.aimActive = true;
      handlers.onAim(true);
      aimPad.setPointerCapture(ev.pointerId);
    });
    const endAim = () => {
      if (!this.aimActive) return;
      this.aimActive = false;
      handlers.onAim(false);
      handlers.onFireRelease();
    };
    aimPad.addEventListener("pointerup", endAim);
    aimPad.addEventListener("pointercancel", endAim);
  }

  refreshVisibility(): void {
    this.root.hidden = !isCoarsePointer();
  }
}

function mkBtn(label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "touch-btn";
  b.textContent = label;
  b.addEventListener("click", (ev) => {
    ev.stopPropagation();
    onClick();
  });
  return b;
}