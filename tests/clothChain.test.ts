import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { ClothChain } from "../src/game/characters/clothChain";

describe("ClothChain", () => {
  it("keeps segment lengths stable under gravity", () => {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff });
    const chain = new ClothChain(mat, 0.2, { segmentCount: 5, segmentLength: 0.12 });
    const anchor = new THREE.Vector3(0, 2, 0);
    const down = new THREE.Vector3(0, -1, 0);
    chain.resetFromAnchor(anchor, down);
    for (let i = 0; i < 120; i++) {
      chain.step(1 / 60, anchor);
    }
    let maxStretch = 0;
    for (let i = 1; i < chain.positions.length; i++) {
      const dist = chain.positions[i]!.distanceTo(chain.positions[i - 1]!);
      maxStretch = Math.max(maxStretch, Math.abs(dist - 0.12));
    }
    expect(maxStretch).toBeLessThan(0.08);
    expect(chain.positions[chain.positions.length - 1]!.y).toBeGreaterThanOrEqual(0.03);
  });

  it("responds to lift impulse", () => {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff });
    const chain = new ClothChain(mat);
    const anchor = new THREE.Vector3(0, 1.5, 0);
    chain.resetFromAnchor(anchor, new THREE.Vector3(0, -1, 0));
    for (let i = 0; i < 30; i++) chain.step(1 / 60, anchor);
    const tipBefore = chain.getTip().y;
    chain.applyLiftImpulse(6);
    for (let i = 0; i < 8; i++) chain.step(1 / 60, anchor);
    expect(chain.getTip().y).toBeGreaterThan(tipBefore + 0.02);
  });
});