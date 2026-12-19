import type { CombatState } from "../combat";
import { pickBossForHud } from "./bossHud";
import { FOCUS_MAX, GATE_ARC, OUTER_RIM_RADIUS, RING_RADIUS, SANCTUM_RADIUS } from "../combat/constants";
import { compassDirection } from "../combat/compass";
import { objectiveText } from "../combat/objective";
import { gateWorldAngles } from "../scene/arenaView";
import type { RingId } from "../combat/types";
import type { StoryCaption } from "./story";

export interface CombatHudHandlers {
  onRestart: () => void;
  onMute: () => void;
}

function isCompactHud(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(max-width: 480px)").matches;
}

const ASTRA_LABELS: Record<1 | 2 | 3, string> = {
  1: "Raudra-Bana",
  2: "Agneyastra",
  3: "Vayavyastra",
};

export class CombatHud {
  readonly root: HTMLElement;
  private readonly hpEl: HTMLElement;
  private readonly focusEl: HTMLElement;
  private readonly objectiveEl: HTMLElement;
  private readonly astraEl: HTMLElement;
  private readonly flowEl: HTMLElement;
  private readonly minimap: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly story: HTMLElement;
  private readonly bossBar: HTMLElement;
  private readonly banner: HTMLElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly controlsHint: HTMLElement;
  private readonly helpBtn: HTMLButtonElement;
  private storyTimer = 0;
  private minimapPixels = 168;

  constructor(host: HTMLElement, handlers: CombatHudHandlers) {
    host.innerHTML = "";

    this.hpEl = document.createElement("div");
    this.hpEl.className = "hp-pips";
    this.hpEl.dataset.testid = "hp-pips";

    this.focusEl = document.createElement("div");
    this.focusEl.className = "focus-pips";
    this.focusEl.dataset.testid = "focus-pips";

    this.objectiveEl = document.createElement("div");
    this.objectiveEl.className = "objective-pill";
    this.objectiveEl.dataset.testid = "objective-pill";

    this.astraEl = document.createElement("div");
    this.astraEl.className = "astra-pill";
    this.astraEl.dataset.testid = "astra-pill";

    this.flowEl = document.createElement("div");
    this.flowEl.className = "flow-meter";
    this.flowEl.dataset.testid = "flow-meter";
    this.flowEl.hidden = true;

    this.minimap = document.createElement("canvas");
    this.minimap.className = "ring-minimap";
    this.minimap.dataset.testid = "ring-minimap";
    this.minimap.width = 168;
    this.minimap.height = 168;
    this.ctx = this.minimap.getContext("2d")!;

    this.root = document.createElement("div");
    this.root.className = "hud combat-hud";
    this.root.dataset.testid = "hud";
    this.muteBtn = document.createElement("button");
    this.muteBtn.type = "button";
    this.muteBtn.className = "mute-toggle";
    this.muteBtn.dataset.testid = "mute-toggle";
    this.muteBtn.textContent = "Mute (M)";
    this.muteBtn.addEventListener("click", handlers.onMute);

    this.controlsHint = document.createElement("div");
    this.controlsHint.className = "controls-hint";
    this.controlsHint.dataset.testid = "controls-hint";
    this.controlsHint.innerHTML =
      "<strong>WASD</strong> Move · <strong>Hold LMB</strong> Draw &amp; Perfect Release · " +
      "<strong>Space</strong> Dodge · <strong>RMB / F</strong> Parry · <strong>1–3</strong> Astras";

    this.helpBtn = document.createElement("button");
    this.helpBtn.type = "button";
    this.helpBtn.className = "help-toggle";
    this.helpBtn.dataset.testid = "help-toggle";
    this.helpBtn.textContent = "?";
    this.helpBtn.title = "Show controls";
    this.helpBtn.addEventListener("click", () => this.showControlsHint());

    this.root.append(this.muteBtn, this.helpBtn, this.controlsHint);

    this.story = document.createElement("div");
    this.story.className = "story-caption";
    this.story.dataset.testid = "story-caption";
    this.story.hidden = true;

    this.bossBar = document.createElement("div");
    this.bossBar.className = "boss-bar";
    this.bossBar.dataset.testid = "boss-bar";
    this.bossBar.hidden = true;

    this.banner = document.createElement("div");
    this.banner.className = "banner";
    this.banner.dataset.testid = "banner";
    this.banner.hidden = true;
    this.banner.innerHTML = `<div>Press R to play again</div><button type="button" data-testid="restart">Restart</button>`;
    this.banner.querySelector("[data-testid=restart]")!.addEventListener("click", handlers.onRestart);

    host.append(
      this.hpEl,
      this.focusEl,
      this.objectiveEl,
      this.astraEl,
      this.flowEl,
      this.minimap,
      this.root,
      this.story,
      this.bossBar,
      this.banner,
    );
  }

  setMuted(muted: boolean): void {
    this.muteBtn.textContent = muted ? "🔈" : "🔇";
    this.muteBtn.setAttribute("aria-label", muted ? "Unmute (M)" : "Mute (M)");
  }

  dismissControlsHint(): void {
    this.controlsHint.classList.add("faded");
  }

  showControlsHint(): void {
    this.controlsHint.classList.remove("faded");
  }

  private syncHudLayout(): void {
    const compact = isCompactHud();
    const size = compact ? 90 : 168;
    if (size !== this.minimapPixels) {
      this.minimapPixels = size;
      this.minimap.width = size;
      this.minimap.height = size;
    }
  }

  showStory(caption: StoryCaption): void {
    window.clearTimeout(this.storyTimer);
    this.story.hidden = false;
    this.story.classList.add("visible");
    this.story.dataset.beat = String(caption.beat);
    this.story.innerHTML = `<span class="speaker">${caption.speaker}:</span> “${caption.line}”`;
    this.storyTimer = window.setTimeout(() => {
      this.story.classList.remove("visible");
      window.setTimeout(() => {
        if (!this.story.classList.contains("visible")) this.story.hidden = true;
      }, 360);
    }, 3500);
  }

  storyText(): string {
    return this.story.hidden ? "" : (this.story.textContent ?? "");
  }

  render(state: CombatState): void {
    this.syncHudLayout();
    this.hpEl.innerHTML = "";
    for (let i = 0; i < 5; i++) {
      const pip = document.createElement("span");
      pip.className = "hp-pip" + (i < state.player.hp ? " full" : "");
      pip.dataset.testid = "hp-pip";
      this.hpEl.append(pip);
    }

    this.focusEl.innerHTML = "";
    for (let i = 0; i < FOCUS_MAX; i++) {
      const pip = document.createElement("span");
      pip.className = "focus-pip" + (i < state.player.focus ? " full" : "");
      pip.dataset.testid = "focus-pip";
      this.focusEl.append(pip);
    }

    this.objectiveEl.textContent = objectiveText(state);

    const sel = state.player.selectedAstra;
    this.astraEl.innerHTML = `<span class="astra-key">${sel}</span> ${ASTRA_LABELS[sel]}`;

    if (state.player.flowCombo >= 2) {
      this.flowEl.hidden = false;
      this.flowEl.textContent =
        state.player.flowCombo >= 3
          ? `Chakra Flow ×${state.player.flowCombo}`
          : `Flow ×${state.player.flowCombo}`;
    } else {
      this.flowEl.hidden = true;
    }

    this.drawMinimap(state);

    const boss = pickBossForHud(state);
    if (boss) {
      this.bossBar.hidden = false;
      const pct = boss.hp / boss.maxHp;
      const phase = boss.bossPhase === 2 ? " · Phase 2" : "";
      this.bossBar.innerHTML = `<div class="boss-name">${boss.kind}${phase}</div><div class="boss-fill" style="width:${(pct * 100).toFixed(1)}%"></div>`;
    } else {
      this.bossBar.hidden = true;
    }

    if (state.outcome === "won") {
      this.banner.hidden = false;
      this.banner.querySelector("div")!.textContent = `Escaped! Shots ${state.stats.shots} · Deflects ${state.stats.deflects}`;
    } else if (state.outcome === "lost") {
      this.banner.hidden = false;
      this.banner.querySelector("div")!.textContent = "Abhimanyu fell — press R";
    } else {
      this.banner.hidden = true;
    }
  }

  private drawMinimap(state: CombatState): void {
    const ctx = this.ctx;
    const w = this.minimap.width;
    const h = this.minimap.height;
    const cx = w / 2;
    const cy = h / 2;
    const scale = (w * 0.42) / OUTER_RIM_RADIUS;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(20,18,14,0.82)";
    ctx.fillRect(0, 0, w, h);
    const drawRing = (radius: number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * scale, 0, Math.PI * 2);
      ctx.stroke();
    };
    drawRing(SANCTUM_RADIUS, "#f4c24e");
    for (const id of [3, 2, 1] as RingId[]) {
      drawRing(RING_RADIUS[id], "#c4a574");
      const angles = gateWorldAngles(state, id);
      angles.forEach((ang, idx) => {
        const x = cx + Math.cos(ang) * RING_RADIUS[id] * scale;
        const y = cy - Math.sin(ang) * RING_RADIUS[id] * scale;
        const cracked = idx === 2;
        ctx.fillStyle = state.rings[id].crackedDestroyed && cracked ? "#8fd68a" : cracked ? "#ffb347" : "#e8c84a";
        ctx.beginPath();
        ctx.arc(x, y, GATE_ARC * scale * 4, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    const cd = compassDirection(state);
    const px = cx + state.player.pos.x * scale;
    const pz = cy - state.player.pos.z * scale;
    ctx.strokeStyle = "#f4c24e";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, pz);
    ctx.lineTo(px + cd.x * 18, pz - cd.z * 18);
    ctx.stroke();
    ctx.fillStyle = "#f4c24e";
    ctx.beginPath();
    ctx.arc(px, pz, 4, 0, Math.PI * 2);
    ctx.fill();
    const boss = state.enemies.find((e) => e.alive && e.boss);
    if (boss) {
      const bx = cx + boss.pos.x * scale;
      const bz = cy - boss.pos.z * scale;
      ctx.fillStyle = "#d63b4a";
      ctx.save();
      ctx.translate(bx, bz);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-4, -4, 8, 8);
      ctx.restore();
    }
    if (state.exitBeacon) {
      ctx.fillStyle = "#f4c24e";
      ctx.beginPath();
      ctx.arc(cx, cy + OUTER_RIM_RADIUS * scale, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}