import * as THREE from 'three';
import type { MeshData, SceneObject, Vec3 } from '../types';

const WELD_MM = 0.05;

export function orientOutward(mesh: MeshData): MeshData {
  if (signedVolume(mesh) >= 0) return mesh;
  const indices = mesh.indices.slice();
  for (let i = 0; i < indices.length; i += 3) {
    const swap = indices[i + 1] ?? 0;
    indices[i + 1] = indices[i + 2] ?? 0;
    indices[i + 2] = swap;
  }
  return { positions: mesh.positions, indices };
}

export function cloneMesh(mesh: MeshData): MeshData {
  return { positions: mesh.positions.slice(), indices: mesh.indices.slice() };
}

export function meshFromBufferGeometry(geometry: THREE.BufferGeometry): MeshData {
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const positions: number[] = [];
  for (let i = 0; i < position.count; i += 1) {
    positions.push(position.getX(i) * 1000, position.getY(i) * 1000, position.getZ(i) * 1000);
  }
  const indices: number[] = [];
  if (index) {
    for (let i = 0; i < index.count; i += 1) indices.push(index.getX(i));
  } else {
    for (let i = 0; i < position.count; i += 1) indices.push(i);
  }
  return weldMesh(positions, indices, WELD_MM);
}

export function meshFromObject(object: SceneObject): MeshData {
  if (object.type === 'mesh' && object.mesh && object.mesh.positions.length >= 9 && object.mesh.indices.length >= 3) {
    return cloneMesh(object.mesh);
  }
  return meshFromBufferGeometry(createPrimitiveGeometry(object));
}

function createPrimitiveGeometry(object: SceneObject): THREE.BufferGeometry {
  const m = (mm: number) => mm / 1000;
  switch (object.type) {
    case 'box':
    case 'plane':
      return new THREE.BoxGeometry(Math.max(m(object.width), 1e-5), Math.max(m(object.height), 1e-5), Math.max(m(object.depth), 1e-5));
    case 'cylinder':
      return new THREE.CylinderGeometry(Math.max(m(object.radius), 1e-5), Math.max(m(object.radius), 1e-5), Math.max(m(object.height), 1e-5), 32);
    case 'sphere':
      return new THREE.SphereGeometry(Math.max(m(object.radius), 1e-5), 24, 16);
    case 'cone':
      return new THREE.ConeGeometry(Math.max(m(object.radius), 1e-5), Math.max(m(object.height), 1e-5), 32);
    case 'torus': {
      const geometry = new THREE.TorusGeometry(Math.max(m(object.radius), 1e-5), Math.max(m(object.tube), 1e-5), 12, 28);
      geometry.rotateX(Math.PI / 2);
      return geometry;
    }
    default:
      return new THREE.BoxGeometry(0.2, 0.2, 0.2);
  }
}

export function weldMesh(positions: number[], indices: number[], epsilon: number): MeshData {
  const map = new Map<string, number>();
  const welded: number[] = [];
  const remap: number[] = [];
  const keyOf = (x: number, y: number, z: number) => {
    const q = (value: number) => Math.round(value / epsilon);
    return `${q(x)},${q(y)},${q(z)}`;
  };
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i] ?? 0;
    const y = positions[i + 1] ?? 0;
    const z = positions[i + 2] ?? 0;
    const key = keyOf(x, y, z);
    const existing = map.get(key);
    if (existing !== undefined) {
      remap.push(existing);
    } else {
      const index = welded.length / 3;
      map.set(key, index);
      welded.push(x, y, z);
      remap.push(index);
    }
  }
  const out: number[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const a = remap[indices[i] ?? 0] ?? 0;
    const b = remap[indices[i + 1] ?? 0] ?? 0;
    const c = remap[indices[i + 2] ?? 0] ?? 0;
    if (a === b || b === c || c === a) continue;
    const abx = welded[b * 3] - welded[a * 3];
    const aby = welded[b * 3 + 1] - welded[a * 3 + 1];
    const abz = welded[b * 3 + 2] - welded[a * 3 + 2];
    const acx = welded[c * 3] - welded[a * 3];
    const acy = welded[c * 3 + 1] - welded[a * 3 + 1];
    const acz = welded[c * 3 + 2] - welded[a * 3 + 2];
    const cx = aby * acz - abz * acy;
    const cy = abz * acx - abx * acz;
    const cz = abx * acy - aby * acx;
    if (cx * cx + cy * cy + cz * cz < 1e-8) continue;
    out.push(a, b, c);
  }
  return { positions: welded, indices: out };
}

export function toBufferGeometry(mesh: MeshData): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(mesh.positions.length);
  for (let i = 0; i < mesh.positions.length; i += 1) positions[i] = (mesh.positions[i] ?? 0) / 1000;
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(mesh.indices);
  geometry.computeVertexNormals();
  return geometry;
}

function triVerts(mesh: MeshData, triangle: number): [number, number, number] {
  return [mesh.indices[triangle * 3] ?? 0, mesh.indices[triangle * 3 + 1] ?? 0, mesh.indices[triangle * 3 + 2] ?? 0];
}

function readVertex(mesh: MeshData, index: number): Vec3 {
  return [mesh.positions[index * 3] ?? 0, mesh.positions[index * 3 + 1] ?? 0, mesh.positions[index * 3 + 2] ?? 0];
}

export function triangleNormal(mesh: MeshData, triangle: number): Vec3 {
  const [a, b, c] = triVerts(mesh, triangle);
  const pa = readVertex(mesh, a);
  const pb = readVertex(mesh, b);
  const pc = readVertex(mesh, c);
  const ab = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
  const ac = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]];
  const n: Vec3 = [
    ab[1] * ac[2] - ab[2] * ac[1],
    ab[2] * ac[0] - ab[0] * ac[2],
    ab[0] * ac[1] - ab[1] * ac[0],
  ];
  const len = Math.hypot(n[0], n[1], n[2]) || 1;
  return [n[0] / len, n[1] / len, n[2] / len];
}

function centroidOf(mesh: MeshData, triangle: number): Vec3 {
  const [a, b, c] = triVerts(mesh, triangle);
  const pa = readVertex(mesh, a);
  const pb = readVertex(mesh, b);
  const pc = readVertex(mesh, c);
  return [(pa[0] + pb[0] + pc[0]) / 3, (pa[1] + pb[1] + pc[1]) / 3, (pa[2] + pb[2] + pc[2]) / 3];
}

function edgeKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

export interface FaceGroup {
  triangles: number[];
  vertices: number[];
  normal: Vec3;
}

export function groupFaces(mesh: MeshData): FaceGroup[] {
  const triCount = mesh.indices.length / 3;
  const normals: Vec3[] = [];
  const centroids: Vec3[] = [];
  const edgeMap = new Map<string, number[]>();
  for (let triangle = 0; triangle < triCount; triangle += 1) {
    normals.push(triangleNormal(mesh, triangle));
    centroids.push(centroidOf(mesh, triangle));
    const [a, b, c] = triVerts(mesh, triangle);
    for (const pair of [[a, b], [b, c], [c, a]] as const) {
      const key = edgeKey(pair[0], pair[1]);
      const list = edgeMap.get(key) ?? [];
      list.push(triangle);
      edgeMap.set(key, list);
    }
  }
  const seen = new Set<number>();
  const groups: FaceGroup[] = [];
  for (let triangle = 0; triangle < triCount; triangle += 1) {
    if (seen.has(triangle)) continue;
    const stack = [triangle];
    seen.add(triangle);
    const triangles: number[] = [];
    const base = normals[triangle] ?? [0, 1, 0];
    const origin = centroids[triangle] ?? [0, 0, 0];
    while (stack.length) {
      const current = stack.pop() ?? 0;
      triangles.push(current);
      const [a, b, c] = triVerts(mesh, current);
      for (const pair of [[a, b], [b, c], [c, a]] as const) {
        for (const other of edgeMap.get(edgeKey(pair[0], pair[1])) ?? []) {
          if (seen.has(other)) continue;
          const normal = normals[other] ?? base;
          const dot = base[0] * normal[0] + base[1] * normal[1] + base[2] * normal[2];
          if (dot < 0.999) continue;
          const center = centroids[other] ?? origin;
          const distance = (center[0] - origin[0]) * base[0] + (center[1] - origin[1]) * base[1] + (center[2] - origin[2]) * base[2];
          if (Math.abs(distance) > 0.4) continue;
          seen.add(other);
          stack.push(other);
        }
      }
    }
    const vertices = new Set<number>();
    for (const item of triangles) {
      for (const vertex of triVerts(mesh, item)) vertices.add(vertex);
    }
    groups.push({ triangles, vertices: [...vertices], normal: base });
  }
  return groups;
}

export function faceOfTriangle(mesh: MeshData, triangle: number): FaceGroup | null {
  return groupFaces(mesh).find((face) => face.triangles.includes(triangle)) ?? null;
}

export function moveVertices(mesh: MeshData, vertices: number[], delta: Vec3): MeshData {
  const positions = mesh.positions.slice();
  for (const vertex of vertices) {
    positions[vertex * 3] = (positions[vertex * 3] ?? 0) + delta[0];
    positions[vertex * 3 + 1] = (positions[vertex * 3 + 1] ?? 0) + delta[1];
    positions[vertex * 3 + 2] = (positions[vertex * 3 + 2] ?? 0) + delta[2];
  }
  return { positions, indices: mesh.indices.slice() };
}

export function setVertex(mesh: MeshData, index: number, position: Vec3): MeshData {
  const positions = mesh.positions.slice();
  positions[index * 3] = position[0];
  positions[index * 3 + 1] = position[1];
  positions[index * 3 + 2] = position[2];
  return { positions, indices: mesh.indices.slice() };
}

export function pushVertices(mesh: MeshData, vertices: number[], normal: Vec3, distance: number): MeshData {
  return moveVertices(mesh, vertices, [normal[0] * distance, normal[1] * distance, normal[2] * distance]);
}

export function edgeLength(mesh: MeshData, a: number, b: number): number {
  const pa = readVertex(mesh, a);
  const pb = readVertex(mesh, b);
  return Math.hypot(pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]);
}

export function setEdgeLength(mesh: MeshData, a: number, b: number, length: number): MeshData {
  const pa = readVertex(mesh, a);
  const pb = readVertex(mesh, b);
  const dx = pb[0] - pa[0];
  const dy = pb[1] - pa[1];
  const dz = pb[2] - pa[2];
  const current = Math.hypot(dx, dy, dz) || 1;
  const mid: Vec3 = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, (pa[2] + pb[2]) / 2];
  const dir: Vec3 = [dx / current, dy / current, dz / current];
  const half = Math.max(length, 0.1) / 2;
  const positions = mesh.positions.slice();
  positions[a * 3] = mid[0] - dir[0] * half;
  positions[a * 3 + 1] = mid[1] - dir[1] * half;
  positions[a * 3 + 2] = mid[2] - dir[2] * half;
  positions[b * 3] = mid[0] + dir[0] * half;
  positions[b * 3 + 1] = mid[1] + dir[1] * half;
  positions[b * 3 + 2] = mid[2] + dir[2] * half;
  return { positions, indices: mesh.indices.slice() };
}

export function scaleMesh(mesh: MeshData, sx: number, sy: number, sz: number): MeshData {
  const positions = mesh.positions.slice();
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] = (positions[i] ?? 0) * sx;
    positions[i + 1] = (positions[i + 1] ?? 0) * sy;
    positions[i + 2] = (positions[i + 2] ?? 0) * sz;
  }
  return { positions, indices: mesh.indices.slice() };
}

export function meshBounds(mesh: MeshData): { min: Vec3; max: Vec3 } {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < mesh.positions.length; i += 3) {
    for (let axis = 0; axis < 3; axis += 1) {
      const value = mesh.positions[i + axis] ?? 0;
      min[axis] = Math.min(min[axis], value);
      max[axis] = Math.max(max[axis], value);
    }
  }
  return { min, max };
}

export function signedVolume(mesh: MeshData): number {
  let volume = 0;
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const a = mesh.indices[i] ?? 0;
    const b = mesh.indices[i + 1] ?? 0;
    const c = mesh.indices[i + 2] ?? 0;
    const ax = mesh.positions[a * 3] ?? 0;
    const ay = mesh.positions[a * 3 + 1] ?? 0;
    const az = mesh.positions[a * 3 + 2] ?? 0;
    const bx = mesh.positions[b * 3] ?? 0;
    const by = mesh.positions[b * 3 + 1] ?? 0;
    const bz = mesh.positions[b * 3 + 2] ?? 0;
    const cx = mesh.positions[c * 3] ?? 0;
    const cy = mesh.positions[c * 3 + 1] ?? 0;
    const cz = mesh.positions[c * 3 + 2] ?? 0;
    volume += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  }
  return volume / 6;
}

export function isManifold(mesh: MeshData): boolean {
  const counts = new Map<string, number>();
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const a = mesh.indices[i] ?? 0;
    const b = mesh.indices[i + 1] ?? 0;
    const c = mesh.indices[i + 2] ?? 0;
    if (a === b || b === c || c === a) return false;
    for (const pair of [[a, b], [b, c], [c, a]] as const) {
      const key = edgeKey(pair[0], pair[1]);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  for (const count of counts.values()) {
    if (count !== 2) return false;
  }
  return counts.size > 0;
}

export function subdivideMesh(mesh: MeshData): MeshData {
  const positions = mesh.positions.slice();
  const mids = new Map<string, number>();
  const midpoint = (a: number, b: number) => {
    const key = edgeKey(a, b);
    const found = mids.get(key);
    if (found !== undefined) return found;
    const index = positions.length / 3;
    positions.push(
      ((positions[a * 3] ?? 0) + (positions[b * 3] ?? 0)) / 2,
      ((positions[a * 3 + 1] ?? 0) + (positions[b * 3 + 1] ?? 0)) / 2,
      ((positions[a * 3 + 2] ?? 0) + (positions[b * 3 + 2] ?? 0)) / 2,
    );
    mids.set(key, index);
    return index;
  };
  const indices: number[] = [];
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const a = mesh.indices[i] ?? 0;
    const b = mesh.indices[i + 1] ?? 0;
    const c = mesh.indices[i + 2] ?? 0;
    const ab = midpoint(a, b);
    const bc = midpoint(b, c);
    const ca = midpoint(c, a);
    indices.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca);
  }
  return { positions, indices };
}

export function smoothMesh(mesh: MeshData, factor = 0.45): MeshData {
  const count = mesh.positions.length / 3;
  const sum = new Float64Array(mesh.positions.length);
  const degree = new Float64Array(count);
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const ids = [mesh.indices[i] ?? 0, mesh.indices[i + 1] ?? 0, mesh.indices[i + 2] ?? 0];
    for (let edge = 0; edge < 3; edge += 1) {
      const from = ids[edge] ?? 0;
      const to = ids[(edge + 1) % 3] ?? 0;
      sum[from * 3] += mesh.positions[to * 3] ?? 0;
      sum[from * 3 + 1] += mesh.positions[to * 3 + 1] ?? 0;
      sum[from * 3 + 2] += mesh.positions[to * 3 + 2] ?? 0;
      degree[from] += 1;
    }
  }
  const positions = mesh.positions.slice();
  for (let vertex = 0; vertex < count; vertex += 1) {
    const weight = degree[vertex] ?? 0;
    if (!weight) continue;
    for (let axis = 0; axis < 3; axis += 1) {
      const average = (sum[vertex * 3 + axis] ?? 0) / weight;
      const current = positions[vertex * 3 + axis] ?? 0;
      positions[vertex * 3 + axis] = current + (average - current) * factor;
    }
  }
  return { positions, indices: mesh.indices.slice() };
}

export function roundMesh(mesh: MeshData): MeshData {
  return smoothMesh(subdivideMesh(mesh), 0.55);
}

/** Cuts every corner. The new corner faces replace the sharp vertices. */
export function chamferVertices(mesh: MeshData, distance: number): MeshData {
  if (distance <= 0.05) return cloneMesh(mesh);
  const outPos: number[] = [];
  const nearPoint = new Map<string, number>();
  const near = (from: number, to: number) => {
    const key = `${from}-${to}`;
    const found = nearPoint.get(key);
    if (found !== undefined) return found;
    const ax = mesh.positions[from * 3] ?? 0;
    const ay = mesh.positions[from * 3 + 1] ?? 0;
    const az = mesh.positions[from * 3 + 2] ?? 0;
    const bx = mesh.positions[to * 3] ?? 0;
    const by = mesh.positions[to * 3 + 1] ?? 0;
    const bz = mesh.positions[to * 3 + 2] ?? 0;
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const len = Math.hypot(dx, dy, dz) || 1;
    const t = Math.min(distance, len * 0.45) / len;
    const index = outPos.length / 3;
    outPos.push(ax + dx * t, ay + dy * t, az + dz * t);
    nearPoint.set(key, index);
    return index;
  };
  const outIdx: number[] = [];
  const fan = (polygon: number[]) => {
    for (let i = 1; i < polygon.length - 1; i += 1) outIdx.push(polygon[0] ?? 0, polygon[i] ?? 0, polygon[i + 1] ?? 0);
  };
  const triCount = mesh.indices.length / 3;
  const neighbors = new Map<number, Set<number>>();
  const normalSum = new Map<number, Vec3>();
  for (let triangle = 0; triangle < triCount; triangle += 1) {
    const a = mesh.indices[triangle * 3] ?? 0;
    const b = mesh.indices[triangle * 3 + 1] ?? 0;
    const c = mesh.indices[triangle * 3 + 2] ?? 0;
    fan([near(a, b), near(b, a), near(b, c), near(c, b), near(c, a), near(a, c)]);
    const normal = triangleNormal(mesh, triangle);
    for (const pair of [[a, b], [b, c], [c, a]] as const) {
      const set = neighbors.get(pair[0]) ?? new Set<number>();
      set.add(pair[1]);
      neighbors.set(pair[0], set);
    }
    for (const vertex of [a, b, c]) {
      const sum = normalSum.get(vertex) ?? [0, 0, 0];
      normalSum.set(vertex, [sum[0] + normal[0], sum[1] + normal[1], sum[2] + normal[2]]);
    }
  }
  for (const [vertex, linked] of neighbors) {
    const list = [...linked];
    if (list.length < 3) continue;
    const raw = normalSum.get(vertex) ?? [0, 1, 0];
    const len = Math.hypot(raw[0], raw[1], raw[2]) || 1;
    const normal: Vec3 = [raw[0] / len, raw[1] / len, raw[2] / len];
    const helper: Vec3 = Math.abs(normal[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const tx = normalize(cross(normal, helper));
    const ty = normalize(cross(normal, tx));
    const origin = readVertex(mesh, vertex);
    const ordered = list.sort((left, right) => angle(left) - angle(right));
    function angle(index: number) {
      const point = readVertex(mesh, index);
      const d: Vec3 = [point[0] - origin[0], point[1] - origin[1], point[2] - origin[2]];
      return Math.atan2(dot(d, ty), dot(d, tx));
    }
    let polygon = ordered.map((other) => near(vertex, other));
    const trial = triangleNormalOf(outPos, [polygon[0] ?? 0, polygon[1] ?? 0, polygon[2] ?? 0]);
    if (dot(trial, normal) < 0) polygon = polygon.reverse();
    fan(polygon);
  }
  return { positions: outPos, indices: outIdx };
}

function triangleNormalOf(positions: number[], [a, b, c]: [number, number, number]): Vec3 {
  const ax = positions[a * 3] ?? 0;
  const ay = positions[a * 3 + 1] ?? 0;
  const az = positions[a * 3 + 2] ?? 0;
  const bx = positions[b * 3] ?? 0;
  const by = positions[b * 3 + 1] ?? 0;
  const bz = positions[b * 3 + 2] ?? 0;
  const cx = positions[c * 3] ?? 0;
  const cy = positions[c * 3 + 1] ?? 0;
  const cz = positions[c * 3 + 2] ?? 0;
  return normalize([
    (by - ay) * (cz - az) - (bz - az) * (cy - ay),
    (bz - az) * (cx - ax) - (bx - ax) * (cz - az),
    (bx - ax) * (cy - ay) - (by - ay) * (cx - ax),
  ]);
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

export function mirrorPositions(mesh: MeshData, axis: 0 | 1 | 2): MeshData {
  const positions = mesh.positions.slice();
  for (let i = 0; i < positions.length; i += 3) positions[i + axis] = -(positions[i + axis] ?? 0);
  const indices = mesh.indices.slice();
  for (let i = 0; i < indices.length; i += 3) {
    const swap = indices[i + 1] ?? 0;
    indices[i + 1] = indices[i + 2] ?? 0;
    indices[i + 2] = swap;
  }
  return { positions, indices };
}

export function vertexCentroid(mesh: MeshData, vertices: number[]): Vec3 {
  if (!vertices.length) return [0, 0, 0];
  const sum: Vec3 = [0, 0, 0];
  for (const vertex of vertices) {
    const point = readVertex(mesh, vertex);
    sum[0] += point[0];
    sum[1] += point[1];
    sum[2] += point[2];
  }
  return [sum[0] / vertices.length, sum[1] / vertices.length, sum[2] / vertices.length];
}

export function closestVertexOnTriangle(mesh: MeshData, triangle: number, point: Vec3): number {
  const ids = triVerts(mesh, triangle);
  let best = ids[0];
  let bestDist = Infinity;
  for (const id of ids) {
    const vertex = readVertex(mesh, id);
    const dist = Math.hypot(vertex[0] - point[0], vertex[1] - point[1], vertex[2] - point[2]);
    if (dist < bestDist) {
      best = id;
      bestDist = dist;
    }
  }
  return best;
}

export function closestEdgeOnTriangle(mesh: MeshData, triangle: number, point: Vec3): [number, number] {
  const [a, b, c] = triVerts(mesh, triangle);
  const edges: [number, number][] = [[a, b], [b, c], [c, a]];
  let best = edges[0];
  let bestDist = Infinity;
  for (const edge of edges) {
    const pa = readVertex(mesh, edge[0]);
    const pb = readVertex(mesh, edge[1]);
    const ab: Vec3 = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
    const ap: Vec3 = [point[0] - pa[0], point[1] - pa[1], point[2] - pa[2]];
    const len2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] || 1;
    const t = Math.min(1, Math.max(0, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / len2));
    const qx = pa[0] + ab[0] * t;
    const qy = pa[1] + ab[1] * t;
    const qz = pa[2] + ab[2] * t;
    const dist = Math.hypot(point[0] - qx, point[1] - qy, point[2] - qz);
    if (dist < bestDist) {
      best = edge;
      bestDist = dist;
    }
  }
  return best;
}

export function objectQuaternion(object: SceneObject): THREE.Quaternion {
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(
    (object.rotation[0] * Math.PI) / 180,
    (object.rotation[1] * Math.PI) / 180,
    (object.rotation[2] * Math.PI) / 180,
    'XYZ',
  ));
}

export function localToWorld(object: SceneObject, localMm: Vec3): Vec3 {
  const vector = new THREE.Vector3(localMm[0], localMm[1], localMm[2]).applyQuaternion(objectQuaternion(object));
  return [vector.x + object.position[0], vector.y + object.position[1], vector.z + object.position[2]];
}

export function worldToLocal(object: SceneObject, worldMm: Vec3): Vec3 {
  const vector = new THREE.Vector3(
    worldMm[0] - object.position[0],
    worldMm[1] - object.position[1],
    worldMm[2] - object.position[2],
  ).applyQuaternion(objectQuaternion(object).invert());
  return [vector.x, vector.y, vector.z];
}

export function worldNormal(object: SceneObject, localNormal: Vec3): Vec3 {
  const vector = new THREE.Vector3(localNormal[0], localNormal[1], localNormal[2]).applyQuaternion(objectQuaternion(object)).normalize();
  return [vector.x, vector.y, vector.z];
}
