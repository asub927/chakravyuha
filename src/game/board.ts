import {
  SECTOR_COUNT,
  type GameState,
  type Guard,
  type Position,
  type RingId,
  type SpinDir,
  type Zone,
} from "./types";

export function mod8(n: number): number {
  return ((n % SECTOR_COUNT) + SECTOR_COUNT) % SECTOR_COUNT;
}

export function isRing(zone: Zone): zone is RingId {
  return zone === 1 || zone === 2 || zone === 3;
}

export function spinDelta(dir: SpinDir): number {
  return dir === "CCW" ? 1 : -1;
}

export function ringSpin(state: GameState, ring: RingId): SpinDir {
  const entering: Record<RingId, SpinDir> = { 3: "CW", 2: "CCW", 1: "CW" };
  const dir = entering[ring];
  if (state.phase === "entering") return dir;
  return dir === "CW" ? "CCW" : "CW";
}

export function localToWorld(local: number, rotation: number): number {
  return mod8(local + rotation);
}

export function worldToLocal(world: number, rotation: number): number {
  return mod8(world - rotation);
}

export function cloneState(state: GameState): GameState {
  return {
    ...state,
    player: { ...state.player },
    rings: {
      1: { ...state.rings[1], outerGates: [...state.rings[1].outerGates] },
      2: { ...state.rings[2], outerGates: [...state.rings[2].outerGates] },
      3: { ...state.rings[3], outerGates: [...state.rings[3].outerGates] },
    },
    guards: state.guards.map((g) => ({ ...g })),
  };
}

export function positionsEqual(a: Position, b: Position): boolean {
  if (a.zone !== b.zone) return false;
  if (a.zone === "sanctum") return true;
  return a.sector === b.sector;
}

export function inwardZone(zone: Zone): Zone | null {
  switch (zone) {
    case "rim":
      return 3;
    case 3:
      return 2;
    case 2:
      return 1;
    case 1:
      return "sanctum";
    case "sanctum":
      return null;
    default: {
      const _exhaustive: never = zone;
      return _exhaustive;
    }
  }
}

export function outwardZone(zone: Zone): Zone | null {
  switch (zone) {
    case "sanctum":
      return 1;
    case 1:
      return 2;
    case 2:
      return 3;
    case 3:
      return "rim";
    case "rim":
      return null;
    default: {
      const _exhaustive: never = zone;
      return _exhaustive;
    }
  }
}

export function outerGateWorldSectors(state: GameState, ring: RingId): number[] {
  const r = state.rings[ring];
  return r.outerGates.map((local) => localToWorld(local, r.rotation));
}

export function innerGateWorldSector(state: GameState): number {
  const ring = state.rings[1];
  if (ring.innerGate === null) {
    throw new Error("Ring 1 is missing its inner sanctum gate");
  }
  return localToWorld(ring.innerGate, ring.rotation);
}

export function isOuterGateAligned(
  state: GameState,
  ring: RingId,
  worldSector: number,
): boolean {
  return outerGateWorldSectors(state, ring).includes(mod8(worldSector));
}

export function isInnerGateAligned(state: GameState, worldSector: number): boolean {
  return innerGateWorldSector(state) === mod8(worldSector);
}

export function guardWorldSector(state: GameState, guard: Guard): number {
  return localToWorld(guard.localSector, state.rings[guard.ring].rotation);
}

export function livingGuards(state: GameState): Guard[] {
  return state.guards.filter((g) => g.alive);
}

export function guardAt(
  state: GameState,
  zone: Zone,
  sector: number,
): Guard | undefined {
  if (!isRing(zone)) return undefined;
  return livingGuards(state).find(
    (g) => g.ring === zone && guardWorldSector(state, g) === mod8(sector),
  );
}

export function threatSectors(
  state: GameState,
  guard: Guard,
): { own: number; ahead: number } {
  const own = guardWorldSector(state, guard);
  const ahead = mod8(own + spinDelta(ringSpin(state, guard.ring)));
  return { own, ahead };
}

export function isThreatened(
  state: GameState,
  zone: Zone,
  sector: number,
): boolean {
  if (!isRing(zone)) return false;
  return livingGuards(state).some((g) => {
    if (g.ring !== zone) return false;
    const t = threatSectors(state, g);
    return t.own === mod8(sector) || t.ahead === mod8(sector);
  });
}

export function radialDestination(
  state: GameState,
  from: Position,
  direction: "in" | "out",
): Position | null {
  const zone = direction === "in" ? inwardZone(from.zone) : outwardZone(from.zone);
  if (zone === null) return null;

  if (from.zone === "sanctum") {
    return { zone: 1, sector: innerGateWorldSector(state) };
  }
  if (zone === "sanctum") {
    return { zone: "sanctum", sector: 0 };
  }
  return { zone, sector: from.sector };
}

export function isRadialGateOpen(
  state: GameState,
  from: Position,
  direction: "in" | "out",
): boolean {
  if (direction === "in") {
    if (from.zone === "rim") return isOuterGateAligned(state, 3, from.sector);
    if (from.zone === 3) return isOuterGateAligned(state, 2, from.sector);
    if (from.zone === 2) return isOuterGateAligned(state, 1, from.sector);
    if (from.zone === 1) return isInnerGateAligned(state, from.sector);
    return false;
  }
  if (from.zone === 3) return isOuterGateAligned(state, 3, from.sector);
  if (from.zone === 2) return isOuterGateAligned(state, 2, from.sector);
  if (from.zone === 1) return isOuterGateAligned(state, 1, from.sector);
  if (from.zone === "sanctum") return true;
  return false;
}

export function tangentialNeighbors(pos: Position): Position[] {
  if (pos.zone === "sanctum") return [];
  return [
    { zone: pos.zone, sector: mod8(pos.sector + 1) },
    { zone: pos.zone, sector: mod8(pos.sector - 1) },
  ];
}

export function adjacentPositions(state: GameState, from: Position): Position[] {
  const out: Position[] = [...tangentialNeighbors(from)];
  const inward = radialDestination(state, from, "in");
  const outward = radialDestination(state, from, "out");
  if (inward) out.push(inward);
  if (outward) {
    if (from.zone === "sanctum") {
      for (let s = 0; s < SECTOR_COUNT; s++) {
        out.push({ zone: 1, sector: s });
      }
    } else {
      out.push(outward);
    }
  }
  return out;
}

export function ridePreviewPosition(state: GameState, pos: Position): Position {
  if (!isRing(pos.zone)) return { ...pos };
  const dir = ringSpin(state, pos.zone);
  return { zone: pos.zone, sector: mod8(pos.sector + spinDelta(dir)) };
}
