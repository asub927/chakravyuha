import { assetUrl } from "../assetUrl";

export const CUE_IDS = [
  "piece_step",
  "piece_ride",
  "ring_rotate",
  "ring_detent",
  "breach_impact",
  "guard_hit",
  "sanctum_reversal",
  "gate_seal",
  "story_beat",
  "victory_stinger",
  "defeat_stinger",
  "ui_hover",
  "ambient_kurukshetra",
  "bow_draw",
  "bow_charge_ready",
  "arrow_loose",
  "piercing_astra_release",
  "arrow_hit_flesh",
  "arrow_hit_shield",
  "dodge_whoosh",
  "enemy_volley_tell",
] as const;

export type CueId = (typeof CUE_IDS)[number];

interface CueSpec {
  file: string;
  volume: number;
  pitchJitter: number;
  loop?: boolean;
}

interface AudioManifest {
  version: string;
  cues: Record<CueId, CueSpec>;
}

interface RawCueSpec extends CueSpec {
  id?: CueId;
}

interface RawAudioManifest {
  version?: string;
  pack?: string;
  cues: RawCueSpec[] | Record<string, CueSpec>;
}

function isCueId(value: string): value is CueId {
  return (CUE_IDS as readonly string[]).includes(value);
}

export function normalizeAudioManifest(raw: RawAudioManifest): AudioManifest {
  const cues = {} as Record<CueId, CueSpec>;
  if (Array.isArray(raw.cues)) {
    for (const cue of raw.cues) {
      if (!cue.id || !isCueId(cue.id)) continue;
      cues[cue.id] = {
        file: cue.file,
        volume: cue.volume,
        pitchJitter: cue.pitchJitter,
        loop: cue.loop,
      };
    }
  } else {
    for (const [id, cue] of Object.entries(raw.cues)) {
      if (!isCueId(id)) continue;
      cues[id] = {
        file: cue.file,
        volume: cue.volume,
        pitchJitter: cue.pitchJitter,
        loop: cue.loop,
      };
    }
  }
  for (const id of CUE_IDS) {
    if (!cues[id]) throw new Error(`Audio manifest missing ${id}`);
  }
  return { version: raw.version ?? "1.0", cues };
}

const DUCK_CUES = new Set<CueId>([
  "sanctum_reversal",
  "victory_stinger",
  "defeat_stinger",
]);
const DUCK_GAIN = 10 ** (-6 / 20);
const HOVER_GAP_MS = 60;

export class SoundEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientSource: AudioBufferSourceNode | null = null;
  private manifest: AudioManifest | null = null;
  private readonly buffers = new Map<CueId, AudioBuffer>();
  private unlocked = false;
  private muted = false;
  private loading: Promise<void> | null = null;
  private hoverKey: string | null = null;
  private lastHoverAt = 0;
  private duckUntil = 0;
  private pendingStory = false;
  private readonly played: CueId[] = [];
  private bowDrawSource: AudioBufferSourceNode | null = null;
  private bowDrawGain: GainNode | null = null;

  async load(): Promise<void> {
    this.unlock();
    if (this.loading) await this.loading;
  }

  unlock(): void {
    if (this.unlocked) {
      void this.context?.resume().catch(() => undefined);
      return;
    }
    const Ctor = window.AudioContext;
    if (!Ctor) return;
    try {
      this.context = new Ctor();
      this.master = this.context.createGain();
      this.master.gain.value = this.muted ? 0 : 1;
      this.master.connect(this.context.destination);
      this.ambientGain = this.context.createGain();
      this.ambientGain.gain.value = 0.22;
      this.ambientGain.connect(this.master);
      this.unlocked = true;
      void this.context.resume().catch(() => undefined);
      this.loading = this.preload();
    } catch {
      this.unlocked = false;
      this.context = null;
    }
  }

  isUnlocked(): boolean {
    return this.unlocked;
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.context) {
      this.master.gain.setTargetAtTime(muted ? 0 : 1, this.context.currentTime, 0.02);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  startBowDraw(): void {
    if (!this.unlocked) return;
    void (async () => {
      if (this.loading) await this.loading;
      if (this.bowDrawSource || !this.context || !this.master) return;
      const buffer = this.buffers.get("bow_draw");
      const spec = this.manifest?.cues.bow_draw;
      if (!buffer || !spec) return;
      const source = this.context.createBufferSource();
      const gain = this.context.createGain();
      source.buffer = buffer;
      source.loop = true;
      gain.gain.value = spec.volume;
      source.connect(gain);
      gain.connect(this.master);
      try {
        source.start();
        this.bowDrawSource = source;
        this.bowDrawGain = gain;
      } catch {
        this.bowDrawSource = null;
        this.bowDrawGain = null;
      }
    })();
  }

  stopBowDraw(): void {
    if (!this.context || !this.bowDrawSource) return;
    const fadeSec = 0.04;
    const now = this.context.currentTime;
    if (this.bowDrawGain) {
      this.bowDrawGain.gain.setTargetAtTime(0, now, fadeSec * 0.25);
    }
    const src = this.bowDrawSource;
    window.setTimeout(() => {
      try {
        src.stop();
      } catch {
        /* already stopped */
      }
    }, fadeSec * 1000);
    this.bowDrawSource = null;
    this.bowDrawGain = null;
  }

  play(cue: CueId): void {
    if (!this.unlocked) {
      if (cue === "story_beat") this.pendingStory = true;
      return;
    }
    void this.playWhenReady(cue);
  }

  hover(key: string | null): void {
    if (!key) {
      this.hoverKey = null;
      return;
    }
    if (key === this.hoverKey) return;
    const now = performance.now();
    this.hoverKey = key;
    if (now - this.lastHoverAt < HOVER_GAP_MS) return;
    this.lastHoverAt = now;
    this.play("ui_hover");
  }

  loadedCues(): CueId[] {
    return [...this.buffers.keys()];
  }

  recentCues(): CueId[] {
    return [...this.played];
  }

  private async preload(): Promise<void> {
    if (!this.context) return;
    try {
      const response = await fetch(assetUrl("audio/manifest.json"));
      if (!response.ok) return;
      this.manifest = normalizeAudioManifest((await response.json()) as RawAudioManifest);
      await Promise.all(
        CUE_IDS.map(async (id) => {
          const spec = this.manifest?.cues[id];
          if (!spec || !this.context) return;
          try {
            const audio = await fetch(assetUrl(`audio/${spec.file}`));
            if (!audio.ok) return;
            const bytes = await audio.arrayBuffer();
            const buffer = await this.context.decodeAudioData(bytes.slice(0));
            this.buffers.set(id, buffer);
          } catch {
            // Headless or offline decode can fail; stay silent.
          }
        }),
      );
      this.startAmbient();
      if (this.pendingStory) {
        this.pendingStory = false;
        this.play("story_beat");
      }
    } catch {
      // Missing audio must not surface as a page error.
    }
  }

  private async playWhenReady(cue: CueId): Promise<void> {
    if (this.loading) await this.loading;
    this.startCue(cue);
  }

  private startAmbient(): void {
    if (!this.context || !this.ambientGain || this.ambientSource) return;
    const buffer = this.buffers.get("ambient_kurukshetra");
    const spec = this.manifest?.cues.ambient_kurukshetra;
    if (!buffer || !spec) return;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    this.ambientGain.gain.value = spec.volume;
    source.connect(this.ambientGain);
    try {
      source.start();
      this.ambientSource = source;
    } catch {
      this.ambientSource = null;
    }
  }

  private startCue(cue: CueId): void {
    if (cue === "ambient_kurukshetra") {
      this.startAmbient();
      return;
    }
    if (!this.context || !this.master) return;
    const buffer = this.buffers.get(cue);
    const spec = this.manifest?.cues[cue];
    if (!buffer || !spec) return;
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    const jitter = spec.pitchJitter ?? 0;
    source.buffer = buffer;
    source.playbackRate.value = 1 + (Math.random() * 2 - 1) * jitter;
    gain.gain.value = spec.volume;
    source.connect(gain);
    gain.connect(this.master);
    try {
      source.start();
      this.played.push(cue);
      if (this.played.length > 40) this.played.shift();
    } catch {
      return;
    }
    if (DUCK_CUES.has(cue)) this.duckAmbient(buffer.duration);
  }

  private duckAmbient(duration: number): void {
    if (!this.context || !this.ambientGain || !this.manifest) return;
    const base = this.manifest.cues.ambient_kurukshetra.volume;
    const now = this.context.currentTime;
    const hold = Math.max(0.4, duration);
    this.duckUntil = Math.max(this.duckUntil, now + hold);
    this.ambientGain.gain.cancelScheduledValues(now);
    this.ambientGain.gain.setTargetAtTime(base * DUCK_GAIN, now, 0.08);
    const restoreAt = this.duckUntil;
    window.setTimeout(() => {
      if (!this.context || !this.ambientGain) return;
      if (this.context.currentTime + 0.05 < restoreAt) return;
      this.ambientGain.gain.setTargetAtTime(base, this.context.currentTime, 0.18);
    }, hold * 1000);
  }
}
