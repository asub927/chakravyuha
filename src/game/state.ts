import { cloneState } from "./board";
import {
  MAX_HP,
  STARTING_BREACHES,
  type GameState,
} from "./types";

/**
 * Phase 1 starting layout. Gate spacing is asymmetric, as allowed by the GDD.
 * All rings start at rotation 0 so world sectors match local sectors.
 */
export function createInitialState(): GameState {
  return {
    turn: 0,
    phase: "entering",
    hp: MAX_HP,
    breaches: STARTING_BREACHES,
    breachCooldown: false,
    sanctumClaimed: false,
    player: { zone: "rim", sector: 0 },
    rings: {
      3: { id: 3, rotation: 0, outerGates: [0, 2, 5], innerGate: null },
      2: { id: 2, rotation: 0, outerGates: [1, 4], innerGate: null },
      1: { id: 1, rotation: 0, outerGates: [0, 3], innerGate: 6 },
    },
    guards: [
      {
        id: 1,
        ring: 3,
        localSector: 4,
        alive: true,
        characterId: "jayadratha",
        name: "Jayadratha",
      },
      {
        id: 2,
        ring: 2,
        localSector: 2,
        alive: true,
        characterId: "karna",
        name: "Karna",
      },
      {
        id: 3,
        ring: 2,
        localSector: 7,
        alive: true,
        characterId: "kaurava_soldier",
        name: "Kaurava Soldier",
      },
      {
        id: 4,
        ring: 1,
        localSector: 3,
        alive: true,
        characterId: "dronacharya",
        name: "Dronacharya",
      },
    ],
    outcome: "playing",
    lastEvent: "Abhimanyu waits on the Outer Entry Rim, facing an open Ring 3 gate.",
  };
}

export function snapshotState(state: GameState): GameState {
  return cloneState(state);
}
