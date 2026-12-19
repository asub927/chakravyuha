import {
  AGNEYA_DAMAGE,
  AGNEYA_RADIUS,
  AIM_ASSIST_RAD,
  ASTRA_COST,
  DASH_DRAW_WINDOW,
  DEFLECT_DAMAGE,
  DEFLECT_SPEED_MULT,
  DODGE_BUFFER,
  DODGE_COOLDOWN,
  DODGE_DURATION,
  DODGE_SPEED,
  ENEMY_ARROW_SPEED,
  ENEMY_RADIUS,
  FIXED_DT,
  FLOW_DRAW_BONUS,
  FLOW_IDLE_SEC,
  FOCUS_MAX,
  MAX_SUBSTEPS,
  PARRY_ARC_RAD,
  PARRY_COOLDOWN,
  PARRY_DURATION,
  PARRY_MELEE_DAMAGE,
  PLAYER_DRAW_SPEED_MULT,
  PLAYER_HIT_IFRAMES,
  PLAYER_MAX_HP,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  RAUDRA_DAMAGE,
  REVERSAL_SPEED_MULT,
  RING_DIR,
  RING_RADIUS,
  RING_SPEED_DEG,
  TELEGRAPH,
  VAYU_ARROW_COUNT,
  VAYU_ARROW_DAMAGE,
  WALL_SLAM_BONUS,
  HITSTOP_CHARGED,
  HITSTOP_PERFECT,
  HITSTOP_QUICK,
  CRACKED_GATE_ANGLE,
} from "./constants";
import {
  drawTier,
  effectiveDrawTime,
  isPerfectWindow,
  tierDamage,
  tierPierce,
  tierSpeed,
} from "./draw";
import {
  add,
  dot,
  inSanctum,
  isInWallBand,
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
  spawnDronaReinforcements,
  spawnJayadratha,
  spawnJayadrathaReinforcements,
  spawnKarna,
} from "./spawn";
import type {
  ArrowKind,
  ArrowState,
  AstraId,
  CombatEvent,
  CombatState,
  DrawTier,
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

function flowDrawMult(state: CombatState): number {
  return state.player.flowCombo >= 3 ? 1 + FLOW_DRAW_BONUS : 1;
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

function gainFocus(state: CombatState, amount: number, events: CombatEvent[]): void {
  if (amount <= 0) return;
  const before = state.player.focus;
  state.player.focus = Math.min(FOCUS_MAX, state.player.focus + amount);
  if (state.player.focus > before) {
    events.push({ kind: "focus_gain", amount: state.player.focus - before });
  }
}

function registerFlowHit(state: CombatState, events: CombatEvent[]): void {
  const p = state.player;
  p.flowCombo += 1;
  p.flowIdle = 0;
  if (p.flowCombo >= 2) {
    events.push({ kind: "flow_combo", level: p.flowCombo });
  }
  if (p.flowCombo >= 3 && p.flowCombo % 3 === 0) {
    gainFocus(state, 1, events);
  }
}

function resetFlow(state: CombatState): void {
  state.player.flowCombo = 0;
  state.player.flowIdle = 0;
}

function hitstopForTier(tier: DrawTier): number {
  switch (tier) {
    case "quick":
      return HITSTOP_QUICK;
    case "charged":
      return HITSTOP_CHARGED;
    case "perfect":
      return HITSTOP_PERFECT;
    default: {
      const _never: never = tier;
      return _never;
    }
  }
}

function arrowKindForTier(tier: DrawTier): ArrowKind {
  if (tier === "perfect") return "perfect";
  if (tier === "charged") return "charged";
  return "quick";
}

function canShatterGate(kind: ArrowKind, tier?: DrawTier): boolean {
  if (kind === "raudra" || kind === "agneya" || kind === "perfect") return true;
  if (kind === "astra") return true;
  if (tier === "perfect") return true;
  return false;
}

function updatePlayer(state: CombatState, input: FrameInput, dt: number, events: CombatEvent[]): void {
  const p = state.player;
  if (p.dodgeCooldown > 0) p.dodgeCooldown -= dt;
  if (p.hitIFrames > 0) p.hitIFrames -= dt;
  if (p.parryCooldown > 0) p.parryCooldown -= dt;
  if (p.parryTime > 0) {
    p.parryTime -= dt;
    if (p.parryTime <= 0) p.parryCooldown = PARRY_COOLDOWN;
  }

  p.flowIdle += dt;
  if (p.flowIdle > FLOW_IDLE_SEC && p.flowCombo > 0) resetFlow(state);

  if (input.astraSelect) p.selectedAstra = input.astraSelect;
  if (input.astraPressed) castAstra(state, input, events);

  if (p.dodgeTime > 0) {
    p.dodgeTime -= dt;
    applyMove(state, p.dodgeDir, dt);
    if (p.dodgeTime <= 0) {
      p.invuln = false;
      p.lastDodgeEnd = state.time;
    }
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

  if (input.parryPressed && p.parryTime <= 0 && p.parryCooldown <= 0) {
    p.parryTime = PARRY_DURATION;
  }

  applyMove(state, input.move, dt);

  if (Math.hypot(input.aimWorld.x, input.aimWorld.z) > 0.05) {
    p.aim = normalize(input.aimWorld);
  }

  const dashDraw = state.time - p.lastDodgeEnd <= DASH_DRAW_WINDOW;
  const drawRate = dashDraw ? DASH_DRAW_WINDOW : 1;

  if (input.fireHeld) {
    p.drawing = true;
    const rate = flowDrawMult(state) * (dashDraw ? 1.25 : 1);
    p.drawTime += dt * rate;
  } else {
    if (p.drawing && input.fireReleased) {
      firePlayerArrow(state, events, dashDraw);
    }
    p.drawing = false;
    p.drawTime = 0;
  }
  void drawRate;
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

function firePlayerArrow(state: CombatState, events: CombatEvent[], dashDraw: boolean): void {
  const p = state.player;
  const effective = effectiveDrawTime(p.drawTime, state.time - p.lastDodgeEnd, dashDraw);
  const tier = drawTier(p.drawTime, effective);
  const aim = assistedAim(state, p.aim);
  const kind = arrowKindForTier(tier);
  state.arrows.push({
    id: state.nextArrowId++,
    kind,
    pos: { ...p.pos },
    vel: scale(aim, tierSpeed(tier)),
    damage: tierDamage(tier),
    pierceLeft: tierPierce(tier),
    owner: "player",
    alive: true,
  });
  state.stats.shots += 1;
  const focusGain = tier === "perfect" ? 2 : 1;
  gainFocus(state, focusGain, events);
  registerFlowHit(state, events);
  state.hitstop = hitstopForTier(tier);
  events.push({ kind: "player_shot", arrowKind: kind, tier });

  if (isPerfectWindow(effective)) {
    tryShatterNearbyCracked(state, events, true);
  }
}

function castAstra(state: CombatState, _input: FrameInput, events: CombatEvent[]): void {
  const p = state.player;
  if (p.drawing) return;
  const id = p.selectedAstra;
  const cost = astraCost(id);
  if (p.focus < cost) return;
  p.focus -= cost;
  const aim = assistedAim(state, p.aim);
  switch (id) {
    case 1:
      state.arrows.push({
        id: state.nextArrowId++,
        kind: "raudra",
        pos: { ...p.pos },
        vel: scale(aim, 32),
        damage: RAUDRA_DAMAGE,
        pierceLeft: 12,
        owner: "player",
        alive: true,
      });
      break;
    case 2: {
      const center = add(p.pos, scale(aim, 3));
      for (const e of state.enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.pos.x - center.x, e.pos.z - center.z);
        if (d <= AGNEYA_RADIUS) {
          damageEnemy(state, e, AGNEYA_DAMAGE, events, true, "agneya");
        }
      }
      tryShatterNearbyCracked(state, events, true);
      break;
    }
    case 3: {
      const base = Math.atan2(aim.z, aim.x);
      const spread = 0.35;
      for (let i = 0; i < VAYU_ARROW_COUNT; i++) {
        const off = (i - (VAYU_ARROW_COUNT - 1) / 2) * spread;
        const dir = { x: Math.cos(base + off), z: Math.sin(base + off) };
        state.arrows.push({
          id: state.nextArrowId++,
          kind: "vayu",
          pos: { ...p.pos },
          vel: scale(dir, 24),
          damage: VAYU_ARROW_DAMAGE,
          pierceLeft: 1,
          owner: "player",
          alive: true,
        });
      }
      for (const arrow of state.arrows) {
        if (arrow.kind === "enemy" && arrow.alive) {
          const d = Math.hypot(arrow.pos.x - p.pos.x, arrow.pos.z - p.pos.z);
          if (d < 6) arrow.alive = false;
        }
      }
      break;
    }
    default: {
      const _never: never = id;
      void _never;
    }
  }
  state.stats.shots += 1;
  events.push({ kind: "astra_cast", astra: id });
  registerFlowHit(state, events);
  state.hitstop = HITSTOP_CHARGED;
}

function astraCost(id: AstraId): number {
  switch (id) {
    case 1:
      return ASTRA_COST.raudra;
    case 2:
      return ASTRA_COST.agneya;
    case 3:
      return ASTRA_COST.vayu;
    default: {
      const _never: never = id;
      return _never;
    }
  }
}

function tryShatterNearbyCracked(state: CombatState, events: CombatEvent[], force: boolean): void {
  const zone = ringAtPosition(state.player.pos);
  if (zone === "sanctum" || zone === "rim") return;
  const ring = typeof zone === "number" ? zone : 3;
  if (state.rings[ring].crackedDestroyed) return;
  const playerAng = polarAngle(state.player.pos);
  const gateWorld = state.rings[ring].angleRad + CRACKED_GATE_ANGLE;
  let diff = playerAng - gateWorld;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const r = polarRadius(state.player.pos);
  if (force || (Math.abs(r - RING_RADIUS[ring]) < 2.5 && Math.abs(diff) < 0.5)) {
    state.rings[ring].crackedDestroyed = true;
    events.push({ kind: "gate_shatter", ring });
    state.hitstop = HITSTOP_CHARGED;
  }
}

function enemyFacingTo(playerPos: Vec2, enemy: EnemyState): void {
  enemy.facing = normalize(sub(playerPos, enemy.pos));
}

function maybeBossPhaseShift(state: CombatState, e: EnemyState, events: CombatEvent[]): void {
  if (!e.boss || e.bossPhase === 2) return;
  if (e.hp <= e.maxHp * 0.5) {
    e.bossPhase = 2;
    e.telegraph = 0.6;
    e.telegraphKind = "shockwave";
    events.push({ kind: "boss_phase", enemyId: e.id, phase: 2 });
    if (e.kind === "drona") spawnDronaReinforcements(state);
    if (e.kind === "jayadratha") spawnJayadrathaReinforcements(state);
  }
}

function updateEnemies(state: CombatState, dt: number, events: CombatEvent[]): void {
  const playerPos = state.player.pos;
  for (const e of state.enemies) {
    if (!e.alive) continue;
    enemyFacingTo(playerPos, e);
    if (e.attackCooldown > 0) e.attackCooldown -= dt;

    e.knockVel = scale(e.knockVel, Math.max(0, 1 - dt * 4));
    if (Math.hypot(e.knockVel.x, e.knockVel.z) > 0.1) {
      const next = add(e.pos, scale(e.knockVel, dt));
      e.pos = next;
      checkWallSlam(state, e, events);
    }

    if (e.telegraph > 0) {
      e.telegraph -= dt;
      if (e.telegraph <= 0) {
        if (e.telegraphKind === "shockwave" && (e.kind === "jayadratha" || e.bossPhase === 2)) {
          enemyAttack(state, e, events);
        } else if (e.telegraphKind !== "shockwave") {
          enemyAttack(state, e, events);
        } else if (e.boss && e.telegraphKind === "shockwave") {
          enemyAttack(state, e, events);
        }
      }
      continue;
    }

    const dist = Math.hypot(playerPos.x - e.pos.x, playerPos.z - e.pos.z);

    switch (e.kind) {
      case "spearman":
        if (dist > 7) e.pos = add(e.pos, scale(e.facing, 3.2 * dt));
        else if (dist < 4.5 && e.attackCooldown <= 0) {
          e.telegraph = TELEGRAPH.spearman;
          e.telegraphKind = "lunge";
          events.push({ kind: "enemy_telegraph", enemyId: e.id });
        }
        break;
      case "archer": {
        if (dist < 4) {
          const away = normalize(sub(e.pos, playerPos));
          e.pos = add(e.pos, scale(away, 3.5 * dt));
        } else if (dist < 14 && e.attackCooldown <= 0) {
          e.telegraph = TELEGRAPH.archer;
          e.telegraphKind = "aim";
          events.push({ kind: "enemy_telegraph", enemyId: e.id });
        }
        break;
      }
      case "shieldbearer":
        e.shieldUp = true;
        if (dist > 5) e.pos = add(e.pos, scale(e.facing, 2.4 * dt));
        break;
      case "karna":
        if (dist > 9) e.pos = add(e.pos, scale({ x: e.facing.z, z: -e.facing.x }, 4 * dt));
        else if (e.attackCooldown <= 0) {
          e.telegraph = TELEGRAPH.karna;
          e.telegraphKind = e.bossPhase === 2 ? "sunlance" : "fan";
          events.push({ kind: "enemy_telegraph", enemyId: e.id });
        }
        break;
      case "drona":
        if (e.attackCooldown <= 0) {
          e.telegraph = TELEGRAPH.drona;
          e.telegraphKind = e.bossPhase === 2 ? "spiral" : "lotus";
          events.push({ kind: "enemy_telegraph", enemyId: e.id });
          if (e.bossPhase === 1) state.rings[1].speedMult = 2.2;
        } else if (state.rings[1].speedMult > REVERSAL_SPEED_MULT + 0.1 && e.telegraph <= 0) {
          state.rings[1].speedMult = state.sanctumClaimed ? REVERSAL_SPEED_MULT : 1;
        }
        break;
      case "jayadratha":
        if (dist > 6) e.pos = add(e.pos, scale(e.facing, 5 * dt));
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

  updateParry(state, dt, events);
}

function updateParry(state: CombatState, _dt: number, events: CombatEvent[]): void {
  const p = state.player;
  if (p.parryTime <= 0) return;
  for (const e of state.enemies) {
    if (!e.alive) continue;
    const to = sub(e.pos, p.pos);
    const dist = Math.hypot(to.x, to.z);
    if (dist > 2.8) continue;
    const ang = Math.atan2(to.z, to.x);
    const face = Math.atan2(p.aim.z, p.aim.x);
    let d = ang - face;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    if (Math.abs(d) > PARRY_ARC_RAD * 0.5) continue;
    if (e.kind === "spearman" && e.telegraph > 0) {
      e.telegraph = 0;
      damageEnemy(state, e, PARRY_MELEE_DAMAGE, events, false, "quick");
      e.knockVel = scale(p.aim, 8);
      events.push({ kind: "parry_melee", enemyId: e.id });
      registerFlowHit(state, events);
    }
  }
  for (const arrow of state.arrows) {
    if (!arrow.alive || arrow.kind !== "enemy") continue;
    const to = sub(arrow.pos, p.pos);
    const dist = Math.hypot(to.x, to.z);
    if (dist > 3.5) continue;
    const towardPlayer = sub(p.pos, arrow.pos);
    const incoming = dot(arrow.vel, towardPlayer) > 0.01;
    if (!incoming) continue;
    const aimAng = Math.atan2(p.aim.z, p.aim.x);
    const arrowAng = Math.atan2(to.z, to.x);
    let d = arrowAng - aimAng;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
  if (Math.abs(d) > PARRY_ARC_RAD * 0.5) continue;
    arrow.kind = "reflected";
    arrow.owner = "player";
    arrow.damage = DEFLECT_DAMAGE;
    arrow.vel = scale(p.aim, ENEMY_ARROW_SPEED * DEFLECT_SPEED_MULT);
    arrow.pierceLeft = 1;
    gainFocus(state, 2, events);
    registerFlowHit(state, events);
    state.stats.deflects += 1;
    state.hitstop = HITSTOP_PERFECT;
    events.push({ kind: "arrow_deflect", arrowId: arrow.id });
  }
}

function spawnEnemyArrow(
  state: CombatState,
  from: Vec2,
  dir: Vec2,
  speed = ENEMY_ARROW_SPEED,
  ownerId = -1,
): void {
  state.arrows.push({
    id: state.nextArrowId++,
    kind: "enemy",
    pos: { ...from },
    vel: scale(normalize(dir), speed),
    damage: 1,
    pierceLeft: 0,
    owner: ownerId,
    alive: true,
  });
}

function enemyAttack(state: CombatState, e: EnemyState, events: CombatEvent[]): void {
  const toPlayer = sub(state.player.pos, e.pos);
  const dist = Math.hypot(toPlayer.x, toPlayer.z);
  e.attackCooldown = 1.2 + Math.random() * 0.5;
  e.telegraphKind = "none";
  switch (e.kind) {
    case "spearman":
      if (dist < 3.2) damagePlayer(state, 1, events);
      break;
    case "archer":
      spawnEnemyArrow(state, e.pos, toPlayer, ENEMY_ARROW_SPEED, e.id);
      break;
    case "karna": {
      const base = Math.atan2(toPlayer.z, toPlayer.x);
      const count = e.bossPhase === 2 ? 5 : 3;
      const spread = e.bossPhase === 2 ? 0.2 : 0.28;
      for (let i = 0; i < count; i++) {
        const off = (i - (count - 1) / 2) * spread;
        spawnEnemyArrow(state, e.pos, { x: Math.cos(base + off), z: Math.sin(base + off) }, 15, e.id);
      }
      if (e.bossPhase === 2 && Math.random() > 0.4) {
        spawnEnemyArrow(state, e.pos, toPlayer, 22, e.id);
      }
      break;
    }
    case "drona": {
      const base = Math.atan2(toPlayer.z, toPlayer.x);
      if (e.bossPhase === 2) {
        for (let i = 0; i < 8; i++) {
          if (i % 2 === 0) continue;
          const off = (i - 4) * 0.18;
          spawnEnemyArrow(state, e.pos, { x: Math.cos(base + off), z: Math.sin(base + off) }, 14, e.id);
        }
      } else {
        for (let i = 0; i < 5; i++) {
          const off = (i - 2) * 0.22;
          spawnEnemyArrow(state, e.pos, { x: Math.cos(base + off), z: Math.sin(base + off) }, 14, e.id);
        }
      }
      break;
    }
    case "jayadratha":
      if (dist < 9) damagePlayer(state, e.bossPhase === 2 ? 2 : 2, events);
      if (e.bossPhase === 2 && dist < 9) damagePlayer(state, 1, events);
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
  resetFlow(state);
  events.push({ kind: "player_hit", damage: amount });
  if (p.hp <= 0) {
    state.outcome = "lost";
    events.push({ kind: "loss" });
  }
}

function applyKnockback(enemy: EnemyState, dir: Vec2, power: number): void {
  enemy.knockVel = add(enemy.knockVel, scale(normalize(dir), power));
}

function checkWallSlam(state: CombatState, e: EnemyState, events: CombatEvent[]): void {
  const r = polarRadius(e.pos);
  for (const ring of [3, 2, 1] as RingId[]) {
    if (!isInWallBand(r, ring)) continue;
    const a = polarAngle(e.pos);
    if (!ringPassableAt(ring, a, state.rings[ring].angleRad, state.rings[ring].crackedDestroyed)) {
      damageEnemy(state, e, WALL_SLAM_BONUS, events, false, "charged");
      e.knockVel = { x: 0, z: 0 };
      state.stats.wallSlams += 1;
      events.push({ kind: "wall_slam", enemyId: e.id });
      registerFlowHit(state, events);
      break;
    }
  }
}

function piercingArrow(kind: ArrowKind): boolean {
  return (
    kind === "perfect" ||
    kind === "charged" ||
    kind === "astra" ||
    kind === "raudra" ||
    kind === "vayu" ||
    kind === "reflected"
  );
}

function damageEnemy(
  state: CombatState,
  enemy: EnemyState,
  amount: number,
  events: CombatEvent[],
  fromAstra: boolean,
  kind: ArrowKind,
): void {
  const arrow = { kind, damage: amount, pierceLeft: 0 } as ArrowState;
  hitEnemy(state, enemy, arrow, events, fromAstra);
}

function hitEnemy(
  state: CombatState,
  enemy: EnemyState,
  arrow: Pick<ArrowState, "kind" | "damage" | "pierceLeft">,
  events: CombatEvent[],
  fromAstra = false,
): boolean {
  if (enemy.kind === "shieldbearer" && enemy.shieldUp && !enemy.shieldBroken) {
    const breakShield =
      arrow.kind === "raudra" || arrow.kind === "astra" || arrow.kind === "perfect" || arrow.kind === "charged";
    if (arrow.kind === "quick" && !fromAstra) {
      events.push({ kind: "shield_deflect" });
      return false;
    }
    if (breakShield) {
      enemy.shieldBroken = true;
      enemy.shieldUp = false;
      events.push({ kind: "shield_break", enemyId: enemy.id });
      state.hitstop = HITSTOP_CHARGED;
    }
  }
  enemy.hp -= arrow.damage;
  maybeBossPhaseShift(state, enemy, events);
  state.stats.hits += 1;
  gainFocus(state, 1, events);
  const killed = enemy.hp <= 0;
  if (killed) {
    enemy.alive = false;
    if (fromAstra || arrow.kind === "raudra" || arrow.kind === "agneya") state.stats.astraKills += 1;
    if (enemy.boss) {
      state.hitstop = HITSTOP_CHARGED;
      if (enemy.kind === "drona") {
        state.flags.dronaDefeated = true;
        state.player.sanctumAltarUnlocked = true;
        events.push({ kind: "sanctum_unlock" });
      }
    }
  } else {
    const kb = arrow.kind === "perfect" || arrow.kind === "vayu" ? 10 : arrow.kind === "charged" ? 7 : 4;
    applyKnockback(enemy, sub(enemy.pos, state.player.pos), kb);
  }
  events.push({
    kind: "hit_enemy",
    enemyId: enemy.id,
    damage: arrow.damage,
    killed,
    piercing: piercingArrow(arrow.kind),
  });
  registerFlowHit(state, events);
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
        if (canShatterGate(arrow.kind)) {
          const localCracked = state.rings[ring].angleRad + CRACKED_GATE_ANGLE;
          let diff = ang - localCracked;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (Math.abs(diff) < 0.4 && !state.rings[ring].crackedDestroyed) {
            state.rings[ring].crackedDestroyed = true;
            events.push({ kind: "gate_shatter", ring });
            state.hitstop = HITSTOP_CHARGED;
            continue;
          }
        }
        if (arrow.kind !== "raudra" && arrow.kind !== "vayu") {
          arrow.alive = false;
          break;
        }
      }
    }
    if (!arrow.alive) continue;

    if (arrow.owner === "player" || arrow.kind === "reflected") {
      for (const e of state.enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.pos.x - arrow.pos.x, e.pos.z - arrow.pos.z);
        if (d > ENEMY_RADIUS + 0.35) continue;
        const hit = hitEnemy(state, e, arrow, events, arrow.kind === "raudra" || arrow.kind === "agneya");
        if (hit && arrow.pierceLeft <= 0) {
          arrow.alive = false;
          if (piercingArrow(arrow.kind)) state.hitstop = HITSTOP_CHARGED;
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

  if (
    !state.sanctumClaimed &&
    state.flags.dronaDefeated &&
    inSanctum(state.player.pos)
  ) {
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
  state.player.focus = Math.min(FOCUS_MAX, state.player.focus + 3);
  for (const id of [3, 2, 1] as RingId[]) {
    state.rings[id].dir = (-RING_DIR[id]) as 1 | -1;
    state.rings[id].speedMult = REVERSAL_SPEED_MULT;
  }
  spawnJayadratha(state);
  events.push({ kind: "sanctum_claim" });
  events.push({ kind: "boss_spawn", boss: "jayadratha" });
}

const showcaseIdle: FrameInput = {
  move: { x: 0, z: 0 },
  aimScreen: { x: 0, z: 0 },
  aimWorld: { x: 1, z: 0 },
  fireHeld: false,
  fireReleased: false,
  dodgePressed: false,
  parryPressed: false,
  astraPressed: false,
  astraSelect: null,
};

/** R6 screenshot: Ring 3 perfect-draw ribbons + visible open-gate chevrons. */
export function showcaseR6Ring3Draw(state: CombatState): void {
  state.player.pos = { x: 0.5, z: 18.2 };
  state.player.aim = { x: 0.35, z: -1 };
  state.player.drawing = true;
  state.player.drawTime = 0.61;
  state.rings[3].angleRad = 0.65;
}

/** R6 screenshot: Karna duel + Raudra-Bana ribbon beam mid-burst. */
export function showcaseR6KarnaAstra(state: CombatState): CombatEvent[] {
  if (!state.flags.karnaSpawned) spawnKarna(state);
  state.flags.ring2Entered = true;
  state.player.pos = { x: -7, z: 6.2 };
  state.player.aim = { x: 0.92, z: -0.38 };
  state.player.focus = FOCUS_MAX;
  state.player.selectedAstra = 1;
  state.player.drawing = false;
  const karna = state.enemies.find((e) => e.kind === "karna");
  if (karna) {
    karna.pos = { x: 3.5, z: 3.2 };
    karna.alive = true;
    karna.hp = karna.maxHp;
  }
  const events = stepSimulation(state, { ...showcaseIdle, astraPressed: true }, FIXED_DT);
  state.hitstop = 0;
  return events;
}

/** R6 screenshot: Escape sanctum beam + Jayadratha boss bar framing. */
export function showcaseR6EscapeFrame(state: CombatState): CombatEvent[] {
  const events = showcaseEscapePhase(state);
  state.player.pos = { x: 0, z: 10.8 };
  state.player.aim = { x: 0, z: -1 };
  state.player.sanctumAltarUnlocked = true;
  state.hitstop = 0;
  return events;
}

/** Dev / screenshot helper: enter Escape phase through real sanctum claim logic. */
export function showcaseEscapePhase(state: CombatState): CombatEvent[] {
  const events: CombatEvent[] = [];
  if (!state.flags.dronaSpawned) spawnDrona(state);
  const drona = state.enemies.find((e) => e.kind === "drona");
  if (drona) {
    drona.alive = false;
    drona.hp = 0;
  }
  state.flags.dronaDefeated = true;
  state.player.sanctumAltarUnlocked = true;
  state.player.pos = { x: 0, z: 2 };
  claimSanctum(state, events);
  return events;
}

/** @internal test hook */
export function runParryWindow(state: CombatState, events: CombatEvent[] = []): void {
  updateParry(state, 0, events);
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