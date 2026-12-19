import {
  BOSS_HP,
  FOCUS_START,
  PLAYER_MAX_HP,
  RING_DIR,
  RING_RADIUS,
} from "./constants";
import type { CombatState, EnemyState, RingId, Vec2 } from "./types";

function ring(r: RingId) {
  return {
    angleRad: 0,
    dir: RING_DIR[r],
    speedMult: 1,
    crackedDestroyed: false,
  };
}

function enemy(
  id: number,
  kind: EnemyState["kind"],
  characterId: EnemyState["characterId"],
  pos: Vec2,
  hp: number,
  boss = false,
): EnemyState {
  return {
    id,
    kind,
    characterId,
    pos,
    hp,
    maxHp: hp,
    alive: true,
    facing: { x: 0, z: -1 },
    telegraph: 0,
    telegraphKind: "none",
    attackCooldown: 1.2,
    shieldUp: kind === "shieldbearer",
    shieldBroken: false,
    boss,
    bossPhase: 1,
    knockVel: { x: 0, z: 0 },
  };
}

/** South outer rim (+Z), facing inward toward sanctum (−Z). */
export function createInitialCombatState(): CombatState {
  const start: Vec2 = { x: 0, z: 27.6 };
  let nextId = 1;
  const enemies: EnemyState[] = [
    enemy(nextId++, "spearman", "kaurava_soldier", { x: -5, z: 22 }, 2),
    enemy(nextId++, "spearman", "kaurava_soldier", { x: 4, z: 21 }, 2),
    enemy(nextId++, "archer", "kaurava_soldier", { x: 7, z: 23 }, 2),
    enemy(nextId++, "shieldbearer", "kaurava_soldier", { x: -2, z: 20 }, 3),
  ];
  return {
    time: 0,
    phase: "enter",
    outcome: "playing",
    player: {
      pos: start,
      hp: PLAYER_MAX_HP,
      drawing: false,
      drawTime: 0,
      aim: { x: 0, z: -1 },
      dodgeTime: 0,
      dodgeCooldown: 0,
      dodgeDir: { x: 0, z: -1 },
      lastDodgeEnd: -99,
      hitIFrames: 0,
      invuln: false,
      focus: FOCUS_START,
      selectedAstra: 1,
      parryTime: 0,
      parryCooldown: 0,
      flowCombo: 0,
      flowIdle: 0,
      sanctumAltarUnlocked: false,
    },
    enemies,
    arrows: [],
    rings: { 3: ring(3), 2: ring(2), 1: ring(1) },
    sanctumClaimed: false,
    exitBeacon: false,
    nextEnemyId: nextId,
    nextArrowId: 1,
    hitstop: 0,
    stats: { shots: 0, hits: 0, astraKills: 0, deflects: 0, wallSlams: 0 },
    flags: {
      karnaSpawned: false,
      dronaSpawned: false,
      dronaDefeated: false,
      jayadrathaSpawned: false,
      ring2Entered: false,
      ring1Entered: false,
    },
  };
}

export function spawnKarna(state: CombatState): void {
  if (state.flags.karnaSpawned) return;
  state.flags.karnaSpawned = true;
  const id = state.nextEnemyId++;
  state.enemies.push(
    enemy(id, "karna", "karna", { x: -RING_RADIUS[2], z: 4 }, BOSS_HP.karna, true),
  );
  state.enemies.push(
    enemy(state.nextEnemyId++, "shieldbearer", "kaurava_soldier", { x: -RING_RADIUS[2] + 2, z: 6 }, 3),
    enemy(state.nextEnemyId++, "archer", "kaurava_soldier", { x: RING_RADIUS[2] - 1, z: 3 }, 2),
  );
}

export function spawnDrona(state: CombatState): void {
  if (state.flags.dronaSpawned) return;
  state.flags.dronaSpawned = true;
  const id = state.nextEnemyId++;
  state.enemies.push(
    enemy(id, "drona", "dronacharya", { x: 2, z: -3 }, BOSS_HP.drona, true),
  );
  state.enemies.push(
    enemy(state.nextEnemyId++, "shieldbearer", "kaurava_soldier", { x: -3, z: -2 }, 3),
    enemy(state.nextEnemyId++, "archer", "kaurava_soldier", { x: 4, z: -4 }, 2),
  );
}

export function spawnJayadratha(state: CombatState): void {
  if (state.flags.jayadrathaSpawned) return;
  state.flags.jayadrathaSpawned = true;
  const id = state.nextEnemyId++;
  state.enemies.push(
    enemy(id, "jayadratha", "jayadratha", { x: 2, z: 29.5 }, BOSS_HP.jayadratha, true),
  );
}

export function spawnJayadrathaReinforcements(state: CombatState): void {
  state.enemies.push(
    enemy(state.nextEnemyId++, "archer", "kaurava_soldier", { x: -6, z: 28.5 }, 2),
    enemy(state.nextEnemyId++, "archer", "kaurava_soldier", { x: 6, z: 28.5 }, 2),
  );
}

export function spawnDronaReinforcements(state: CombatState): void {
  state.enemies.push(
    enemy(state.nextEnemyId++, "shieldbearer", "kaurava_soldier", { x: -4, z: -1 }, 3),
    enemy(state.nextEnemyId++, "shieldbearer", "kaurava_soldier", { x: 5, z: -1 }, 3),
  );
}