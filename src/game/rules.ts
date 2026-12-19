/**
 * Pure Chakravyuha rules for the Phase 1 gray-box.
 *
 * Underspecified GDD points locked here without adding extra systems:
 * - Outer Rim uses the same 8 radial sectors so the start facing is unambiguous.
 * - Step on the rim may move 1 sector CW/CCW, matching other ring movement.
 * - From the Sanctum, the open exit is Ring 1's current inner-gate sector.
 * - Adjacent for Breach vs a Guard: same-ring neighbors, or the aligned radial neighbor.
 * - A radial Breach into a Guard's sector spends 1 charge, smashes, and eliminates.
 * - Guard contact after the spin: standing in a Guard's sector or its +1 threat
 *   deals 1 damage and pushes 1 sector opposite that ring's spin.
 * - Stepping into a Guard without Breach is illegal; Breach is the legal entry.
 * - Claiming the Sanctum immediately starts Escape, seals the lowest-index open
 *   Ring 3 gate, and recharges +1 Breach (max 2). Beat 2 then uses reversed spins.
 * - v0.2: start with 1 Breach. After a Breach, the next turn cannot Breach;
 *   Step or Ride clears the cooldown.
 * - Turn limit: 18 completed turns. If the 18th turn ends without a win, loss.
 */
import {
  adjacentPositions,
  cloneState,
  guardAt,
  innerGateWorldSector,
  isRadialGateOpen,
  isRing,
  isThreatened,
  livingGuards,
  mod8,
  outwardZone,
  positionsEqual,
  radialDestination,
  ridePreviewPosition,
  ringSpin,
  spinDelta,
  tangentialNeighbors,
  threatSectors,
} from "./board";
import {
  MAX_BREACHES,
  MAX_TURNS,
  type Action,
  type ContactEvent,
  type GameState,
  type Position,
  type RingId,
  type TurnResolution,
} from "./types";

export function isPlaying(state: GameState): boolean {
  return state.outcome === "playing";
}

function canOccupy(state: GameState, to: Position): boolean {
  return guardAt(state, to.zone, to.sector) === undefined;
}

function uniquePositions(positions: Position[]): Position[] {
  const seen = new Set<string>();
  const out: Position[] = [];
  for (const p of positions) {
    const key = p.zone === "sanctum" ? "sanctum" : `${p.zone}:${p.sector}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p);
  }
  return out;
}

export function listStepDestinations(state: GameState): Position[] {
  if (!isPlaying(state)) return [];
  const dests: Position[] = [];
  for (const n of tangentialNeighbors(state.player)) {
    if (canOccupy(state, n)) dests.push(n);
  }
  for (const dir of ["in", "out"] as const) {
    if (!isRadialGateOpen(state, state.player, dir)) continue;
    const to = radialDestination(state, state.player, dir);
    if (to && canOccupy(state, to)) dests.push(to);
  }
  return uniquePositions(dests);
}

export function canBreach(state: GameState): boolean {
  return isPlaying(state) && state.breaches > 0 && !state.breachCooldown;
}

export function listBreachTargets(state: GameState): Position[] {
  if (!isPlaying(state)) return [];
  const dests: Position[] = [];

  for (const dir of ["in", "out"] as const) {
    const to = radialDestination(state, state.player, dir);
    if (!to) continue;
    const gateOpen = isRadialGateOpen(state, state.player, dir);
    const occupied = !canOccupy(state, to);
    if (!gateOpen || occupied) dests.push(to);
  }

  for (const n of tangentialNeighbors(state.player)) {
    if (!canOccupy(state, n)) dests.push(n);
  }

  if (state.player.zone === "sanctum") {
    for (let s = 0; s < 8; s++) {
      const to: Position = { zone: 1, sector: s };
      if (s !== innerGateWorldSector(state) || !canOccupy(state, to)) {
        dests.push(to);
      }
    }
  }

  return uniquePositions(dests).filter(
    (to) => !positionsEqual(to, state.player),
  );
}

export function listBreachDestinations(state: GameState): Position[] {
  if (!canBreach(state)) return [];
  return listBreachTargets(state);
}

export function isBreachTarget(state: GameState, to: Position): boolean {
  return listBreachTargets(state).some((p) => positionsEqual(p, to));
}

export function listActions(state: GameState): Action[] {
  if (!isPlaying(state)) return [];
  const actions: Action[] = [{ kind: "ride", to: { ...state.player } }];
  for (const to of listStepDestinations(state)) {
    actions.push({ kind: "step", to });
  }
  for (const to of listBreachDestinations(state)) {
    actions.push({ kind: "breach", to });
  }
  return actions;
}

export function findAction(
  state: GameState,
  kind: Action["kind"],
  to: Position,
): Action | undefined {
  return listActions(state).find(
    (a) => a.kind === kind && positionsEqual(a.to, to),
  );
}

export function actionForDestination(
  state: GameState,
  to: Position,
): Action | undefined {
  if (positionsEqual(to, state.player) || (to.zone === "sanctum" && state.player.zone === "sanctum")) {
    return { kind: "ride", to: { ...state.player } };
  }
  const step = findAction(state, "step", to);
  if (step) return step;
  return findAction(state, "breach", to);
}

function applyClaimIfNeeded(state: GameState): {
  claimed: boolean;
  sealedGate: number | null;
} {
  if (state.player.zone !== "sanctum" || state.sanctumClaimed) {
    return { claimed: false, sealedGate: null };
  }
  state.sanctumClaimed = true;
  state.phase = "escape";
  state.breaches = Math.min(MAX_BREACHES, state.breaches + 1);
  const open = [...state.rings[3].outerGates].sort((a, b) => a - b);
  const sealed = open[0] ?? null;
  if (sealed !== null) {
    state.rings[3].outerGates = state.rings[3].outerGates.filter((g) => g !== sealed);
  }
  state.lastEvent =
    "Center Sanctum claimed. Rings reverse, one Ring 3 gate seals, Breach +1.";
  return { claimed: true, sealedGate: sealed };
}

function applyPlayerAction(state: GameState, action: Action): GameState {
  const next = cloneState(state);
  if (action.kind === "ride") {
    next.breachCooldown = false;
    next.lastEvent = "Ride: holding this sector for the formation shift.";
    return next;
  }

  if (action.kind === "breach") {
    next.breaches -= 1;
    next.breachCooldown = true;
    const victim = guardAt(next, action.to.zone, action.to.sector);
    if (victim) {
      victim.alive = false;
      next.lastEvent = "Breach: Guard eliminated.";
    } else {
      next.lastEvent = "Breach: smashed a temporary gap through the wall.";
    }
  } else {
    next.breachCooldown = false;
    next.lastEvent = "Step.";
  }

  next.player = { ...action.to };
  return next;
}

function rotateRings(state: GameState): Record<RingId, "CW" | "CCW"> {
  const spun: Record<RingId, "CW" | "CCW"> = {
    1: ringSpin(state, 1),
    2: ringSpin(state, 2),
    3: ringSpin(state, 3),
  };
  ( [1, 2, 3] as RingId[] ).forEach((id) => {
    state.rings[id].rotation = mod8(
      state.rings[id].rotation + spinDelta(spun[id]),
    );
  });
  if (isRing(state.player.zone)) {
    state.player.sector = mod8(
      state.player.sector + spinDelta(spun[state.player.zone]),
    );
  }
  return spun;
}

function resolveContact(state: GameState): ContactEvent | null {
  if (!isRing(state.player.zone)) return null;
  const zone = state.player.zone;
  const sector = state.player.sector;
  const threat = livingGuards(state).find((g) => {
    if (g.ring !== zone) return false;
    const t = threatSectors(state, g);
    return t.own === sector || t.ahead === sector;
  });
  if (!threat && !isThreatened(state, zone, sector)) return null;
  const guard = threat ?? livingGuards(state).find((g) => g.ring === zone);
  if (!guard) return null;

  const from = { ...state.player };
  const push = mod8(sector - spinDelta(ringSpin(state, zone)));
  state.hp -= 1;
  state.player = { zone, sector: push };
  if (state.hp <= 0) {
    state.hp = 0;
    state.outcome = "lost_hp";
    state.lastEvent = "Caught in a Guard threat. HP 0 — trapped.";
  } else {
    state.lastEvent = "Caught in a Guard threat: 1 damage, pushed back 1 sector.";
  }
  return {
    guardId: guard.id,
    damage: 1,
    from,
    to: { ...state.player },
  };
}

function applyTerminalChecks(state: GameState): void {
  if (state.outcome !== "playing") return;
  if (state.sanctumClaimed && state.player.zone === "rim") {
    state.outcome = "won";
    state.lastEvent = "Escaped past Ring 3 to the Outer Rim. Chakravyuha broken.";
    return;
  }
  if (state.turn >= MAX_TURNS) {
    state.outcome = "lost_turns";
    state.lastEvent = "Turn counter exceeded 18. The formation holds.";
  }
}

export function resolveTurn(state: GameState, action: Action): TurnResolution {
  const legal = listActions(state).some(
    (a) => a.kind === action.kind && positionsEqual(a.to, action.to),
  );
  if (!legal) {
    throw new Error(`Illegal action: ${action.kind} -> ${action.to.zone}:${action.to.sector}`);
  }

  const afterAction = applyPlayerAction(state, action);
  const claim = applyClaimIfNeeded(afterAction);

  const afterShift = cloneState(afterAction);
  const spun = rotateRings(afterShift);
  const contact = resolveContact(afterShift);
  afterShift.turn += 1;
  applyTerminalChecks(afterShift);
  if (afterShift.outcome === "playing" && !contact && !claim.claimed) {
    afterShift.lastEvent = `${afterAction.lastEvent} Formation shifted.`;
  } else if (afterShift.outcome === "playing" && claim.claimed && !contact) {
    afterShift.lastEvent = afterAction.lastEvent;
  }

  return {
    afterAction,
    afterShift,
    action,
    claimedSanctum: claim.claimed,
    sealedGate: claim.sealedGate,
    contact,
    spun,
  };
}

export function previewLanding(state: GameState, action: Action): Position {
  const resolved = resolveTurn(state, action);
  return { ...resolved.afterShift.player };
}

export function previewRideLanding(state: GameState): Position {
  return ridePreviewPosition(
    resolveTurn(state, { kind: "ride", to: { ...state.player } }).afterAction,
    state.player,
  );
}

export function serializeState(state: GameState): Record<string, unknown> {
  return {
    turn: state.turn,
    phase: state.phase,
    hp: state.hp,
    breaches: state.breaches,
    breachCooldown: state.breachCooldown,
    sanctumClaimed: state.sanctumClaimed,
    outcome: state.outcome,
    player: { ...state.player },
    ringAnglesDeg: {
      1: state.rings[1].rotation * 45,
      2: state.rings[2].rotation * 45,
      3: state.rings[3].rotation * 45,
    },
    ringRotations: {
      1: state.rings[1].rotation,
      2: state.rings[2].rotation,
      3: state.rings[3].rotation,
    },
    gates: {
      ring3: [...state.rings[3].outerGates],
      ring2: [...state.rings[2].outerGates],
      ring1: [...state.rings[1].outerGates],
      sanctum: state.rings[1].innerGate,
    },
    guards: state.guards.map((g) => ({ ...g })),
    lastEvent: state.lastEvent,
    spins: {
      1: ringSpin(state, 1),
      2: ringSpin(state, 2),
      3: ringSpin(state, 3),
    },
  };
}

export function outwardFrom(zone: Position["zone"]): Position["zone"] | null {
  return outwardZone(zone);
}

export { adjacentPositions };
