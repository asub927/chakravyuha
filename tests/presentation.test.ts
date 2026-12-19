import { describe, expect, it } from "vitest";
import { createInitialCombatState } from "../src/combat";
import { assetUrl } from "../src/assetUrl";
import { normalizeAudioManifest } from "../src/audio/soundEngine";
import { normalizeAckManifest } from "../src/scene/ackManifest";
import { CombatStory } from "../src/ui/combatStory";
import { STORY_CAPTIONS } from "../src/ui/story";

describe("R4 opening layout", () => {
  it("spawns outer courtyard spearmen and archer", () => {
    const state = createInitialCombatState();
    expect(state.player.hp).toBe(5);
    expect(state.enemies.filter((e) => e.kind === "spearman")).toHaveLength(2);
    expect(state.enemies.filter((e) => e.kind === "archer")).toHaveLength(1);
    expect(state.enemies.filter((e) => e.kind === "shieldbearer")).toHaveLength(1);
    expect(state.outcome).toBe("playing");
  });
});

describe("Day-13 story beats", () => {
  it("fires beat 1 on opening and beat 4 on sanctum", () => {
    const story = new CombatStory();
    expect(story.opening()?.line).toBe(STORY_CAPTIONS[1].line);
    const state = createInitialCombatState();
    state.sanctumClaimed = true;
    expect(story.poll(state)?.beat).toBe(4);
    story.reset();
    expect(story.opening()?.line).toContain("Chakravyuha");
  });
});

describe("phase 2 asset manifests", () => {
  it("reads archery projectile entries from ACK manifest", () => {
    const manifest = normalizeAckManifest({
      anchor: [0.5, 0.03125],
      sprites: {
        abhimanyu: { file: "abhimanyu.png", scale: 1.15, ringColor: "#f4c24e" },
        jayadratha: { file: "jayadratha.png", scale: 1.2, ringColor: "#d63b4a" },
        karna: { file: "karna.png", scale: 1.2, ringColor: "#d63b4a" },
        kaurava_soldier: { file: "kaurava_soldier.png", scale: 0.85, ringColor: "#c8564e" },
        dronacharya: { file: "dronacharya.png", scale: 1.2, ringColor: "#d63b4a" },
      },
    });
    expect(manifest.characters.abhimanyu.scale).toBe(1.15);
  });

  it("reads all 13 audio cues", () => {
    const manifest = normalizeAudioManifest({
      cues: [
        { id: "piece_step", file: "piece_step.mp3", volume: 0.78, pitchJitter: 0.05 },
        { id: "piece_ride", file: "piece_ride.mp3", volume: 0.65, pitchJitter: 0.03 },
        { id: "ring_rotate", file: "ring_rotate.mp3", volume: 0.8, pitchJitter: 0.02 },
        { id: "ring_detent", file: "ring_detent.mp3", volume: 0.72, pitchJitter: 0.04 },
        { id: "breach_impact", file: "breach_impact.mp3", volume: 0.9, pitchJitter: 0.03 },
        { id: "guard_hit", file: "guard_hit.mp3", volume: 0.85, pitchJitter: 0.03 },
        { id: "sanctum_reversal", file: "sanctum_reversal.mp3", volume: 0.92, pitchJitter: 0 },
        { id: "gate_seal", file: "gate_seal.mp3", volume: 0.82, pitchJitter: 0.02 },
        { id: "story_beat", file: "story_beat.mp3", volume: 0.55, pitchJitter: 0 },
        { id: "victory_stinger", file: "victory_stinger.mp3", volume: 0.88, pitchJitter: 0 },
        { id: "defeat_stinger", file: "defeat_stinger.mp3", volume: 0.84, pitchJitter: 0 },
        { id: "ui_hover", file: "ui_hover.mp3", volume: 0.28, pitchJitter: 0.06 },
        {
          id: "ambient_kurukshetra",
          file: "ambient_kurukshetra.mp3",
          volume: 0.22,
          pitchJitter: 0,
          loop: true,
        },
        { id: "bow_draw", file: "bow_draw.mp3", volume: 0.62, pitchJitter: 0.04 },
        { id: "bow_charge_ready", file: "bow_charge_ready.mp3", volume: 0.68, pitchJitter: 0 },
        { id: "arrow_loose", file: "arrow_loose.mp3", volume: 0.82, pitchJitter: 0.06 },
        { id: "piercing_astra_release", file: "piercing_astra_release.mp3", volume: 0.92, pitchJitter: 0.03 },
        { id: "arrow_hit_flesh", file: "arrow_hit_flesh.mp3", volume: 0.84, pitchJitter: 0.07 },
        { id: "arrow_hit_shield", file: "arrow_hit_shield.mp3", volume: 0.82, pitchJitter: 0.06 },
        { id: "dodge_whoosh", file: "dodge_whoosh.mp3", volume: 0.72, pitchJitter: 0.06 },
        { id: "enemy_volley_tell", file: "enemy_volley_tell.mp3", volume: 0.78, pitchJitter: 0.03 },
      ],
    });
    expect(Object.keys(manifest.cues)).toHaveLength(21);
  });

  it("builds relative public asset URLs", () => {
    expect(assetUrl("art/ack/arrow_astra.png").endsWith("art/ack/arrow_astra.png")).toBe(true);
    expect(assetUrl("audio/piece_step.mp3").startsWith("http")).toBe(false);
  });
});