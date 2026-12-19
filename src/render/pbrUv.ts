import * as THREE from "three";

/** Wall / ring masonry: meters per texture tile. */
export const PBR_WALL_TILE_METERS = 2.6;

export const PBR_WALL_UV_SCALE = 1 / PBR_WALL_TILE_METERS;

/** Arena floor discs (CircleGeometry in XY, rotated to XZ): isotropic world tiling. */
export const PBR_FLOOR_TILE_METERS = 7;

export const PBR_FLOOR_UV_SCALE = 1 / PBR_FLOOR_TILE_METERS;

/** @deprecated use PBR_WALL_UV_SCALE or PBR_FLOOR_UV_SCALE */
export const PBR_TILE_METERS = PBR_WALL_TILE_METERS;

/** @deprecated use PBR_WALL_UV_SCALE or PBR_FLOOR_UV_SCALE */
export const PBR_UV_SCALE = PBR_WALL_UV_SCALE;

/**
 * Planar UVs for horizontal arena surfaces.
 * CircleGeometry lives in the XY plane before `rotation.x = -π/2`, so we map
 * `(x, y) → world (x, z)` rather than `(x, z)` (which is constant on a disc).
 */
export function applyWorldPlanarUvs(
  geometry: THREE.BufferGeometry,
  tileMeters = PBR_FLOOR_TILE_METERS,
  mode: "circleXY" | "worldXZ" = "circleXY",
): void {
  const scale = 1 / tileMeters;
  const pos = geometry.getAttribute("position");
  if (!pos) return;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (mode === "circleXY") {
      uv[i * 2] = x * scale;
      uv[i * 2 + 1] = y * scale;
    } else {
      uv[i * 2] = x * scale;
      uv[i * 2 + 1] = z * scale;
    }
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}