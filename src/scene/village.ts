import * as THREE from 'three';
import { SLOT_COUNT, type SharedRecord, type RecordKind } from '../../shared/records';
import {
  BAMBOO_STEMS,
  BENCHES,
  CHERRIES,
  LOTUS_LAKE,
  PAGODA,
  PAVILIONS,
  ROCKS,
  VILLAGE_PATHS,
  bridgeHeight,
  recordSlot,
  terrainHeight,
} from '../../shared/village';

const slate = '#425953',
  copper = '#bfa16a',
  cedar = '#815441',
  dark = '#513f33',
  limestone = '#b7b9a3',
  moss = '#859576',
  rice = '#e6d9b5',
  red = '#a95846';
const cube = new THREE.BoxGeometry(1, 1, 1),
  post = new THREE.CylinderGeometry(1, 1, 1, 10),
  pebble = new THREE.IcosahedronGeometry(1, 0),
  globe = new THREE.SphereGeometry(1, 10, 6);
const point = new THREE.Vector3(),
  normal = new THREE.Vector3(),
  tint = new THREE.Color(),
  matrix = new THREE.Matrix4(),
  normals = new THREE.Matrix3(),
  pose = new THREE.Object3D();

// Bake opaque colour and a little contact shading into a single indexed mesh for each destination.
class Scenery {
  private positions: number[] = [];
  private colours: number[] = [];
  private normals: number[] = [];
  private indices: number[] = [];
  add(
    geo: THREE.BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    ry = 0,
    rx = 0,
    rz = 0,
  ) {
    pose.position.set(x, y, z);
    pose.rotation.set(rx, ry, rz);
    pose.scale.set(sx, sy, sz);
    pose.updateMatrix();
    matrix.copy(pose.matrix);
    normals.getNormalMatrix(matrix);
    tint.set(color);
    const start = this.positions.length / 3,
      vertex = geo.attributes.position,
      n = geo.attributes.normal;
    for (let i = 0; i < vertex.count; i++) {
      point.fromBufferAttribute(vertex, i).applyMatrix4(matrix);
      normal.fromBufferAttribute(n, i).applyNormalMatrix(normals);
      const shade = 0.89 + 0.11 * Math.max(-1, normal.y);
      this.positions.push(point.x, point.y, point.z);
      this.normals.push(normal.x, normal.y, normal.z);
      this.colours.push(tint.r * shade, tint.g * shade, tint.b * shade);
    }
    const count = geo.index?.count ?? vertex.count;
    for (let i = 0; i < count; i++) this.indices.push(start + (geo.index?.getX(i) ?? i));
  }
  box(c: string, x: number, y: number, z: number, w: number, h: number, d: number, a = 0) {
    this.add(cube, c, x, y, z, w, h, d, a);
  }
  post(c: string, x: number, y: number, z: number, r: number, h: number) {
    this.add(post, c, x, y, z, r, h, r);
  }
  beam(c: string, a: readonly number[], b: readonly number[], r: number) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2],
      len = Math.hypot(dx, dy, dz);
    // A local +y cylinder, tilted in its local yz plane and turned around world y.
    const ry = Math.atan2(dx, dz),
      rx = Math.atan2(Math.hypot(dx, dz), dy);
    pose.rotation.order = 'YXZ';
    this.add(post, c, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r, len, r, ry, rx);
    pose.rotation.order = 'XYZ';
  }
  finish(name: string, material: THREE.Material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 3));
    g.setIndex(this.indices);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    return mesh;
  }
}

/** Steep central hip flattens toward the eaves. Corner bells hang from the upswept tails. */
function eaves(b: Scenery, x: number, y: number, z: number, w: number, d: number, rise: number) {
  const at = (u: number, v: number): number[] => {
    const dist = Math.max(Math.abs(u), Math.abs(v)),
      corner = (Math.abs(u) * Math.abs(v)) ** 4;
    return [x + (u * w) / 2, y + rise * (1 - dist) ** 1.55 + 0.42 * corner, z + (v * d) / 2];
  };
  const geometry = new THREE.PlaneGeometry(2, 2, 8, 8),
    p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [px, py, pz] = at(p.getX(i), -p.getY(i));
    p.setXYZ(i, px, py, pz);
  }
  geometry.computeVertexNormals();
  b.add(geometry, slate, 0, 0, 0, 1, 1, 1);
  geometry.dispose();
  for (const side of [-1, 1])
    for (let i = 0; i < 8; i++) {
      const a = -1 + i / 4,
        c = a + 0.25;
      b.beam(dark, at(a, side), at(c, side), 0.1);
      b.beam(dark, at(side, a), at(side, c), 0.1);
      if (i % 2 === 0) {
        for (let j = 0; j < 4; j++) {
          const l = 0.2 + 0.2 * j,
            h = l + 0.2;
          b.beam('#668078', at(l * a, l * side), at(h * a, h * side), 0.032);
          b.beam('#668078', at(l * side, l * a), at(h * side, h * a), 0.032);
        }
      }
    }
  for (const u of [-1, 1])
    for (const v of [-1, 1]) {
      const [px, py, pz] = at(u, v);
      b.beam(copper, [px, py, pz], [px + u * 0.24, py + 0.26, pz + v * 0.24], 0.065);
      b.post(copper, px, py - 0.26, pz, 0.065, 0.23);
    }
}
function bench(b: Scenery, x: number, z: number) {
  const y = terrainHeight(x, z);
  for (const dx of [-0.92, 0.92]) b.box(dark, x + dx, y + 0.23, z, 0.23, 0.46, 0.55);
  for (const dz of [-0.19, 0, 0.19]) b.box(cedar, x, y + 0.49, z + dz, 2.8, 0.13, 0.17);
}
function lanternFrame(b: Scenery, x: number, z: number, y: number, r: number) {
  b.post(dark, x, y + 0.45 * r, z, 0.22 * r, 0.1 * r);
  b.post(copper, x, y - 0.45 * r, z, 0.22 * r, 0.09 * r);
  b.post(red, x, y - 0.63 * r, z, 0.035 * r, 0.29 * r);
}
function pavilion(b: Scenery, p: (typeof PAVILIONS)[number]) {
  const { x, z, w, d } = p,
    y = terrainHeight(x, z);
  for (let j = 0; j < 18; j++)
    b.box(j % 3 ? cedar : '#93684b', x - w / 2 + (w * (j + 0.5)) / 18, y + 0.027, z, w / 18 - 0.022, 0.06, d);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const px = x + sx * w * 0.4,
        pz = z + sz * d * 0.38;
      b.post(limestone, px, y + 0.13, pz, 0.28, 0.26);
      b.post(cedar, px, y + 1.7, pz, 0.19, 3.4);
      b.box(dark, px, y + 3.14, pz, 0.78, 0.22, 0.42);
      b.box(cedar, px, y + 3.34, pz, 0.52, 0.18, 0.83);
    }
  for (const side of [-1, 1]) {
    b.box(dark, x, y + 3.43, z + side * d * 0.38, w * 0.87, 0.24, 0.2);
    b.box(dark, x + side * w * 0.4, y + 3.44, z, 0.2, 0.24, d * 0.86);
  }
  eaves(b, x, y + 3.55, z, w + 1.3, d + 1.3, 1.9);
  b.post(copper, x, y + 5.65, z, 0.14, 0.47);
}
function pagoda(b: Scenery) {
  const { x, z } = PAGODA,
    y = terrainHeight(x, z);
  for (let i = 0; i < 4; i++)
    b.box(i % 2 ? limestone : '#9caa91', x, y + 0.12 + i * 0.22, z, 7.6 - i * 0.6, 0.24, 7.6 - i * 0.6);
  for (let tier = 0; tier < 4; tier++) {
    const w = 5.35 - tier * 0.88,
      base = y + 0.82 + tier * 2.13,
      d = w * 0.94;
    b.box(tier % 2 ? rice : '#d0bd95', x, base + 0.86, z, w * 0.74, 1.72, d * 0.74);
    for (const sign of [-1, 1]) {
      b.box(cedar, x, base + 0.14, z + sign * d * 0.38, w * 0.81, 0.22, 0.13);
      b.box(dark, x, base + 1.48, z + sign * d * 0.39, w * 0.85, 0.19, 0.16);
      for (const u of [-0.37, -0.13, 0.13, 0.37]) {
        b.box(red, x + w * u, base + 0.83, z + sign * d * 0.38, 0.14, 1.65, 0.18);
        b.box(red, x + sign * w * 0.38, base + 0.83, z + d * u, 0.18, 1.65, 0.14);
      }
      for (const bay of [-0.245, 0, 0.245]) {
        const px = x + w * bay,
          pz = z + sign * d * 0.385;
        b.box('#5c5546', px, base + 0.86, pz, w * 0.165, 0.87, 0.11);
        for (const u of [-0.28, 0, 0.28])
          b.box(copper, px + w * 0.15 * u, base + 0.86, pz + sign * 0.067, 0.034, 0.82, 0.033);
        for (const dy of [0.67, 1.06])
          b.box(cedar, px, base + dy, pz + sign * 0.071, w * 0.158, 0.052, 0.034);
      }
    }
    eaves(b, x, base + 1.65, z, w + 1.8, d + 1.8, 1.2);
  }
  b.post(dark, x, y + 10.8, z, 0.11, 2.8);
  for (let i = 0; i < 6; i++)
    b.add(globe, copper, x, y + 10.2 + i * 0.28, z, 0.42 - i * 0.045, 0.11, 0.42 - i * 0.045);
  for (let i = 0; i < 72; i++) {
    const a = (i * Math.PI) / 36,
      px = x + Math.sin(a) * 7,
      pz = z + Math.cos(a) * 7;
    b.box(i % 5 ? limestone : '#ced0ad', px, terrainHeight(px, pz) + 0.017, pz, 0.58, 0.065, 2.15, a);
  }
}
function gate(b: Scenery) {
  for (const x of [-6.8, -3.5, 3.5, 6.8]) {
    b.box(limestone, x, 0.19, 43.6, 0.76, 0.38, 0.76);
    b.post(red, x, 2.15, 43.6, 0.3, 4.05);
    b.box(cedar, x, 3.83, 43.6, 0.89, 0.28, 0.88);
  }
  for (const [x, w, y] of [
    [-5.15, 3.6, 3.05],
    [5.15, 3.6, 3.05],
    [0, 7.9, 4.13],
  ]) {
    b.box(dark, x, y, 43.6, w, 0.45, 0.6);
    eaves(b, x, y + 0.29, 43.6, w + 0.6, 3.15, 1.05);
  }
  for (const x of [-2.75, 2.75]) {
    b.post(dark, x, 3.47, 43.6, 0.035, 0.79);
    b.add(globe, red, x, 3.01, 43.6, 0.32, 0.38, 0.32);
    lanternFrame(b, x, 43.6, 3.01, 0.79);
  }
  // Opposing carved arrow boards stand to the side of the arrival path.
  b.post(cedar, 3.5, 1.09, 40.4, 0.12, 2.18);
  for (const [dy, s] of [
    [1.35, -1],
    [1.86, 1],
  ]) {
    b.box(dark, 3.5 + s * 0.52, dy, 40.4, 1.3, 0.28, 0.13);
    b.beam(copper, [3.5 + s * 0.75, dy, 40.48], [3.5 + s * 0.98, dy, 40.48], 0.026);
    for (const h of [-1, 1])
      b.beam(copper, [3.5 + s * 0.98, dy, 40.48], [3.5 + s * 0.86, dy + h * 0.07, 40.48], 0.023);
  }
}
function paths(b: Scenery) {
  for (const route of VILLAGE_PATHS)
    for (let i = 1; i < route.length; i++) {
      const [ax, az] = route[i - 1],
        [bx, bz] = route[i],
        dx = bx - ax,
        dz = bz - az,
        len = Math.hypot(dx, dz);
      const n = Math.ceil(len / 1.2),
        angle = Math.atan2(dx, dz);
      for (let j = 0; j < n; j++) {
        const t = (j + 0.5) / n,
          x = ax + dx * t,
          z = az + dz * t;
        if (Math.abs(x - 50) < 1.3 && Math.abs(z - 32) < 7) continue;
        const y = terrainHeight(x, z),
          slope = (terrainHeight(bx, bz) - terrainHeight(ax, az)) / len;
        b.add(
          cube,
          j % 5 ? '#c1bca1' : '#aeb198',
          x,
          y + 0.014,
          z,
          2.25,
          0.068,
          len / n - 0.055,
          angle,
          -Math.atan(slope),
        );
      }
    }
}
function rockGarden(b: Scenery) {
  b.box('#cfcab0', -16, terrainHeight(-16, -32) + 0.03, -32, 14, 0.08, 9);
  for (const rock of ROCKS.filter((r) => r.x < 0)) {
    const { x, z, size } = rock,
      y = terrainHeight(x, z);
    for (let i = 0; i < 4; i++) {
      const outer = size + 0.3 + i * 0.31;
      for (let j = 0; j < 32; j++) {
        const a = (j * Math.PI) / 16,
          px = x + Math.cos(a) * outer,
          pz = z + Math.sin(a) * outer * 0.79;
        b.box('#adae96', px, y + 0.08, pz, 0.037, 0.024, outer * 0.2, -a);
      }
    }
    b.add(pebble, '#777c6e', x, y + size * 0.54, z, size, size * 0.9, size * 0.75, size);
  }
}
function blossomGrove(b: Scenery) {
  CHERRIES.forEach(([x, z], index) => {
    b.beam(dark, [x, 0, z], [x + 0.3, 3.1, z], 0.34);
    for (let j = 0; j < 8; j++) {
      const a = j * 2.4 + index,
        px = x + Math.sin(a) * (1.2 + (j % 3) * 0.45),
        pz = z + Math.cos(a) * (1.3 + (j % 3) * 0.45),
        y = 3 + (j % 4) * 0.35;
      b.beam(cedar, [x + 0.3, 1.9, z], [px, y, pz], 0.12);
      b.add(pebble, j % 3 ? '#d8acac' : '#edd0bc', px, y + 0.45, pz, 1.65, 0.95, 1.45, a);
      b.add(pebble, '#e6c1ba', px + 0.52, y + 0.77, pz - 0.32, 1.15, 0.75, 0.98, a + 1.5);
    }
  });
}
function wishGarden(b: Scenery) {
  for (const x of [34.8, 41.2]) {
    for (const z of [12.1, 18, 23.7]) {
      b.post(limestone, x, 0.14, z, 0.28, 0.28);
      b.post(cedar, x, 1.77, z, 0.15, 3.48);
      b.box(dark, x, 3.26, z, 0.67, 0.15, 0.46);
    }
    b.box(dark, x, 3.45, 17.95, 0.18, 0.2, 12.35);
  }
  for (let i = 0; i < 24; i++) {
    const { x, y, z } = recordSlot('wish', i);
    b.post(copper, x, 3.12, z, 0.022, 0.5);
    b.add(globe, copper, x, y + 0.1, z, 0.07, 0.1, 0.07);
  }
}
function reflection(b: Scenery) {
  b.box('#abaf98', 47, 0.018, -7.8, 12, 0.05, 10);
  for (let i = 0; i < 24; i++) {
    const { x, z } = recordSlot('reflection', i);
    b.box(i % 3 ? '#c4c5aa' : '#d2cdb2', x, 0.084, z, 1.65, 0.085, 1.8);
    for (const side of [-1, 1]) b.box('#aca88e', x + side * 0.67, 0.129, z, 0.035, 0.008, 1.55);
  }
}
function stage(b: Scenery) {
  // A hammered brass moon hangs above the performance floor in a dark timber frame.
  b.beam(dark, [23.2, 3.69, 41.3], [25.8, 5.55, 41.3], 0.1);
  b.beam(dark, [34.8, 3.69, 41.3], [32.2, 5.55, 41.3], 0.1);
  b.box(cedar, 29, 5.59, 41.3, 6.7, 0.16, 0.17);
  b.add(globe, copper, 29, 4.58, 41.3, 1.09, 1.09, 0.13);
  for (let i = 0; i < 22; i++) b.box(i % 3 ? cedar : '#926e51', 24.4 + i * 0.44, 0.024, 45, 0.42, 0.055, 6.1);
  for (const x of [23.2, 34.8]) {
    b.post(cedar, x, 1.88, 41.3, 0.17, 3.76);
    b.post(copper, x, 3.8, 41.3, 0.25, 0.1);
  }
  const colors = ['#ddac68', '#ca8f83', '#98b39a'];
  for (let i = 0; i <= 10; i++) {
    const x = 23.2 + i * 1.16,
      y = 3.72 - Math.sin((i * Math.PI) / 10) * 0.65;
    if (i < 10)
      b.beam(dark, [x, y, 41.3], [x + 1.16, 3.72 - Math.sin(((i + 1) * Math.PI) / 10) * 0.65, 41.3], 0.034);
    b.add(globe, colors[i % 3], x, y - 0.36, 41.3, 0.21, 0.27, 0.21);
    lanternFrame(b, x, 41.3, y - 0.36, 0.58);
  }
}
function lake(b: Scenery) {
  const { x, z } = LOTUS_LAKE;
  for (let j = 0; j < 34; j++) {
    const pz = z - 6.8 + (j + 0.5) * 0.4;
    b.box(j % 3 ? cedar : '#967453', x, bridgeHeight(x, pz) - 0.044, pz, 2.45, 0.09, 0.385);
  }
  for (const s of [-1, 1])
    for (let j = 0; j <= 6; j++) {
      const px = x + s * 1.16,
        pz = z - 5.4 + j * 1.8,
        y = bridgeHeight(px, pz);
      b.post(dark, px, y + 0.55, pz, 0.075, 1.12);
      if (j < 6) b.beam(cedar, [px, y + 0.96, pz], [px, bridgeHeight(px, pz + 1.8) + 0.96, pz + 1.8], 0.07);
    }
  for (let j = 0; j < 80; j++) {
    const a = (j * Math.PI) / 40,
      px = x + Math.cos(a) * 9,
      pz = z + Math.sin(a) * 5;
    if (Math.abs(px - x) > 1.4) b.add(pebble, j % 3 ? moss : limestone, px, 0.04, pz, 0.58, 0.26, 0.42, a);
  }
  for (let j = 0; j < 45; j++) {
    const a = j * 2.4,
      r = 0.35 + (0.53 * (j % 7)) / 7,
      px = x + Math.cos(a) * 8.5 * r,
      pz = z + Math.sin(a) * 4.7 * r;
    if (Math.abs(px - x) < 1.6) continue;
    b.add(post, '#799b79', px, 0.124, pz, 0.37, 0.025, 0.32, a);
    if (j % 3 === 0)
      for (let k = 0; k < 8; k++) {
        const t = (k * Math.PI) / 4;
        b.add(
          globe,
          k % 2 ? '#ddb7a3' : '#f1dac4',
          px + Math.cos(t) * 0.12,
          0.21,
          pz + Math.sin(t) * 0.12,
          0.11,
          0.14,
          0.085,
          t,
        );
      }
  }
  for (const { x: rx, z: rz, size } of ROCKS.filter((r) => r.x > 0))
    b.add(pebble, '#838d79', rx, size * 0.54, rz, size, size * 0.9, size * 0.75);
}
function meadow(b: Scenery, x: number, z: number, spread: number, shade: string, seed: number) {
  for (let i = 0; i < 40; i++) {
    const a = seed + i * 2.399963,
      r = spread * Math.sqrt(i / 40),
      px = x + Math.cos(a) * r,
      pz = z + Math.sin(a) * r * 0.65;
    const y = terrainHeight(px, pz),
      h = 0.18 + 0.15 * Math.abs(Math.sin(i * 1.73 + seed));
    for (let j = 0; j < 5; j++) {
      const t = j * 1.25 + a;
      b.add(
        pebble,
        j % 3 ? '#709272' : '#8d9e73',
        px + 0.12 * Math.sin(t),
        y + 0.09,
        pz + 0.12 * Math.cos(t),
        0.07,
        h,
        0.12,
        t,
        0.55,
      );
    }
    if (i % 3 === 0) {
      b.post('#6a855b', px, y + h * 0.55, pz, 0.022, h);
      for (let j = 0; j < 4; j++) {
        const t = (j * Math.PI) / 2;
        b.add(
          pebble,
          shade,
          px + 0.061 * Math.sin(t),
          y + h,
          pz + 0.061 * Math.cos(t),
          0.083,
          0.055,
          0.073,
          t,
        );
      }
    }
  }
}

const colors = { amber: '#e7ac5d', rose: '#cf8d8b', jade: '#82b599', blue: '#86a9c3' };
export function getRecordHit(hit: THREE.Intersection): { kind: RecordKind; slot: number } | null {
  const kind = hit.object.userData.recordKind;
  return (kind === 'wish' || kind === 'reflection') && hit.instanceId !== undefined
    ? { kind, slot: hit.instanceId }
    : null;
}
function placements(group: THREE.Group, kind: RecordKind, glow: THREE.MeshStandardMaterial) {
  const invisible = new THREE.MeshBasicMaterial({ visible: false });
  const sockets = new THREE.InstancedMesh(cube, invisible, SLOT_COUNT);
  sockets.userData.recordKind = kind;
  sockets.name = kind + '-sockets';
  const body = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), glow, SLOT_COUNT);
  const tile = new THREE.InstancedMesh(
    cube,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 }),
    SLOT_COUNT,
  );
  body.userData.recordKind = tile.userData.recordKind = kind;
  body.name = kind + '-lanterns';
  tile.name = kind + '-plaques';
  group.add(sockets, body, tile);
  const object = new THREE.Object3D();
  for (let slot = 0; slot < SLOT_COUNT; slot++) {
    const p = recordSlot(kind, slot);
    object.position.set(p.x, p.y, p.z);
    if (kind === 'wish') object.scale.set(0.7, 1.04, 0.83);
    else object.scale.set(1.66, 0.14, 1.8);
    object.updateMatrix();
    sockets.setMatrixAt(slot, object.matrix);
  }
  sockets.computeBoundingSphere();
  return {
    pickables: [sockets, body, tile],
    setRecords(records: readonly SharedRecord[]) {
      const bySlot = new Map(
        records.filter((record) => record.kind === kind).map((record) => [record.slot, record]),
      );
      for (let slot = 0; slot < SLOT_COUNT; slot++) {
        const p = recordSlot(kind, slot),
          record = bySlot.get(slot);
        object.position.set(p.x, kind === 'wish' ? p.y : p.y + 0.26, p.z);
        object.scale.setScalar(0);
        if (record && (record.form === 'lantern' || kind === 'wish')) object.scale.set(0.32, 0.36, 0.32);
        object.updateMatrix();
        body.setMatrixAt(slot, object.matrix);
        object.position.y = kind === 'reflection' ? p.y + 0.032 : p.y;
        object.scale.setScalar(0);
        if (record?.form === 'tile' && kind === 'reflection') object.scale.set(1.26, 0.055, 1.22);
        object.updateMatrix();
        tile.setMatrixAt(slot, object.matrix);
        const color = tint.set(record ? colors[record.color] : 0xffffff);
        body.setColorAt(slot, color);
        tile.setColorAt(slot, color);
      }
      for (const mesh of [body, tile]) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.computeBoundingSphere();
      }
    },
  };
}
export function createVillage() {
  const group = new THREE.Group();
  group.name = 'mountain-village';
  const matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
  const details: { mesh: THREE.Mesh; x: number; z: number; radius: number }[] = [];
  function site(
    name: string,
    x: number,
    z: number,
    radius: number,
    build: (b: Scenery) => void,
    material: THREE.Material = matte,
  ) {
    const b = new Scenery();
    build(b);
    const mesh = b.finish(name, material);
    group.add(mesh);
    details.push({ mesh, x, z, radius });
    return mesh;
  }
  site('mountain-trail', 0, 0, 90, paths);
  site('southern-gate', 0, 43, 8, gate);
  site('lotus-pagoda', 45, -38, 10, pagoda);
  site('wish-garden', 38, 18, 8, wishGarden);
  site('reflection-courtyard', 47, -6, 8, reflection);
  site('moonlight-stage', 29, 45, 8, stage);
  site('raked-stone-garden', -16, -32, 9, rockGarden);
  site('cherry-orchard', -43, 36, 11, blossomGrove);
  site('lotus-bridge', 50, 32, 12, lake);
  site('valley-flowers', 40, 14, 47, (b) => {
    for (const [x, z, r, c] of [
      [32, 15, 2.2, '#c4a3a5'],
      [43.8, 16, 2.7, '#ceb29a'],
      [46.5, 24.6, 2.4, '#c3afc7'],
      [39.7, 31.5, 3.5, '#c1a7bc'],
      [56.2, 37, 2.6, '#dbc7a0'],
      [52, -15, 3.1, '#afafc4'],
      [39.3, -8, 2.25, '#c3b7c0'],
      [53, -31, 3.1, '#baaa98'],
      [37, -39, 2.2, '#d7c5a6'],
      [45, -48, 2.5, '#c7b69c'],
    ] as const)
      meadow(b, x, z, r, c, x + z);
  });
  site('western-meadow', -36, -4, 52, (b) => {
    for (const [x, z, r] of [
      [-54, 11, 2.6],
      [-40, 33, 2.1],
      [-47, 39, 2.8],
      [-35, -37, 2.5],
      [-6, -48, 2.3],
      [-17, -37, 2],
    ])
      meadow(b, x, z, r, '#d8b9ae', x + z);
  });
  PAVILIONS.forEach((p, i) =>
    site(['mountain-lookout', 'tea-pavilion', 'pond-pavilion'][i], p.x, p.z, 7, (b) => {
      pavilion(b, p);
      if (i === 1) {
        b.box(dark, -54.3, 0.25, 4.0, 2.2, 0.5, 0.92);
        b.add(globe, '#818e76', -54.3, 0.72, 4.0, 0.23, 0.16, 0.2);
        b.beam('#818e76', [-54.1, 0.73, 4], [-53.96, 0.82, 4], 0.07);
        for (const dx of [-0.57, 0.57]) b.post(rice, -54.3 + dx, 0.59, 4.0, 0.13, 0.14);
      }
    }),
  );
  site('resting-benches', 0, 0, 85, (b) => BENCHES.forEach(([x, z]) => bench(b, x, z)));
  const wind = { value: 0 };
  const bambooMat = matte.clone();
  bambooMat.onBeforeCompile = (shader) => {
    shader.uniforms.uVillageWind = wind;
    shader.vertexShader = 'uniform float uVillageWind;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\ntransformed.x += .025 * pow(max(0.,position.y-2.),1.5) * sin(uVillageWind*.7+position.z*.6+position.x*.3);',
    );
  };
  site(
    'bamboo-retreat',
    -46,
    -34,
    16,
    (b) => {
      for (const { x, z, h } of BAMBOO_STEMS) {
        const y = terrainHeight(x, z);
        b.post('#758962', x, y + h / 2, z, 0.073, h);
        for (let j = 0.75; j < h; j += 0.85) {
          b.post('#a0a773', x, y + j, z, 0.086, 0.045);
          if (j < h * 0.5) continue;
          const a = x + j * 1.7;
          for (let k = 0; k < 3; k++) {
            const dx = Math.cos(a + k) * 0.52,
              dz = Math.sin(a + k) * 0.52;
            b.beam('#768858', [x, y + j, z], [x + dx, y + j + 0.32, z + dz], 0.026);
            b.add(
              pebble,
              k % 2 ? '#617553' : '#809060',
              x + dx,
              y + j + 0.28,
              z + dz,
              0.38,
              0.055,
              0.088,
              -a - k,
            );
          }
        }
      }
    },
    bambooMat,
  );

  const glow = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: '#e7bb77',
    emissiveIntensity: 0.12,
    roughness: 0.75,
  });
  const wishes = placements(group, 'wish', glow),
    reflections = placements(group, 'reflection', glow);
  const illumination = new THREE.MeshStandardMaterial({
    vertexColors: true,
    emissive: '#e5b97d',
    emissiveIntensity: 0.15,
  });
  site(
    'courtyard-lights',
    34,
    30,
    24,
    (b) => {
      b.add(globe, '#edd8a1', 29, 4.58, 41.39, 1.015, 1.015, 0.08);
      for (let i = 0; i < 11; i++)
        b.add(
          globe,
          ['#dfa05e', '#cc8684', '#8eb59b'][i % 3],
          23.2 + i * 1.16,
          3.35 - Math.sin((i * Math.PI) / 10) * 0.65,
          41.3,
          0.215,
          0.277,
          0.215,
        );
      for (const [x, z] of [
        [33, 12],
        [43, 24],
        [40, -11],
        [54, -11],
        [40, -3],
        [54, -3],
      ]) {
        b.box(limestone, x, 0.31, z, 0.57, 0.62, 0.57);
        b.add(globe, '#ccab75', x, 0.73, z, 0.27, 0.26, 0.27);
        b.box(slate, x, 1.01, z, 0.65, 0.09, 0.65);
      }
      for (let i = 0; i < 6; i++)
        for (const side of [-1, 1]) {
          const x = 38 + side * 3.2,
            z = 12.9 + i * 2.05,
            px = x + side * 0.44;
          b.beam(dark, [x, 3.38, z], [px, 3.45, z], 0.048);
          b.post(copper, px, 3.22, z, 0.02, 0.44);
          b.add(globe, ['#cf8e71', '#c2ae7b', '#8ba68b'][i % 3], px, 2.85, z, 0.22, 0.29, 0.22);
          lanternFrame(b, px, z, 2.85, 0.64);
        }
    },
    illumination,
  );
  const water = new THREE.MeshPhysicalMaterial({
    color: '#6faaa0',
    roughness: 0.28,
    metalness: 0.12,
    transparent: true,
    opacity: 0.63,
    depthWrite: false,
  });
  const waterTime = { value: 0 },
    skyTone = { value: new THREE.Color('#d7e1cf') };
  water.onBeforeCompile = (shader) => {
    shader.uniforms.uLakeTime = waterTime;
    shader.uniforms.uSkyTone = skyTone;
    shader.fragmentShader = 'uniform float uLakeTime; uniform vec3 uSkyTone;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal=normalize(normal+vec3(.05*sin(vViewPosition.x*2.9+uLakeTime),.03*cos(vViewPosition.y*4.-uLakeTime*.7),0.));',
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      'outgoingLight=mix(outgoingLight,uSkyTone,.55*pow(1.-max(0.,dot(normal,normalize(vViewPosition))),2.));\n#include <opaque_fragment>',
    );
  };
  const surface = new THREE.Mesh(new THREE.CircleGeometry(1, 64), water);
  surface.position.set(50, 0.11, 32);
  surface.scale.set(9, 5, 1);
  surface.rotation.x = -Math.PI / 2;
  group.add(surface);
  const fishSource = new Scenery();
  fishSource.add(globe, '#d58b4f', 0, 0, 0, 0.46, 0.075, 0.145);
  fishSource.add(globe, '#eed2a8', 0.18, 0.018, 0, 0.12, 0.073, 0.139);
  fishSource.add(pebble, '#ba7854', -0.43, 0, 0, 0.21, 0.049, 0.19);
  const fishGeo = fishSource.finish('', matte).geometry;
  const fish = new THREE.InstancedMesh(fishGeo, matte, 9);
  fish.name = 'swimming-koi';
  fish.position.set(50, 0, 32);
  fish.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 10);
  group.add(fish);
  // The waterfall runs over two shelves. Ripples are animated in the shader using a single clock.
  const cascade = new THREE.MeshStandardMaterial({
    color: '#b9d2be',
    transparent: true,
    opacity: 0.65,
    roughness: 0.3,
  });
  const falls = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.55, 2, 7), cascade);
  falls.position.set(56.7, 0.78, 27.9);
  falls.rotation.set(-0.32, -0.43, 0);
  group.add(falls);
  const bridgePick = new THREE.PlaneGeometry(2.3, 13.6, 1, 34).rotateX(-Math.PI / 2);
  const bridgePos = bridgePick.attributes.position;
  for (let i = 0; i < bridgePos.count; i++)
    bridgePos.setY(i, bridgeHeight(50 + bridgePos.getX(i) * 0.99, 32 + bridgePos.getZ(i)));
  const crossing = new THREE.Mesh(bridgePick, new THREE.MeshBasicMaterial({ visible: false }));
  crossing.position.set(50, 0, 32);
  crossing.userData.ground = true;
  group.add(crossing);
  const movers = new THREE.Object3D();
  let range = 80,
    nextUpdate = 0,
    lastZoneUpdate = -1,
    lastX = Infinity,
    lastZ = Infinity;
  const setRecords = (records: readonly SharedRecord[]) => {
    wishes.setRecords(records);
    reflections.setRecords(records);
  };
  setRecords([]);
  return {
    group,
    pickables: [crossing, ...wishes.pickables, ...reflections.pickables],
    setRecords,
    setQuality(tier: 'low' | 'medium' | 'high' | 'ultra') {
      range = { low: 47, medium: 65, high: 84, ultra: 104 }[tier];
      fish.count = tier === 'low' ? 4 : tier === 'medium' ? 6 : 9;
      lastZoneUpdate = -1;
    },
    setDayPhase(phase: 'sunrise' | 'day' | 'sunset' | 'night') {
      const night = phase === 'night',
        twilight = phase === 'sunrise' || phase === 'sunset';
      glow.emissiveIntensity = night ? 0.75 : twilight ? 0.4 : 0.1;
      illumination.emissiveIntensity = night ? 0.86 : twilight ? 0.4 : 0.12;
      skyTone.value.set(
        night ? '#556b92' : phase === 'sunset' ? '#d1a587' : phase === 'sunrise' ? '#d7c1a7' : '#d7e1cf',
      );
    },
    update(time: number, player: { x: number; z: number }) {
      wind.value = waterTime.value = time;
      if (
        lastZoneUpdate < 0 ||
        time - lastZoneUpdate > 0.35 ||
        Math.hypot(player.x - lastX, player.z - lastZ) > 8
      ) {
        for (const site of details)
          site.mesh.visible = Math.hypot(player.x - site.x, player.z - site.z) < range + site.radius;
        lastX = player.x;
        lastZ = player.z;
        lastZoneUpdate = time;
      }
      if (time < nextUpdate || Math.hypot(player.x - 50, player.z - 32) > range) return;
      nextUpdate = time + 0.045;
      for (let i = 0; i < fish.count; i++) {
        const a = time * (0.12 + i * 0.008) + i * 2.4,
          rx = 3.8 + i * 0.38,
          rz = 1.85 + (i % 4) * 0.46;
        movers.position.set(Math.cos(a) * rx, 0.054, Math.sin(a) * rz);
        movers.rotation.y = Math.atan2(-Math.cos(a) * rz, -Math.sin(a) * rx) + Math.sin(time * 3 + i) * 0.075;
        movers.updateMatrix();
        fish.setMatrixAt(i, movers.matrix);
      }
      fish.instanceMatrix.needsUpdate = true;
      cascade.opacity = 0.55 + Math.sin(time * 4.2) * 0.09;
    },
  };
}
