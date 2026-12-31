import * as THREE from 'three';
import { metal, pbr } from '../render/materials';
import type { Box, Vec2 } from '../player/movement';
import { disposeTree } from '../render/shapes';

/**
 * 모루(검 만드는 자리): 던전 출발 구역에 하나. 나무 토막 위에 검은 쇠 모루.
 * - 가까이 가면 Game 이 안내 문구를 띄우고 상호작용 키로 검을 만든다 (판단·보상은 Game, 여기는 외형·거리·충돌 상자만).
 */
export class Anvil {
  readonly root = new THREE.Group();
  readonly box: Box;
  private readonly spark: THREE.Mesh;
  private t = Math.random() * 10;

  constructor(scene: THREE.Scene, readonly pos: Vec2) {
    this.root.name = 'Anvil';
    this.root.position.set(pos.x, 0, pos.z);
    const wood = pbr({ color: 0x7a5230, roughness: 0.9 });
    const iron = metal(0x2a2e36, 0.4);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.5, 12), wood);
    base.position.y = 0.25;
    base.castShadow = base.receiveShadow = true;
    this.root.add(base);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.32, 0.42), iron);
    body.position.y = 0.66;
    body.castShadow = true;
    this.root.add(body);
    const waist = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.3), iron);
    waist.position.y = 0.5;
    this.root.add(waist);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 10), iron);
    horn.rotation.z = Math.PI / 2;
    horn.position.set(0.62, 0.7, 0);
    horn.castShadow = true;
    this.root.add(horn);
    // 망치 (장식)
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), wood);
    handle.rotation.z = 0.5;
    handle.position.set(-0.2, 0.95, 0.05);
    this.root.add(handle);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.12), iron);
    head.position.set(-0.32, 1.15, 0.05);
    this.root.add(head);
    // 은은한 불씨 빛 (가까이 가면 Game 이 밝힌다)
    this.spark = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.0 }));
    this.spark.position.set(0.1, 0.9, 0);
    this.root.add(this.spark);
    scene.add(this.root);
    this.box = { x: pos.x, z: pos.z, w: 1.0, d: 0.6, h: 0.9 };
  }

  /** 플레이어가 range 안에 있는지 */
  near(p: Vec2, range: number): boolean {
    return Math.hypot(p.x - this.pos.x, p.z - this.pos.z) <= range;
  }

  /** 가까우면 불씨가 깜빡인다 */
  update(dt: number, highlight: boolean): void {
    this.t += dt;
    const m = this.spark.material as THREE.MeshBasicMaterial;
    const target = highlight ? 0.6 + 0.3 * Math.sin(this.t * 6) : 0;
    m.opacity += (target - m.opacity) * Math.min(1, dt * 8);
  }

  dispose(): void {
    this.root.removeFromParent();
    disposeTree(this.root);
  }
}
