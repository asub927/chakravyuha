import * as THREE from "three";
import { PBR_WALL_UV_SCALE } from "../render/pbrUv";

export function sectorCenterAngle(sector: number): number {
  return sector * (Math.PI / 4);
}

export function polarToWorld(
  radius: number,
  sector: number,
  y = 0,
): THREE.Vector3 {
  const a = sectorCenterAngle(sector);
  return new THREE.Vector3(Math.cos(a) * radius, y, -Math.sin(a) * radius);
}

export function annularSectorGeometry(
  inner: number,
  outer: number,
  theta0: number,
  theta1: number,
  height: number,
  segments = 7,
  uvScale = PBR_WALL_UV_SCALE,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pushVertex = (
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    u: number,
    v: number,
  ): number => {
    const i = positions.length / 3;
    positions.push(x, y, z);
    normals.push(nx, ny, nz);
    uvs.push(u * uvScale, v * uvScale);
    return i;
  };

  const y0 = 0;
  const y1 = height;

  const top: number[] = [];
  const bot: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = theta0 + ((theta1 - theta0) * i) / segments;
    const c = Math.cos(t);
    const s = -Math.sin(t);
    top.push(pushVertex(outer * c, y1, outer * s, 0, 1, 0, outer * c, outer * s));
    top.push(pushVertex(inner * c, y1, inner * s, 0, 1, 0, inner * c, inner * s));
    bot.push(pushVertex(outer * c, y0, outer * s, 0, -1, 0, outer * c, outer * s));
    bot.push(pushVertex(inner * c, y0, inner * s, 0, -1, 0, inner * c, inner * s));
  }
  for (let i = 0; i < segments; i++) {
    const a = top[i * 2]!;
    const b = top[i * 2 + 1]!;
    const c = top[i * 2 + 2]!;
    const d = top[i * 2 + 3]!;
    indices.push(a, b, c, b, d, c);
    const e = bot[i * 2]!;
    const f = bot[i * 2 + 1]!;
    const g = bot[i * 2 + 2]!;
    const h = bot[i * 2 + 3]!;
    indices.push(e, g, f, f, g, h);
  }

  const addWall = (
    radius: number,
    outward: boolean,
  ): void => {
    const start = positions.length / 3;
    for (let i = 0; i <= segments; i++) {
      const t = theta0 + ((theta1 - theta0) * i) / segments;
      const c = Math.cos(t);
      const s = -Math.sin(t);
      const nx = (outward ? 1 : -1) * c;
      const nz = (outward ? 1 : -1) * s;
      const arcU = t * radius;
      pushVertex(radius * c, y1, radius * s, nx, 0, nz, arcU, y1);
      pushVertex(radius * c, y0, radius * s, nx, 0, nz, arcU, y0);
    }
    for (let i = 0; i < segments; i++) {
      const a = start + i * 2;
      const b = start + i * 2 + 1;
      const c = start + i * 2 + 2;
      const d = start + i * 2 + 3;
      if (outward) indices.push(a, c, b, b, c, d);
      else indices.push(a, b, c, b, d, c);
    }
  };
  addWall(outer, true);
  addWall(inner, false);

  const addCap = (theta: number, flip: boolean): void => {
    const c = Math.cos(theta);
    const s = -Math.sin(theta);
    const tx = -Math.sin(theta);
    const tz = -Math.cos(theta);
    const nx = flip ? -tx : tx;
    const nz = flip ? -tz : tz;
    const i0 = pushVertex(outer * c, y1, outer * s, nx, 0, nz, outer * c, outer * s);
    const i1 = pushVertex(inner * c, y1, inner * s, nx, 0, nz, inner * c, inner * s);
    const i2 = pushVertex(outer * c, y0, outer * s, nx, 0, nz, outer * c, outer * s);
    const i3 = pushVertex(inner * c, y0, inner * s, nx, 0, nz, inner * c, inner * s);
    if (flip) indices.push(i0, i2, i1, i1, i2, i3);
    else indices.push(i0, i1, i2, i1, i3, i2);
  };
  addCap(theta0, true);
  addCap(theta1, false);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

export function makeTangentialArrow(
  radius: number,
  dir: "CW" | "CCW",
  color: number,
): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.28,
    roughness: 0.4,
    metalness: 0.2,
  });
  const sign = dir === "CCW" ? 1 : -1;
  const arc = Math.PI * 0.46;
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= 18; i++) {
    const a = -arc * 0.5 + sign * (arc * (i / 18));
    points.push(new THREE.Vector3(Math.cos(a) * radius, 0, -Math.sin(a) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.038, 7, false), mat);
  const end = points[points.length - 1]!;
  const prev = points[points.length - 2]!;
  const tangent = end.clone().sub(prev).normalize();
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 8), mat);
  head.position.copy(end);
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
  group.add(tube, head);
  group.position.y = 0.92;
  return group;
}

export function makeThreatChevron(
  radius: number,
  sector: number,
  dir: "CW" | "CCW",
): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: 0xff4a4a,
    transparent: true,
    opacity: 0.9,
  });
  const a = sectorCenterAngle(sector);
  const sign = dir === "CCW" ? 1 : -1;
  const tangent = new THREE.Vector3(
    sign * -Math.sin(a),
    0,
    sign * -Math.cos(a),
  ).normalize();
  const pos = polarToWorld(radius, sector, 0.28);
  for (let i = 0; i < 2; i++) {
    const chevron = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 3), mat);
    chevron.position.copy(pos).addScaledVector(tangent, i * 0.16 - 0.08);
    chevron.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
    group.add(chevron);
  }
  return group;
}

export function detentEase(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  if (t < 0.78) {
    const u = t / 0.78;
    const eased = 1 - (1 - u) * (1 - u);
    return eased * 1.08;
  }
  const u = (t - 0.78) / 0.22;
  return 1.08 - 0.08 * (u * u * (3 - 2 * u));
}

export function easeInOut(t: number): number {
  return t * t * (3 - 2 * t);
}
