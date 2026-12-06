import * as THREE from 'three';

/** Six pooled offerings share one draw call; their stems remain in the altar bowl for 45 seconds. */
export function incenseOfferings() {
  const geometry = new THREE.CylinderGeometry(0.013, 0.013, 0.72, 5);
  const material = new THREE.MeshStandardMaterial({ color: '#ad6245', roughness: 1 });
  const stems = new THREE.InstancedMesh(geometry, material, 6);
  stems.name = 'shared-incense-offerings';
  stems.frustumCulled = false;
  const scratch = new THREE.Object3D(),
    starts = new Float64Array(stems.count).fill(-Infinity);
  let index = 0,
    expires = -Infinity;
  const cloud = new THREE.BufferGeometry();
  const points = new Float32Array(6 * 12 * 3);
  cloud.setAttribute('position', new THREE.BufferAttribute(points, 3));
  const mist = new THREE.PointsMaterial({
    color: '#e2dfcc',
    size: 0.075,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  const smoke = new THREE.Points(cloud, mist);
  smoke.frustumCulled = false;
  const group = new THREE.Group();
  group.add(stems, smoke);
  function update(now: number) {
    if (now > expires) {
      group.visible = false;
      return;
    }
    let visible = 0;
    starts.forEach((at, i) => {
      const age = (now - at) / 1000;
      const live = age >= 0 && age < 45;
      const angle = (i * Math.PI) / 3;
      scratch.position.set(0.13 * Math.sin(angle), 2.31, -8.6 + Math.cos(angle) * 0.1);
      scratch.rotation.z = Math.sin(angle) * 0.14;
      scratch.scale.setScalar(live ? 1 : 0);
      scratch.updateMatrix();
      stems.setMatrixAt(i, scratch.matrix);
      if (!live) return;
      for (let j = 0; j < 12; j++) {
        const p = (j / 12 + age * 0.24) % 1;
        points[visible * 3] = scratch.position.x + Math.sin(p * 6 + age * 0.4) * 0.18 * p;
        points[visible * 3 + 1] = 2.68 + p * 1.65;
        points[visible * 3 + 2] = scratch.position.z + Math.cos(p * 5 + age * 0.55) * 0.12 * p;
        visible++;
      }
    });
    cloud.setDrawRange(0, visible);
    cloud.attributes.position.needsUpdate = true;
    stems.instanceMatrix.needsUpdate = true;
    group.visible = visible > 0;
  }
  group.visible = false;
  return {
    group,
    update,
    offer(at: number) {
      starts[index++ % starts.length] = at;
      expires = at + 45000;
    },
    reset() {
      starts.fill(-Infinity);
      expires = -Infinity;
      group.visible = false;
    },
    dispose() {
      stems.dispose();
      geometry.dispose();
      material.dispose();
      mist.dispose();
      cloud.dispose();
      group.removeFromParent();
    },
  };
}
