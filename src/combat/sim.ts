import {
  AIM_ASSIST_RAD,
  DODGE_BUFFER,
  DODGE_COOLDOWN,
  DODGE_DURATION,
  DODGE_SPEED,
  ENEMY_ARROW_SPEED,
  ENEMY_RADIUS,
  FIXED_DT,
  HITSTOP_SEC,
  MAX_SUBSTEPS,
  PIERCING_ARROW_SPEED,
  PIERCING_DAMAGE,
  PIERCING_MIN,
  PLAYER_DRAW_SPEED_MULT,
  PLAYER_HIT_IFRAMES,
  PLAYER_MAX_HP,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  QUICK_ARROW_SPEED,
  QUICK_DAMAGE,
  QUICK_SHOT_MAX,
  RING_DIR,
  RING_RADIUS,
  RING_SPEED_DEG,
  REVERSAL_SPEED_MULT,
  TELEGRAPH,
} from "./constants";
import {
  add,
  dot,
  inSanctum,
  normalize,
  pastOuterExit,
  polarAngle,
  polarRadius,
  resolveMovement,
  ringAtPosition,
  ringPassableAt,
  scale,
  sub,
} from "./arena";
import {
  createInitialCombatState,
  spawnDrona,
  spawnJayadratha,
  spawnKarna,
} from "./spawn";
import type {
  ArrowKind,
  ArrowState,
  CombatEvent,
  CombatState,
  EnemyState,
  FrameInput,
  RingId,
  Vec2,
} from "./types";

export { createInitialCombatState };

export function serializeCombatState(state: CombatState): object {
  return JSON.parse(JSON.stringify(state)) as object;
}

let dodgeBuffer = 0;

export function resetInputBuffers(): void {
  dodgeBuffer = 0;
}

function updateRings(state: CombatState, dt: number): void {
  for (const id of [3, 2, 1] as RingId[]) {
    const ring = state.rings[id];
    const degPerSec = RING_SPEED_DEG[id] * ring.dir * ring.speedMult;
    ring.angleRad += ((degPerSec * Math.PI) / 180) * dt;
  }
}

function playerSpeed(state: CombatState): number {
  let speed = PLAYER_SPEED;
  if (state.player.drawing) speed *= PLAYER_DRAW_SPEED_MULT;
  if (state.player.dodgeTime > 0) speed = DODGE_SPEED;
  return speed;
}

function applyMove(state: CombatState, move: Vec2, dt: number): void {
  const len = Math.hypot(move.x, move.z);
  if (len < 0.01) return;
  const dir = { x: move.x / len, z: move.z / len };
  const speed = playerSpeed(state);
  const delta = scale(dir, speed * dt);
  const next = add(state.player.pos, delta);
  state.player.pos = resolveMovement(state.player.pos, next, state.rings);
}

function beginDodge(state: CombatState, move: Vec2): void {
  if (state.player.dodgeCooldown > 0 || state.player.dodgeTime > 0) return;
  state.player.dodgeTime = DODGE_DURATION;
  state.player.dodgeCooldown = DODGE_COOLDOWN;
  state.player.invuln = true;
  const dir = Math.hypot(move.x, move.z) > 0.1 ? normalize(move) : normalize(state.player.aim);
  state.player.dodgeDir = dir;
}

function updatePlayer(state: CombatState, input: FrameInput, dt: number, events: CombatEvent[]): void {
  const p = state.player;
  if (p.dodgeCooldown > 0) p.dodgeCooldown -= dt;
  if (p.hitIFrames > 0) p.hitIFrames -= dt;
  if (p.dodgeTime > 0) {
    p.dodgeTime -= dt;
    applyMove(state, p.dodgeDir, dt);
    if (p.dodgeTime <= 0) p.invuln = false;
    return;
  }

  if (input.dodgePressed) dodgeBuffer = DODGE_BUFFER;
  if (dodgeBuffer > 0) {
    dodgeBuffer -= dt;
    if (p.dodgeCooldown <= 0) {
      beginDodge(state, input.move);
      dodgeBuffer = 0;
      applyMove(state, p.dodgeDir, dt);
      return;
    }
  }

  applyMove(state, input.move, dt);

  if (Math.hypot(input.aimWorld.x, input.aimWorld.z) > 0.05) {
    p.aim = normalize(input.aimWorld);
  }

  if (input.fireHeld) {
    p.drawing = true;
    p.drawTime += dt;
  } else {
    if (p.drawing && input.fireReleased) firePlayerArrow(state, events);
    p.drawing = false;
    p.drawTime = 0;
  }
}

function assistedAim(state: CombatState, raw: Vec2): Vec2 {
  let best: EnemyState | null = null;
  let bestDiff = AIM_ASSIST_RAD;
  for (const e of state.enemies) {
    if (!e.alive) continue;
    const to = sub(e.pos, state.player.pos);
    const ang = Math.atan2(to.z, to.x);
    const aimAng = Math.atan2(raw.z, raw.x);
    let d = ang - aimAng;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    if (Math.abs(d) < bestDiff) {
      bestDiff = Math.abs(d);
      best = e;
    }
  }
  if (!best) return normalize(raw);
  return normalize(sub(best.pos, state.player.pos));
}

function firePlayerArrow(state: CombatState, events: CombatEvent[]): void {
  const p = state.player;
  const hold = p.drawTime;
  let kind: ArrowKind = hold >= PIERCING_MIN ? "astra" : "quick";
  if (hold > QUICK_SHOT_MAX && hold < PIERCING_MIN) kind = "quick";
  const aim = assistedAim(state, p.aim);
  const speed = kind === "astra" ? PIERCING_ARROW_SPEED : QUICK_ARROW_SPEED;
  const damage = kind === "astra" ? PIERCING_DAMAGE : QUICK_DAMAGE;
  state.arrows.push({
    id: state.nextArrowId++,
    kind,
    pos: { ...p.pos },
    vel: scale(aim, speed),
    damage,
    pierceLeft: kind === "astra" ? 6 : 0,
    owner: "player",
    alive: true,
  });
  state.stats.shots += 1;
  events.push({ kind: "player_shot", arrowKind: kind });
}

function enemyFacingTo(playerPos: Vec2, enemy: EnemyState): void {
  enemy.facing = normalize(sub(playerPos, enemy.pos));
}

function updateEnemies(state: CombatState, dt: number, events: CombatEvent[]): void {
  const playerPos = state.player.pos;
  for (const e of state.enemies) {
    if (!e.alive) continue;
    enemyFacingTo(playerPos, e);
    if (e.attackCooldown > 0) e.attackCooldown -= dt;

    if (e.telegraph > 0) {
      e.telegraph -= dt;
      if (e.telegraph <= 0) enemyAttack(state, e, events);
      continue;
    }

    const dist = Math.hypot(playerPos.x - e.pos.x, playerPos.z - e.pos.z);
    switch (e.kind) {
      case "spearman":
        if (dist > 7) e.pos = add(e.pos, scale(e.facing, 3.2 * dt));
        if (dist < 4.5 && e.attackCooldown <= 0) {
          e.telegraph = TELEGRAPH.spearman;
          e.telegraphKind = "lunge";
          events.push({ kind: "enemy_telegraph", enemyId: e.id });
        }
        break;
      case "archer":
        if (dist < 12 && e.attackCooldown <= 0) {
          e.telegraph = TELEGRAPH.archer;
          e.telegraphKind = "aim";
          events.push({ kind: "enemy_telegraph", enemyId: e.id });
        }
        break;
      case "shieldbearer":
        e.shieldUp = true;
        if (dist > 5) e.pos = add(e.pos, scale(e.facing, 2.4 * dt));
        break;
      case "karna":
        if (dist > 9) e.pos = add(e.pos, scale({ x: e.facing.z, z: -e.facing.x }, 4 * dt));
        else if (e.attackCooldown <= 0) {
          e.telegraph = TELEGRAPH.karna;
          e.telegraphKind = "fan";
          events.push({ kind: "enemy_telegraph", enemyId: e.id });
        }
        break;
      case "drona":
        if (e.attackCooldown <= 0) {
          e.telegraph = TELEGRAPH.drona;
          e.telegraphKind = "lotus";
          events.push({ kind: "enemy_telegraph", enemyId: e.id });
          state.rings[1].speedMult = 2.2;
        } else if (state.rings[1].speedMult > REVERSAL_SPEED_MULT + 0.1 && e.telegraph <= 0) {
          state.rings[1].speedMult = state.sanctumClaimed ? REVERSAL_SPEED_MULT : 1;
        }
        break;
      case "jayadratha":
        if (e.attackCooldown <= 0) {
          e.telegraph = TELEGRAPH.jayadratha;
          e.telegraphKind = "shockwave";
          events.push({ kind: "enemy_telegraph", enemyId: e.id });
        }
        break;
      default: {
        const _never: never = e.kind;
        void _never;
      }
    }
  }
}

function spawnEnemyArrow(state: CombatState, from: Vec2, dir: Vec2, speed = ENEMY_ARROW_SPEED): void {
  state.arrows.push({
    id: state.nextArrowId++,
    kind: "enemy",
    pos: { ...from },
    vel: scale(normalize(dir), speed),
    damage: 1,
    pierceLeft: 0,
    owner: -1,
    alive: true,
  });
}

function enemyAttack(state: CombatState, e: EnemyState, events: CombatEvent[]): void {
  const toPlayer = sub(state.player.pos, e.pos);
  const dist = Math.hypot(toPlayer.x, toPlayer.z);
  e.attackCooldown = 1.4 + Math.random() * 0.5;
  e.telegraphKind = "none";
  switch (e.kind) {
    case "spearman":
      if (dist < 3.2) damagePlayer(state, 1, events);
      break;
    case "archer":
      spawnEnemyArrow(state, e.pos, toPlayer);
      break;
    case "karna": {
      const base = Math.atan2(toPlayer.z, toPlayer.x);
      for (const off of [-0.28, 0, 0.28]) {
        spawnEnemyArrow(state, e.pos, { x: Math.cos(base + off), z: Math.sin(base + off) });
      }
      break;
    }
    case "drona": {
      const base = Math.atan2(toPlayer.z, toPlayer.x);
      for (let i = 0; i < 5; i++) {
        const off = (i - 2) * 0.22;
        spawnEnemyArrow(state, e.pos, { x: Math.cos(base + off), z: Math.sin(base + off) }, 14);
      }
      break;
    }
    case "jayadratha":
      if (dist < 8) damagePlayer(state, 2, events);
      break;
    default:
      break;
  }
}

function damagePlayer(state: CombatState, amount: number, events: CombatEvent[]): void {
  const p = state.player;
  if (p.invuln || p.hitIFrames > 0 || p.dodgeTime > 0) {
    events.push({ kind: "near_miss" });
    return;
  }
  p.hp = Math.max(0, p.hp - amount);
  p.hitIFrames = PLAYER_HIT_IFRAMES;
  events.push({ kind: "player_hit", damage: amount });
  if (p.hp <= 0) {
    state.outcome = "lost";
    events.push({ kind: "loss" });
  }
}

function hitEnemy(
  state: CombatState,
  enemy: EnemyState,
  arrow: ArrowState,
  events: CombatEvent[],
): boolean {
  if (enemy.kind === "shieldbearer" && enemy.shieldUp && !enemy.shieldBroken) {
    const toArrow = normalize(arrow.vel);
    if (dot(enemy.facing, toArrow) < -0.35) {
      if (arrow.kind === "astra") {
        enemy.shieldBroken = true;
        enemy.shieldUp = false;
        events.push({ kind: "shield_break", enemyId: enemy.id });
        state.hitstop = HITSTOP_SEC;
      } else {
        events.push({ kind: "shield_deflect" });
        return false;
      }
    }
  }
  enemy.hp -= arrow.damage;
  state.stats.hits += 1;
  const killed = enemy.hp <= 0;
  if (killed) {
    enemy.alive = false;
    if (arrow.kind === "astra") state.stats.astraKills += 1;
    if (enemy.boss) state.hitstop = HITSTOP_SEC;
  }
  events.push({
    kind: "hit_enemy",
    enemyId: enemy.id,
    damage: arrow.damage,
    killed,
    piercing: arrow.kind === "astra",
  });
  return true;
}

function updateArrows(state: CombatState, dt: number, events: CombatEvent[]): void {
  for (const arrow of state.arrows) {
    if (!arrow.alive) continue;
    arrow.pos = add(arrow.pos, scale(arrow.vel, dt));
    const r = polarRadius(arrow.pos);
    if (r > 32 || r < 1) {
      arrow.alive = false;
      continue;
    }
    const ang = polarAngle(arrow.pos);
    for (const ring of [3, 2, 1] as RingId[]) {
      const center = RING_RADIUS[ring];
      if (Math.abs(r - center) > 1.1) continue;
      const pass = ringPassableAt(
        ring,
        ang,
        state.rings[ring].angleRad,
        state.rings[ring].crackedDestroyed,
      );
      if (!pass) {
        if (arrow.kind === "astra" && !state.rings[ring].crackedDestroyed) {
          const localCracked = state.rings[ring].angleRad + (2 * Math.PI) / 3;
          let diff = ang - localCracked;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (Math.abs(diff) < 0.35) {
            state.rings[ring].crackedDestroyed = true;
            events.push({ kind: "gate_shatter", ring });
            state.hitstop = HITSTOP_SEC;
            continue;
          }
        }
        arrow.alive = false;
        break;
      }
    }
    if (!arrow.alive) continue;

    if (arrow.owner === "player") {
      for (const e of state.enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.pos.x - arrow.pos.x, e.pos.z - arrow.pos.z);
        if (d > ENEMY_RADIUS + 0.3) continue;
        const hit = hitEnemy(state, e, arrow, events);
        if (hit && arrow.pierceLeft <= 0) {
          arrow.alive = false;
          if (arrow.kind === "astra") state.hitstop = HITSTOP_SEC;
          break;
        }
        if (hit) arrow.pierceLeft -= 1;
      }
    } else if (arrow.kind === "enemy") {
      const d = Math.hypot(state.player.pos.x - arrow.pos.x, state.player.pos.z - arrow.pos.z);
      if (d < PLAYER_RADIUS + 0.25) {
        damagePlayer(state, arrow.damage, events);
        arrow.alive = false;
      }
    }
  }
  state.arrows = state.arrows.filter((a) => a.alive);
}

function checkPhase(state: CombatState, events: CombatEvent[]): void {
  const zone = ringAtPosition(state.player.pos);
  if (!state.flags.ring2Entered && (zone === 2 || zone === 1 || zone === "sanctum")) {
    state.flags.ring2Entered = true;
    spawnKarna(state);
    events.push({ kind: "boss_spawn", boss: "karna" });
  }
  if (!state.flags.ring1Entered && (zone === 1 || zone === "sanctum")) {
    state.flags.ring1Entered = true;
    spawnDrona(state);
    events.push({ kind: "boss_spawn", boss: "drona" });
  }

  const drona = state.enemies.find((e) => e.kind === "drona");
  if (!state.sanctumClaimed && drona && !drona.alive && inSanctum(state.player.pos)) {
    claimSanctum(state, events);
  }

  if (state.phase === "escape") {
    const jaya = state.enemies.find((e) => e.kind === "jayadratha");
    if (jaya && !jaya.alive && pastOuterExit(state.player.pos)) {
      state.outcome = "won";
      events.push({ kind: "win" });
    }
  }
}

function claimSanctum(state: CombatState, events: CombatEvent[]): void {
  state.sanctumClaimed = true;
  state.phase = "escape";
  state.exitBeacon = true;
  state.player.hp = Math.min(PLAYER_MAX_HP, state.player.hp + 2);
  for (const id of [3, 2, 1] as RingId[]) {
    state.rings[id].dir = (-RING_DIR[id]) as 1 | -1;
    state.rings[id].speedMult = REVERSAL_SPEED_MULT;
  }
  spawnJayadratha(state);
  events.push({ kind: "sanctum_claim" });
  events.push({ kind: "boss_spawn", boss: "jayadratha" });
}

/** Dev / screenshot helper: enter Escape phase through real sanctum claim logic. */
export function showcaseEscapePhase(state: CombatState): CombatEvent[] {
  const events: CombatEvent[] = [];
  if (!state.flags.dronaSpawned) spawnDrona(state);
  const drona = state.enemies.find((e) => e.kind === "drona");
  if (drona) drona.alive = false;
  state.player.pos = { x: 0, z: 2 };
  claimSanctum(state, events);
  return events;
}

export function stepSimulation(
  state: CombatState,
  input: FrameInput,
  dt: number,
): CombatEvent[] {
  if (state.outcome !== "playing") return [];
  const events: CombatEvent[] = [];
  let remaining = dt;
  let steps = 0;
  while (remaining > 0 && steps < MAX_SUBSTEPS) {
    const step = Math.min(remaining, FIXED_DT);
    if (state.hitstop > 0) {
      state.hitstop -= step;
      remaining -= step;
      steps += 1;
      continue;
    }
    state.time += step;
    updateRings(state, step);
    updatePlayer(state, input, step, events);
    updateEnemies(state, step, events);
    updateArrows(state, step, events);
    checkPhase(state, events);
    remaining -= step;
    steps += 1;
  }
  return events;
}