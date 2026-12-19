import type { CharacterId } from "../scene/ackManifest";

export type RingId = 1 | 2 | 3;
export type GamePhase = "enter" | "sanctum" | "escape";
export type Outcome = "playing" | "won" | "lost";

export type EnemyKind =
  | "spearman"
  | "archer"
  | "shieldbearer"
  | "karna"
  | "drona"
  | "jayadratha";

export interface Vec2 {
  x: number;
  z: number;
}

export interface PlayerState {
  pos: Vec2;
  hp: number;
  drawing: boolean;
  drawTime: number;
  aim: Vec2;
  dodgeTime: number;
  dodgeCooldown: number;
  dodgeDir: Vec2;
  hitIFrames: number;
  invuln: boolean;
}

export interface EnemyState {
  id: number;
  kind: EnemyKind;
  characterId: CharacterId;
  pos: Vec2;
  hp: number;
  maxHp: number;
  alive: boolean;
  facing: Vec2;
  telegraph: number;
  telegraphKind: "none" | "lunge" | "aim" | "fan" | "lotus" | "shockwave";
  attackCooldown: number;
  shieldUp: boolean;
  shieldBroken: boolean;
  boss: boolean;
}

export type ArrowKind = "quick" | "astra" | "enemy";

export interface ArrowState {
  id: number;
  kind: ArrowKind;
  pos: Vec2;
  vel: Vec2;
  damage: number;
  pierceLeft: number;
  owner: "player" | number;
  alive: boolean;
}

export interface RingState {
  angleRad: number;
  dir: 1 | -1;
  speedMult: number;
  crackedDestroyed: boolean;
}

export interface CombatState {
  time: number;
  phase: GamePhase;
  outcome: Outcome;
  player: PlayerState;
  enemies: EnemyState[];
  arrows: ArrowState[];
  rings: Record<RingId, RingState>;
  sanctumClaimed: boolean;
  exitBeacon: boolean;
  nextEnemyId: number;
  nextArrowId: number;
  hitstop: number;
  stats: {
    shots: number;
    hits: number;
    astraKills: number;
  };
  flags: {
    karnaSpawned: boolean;
    dronaSpawned: boolean;
    jayadrathaSpawned: boolean;
    ring2Entered: boolean;
    ring1Entered: boolean;
  };
}

export interface FrameInput {
  move: Vec2;
  aimScreen: Vec2;
  aimWorld: Vec2;
  fireHeld: boolean;
  fireReleased: boolean;
  dodgePressed: boolean;
}

export type CombatEvent =
  | { kind: "player_shot"; arrowKind: ArrowKind }
  | { kind: "hit_enemy"; enemyId: number; damage: number; killed: boolean; piercing: boolean }
  | { kind: "shield_deflect" }
  | { kind: "shield_break"; enemyId: number }
  | { kind: "gate_shatter"; ring: RingId }
  | { kind: "player_hit"; damage: number }
  | { kind: "near_miss" }
  | { kind: "enemy_telegraph"; enemyId: number }
  | { kind: "sanctum_claim" }
  | { kind: "boss_spawn"; boss: EnemyKind }
  | { kind: "win" }
  | { kind: "loss" };