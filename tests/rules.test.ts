import { describe, expect, it } from "vitest";
import {
  createInitialState,
  isOuterGateAligned,
  listActions,
  localToWorld,
  outerGateWorldSectors,
  resolveTurn,
  ringSpin,
  snapshotState,
  threatSectors,
  type Action,
  type GameState,
} from "../src/game";

function act(
  state: GameState,
  kind: Action["kind"],
  zone: Action["to"]["zone"],
  sector: number,
): GameState {
  return resolveTurn(state, { kind, to: { zone, sector } }).afterShift;
}

function ride(state: GameState): GameState {
  return resolveTurn(state, { kind: "ride", to: { ...state.player } }).afterShift;
}

describe("gate alignment", () => {
  it("starts with Ring 3 gate 0 facing the player on the rim", () => {
    const state = createInitialState();
    expect(state.player).toEqual({ zone: "rim", sector: 0 });
    expect(isOuterGateAligned(state, 3, 0)).toBe(true);
    expect(outerGateWorldSectors(state, 3).sort()).toEqual([0, 2, 5]);
  });

  it("snaps gates with 45 degree ring rotation", () => {
    let state = createInitialState();
    expect(ringSpin(state, 3)).toBe("CW");
    state = ride(state);
    expect(state.rings[3].rotation).toBe(7);
    expect(outerGateWorldSectors(state, 3).sort((a, b) => a - b)).toEqual([
      1, 4, 7,
    ]);
    expect(isOuterGateAligned(state, 3, 0)).toBe(false);
    expect(isOuterGateAligned(state, 3, 7)).toBe(true);
    expect(localToWorld(0, state.rings[2].rotation)).toBe(1);
  });
});

describe("Step / Ride / Breach", () => {
  it("steps inward through an aligned open gate", () => {
    const start = createInitialState();
    const next = act(start, "step", 3, 0);
    expect(next.player.zone).toBe(3);
    expect(next.player.sector).toBe(7);
    expect(next.turn).toBe(1);
  });

  it("rejects a radial step through a closed wall", () => {
    const start = createInitialState();
    expect(() => act(start, "step", 3, 1)).toThrow(/Illegal action/);
  });

  it("steps one sector around the current ring", () => {
    let state = createInitialState();
    state = act(state, "step", 3, 0);
    const stepped = resolveTurn(state, {
      kind: "step",
      to: { zone: 3, sector: 0 },
    });
    expect(stepped.afterAction.player).toEqual({ zone: 3, sector: 0 });
    expect(stepped.afterShift.player.zone).toBe(3);
  });

  it("rides the current ring for free during the formation shift", () => {
    let state = createInitialState();
    state = act(state, "step", 3, 0);
    const before = state.player.sector;
    const next = ride(state);
    expect(next.player.sector).toBe((before + 7) % 8);
    expect(next.breaches).toBe(state.breaches);
  });

  it("breaches a closed wall and spends one charge", () => {
    let state = createInitialState();
    state = ride(state);
    expect(isOuterGateAligned(state, 3, 0)).toBe(false);
    const next = resolveTurn(state, {
      kind: "breach",
      to: { zone: 3, sector: 0 },
    });
    expect(next.afterAction.breaches).toBe(0);
    expect(next.afterAction.breachCooldown).toBe(true);
    expect(next.afterAction.player).toEqual({ zone: 3, sector: 0 });
    expect(next.afterShift.player.zone).toBe(3);
  });

  it("breaches an adjacent guard and moves into its space", () => {
    const state = createInitialState();
    state.player = { zone: 3, sector: 3 };
    state.rings[3].rotation = 0;
    const guard = state.guards.find((g) => g.id === 1);
    expect(guard?.localSector).toBe(4);
    const next = resolveTurn(state, {
      kind: "breach",
      to: { zone: 3, sector: 4 },
    });
    expect(next.afterAction.guards.find((g) => g.id === 1)?.alive).toBe(false);
    expect(next.afterAction.player).toEqual({ zone: 3, sector: 4 });
    expect(next.afterAction.breaches).toBe(0);
    expect(next.afterAction.breachCooldown).toBe(true);
  });
});

describe("GDD v0.2 Breach economy", () => {
  it("starts with 1 Breach charge", () => {
    expect(createInitialState().breaches).toBe(1);
    expect(createInitialState().breachCooldown).toBe(false);
  });

  it("recharges +1 Breach on Sanctum claim and caps at 2", () => {
    const state = createInitialState();
    state.player = { zone: 1, sector: 6 };
    state.breaches = 1;
    const result = resolveTurn(state, {
      kind: "step",
      to: { zone: "sanctum", sector: 0 },
    });
    expect(result.afterAction.breaches).toBe(2);

    const capped = createInitialState();
    capped.player = { zone: 1, sector: 6 };
    capped.breaches = 2;
    const again = resolveTurn(capped, {
      kind: "step",
      to: { zone: "sanctum", sector: 0 },
    });
    expect(again.afterAction.breaches).toBe(2);
  });

  it("locks Breach for one turn after use and clears after Step or Ride", () => {
    let state = createInitialState();
    state = ride(state);
    state = resolveTurn(state, {
      kind: "breach",
      to: { zone: 3, sector: 0 },
    }).afterShift;
    expect(state.breachCooldown).toBe(true);
    expect(state.breaches).toBe(0);
    state.breaches = 1;
    expect(() =>
      resolveTurn(state, { kind: "breach", to: { zone: 3, sector: 1 } }),
    ).toThrow(/Illegal action/);

    const afterRide = ride(state);
    expect(afterRide.breachCooldown).toBe(false);

    let stepped = createInitialState();
    stepped = ride(stepped);
    stepped = resolveTurn(stepped, {
      kind: "breach",
      to: { zone: 3, sector: 0 },
    }).afterShift;
    stepped.breaches = 1;
    const afterStep = resolveTurn(stepped, {
      kind: "step",
      to: { zone: 3, sector: stepped.player.sector === 7 ? 0 : 7 },
    }).afterShift;
    expect(afterStep.breachCooldown).toBe(false);
  });

  it("restores Breach charges and cooldown from an undo snapshot", () => {
    const start = createInitialState();
    const afterRide = ride(start);
    const snap = {
      breaches: afterRide.breaches,
      breachCooldown: afterRide.breachCooldown,
      player: { ...afterRide.player },
    };
    const afterBreach = resolveTurn(afterRide, {
      kind: "breach",
      to: { zone: 3, sector: 0 },
    }).afterShift;
    expect(afterBreach.breaches).toBe(0);
    expect(afterBreach.breachCooldown).toBe(true);
    expect(snap.breaches).toBe(1);
    expect(snap.breachCooldown).toBe(false);
    expect(afterRide.breaches).toBe(snap.breaches);
    expect(afterRide.breachCooldown).toBe(snap.breachCooldown);
    const restored = snapshotState(afterRide);
    expect(restored.breaches).toBe(1);
    expect(restored.breachCooldown).toBe(false);
  });

  it("blocks the old 5-turn straight-line Breach rush", () => {
    const rush: Action[] = [
      { kind: "step", to: { zone: "rim", sector: 7 } },
      { kind: "step", to: { zone: 3, sector: 7 } },
      { kind: "step", to: { zone: 2, sector: 6 } },
      { kind: "breach", to: { zone: 1, sector: 7 } },
      { kind: "breach", to: { zone: "sanctum", sector: 0 } },
    ];
    let state = createInitialState();
    let failed = false;
    for (const action of rush) {
      try {
        state = resolveTurn(state, action).afterShift;
      } catch {
        failed = true;
        break;
      }
    }
    expect(failed || !state.sanctumClaimed).toBe(true);
  });
});

describe("Escape Phase", () => {
  it("reverses spins, seals one Ring 3 gate, and recharges a breach", () => {
    const state = createInitialState();
    state.player = { zone: 1, sector: 6 };
    state.breaches = 1;
    const result = resolveTurn(state, {
      kind: "step",
      to: { zone: "sanctum", sector: 0 },
    });
    expect(result.claimedSanctum).toBe(true);
    expect(result.afterAction.phase).toBe("escape");
    expect(result.afterAction.sanctumClaimed).toBe(true);
    expect(result.afterAction.breaches).toBe(2);
    expect(result.sealedGate).toBe(0);
    expect(result.afterAction.rings[3].outerGates).toEqual([2, 5]);
    expect(ringSpin(result.afterAction, 3)).toBe("CCW");
    expect(ringSpin(result.afterAction, 2)).toBe("CW");
    expect(ringSpin(result.afterAction, 1)).toBe("CCW");
    expect(result.spun).toEqual({ 1: "CCW", 2: "CW", 3: "CCW" });
    expect(result.afterShift.player.zone).toBe("sanctum");
  });
});

describe("guard contact", () => {
  it("threatens own sector plus one ahead in the spin direction", () => {
    const state = createInitialState();
    const guard = state.guards[0];
    expect(guard).toBeDefined();
    if (!guard) return;
    const threat = threatSectors(state, guard);
    expect(threat.own).toBe(4);
    expect(threat.ahead).toBe(3);
  });

  it("deals 1 damage and pushes back when the shift ends in a threat", () => {
    const state = createInitialState();
    state.player = { zone: 3, sector: 4 };
    const result = resolveTurn(state, {
      kind: "ride",
      to: { zone: 3, sector: 4 },
    });
    expect(result.contact).not.toBeNull();
    expect(result.afterShift.hp).toBe(1);
    expect(result.afterShift.player.zone).toBe(3);
    expect(result.afterShift.player.sector).not.toBe(result.contact?.from.sector);
  });
});

describe("win / loss", () => {
  it("wins only after claiming the sanctum and exiting to the rim", () => {
    const state = createInitialState();
    state.sanctumClaimed = true;
    state.phase = "escape";
    state.player = { zone: 3, sector: 2 };
    state.rings[3].outerGates = [2, 5];
    const result = resolveTurn(state, {
      kind: "step",
      to: { zone: "rim", sector: 2 },
    });
    expect(result.afterShift.player.zone).toBe("rim");
    expect(result.afterShift.outcome).toBe("won");
  });

  it("does not win by standing on the rim before claiming the sanctum", () => {
    const state = createInitialState();
    const next = ride(state);
    expect(next.outcome).toBe("playing");
  });

  it("loses when HP hits 0", () => {
    const state = createInitialState();
    state.hp = 1;
    state.player = { zone: 3, sector: 4 };
    const next = ride(state);
    expect(next.hp).toBe(0);
    expect(next.outcome).toBe("lost_hp");
  });

  it("loses when the turn counter exceeds 18", () => {
    let state = createInitialState();
    for (let i = 0; i < 18; i++) {
      expect(state.outcome).toBe("playing");
      state = ride(state);
    }
    expect(state.turn).toBe(18);
    expect(state.outcome).toBe("lost_turns");
  });
});

describe("action listing", () => {
  it("offers ride plus a step through the starting gate", () => {
    const actions = listActions(createInitialState());
    expect(actions.some((a) => a.kind === "ride")).toBe(true);
    expect(
      actions.some(
        (a) => a.kind === "step" && a.to.zone === 3 && a.to.sector === 0,
      ),
    ).toBe(true);
  });
});
