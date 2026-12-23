import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export interface MatOpts {
  rough?: number;
  metal?: number;
  emissive?: string;
  emissiveIntensity?: number;
  map?: THREE.Texture;
  emissiveMap?: THREE.Texture;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  alphaTest?: number;
}

const materials = new Map<string, THREE.MeshStandardMaterial>();

/** Shared, cached standard material. Never dispose these. */
export function mat(color: string, o: MatOpts = {}) {
  const key = [
    color,
    o.rough,
    o.metal,
    o.emissive,
    o.emissiveIntensity,
    o.map?.uuid,
    o.emissiveMap?.uuid,
    o.transparent,
    o.opacity,
    o.side,
    o.alphaTest,
  ].join("|");
  let m = materials.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.8, metalness: o.metal ?? 0 });
    if (o.emissive) m.emissive.set(o.emissive);
    if (o.emissiveIntensity !== undefined) m.emissiveIntensity = o.emissiveIntensity;
    if (o.map) m.map = o.map;
    if (o.emissiveMap) m.emissiveMap = o.emissiveMap;
    if (o.transparent) {
      m.transparent = true;
      m.depthWrite = false;
    }
    if (o.opacity !== undefined) m.opacity = o.opacity;
    if (o.side !== undefined) m.side = o.side;
    if (o.alphaTest !== undefined) m.alphaTest = o.alphaTest;
    materials.set(key, m);
  }
  return m;
}

export function add(parent: THREE.Object3D, geo: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export const box = (p: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) =>
  add(p, new THREE.BoxGeometry(w, h, d), m, x, y, z);

export const rbox = (
  p: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  r: number,
  m: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
) => add(p, new RoundedBoxGeometry(w, h, d, 2, r), m, x, y, z);

export const cyl = (
  p: THREE.Object3D,
  rt: number,
  rb: number,
  h: number,
  m: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  seg = 18,
) => add(p, new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z);

export const ball = (p: THREE.Object3D, r: number, m: THREE.Material, x = 0, y = 0, z = 0, ws = 16, hs = 12) =>
  add(p, new THREE.SphereGeometry(r, ws, hs), m, x, y, z);

export const cone = (p: THREE.Object3D, r: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 12) =>
  add(p, new THREE.ConeGeometry(r, h, seg), m, x, y, z);

export const torus = (
  p: THREE.Object3D,
  r: number,
  tube: number,
  m: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  arc = Math.PI * 2,
  seg = 28,
) => add(p, new THREE.TorusGeometry(r, tube, 8, seg, arc), m, x, y, z);

export const flatTorus = (p: THREE.Object3D, r: number, tube: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const t = torus(p, r, tube, m, x, y, z);
  t.rotation.x = Math.PI / 2;
  return t;
};

export const lathe = (
  p: THREE.Object3D,
  pts: [number, number][],
  m: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  seg = 24,
) =>
  add(
    p,
    new THREE.LatheGeometry(
      pts.map(([a, b]) => new THREE.Vector2(a, b)),
      seg,
    ),
    m,
    x,
    y,
    z,
  );

export function group(parent: THREE.Object3D | null, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent?.add(g);
  return g;
}

/** Box whose UVs are aligned in world units, so tiled textures never stretch. */
export function boxTiled(
  p: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  m: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  tile = 1.6,
) {
  const g = new THREE.BoxGeometry(w, h, d);
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i) + x;
    const py = pos.getY(i) + y;
    const pz = pos.getZ(i) + z;
    if (Math.abs(nor.getX(i)) > 0.5) uv.setXY(i, pz / tile, py / tile);
    else if (Math.abs(nor.getY(i)) > 0.5) uv.setXY(i, px / tile, pz / tile);
    else uv.setXY(i, px / tile, py / tile);
  }
  return add(p, g, m, x, y, z);
}

/** Horizontal decorative strip: texture fills its height and repeats along its length. */
export function bandStrip(
  p: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  m: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
) {
  const g = new THREE.BoxGeometry(w, h, d);
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const uv = g.attributes.uv;
  const len = h * 4;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i) + x;
    const pz = pos.getZ(i) + z;
    const v = (pos.getY(i) + h / 2) / h;
    if (Math.abs(nor.getX(i)) > 0.5) uv.setXY(i, pz / len, v);
    else if (Math.abs(nor.getY(i)) > 0.5) uv.setXY(i, (w > d ? px : pz) / len, 0.95);
    else uv.setXY(i, px / len, v);
  }
  return add(p, g, m, x, y, z);
}

const baked = new Map<string, THREE.MeshStandardMaterial>();

/** Plain coloured materials can share one vertex-coloured material, which saves many draw calls. */
function bakedMaterial(m: THREE.MeshStandardMaterial) {
  if (!m.isMeshStandardMaterial || m.map || m.emissiveMap || m.transparent || m.alphaTest > 0) return null;
  if (m.emissive.getHex() !== 0) return null;
  const kind = m.metalness >= 0.4 ? "metal" : m.roughness < 0.3 ? "gloss" : "matte";
  const key = `${kind}|${m.side}`;
  let shared = baked.get(key);
  if (!shared) {
    shared = new THREE.MeshStandardMaterial({
      vertexColors: true,
      side: m.side,
      roughness: { metal: 0.34, gloss: 0.2, matte: 0.8 }[kind],
      metalness: { metal: 0.75, gloss: 0.15, matte: 0 }[kind],
    });
    baked.set(key, shared);
  }
  return shared;
}

/** Collapses a static hierarchy into as few meshes as possible. */
export function mergeStatic(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map<
    string,
    { material: THREE.Material; cast: boolean; receive: boolean; geos: THREE.BufferGeometry[] }
  >();

  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const source = mesh.material as THREE.MeshStandardMaterial;
    const material: THREE.Material = source.vertexColors ? source : (bakedMaterial(source) ?? source);
    const tinted = (material as THREE.MeshStandardMaterial).vertexColors;
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    for (const name of Object.keys(g.attributes)) {
      if (name !== "position" && name !== "normal" && name !== "uv" && !(tinted && name === "color")) {
        g.deleteAttribute(name);
      }
    }
    if (tinted && !g.attributes.color) {
      const { r, g: green, b } = source.color;
      const colors = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) {
        colors[i] = r;
        colors[i + 1] = green;
        colors[i + 2] = b;
      }
      g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    }
    g.clearGroups();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld));
    const key = `${material.uuid}|${mesh.castShadow}|${mesh.receiveShadow}`;
    let b = buckets.get(key);
    if (!b) {
      b = { material, cast: mesh.castShadow, receive: mesh.receiveShadow, geos: [] };
      buckets.set(key, b);
    }
    b.geos.push(g);
    mesh.geometry.dispose();
  });

  const out = new THREE.Group();
  out.position.copy(root.position);
  out.quaternion.copy(root.quaternion);
  out.scale.copy(root.scale);
  for (const b of buckets.values()) {
    const merged = mergeGeometries(b.geos);
    b.geos.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(merged, b.material);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.receive;
    out.add(mesh);
  }
  return out;
}

export function disposeTree(obj: THREE.Object3D) {
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) mesh.geometry.dispose();
  });
}
