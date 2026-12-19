import { describe, expect, it } from "vitest";
import {
  createInitialState,
  listActions,
  resolveTurn,
  type Action,
  type GameState,
} from "../src/game";

function key(state: GameState): string {
  const guards = state.guards
    .map((g) => `${g.id}:${g.alive ? 1 : 0}`)
    .join(",");
  return [
    state.player.zone,
    state.player.sector,
    state.rings[1].rotation,
    state.rings[2].rotation,
    state.rings[3].rotation,
    state.rings[3].outerGates.join(""),
    state.hp,
    state.breaches,
    state.breachCooldown ? 1 : 0,
    state.phase,
    state.sanctumClaimed ? 1 : 0,
    state.turn,
    guards,
  ].join("|");
}

function search(goal: (s: GameState) => boolean): Action[] | null {
  const start = createInitialState();
  const queue: { state: GameState; path: Action[] }[] = [
    { state: start, path: [] },
  ];
  const seen = new Set<string>([key(start)]);

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) break;
    if (goal(current.state)) return current.path;
    if (current.state.outcome !== "playing") continue;
    if (current.path.length >= 18) continue;

    for (const action of listActions(current.state)) {
      const next = resolveTurn(current.state, action).afterShift;
      const k = key(next);
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push({ state: next, path: [...current.path, action] });
    }
  }
  return null;
}

describe("winnability", () => {
  it("can reach the Center Sanctum within 18 turns", () => {
    const path = search((s) => s.sanctumClaimed);
    expect(path).not.toBeNull();
    expect((path ?? []).length).toBeGreaterThan(0);
    expect((path ?? []).length).toBeLessThanOrEqual(18);
  });

  it("can win by escaping to the rim within 18 turns", () => {
    const path = search((s) => s.outcome === "won");
    expect(path).not.toBeNull();
    expect((path ?? []).length).toBeLessThanOrEqual(18);
  });
});
