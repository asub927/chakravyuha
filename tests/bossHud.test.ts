import { describe, expect, it } from "vitest";
import { createInitialCombatState, showcaseR6KarnaAstra } from "../src/combat";
import { spawnDrona, spawnJayadratha, spawnKarna } from "../src/combat/spawn";
import { pickBossForHud, playerRingBand } from "../src/ui/bossHud";

describe("pickBossForHud", () => {
  it("shows nearest boss when multiple Maharathis are alive", () => {
    const state = createInitialCombatState();
    spawnKarna(state);
    spawnDrona(state);
    state.player.pos = { x: 0, z: 8 };
    const drona = state.enemies.find((e) => e.kind === "drona")!;
    drona.pos = { x: 1, z: 6 };
    const karna = state.enemies.find((e) => e.kind === "karna")!;
    karna.pos = { x: -20, z: 4 };
    expect(pickBossForHud(state)?.kind).toBe("drona");
  });

  it("matches R6 Karna showcase helper", () => {
    const state = createInitialCombatState();
    showcaseR6KarnaAstra(state);
    expect(pickBossForHud(state)?.kind).toBe("karna");
  });

  it("prefers Jayadratha during escape", () => {
    const state = createInitialCombatState();
    spawnKarna(state);
    spawnDrona(state);
    spawnJayadratha(state);
    state.phase = "escape";
    state.sanctumClaimed = true;
    expect(pickBossForHud(state)?.kind).toBe("jayadratha");
  });

  it("reports ring band from progression flags", () => {
    const ring2 = createInitialCombatState();
    ring2.flags.ring2Entered = true;
    ring2.player.pos = { x: 0, z: 16 };
    expect(playerRingBand(ring2)).toBe(2);
  });
});