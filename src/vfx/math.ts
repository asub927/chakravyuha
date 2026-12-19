/** Envelope helpers for VFX timing (unit-tested). */

export function easeOutPow(t: number, power: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 1 - (1 - x) ** power;
}

/** Shockwave decal radial falloff: k = 1 - (1 - t)^2.27 */
export function shockwaveRingK(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 1 - (1 - x) ** 2.27;
}

export function decayingSineShake(
  elapsedMs: number,
  durationMs: number,
  amplitude: number,
  frequencyHz = 42,
): number {
  if (elapsedMs <= 0 || elapsedMs >= durationMs) return 0;
  const t = elapsedMs / durationMs;
  const decay = 1 - t;
  return amplitude * decay * Math.sin((elapsedMs / 1000) * frequencyHz * Math.PI * 2);
}

export function pulseEnvelope(timeSec: number, freq = 4): number {
  return 0.5 + 0.5 * Math.sin(timeSec * freq * Math.PI * 2);
}

export function kickEnvelope(life: number, maxLife: number): number {
  const t = life / maxLife;
  if (t >= 1) return 0;
  return Math.exp(-t * 6) * (1 - t);
}

export function lerpRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  const u = Math.max(0, Math.min(1, t));
  return [
    a[0] + (b[0] - a[0]) * u,
    a[1] + (b[1] - a[1]) * u,
    a[2] + (b[2] - a[2]) * u,
  ];
}

export function hexToRgb01(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}