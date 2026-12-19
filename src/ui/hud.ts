import type { GameState } from "../game";
import type { StoryCaption } from "./story";

export interface HudHandlers {
  onRide: () => void;
  onUndo: () => void;
  onRestart: () => void;
  onFreeSpin: () => void;
  onShiftFormation: () => void;
  onMute: () => void;
}

export class Hud {
  readonly root: HTMLElement;
  private readonly stats: HTMLElement;
  private readonly event: HTMLElement;
  private readonly hover: HTMLElement;
  private readonly banner: HTMLElement;
  private readonly freeSpin: HTMLElement;
  private readonly freeSpinBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly story: HTMLElement;
  private storyTimer = 0;
  private storyDeadline = 0;
  private storyHold = false;

  constructor(host: HTMLElement, handlers: HudHandlers) {
    host.innerHTML = "";
    this.root = document.createElement("div");
    this.root.className = "hud";
    this.root.dataset.testid = "hud";
    this.root.innerHTML = `
      <h1>CHAKRAVYUHA</h1>
      <div class="stats" data-testid="hud-stats"></div>
      <div class="event" data-testid="hud-event"></div>
      <div class="hover-readout" data-testid="hover-readout"></div>
      <div class="row">
        <button data-testid="ride" type="button">Ride</button>
        <button data-testid="undo" type="button">Undo</button>
        <button data-testid="restart" type="button">Restart (R)</button>
        <button data-testid="free-spin" type="button">Free Spin</button>
      </div>
      <div class="hint">Click a highlighted sector. Hover previews landing after the spin. F2 feedback. M mutes.</div>
    `;
    this.stats = this.root.querySelector("[data-testid=hud-stats]")!;
    this.event = this.root.querySelector("[data-testid=hud-event]")!;
    this.hover = this.root.querySelector("[data-testid=hover-readout]")!;
    this.freeSpinBtn = this.root.querySelector("[data-testid=free-spin]")!;
    this.root.querySelector("[data-testid=ride]")!.addEventListener("click", handlers.onRide);
    this.root.querySelector("[data-testid=undo]")!.addEventListener("click", handlers.onUndo);
    this.root.querySelector("[data-testid=restart]")!.addEventListener("click", handlers.onRestart);
    this.freeSpinBtn.addEventListener("click", handlers.onFreeSpin);

    this.banner = document.createElement("div");
    this.banner.className = "banner";
    this.banner.dataset.testid = "banner";
    this.banner.hidden = true;

    this.freeSpin = document.createElement("div");
    this.freeSpin.className = "free-spin";
    this.freeSpin.dataset.testid = "free-spin-panel";
    this.freeSpin.innerHTML = `
      <div>Free Spin — drag a ring to wheel it</div>
      <div class="row"><button data-testid="shift-formation" type="button">Shift Formation</button></div>
    `;
    this.freeSpin.querySelector("[data-testid=shift-formation]")!.addEventListener("click", handlers.onShiftFormation);

    this.muteBtn = document.createElement("button");
    this.muteBtn.type = "button";
    this.muteBtn.className = "mute-toggle";
    this.muteBtn.dataset.testid = "mute-toggle";
    this.muteBtn.textContent = "Mute (M)";
    this.muteBtn.addEventListener("click", handlers.onMute);

    this.story = document.createElement("div");
    this.story.className = "story-caption";
    this.story.dataset.testid = "story-caption";
    this.story.hidden = true;

    host.append(this.root, this.banner, this.freeSpin, this.muteBtn, this.story);
  }

  setHoverReadout(text: string | null): void {
    this.hover.textContent = text ?? "";
  }

  setMuted(muted: boolean): void {
    this.muteBtn.textContent = muted ? "Unmute (M)" : "Mute (M)";
    this.muteBtn.classList.toggle("muted", muted);
    this.muteBtn.setAttribute("aria-pressed", muted ? "true" : "false");
  }

  showStory(caption: StoryCaption): void {
    window.clearTimeout(this.storyTimer);
    this.story.hidden = false;
    this.story.classList.add("visible");
    this.story.dataset.beat = String(caption.beat);
    this.story.innerHTML = `<span class="speaker">${caption.speaker}:</span> “${caption.line}”`;
    this.storyDeadline = performance.now() + 4500;
    this.armStoryFade();
  }

  holdStory(hold: boolean): void {
    if (hold === this.storyHold) return;
    this.storyHold = hold;
    if (hold) {
      window.clearTimeout(this.storyTimer);
      return;
    }
    if (this.storyDeadline > 0) {
      this.storyDeadline = performance.now() + 4500;
      this.armStoryFade();
    }
  }

  private armStoryFade(): void {
    window.clearTimeout(this.storyTimer);
    if (this.storyHold) return;
    const wait = Math.max(0, this.storyDeadline - performance.now());
    this.storyTimer = window.setTimeout(() => {
      this.story.classList.remove("visible");
      this.storyDeadline = 0;
      window.setTimeout(() => {
        if (!this.story.classList.contains("visible")) this.story.hidden = true;
      }, 360);
    }, wait);
  }

  clearStory(): void {
    window.clearTimeout(this.storyTimer);
    this.storyDeadline = 0;
    this.story.classList.remove("visible");
    this.story.hidden = true;
    this.story.textContent = "";
    delete this.story.dataset.beat;
  }

  storyText(): string {
    return this.story.hidden ? "" : (this.story.textContent ?? "");
  }

  render(state: GameState, freeSpin: boolean): void {
    const turnLabel = Math.min(state.turn + (state.outcome === "playing" ? 1 : 0), 18);
    this.stats.innerHTML = `
      <div data-testid="stat-turn">Turn ${turnLabel}/18</div>
      <div data-testid="stat-phase">${state.phase === "escape" ? "Escape" : "Entering"}</div>
      <div data-testid="stat-hp">HP ${state.hp}</div>
      <div data-testid="stat-breach">Breach ${state.breaches}${state.breachCooldown ? " · cooldown" : ""}</div>
    `;
    this.event.textContent = state.lastEvent;
    this.freeSpinBtn.classList.toggle("active", freeSpin);
    this.freeSpin.classList.toggle("visible", freeSpin);
    if (state.outcome === "won") {
      this.banner.hidden = false;
      this.banner.textContent = "Escaped the Chakravyuha";
    } else if (state.outcome === "lost_hp") {
      this.banner.hidden = false;
      this.banner.textContent = "Trapped — HP 0";
    } else if (state.outcome === "lost_turns") {
      this.banner.hidden = false;
      this.banner.textContent = "18 turns spent — formation holds";
    } else {
      this.banner.hidden = true;
    }
  }
}
