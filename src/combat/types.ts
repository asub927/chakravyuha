import type { CharacterId } from "../scene/ackManifest";

export type RingId = 1 | 2 | 3;
export type GamePhase = "enter" | "sanctum" | "escape";
export type Outcome = "playing" | "won" | "lost";

export type AstraId = 1 | 2 | 3;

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

export type DrawTier = "quick" | "charged" | "perfect";

export interface PlayerState {
  pos: Vec2;
  hp: number;
  drawing: boolean;
  drawTime: number;
  aim: Vec2;
  dodgeTime: number;
  dodgeCooldown: number;
  dodgeDir: Vec2;
  lastDodgeEnd: number;
  hitIFrames: number;
  invuln: boolean;
  focus: number;
  selectedAstra: AstraId;
  parryTime: number;
  parryCooldown: number;
  flowCombo: number;
  flowIdle: number;
  sanctumAltarUnlocked: boolean;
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
  telegraphKind:
    | "none"
    | "lunge"
    | "aim"
    | "fan"
    | "lotus"
    | "shockwave"
    | "sunlance"
    | "spiral";
  attackCooldown: number;
  shieldUp: boolean;
  shieldBroken: boolean;
  boss: boolean;
  bossPhase: 1 | 2;
  knockVel: Vec2;
  flankOffset?: number;
  pairedWith?: number;
}

export type ArrowKind =
  | "quick"
  | "charged"
  | "perfect"
  | "astra"
  | "raudra"
  | "agneya"
  | "vayu"
  | "enemy"
  | "reflected";

export interface ArrowState {
  id: number;
  kind: ArrowKind;
  pos: Vec2;
  vel: Vec2;
  damage: number;
  pierceLeft: number;
  owner: "player" | number;
  alive: boolean;
  burnTimer?: number;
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
    deflects: number;
    wallSlams: number;
  };
  flags: {
    karnaSpawned: boolean;
    dronaSpawned: boolean;
    dronaDefeated: boolean;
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
  parryPressed: boolean;
  astraPressed: boolean;
  astraSelect: AstraId | null;
}

export type CombatEvent =
  | { kind: "player_shot"; arrowKind: ArrowKind; tier?: DrawTier }
  | { kind: "astra_cast"; astra: AstraId }
  | { kind: "hit_enemy"; enemyId: number; damage: number; killed: boolean; piercing: boolean }
  | { kind: "shield_deflect" }
  | { kind: "shield_break"; enemyId: number }
  | { kind: "gate_shatter"; ring: RingId }
  | { kind: "player_hit"; damage: number }
  | { kind: "near_miss" }
  | { kind: "enemy_telegraph"; enemyId: number }
  | { kind: "parry_melee"; enemyId: number }
  | { kind: "arrow_deflect"; arrowId: number }
  | { kind: "wall_slam"; enemyId: number }
  | { kind: "focus_gain"; amount: number }
  | { kind: "flow_combo"; level: number }
  | { kind: "boss_phase"; enemyId: number; phase: 2 }
  | { kind: "sanctum_unlock" }
  | { kind: "sanctum_claim" }
  | { kind: "boss_spawn"; boss: EnemyKind }
  | { kind: "win" }
  | { kind: "loss" };