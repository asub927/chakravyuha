import * as THREE from "three";

interface Puff {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  velocity: THREE.Vector3;
}

export class DustPuffs {
  readonly group = new THREE.Group();
  private readonly puffs: Puff[] = [];
  private readonly material = new THREE.MeshBasicMaterial({
    color: 0xb7aa96,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
  });

  shockwave(origin: THREE.Vector3): void {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.035, 8, 24),
      new THREE.MeshBasicMaterial({
        color: 0x7fe7ff,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.copy(origin);
    this.group.add(ring);
    this.puffs.push({
      mesh: ring,
      life: 0,
      maxLife: 0.42,
      velocity: new THREE.Vector3(0, 0.15, 0),
    });
  }

  burst(origin: THREE.Vector3, count = 10): void {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.07 + Math.random() * 0.05, 6, 6),
        this.material.clone(),
      );
      mesh.position.copy(origin);
      const velocity = new THREE.Vector3(
        (Math.random() - 0.5) * 1.6,
        0.6 + Math.random() * 1.1,
        (Math.random() - 0.5) * 1.6,
      );
      this.group.add(mesh);
      this.puffs.push({ mesh, life: 0, maxLife: 0.45 + Math.random() * 0.2, velocity });
    }
  }

  update(dt: number): void {
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const puff = this.puffs[i]!;
      puff.life += dt;
      puff.mesh.position.addScaledVector(puff.velocity, dt);
      puff.velocity.y -= 1.8 * dt;
      const fade = 1 - puff.life / puff.maxLife;
      const mat = puff.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, fade * 0.7);
      puff.mesh.scale.setScalar(1 + puff.life * 2.2);
      if (puff.life >= puff.maxLife) {
        this.group.remove(puff.mesh);
        puff.mesh.geometry.dispose();
        mat.dispose();
        this.puffs.splice(i, 1);
      }
    }
  }
}
