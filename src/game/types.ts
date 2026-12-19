export const SECTOR_COUNT = 8;
export const MAX_HP = 2;
export const STARTING_BREACHES = 1;
export const MAX_BREACHES = 2;
export const MAX_TURNS = 18;

export type RingId = 1 | 2 | 3;
export type Zone = "rim" | RingId | "sanctum";
export type SpinDir = "CW" | "CCW";
export type Phase = "entering" | "escape";
export type Outcome = "playing" | "won" | "lost_hp" | "lost_turns";
export type ActionKind = "step" | "ride" | "breach";

export interface Position {
  zone: Zone;
  sector: number;
}

export interface Guard {
  id: number;
  ring: RingId;
  localSector: number;
  alive: boolean;
  /** Cosmetic standee id. Rules ignore this field. */
  characterId: string;
  /** Cosmetic display name. Rules ignore this field. */
  name: string;
}

export interface RingState {
  id: RingId;
  /** Net CCW sector steps from the starting orientation. */
  rotation: number;
  /** Local sector indices of open outer-edge gates. */
  outerGates: number[];
  /** Local sector of the inner sanctum gate. Only Ring 1 uses this. */
  innerGate: number | null;
}

export interface GameState {
  turn: number;
  phase: Phase;
  hp: number;
  breaches: number;
  breachCooldown: boolean;
  sanctumClaimed: boolean;
  player: Position;
  rings: Record<RingId, RingState>;
  guards: Guard[];
  outcome: Outcome;
  lastEvent: string;
}

export interface Action {
  kind: ActionKind;
  to: Position;
}

export interface ContactEvent {
  guardId: number;
  damage: number;
  from: Position;
  to: Position;
}

export interface TurnResolution {
  afterAction: GameState;
  afterShift: GameState;
  action: Action;
  claimedSanctum: boolean;
  sealedGate: number | null;
  contact: ContactEvent | null;
  spun: Record<RingId, SpinDir>;
}
