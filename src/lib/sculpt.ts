import type { MeshData, MirrorAxis, SculptBrush, Vec3 } from '../types';
import { isManifold } from './mesh';

/** Stop subdividing past this so a phone can still turn the view. */
export const MAX_TRIANGLES = 20_000;

export interface SculptDab {
  brush: SculptBrush;
  center: Vec3;
  normal: Vec3;
  /** Millimeters. */
  radius: number;
  /** 0 to 1. */
  strength: number;
  /** 0 is a hard edge, 1 is a soft falloff. */
  softness: number;
  /** Draw brush: positive pulls out, negative pushes in. */
  signed: number;
  /** Grab brush movement in local millimeters. */
  grab: Vec3;
  mirror: MirrorAxis;
}

function edgeKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

function dist2(ax: number, ay: number, az: number, b: Vec3): number {
  const dx = ax - b[0];
  const dy = ay - b[1];
  const dz = az - b[2];
  return dx * dx + dy * dy + dz * dz;
}

function weight(distance: number, radius: number, softness: number): number {
  if (radius <= 0) return 0;
  const t = Math.min(1, Math.max(0, distance / radius));
  const hard = 1 - t;
  const smooth = hard * hard * (3 - 2 * hard);
  const mix = Math.min(1, Math.max(0, softness));
  return hard * (1 - mix) + smooth * mix;
}

function vertexNormal(mesh: MeshData, _vertex: number, triangles: number[]): Vec3 {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const triangle of triangles) {
    const a = mesh.indices[triangle * 3] ?? 0;
    const b = mesh.indices[triangle * 3 + 1] ?? 0;
    const c = mesh.indices[triangle * 3 + 2] ?? 0;
    const ax = mesh.positions[a * 3] ?? 0;
    const ay = mesh.positions[a * 3 + 1] ?? 0;
    const az = mesh.positions[a * 3 + 2] ?? 0;
    const bx = mesh.positions[b * 3] ?? 0;
    const by = mesh.positions[b * 3 + 1] ?? 0;
    const bz = mesh.positions[b * 3 + 2] ?? 0;
    const cx = mesh.positions[c * 3] ?? 0;
    const cy = mesh.positions[c * 3 + 1] ?? 0;
    const cz = mesh.positions[c * 3 + 2] ?? 0;
    x += (by - ay) * (cz - az) - (bz - az) * (cy - ay);
    y += (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    z += (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  }
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

function adjacency(mesh: MeshData): Map<number, number[]> {
  const map = new Map<number, number[]>();
  const triCount = mesh.indices.length / 3;
  for (let triangle = 0; triangle < triCount; triangle += 1) {
    for (let corner = 0; corner < 3; corner += 1) {
      const vertex = mesh.indices[triangle * 3 + corner] ?? 0;
      const list = map.get(vertex);
      if (list) list.push(triangle);
      else map.set(vertex, [triangle]);
    }
  }
  return map;
}

function neighbors(mesh: MeshData): Map<number, number[]> {
  const map = new Map<number, Set<number>>();
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const a = mesh.indices[i] ?? 0;
    const b = mesh.indices[i + 1] ?? 0;
    const c = mesh.indices[i + 2] ?? 0;
    for (const [from, to] of [[a, b], [b, c], [c, a], [b, a], [c, b], [a, c]] as const) {
      const set = map.get(from) ?? new Set<number>();
      set.add(to);
      map.set(from, set);
    }
  }
  const lists = new Map<number, number[]>();
  for (const [vertex, set] of map) lists.set(vertex, [...set]);
  return lists;
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function scale(a: Vec3, value: number): Vec3 {
  return [a[0] * value, a[1] * value, a[2] * value];
}

function lengthOf(a: Vec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}

/** Distance from a point to a triangle, so a brush can hit the middle of a large face. */
function pointTriangleDistance(point: Vec3, a: Vec3, b: Vec3, c: Vec3): number {
  const ab = sub(b, a);
  const ac = sub(c, a);
  const ap = sub(point, a);
  const d1 = dot(ab, ap);
  const d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return lengthOf(ap);
  const bp = sub(point, b);
  const d3 = dot(ab, bp);
  const d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return lengthOf(bp);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return lengthOf(sub(point, add(a, scale(ab, v))));
  }
  const cp = sub(point, c);
  const d5 = dot(ab, cp);
  const d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return lengthOf(cp);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return lengthOf(sub(point, add(a, scale(ac, w))));
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return lengthOf(sub(point, add(b, scale(sub(c, b), w))));
  }
  const denom = 1 / (va + vb + vc);
  const v = vb * denom;
  const w = vc * denom;
  return lengthOf(sub(point, add(a, add(scale(ab, v), scale(ac, w)))));
}

/** Split edges that cross the brush until they are short enough to hold new detail. */
export function refineUnderBrush(mesh: MeshData, center: Vec3, radius: number, minEdge: number): MeshData {
  let current = mesh;
  for (let pass = 0; pass < 8; pass += 1) {
    if (current.indices.length / 3 >= MAX_TRIANGLES) break;
    const budget = MAX_TRIANGLES - current.indices.length / 3;
    const marked = new Set<string>();
    const triCount = current.indices.length / 3;
    for (let triangle = 0; triangle < triCount; triangle += 1) {
      const ids = [
        current.indices[triangle * 3] ?? 0,
        current.indices[triangle * 3 + 1] ?? 0,
        current.indices[triangle * 3 + 2] ?? 0,
      ];
      const ax = current.positions[ids[0] * 3] ?? 0;
      const ay = current.positions[ids[0] * 3 + 1] ?? 0;
      const az = current.positions[ids[0] * 3 + 2] ?? 0;
      const bx = current.positions[ids[1] * 3] ?? 0;
      const by = current.positions[ids[1] * 3 + 1] ?? 0;
      const bz = current.positions[ids[1] * 3 + 2] ?? 0;
      const cx = current.positions[ids[2] * 3] ?? 0;
      const cy = current.positions[ids[2] * 3 + 1] ?? 0;
      const cz = current.positions[ids[2] * 3 + 2] ?? 0;
      if (pointTriangleDistance(center, [ax, ay, az], [bx, by, bz], [cx, cy, cz]) > radius) continue;
      let longest = -1;
      let longestLen = minEdge;
      for (let edge = 0; edge < 3; edge += 1) {
        const a = ids[edge] ?? 0;
        const b = ids[(edge + 1) % 3] ?? 0;
        const len = Math.hypot(
          (current.positions[a * 3] ?? 0) - (current.positions[b * 3] ?? 0),
          (current.positions[a * 3 + 1] ?? 0) - (current.positions[b * 3 + 1] ?? 0),
          (current.positions[a * 3 + 2] ?? 0) - (current.positions[b * 3 + 2] ?? 0),
        );
        if (len > longestLen) {
          longestLen = len;
          longest = edge;
        }
      }
      if (longest >= 0) marked.add(edgeKey(ids[longest] ?? 0, ids[(longest + 1) % 3] ?? 0));
      if (marked.size * 2 >= budget) break;
    }
    if (!marked.size) break;
    current = splitEdges(current, marked);
  }
  return current;
}

function splitEdges(mesh: MeshData, marked: Set<string>): MeshData {
  const positions = mesh.positions.slice();
  const mids = new Map<string, number>();
  const midpoint = (a: number, b: number) => {
    const key = edgeKey(a, b);
    const found = mids.get(key);
    if (found !== undefined) return found;
    const index = positions.length / 3;
    positions.push(
      ((mesh.positions[a * 3] ?? 0) + (mesh.positions[b * 3] ?? 0)) / 2,
      ((mesh.positions[a * 3 + 1] ?? 0) + (mesh.positions[b * 3 + 1] ?? 0)) / 2,
      ((mesh.positions[a * 3 + 2] ?? 0) + (mesh.positions[b * 3 + 2] ?? 0)) / 2,
    );
    mids.set(key, index);
    return index;
  };
  const indices: number[] = [];
  const triCount = mesh.indices.length / 3;
  for (let triangle = 0; triangle < triCount; triangle += 1) {
    const a = mesh.indices[triangle * 3] ?? 0;
    const b = mesh.indices[triangle * 3 + 1] ?? 0;
    const c = mesh.indices[triangle * 3 + 2] ?? 0;
    const ab = marked.has(edgeKey(a, b)) ? midpoint(a, b) : -1;
    const bc = marked.has(edgeKey(b, c)) ? midpoint(b, c) : -1;
    const ca = marked.has(edgeKey(c, a)) ? midpoint(c, a) : -1;
    const count = (ab >= 0 ? 1 : 0) + (bc >= 0 ? 1 : 0) + (ca >= 0 ? 1 : 0);
    if (count === 0) {
      indices.push(a, b, c);
    } else if (count === 3) {
      indices.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca);
    } else if (count === 1) {
      if (ab >= 0) indices.push(a, ab, c, ab, b, c);
      else if (bc >= 0) indices.push(b, bc, a, bc, c, a);
      else indices.push(c, ca, b, ca, a, b);
    } else if (ab >= 0 && bc >= 0) {
      indices.push(a, ab, c, ab, b, bc, ab, bc, c);
    } else if (bc >= 0 && ca >= 0) {
      indices.push(b, bc, a, bc, c, ca, bc, ca, a);
    } else {
      indices.push(c, ca, b, ca, a, ab, ca, ab, b);
    }
  }
  return { positions, indices };
}

function applyOnce(mesh: MeshData, dab: SculptDab, seamAxis: number | null): MeshData {
  const radius = Math.max(dab.radius, 1e-6);
  const positions = mesh.positions.slice();
  const faces = adjacency(mesh);
  const links = dab.brush === 'smooth' ? neighbors(mesh) : null;
  const count = positions.length / 3;
  for (let vertex = 0; vertex < count; vertex += 1) {
    const x = positions[vertex * 3] ?? 0;
    const y = positions[vertex * 3 + 1] ?? 0;
    const z = positions[vertex * 3 + 2] ?? 0;
    if (seamAxis != null) {
      const coord = seamAxis === 0 ? x : seamAxis === 1 ? y : z;
      if (Math.abs(coord) < 1e-4) continue;
    }
    const distance = Math.sqrt(dist2(x, y, z, dab.center));
    if (distance > radius) continue;
    const falloff = weight(distance, radius, dab.softness) * Math.min(1, Math.max(0, dab.strength));
    if (falloff <= 0) continue;
    const normal = vertexNormal(mesh, vertex, faces.get(vertex) ?? []);
    if (dab.brush === 'draw') {
      const delta = dab.signed * radius * 0.35 * falloff;
      positions[vertex * 3] = x + normal[0] * delta;
      positions[vertex * 3 + 1] = y + normal[1] * delta;
      positions[vertex * 3 + 2] = z + normal[2] * delta;
    } else if (dab.brush === 'inflate') {
      const delta = radius * 0.08 * falloff;
      positions[vertex * 3] = x + normal[0] * delta;
      positions[vertex * 3 + 1] = y + normal[1] * delta;
      positions[vertex * 3 + 2] = z + normal[2] * delta;
    } else if (dab.brush === 'smooth') {
      const around = links?.get(vertex) ?? [];
      if (!around.length) continue;
      let ax = 0;
      let ay = 0;
      let az = 0;
      for (const other of around) {
        ax += positions[other * 3] ?? 0;
        ay += positions[other * 3 + 1] ?? 0;
        az += positions[other * 3 + 2] ?? 0;
      }
      ax /= around.length;
      ay /= around.length;
      az /= around.length;
      const mix = falloff * 0.65;
      positions[vertex * 3] = x + (ax - x) * mix;
      positions[vertex * 3 + 1] = y + (ay - y) * mix;
      positions[vertex * 3 + 2] = z + (az - z) * mix;
    } else if (dab.brush === 'flatten') {
      const plane = (x - dab.center[0]) * dab.normal[0] + (y - dab.center[1]) * dab.normal[1] + (z - dab.center[2]) * dab.normal[2];
      positions[vertex * 3] = x - dab.normal[0] * plane * falloff;
      positions[vertex * 3 + 1] = y - dab.normal[1] * plane * falloff;
      positions[vertex * 3 + 2] = z - dab.normal[2] * plane * falloff;
    } else if (dab.brush === 'pinch') {
      const mix = falloff * 0.45;
      positions[vertex * 3] = x + (dab.center[0] - x) * mix;
      positions[vertex * 3 + 1] = y + (dab.center[1] - y) * mix;
      positions[vertex * 3 + 2] = z + (dab.center[2] - z) * mix;
    } else {
      positions[vertex * 3] = x + dab.grab[0] * falloff;
      positions[vertex * 3 + 1] = y + dab.grab[1] * falloff;
      positions[vertex * 3 + 2] = z + dab.grab[2] * falloff;
    }
  }
  return { positions, indices: mesh.indices };
}

function mirrorValue(value: Vec3, axis: number): Vec3 {
  const next: Vec3 = [...value];
  next[axis] = -next[axis];
  return next;
}

export function sculptDab(mesh: MeshData, dab: SculptDab): MeshData {
  const minEdge = Math.max(dab.radius / 4.5, 0.15);
  let next = refineUnderBrush(mesh, dab.center, dab.radius, minEdge);
  next = applyOnce(next, dab, null);
  if (dab.mirror !== 'off') {
    const axis = dab.mirror === 'x' ? 0 : dab.mirror === 'y' ? 1 : 2;
    const mirrored: SculptDab = {
      ...dab,
      center: mirrorValue(dab.center, axis),
      normal: mirrorValue(dab.normal, axis),
      grab: mirrorValue(dab.grab, axis),
    };
    next = refineUnderBrush(next, mirrored.center, mirrored.radius, minEdge);
    next = applyOnce(next, mirrored, axis);
  }
  return next;
}

export function triangleCount(mesh: MeshData): number {
  return mesh.indices.length / 3;
}

export function meshStillClosed(mesh: MeshData): boolean {
  return isManifold(mesh);
}
