import { describe, expect, it } from "vitest";
import {
  createInitialState,
  resolveTurn,
  snapshotState,
} from "../src/game";
import { assetUrl } from "../src/assetUrl";
import { normalizeAudioManifest } from "../src/audio/soundEngine";
import { normalizeAckManifest } from "../src/scene/ackManifest";
import { hoverLabel } from "../src/scene/hoverCopy";
import { StoryRun } from "../src/ui/story";

describe("cosmetic standee metadata", () => {
  it("maps the four guards without changing the starting layout", () => {
    const state = createInitialState();
    expect(state.guards.map((guard) => [guard.id, guard.characterId, guard.name])).toEqual([
      [1, "jayadratha", "Jayadratha"],
      [2, "karna", "Karna"],
      [3, "kaurava_soldier", "Kaurava Soldier"],
      [4, "dronacharya", "Dronacharya"],
    ]);
    expect(state.player).toEqual({ zone: "rim", sector: 0 });
    expect(state.breaches).toBe(1);
  });

  it("keeps character metadata through snapshot and a ride", () => {
    const state = createInitialState();
    const copy = snapshotState(state);
    expect(copy.guards[0]?.name).toBe("Jayadratha");
    const next = resolveTurn(state, { kind: "ride", to: { ...state.player } }).afterShift;
    expect(next.guards.map((guard) => guard.characterId)).toEqual([
      "jayadratha",
      "karna",
      "kaurava_soldier",
      "dronacharya",
    ]);
  });
});

describe("hover copy", () => {
  it("says Wait on the stationary Outer Entry Rim", () => {
    const state = createInitialState();
    expect(hoverLabel(state, { zone: "rim", sector: 0 })).toBe("Wait (hold Rim)");
  });

  it("says Ride after leaving the rim", () => {
    const state = createInitialState();
    state.player = { zone: 3, sector: 0 };
    expect(hoverLabel(state, { zone: 3, sector: 0 })).toBe("Ride (spin +45°)");
  });

  it("keeps the cooldown readout without treating it as a legal breach label", () => {
    const state = createInitialState();
    state.player = { zone: "rim", sector: 1 };
    state.breachCooldown = true;
    expect(hoverLabel(state, { zone: 3, sector: 1 })).toBe("Breach (cooldown)");
    state.breachCooldown = false;
    state.breaches = 0;
    expect(hoverLabel(state, { zone: 3, sector: 1 })).toBe("No Breach left");
  });
});

describe("Day-13 story beats", () => {
  it("fires each beat once and resets for a new run", () => {
    const story = new StoryRun();
    const start = createInitialState();
    expect(story.opening(start)?.beat).toBe(1);
    expect(story.opening(start)).toBeNull();

    const ring2 = createInitialState();
    ring2.player = { zone: 2, sector: 1 };
    expect(story.afterTurn(ring2)?.speaker).toBe("Jayadratha");
    expect(story.afterTurn(ring2)).toBeNull();

    const ring1 = createInitialState();
    ring1.player = { zone: 1, sector: 0 };
    expect(story.afterTurn(ring1)?.speaker).toBe("Drona & Karna");

    const sanctum = createInitialState();
    sanctum.player = { zone: "sanctum", sector: 0 };
    sanctum.sanctumClaimed = true;
    expect(story.afterTurn(sanctum)?.line).toBe("Then I will carve my own!");

    story.reset();
    expect(story.opening(start)?.line).toBe("Only I know how to break the Chakravyuha.");
  });
});

describe("phase 2 asset manifests", () => {
  it("reads the Amar Chitra Katha sprite pack", () => {
    const manifest = normalizeAckManifest({
      anchor: [0.5, 0.03125],
      sprites: {
        abhimanyu: { file: "abhimanyu.png", scale: 1.15, ringColor: "#f4c24e", role: "hero" },
        jayadratha: { file: "jayadratha.png", scale: 1.2, ringColor: "#d63b4a", role: "maharathi" },
        karna: { file: "karna.png", scale: 1.2, ringColor: "#d63b4a", role: "maharathi" },
        kaurava_soldier: {
          file: "kaurava_soldier.png",
          scale: 0.85,
          ringColor: "#c8564e",
          role: "guard",
        },
        dronacharya: { file: "dronacharya.png", scale: 1.2, ringColor: "#d63b4a", role: "maharathi" },
      },
    });
    expect(manifest.characters.abhimanyu.ring).toBe("double");
    expect(manifest.characters.kaurava_soldier.ring).toBe("single");
    expect(manifest.characters.jayadratha.name).toBe("Jayadratha");
  });

  it("reads the tactile audio pack cue list", () => {
    const manifest = normalizeAudioManifest({
      pack: "Chakravyuha Tactile Audio Pack v1.0",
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
      ],
    });
    expect(manifest.cues.ambient_kurukshetra.volume).toBe(0.22);
    expect(manifest.cues.ui_hover.pitchJitter).toBe(0.06);
    expect(manifest.cues.breach_impact.file).toBe("breach_impact.mp3");
  });

  it("builds relative public asset URLs", () => {
    expect(assetUrl("art/ack/abhimanyu.png").endsWith("art/ack/abhimanyu.png")).toBe(true);
    expect(assetUrl("/audio/manifest.json").includes("://")).toBe(false);
    expect(assetUrl("audio/piece_step.mp3").startsWith("http")).toBe(false);
  });
});