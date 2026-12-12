import * as THREE from 'three';
import type { MeshData, Vec3 } from '../types';
import { orientOutward } from './mesh';

export interface PlaneFrame {
  origin: Vec3;
  normal: Vec3;
  xAxis: Vec3;
  yAxis: Vec3;
}

export const GROUND_PLANE: PlaneFrame = {
  origin: [0, 0, 0],
  normal: [0, 1, 0],
  xAxis: [1, 0, 0],
  yAxis: [0, 0, -1],
};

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

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

export function planeFromNormal(origin: Vec3, normal: Vec3): PlaneFrame {
  const n = normalize(normal);
  const helper: Vec3 = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const xAxis = normalize(cross(helper, n));
  const yAxis = normalize(cross(n, xAxis));
  return { origin, normal: n, xAxis, yAxis };
}

export function rayOnPlane(rayOrigin: Vec3, rayDir: Vec3, plane: PlaneFrame): Vec3 | null {
  const denom = dot(rayDir, plane.normal);
  if (Math.abs(denom) < 1e-8) return null;
  const t = dot(sub(plane.origin, rayOrigin), plane.normal) / denom;
  if (t < 0) return null;
  return add(rayOrigin, scale(rayDir, t));
}

export function toPlane(point: Vec3, plane: PlaneFrame): [number, number] {
  const delta = sub(point, plane.origin);
  return [dot(delta, plane.xAxis), dot(delta, plane.yAxis)];
}

export function fromPlane(x: number, y: number, plane: PlaneFrame, height = 0): Vec3 {
  return add(add(add(plane.origin, scale(plane.xAxis, x)), scale(plane.yAxis, y)), scale(plane.normal, height));
}

export function polygonArea(points: [number, number][]): number {
  let area = 0;
  for (let i = 0; i < points.length; i += 1) {
    const next = points[(i + 1) % points.length] ?? [0, 0];
    const current = points[i] ?? [0, 0];
    area += current[0] * next[1] - next[0] * current[1];
  }
  return area / 2;
}

export function ensureCCW(points: [number, number][]): [number, number][] {
  return polygonArea(points) < 0 ? [...points].reverse() : points;
}

export function rectanglePoints(width: number, depth: number): [number, number][] {
  return [[0, 0], [width, 0], [width, depth], [0, depth]];
}

export function circlePoints(radius: number, segments = 48): [number, number][] {
  const points: [number, number][] = [];
  for (let i = 0; i < segments; i += 1) {
    const angle = (i / segments) * Math.PI * 2;
    points.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
  }
  return points;
}

export function extrudeProfile(points: [number, number][], height: number): MeshData | null {
  const clean = ensureCCW(points.filter((point) => Number.isFinite(point[0]) && Number.isFinite(point[1])));
  if (clean.length < 3 || Math.abs(height) < 0.05 || Math.abs(polygonArea(clean)) < 1) return null;
  const faces = THREE.ShapeUtils.triangulateShape(
    clean.map(([x, y]) => new THREE.Vector2(x, y)),
    [],
  );
  if (!faces.length) return null;
  const count = clean.length;
  const depth = Math.abs(height);
  const positions: number[] = [];
  for (const [x, y] of clean) positions.push(x, y, 0);
  for (const [x, y] of clean) positions.push(x, y, depth);
  const indices: number[] = [];
  for (const face of faces) {
    const [a, b, c] = face;
    if (a == null || b == null || c == null) continue;
    indices.push(a, c, b);
    indices.push(a + count, b + count, c + count);
  }
  for (let i = 0; i < count; i += 1) {
    const next = (i + 1) % count;
    indices.push(i, next, next + count, i, next + count, i + count);
  }
  if (height < 0) {
    for (let i = 2; i < positions.length; i += 3) positions[i] = -(positions[i] ?? 0);
  }
  return orientOutward({ positions, indices });
}

export function embedOnPlane(mesh: MeshData, plane: PlaneFrame): { mesh: MeshData; position: Vec3 } {
  const world: number[] = [];
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const x = mesh.positions[i] ?? 0;
    const y = mesh.positions[i + 1] ?? 0;
    const z = mesh.positions[i + 2] ?? 0;
    const point = fromPlane(x, y, plane, z);
    world.push(point[0], point[1], point[2]);
  }
  const count = world.length / 3;
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (let i = 0; i < world.length; i += 3) {
    cx += world[i] ?? 0;
    cy += world[i + 1] ?? 0;
    cz += world[i + 2] ?? 0;
  }
  cx /= count;
  cy /= count;
  cz /= count;
  const positions = world.map((value, index) => value - (index % 3 === 0 ? cx : index % 3 === 1 ? cy : cz));
  return { mesh: orientOutward({ positions, indices: mesh.indices }), position: [cx, cy, cz] };
}

export function profileFromCorners(anchor: Vec3, current: Vec3, plane: PlaneFrame): [number, number][] {
  const a = toPlane(anchor, plane);
  const b = toPlane(current, plane);
  return rectanglePoints(b[0] - a[0], b[1] - a[1]).map(([x, y]) => [a[0] + x, a[1] + y] as [number, number]);
}

export function circleOnPlane(center: Vec3, edge: Vec3, plane: PlaneFrame): [number, number][] {
  const c = toPlane(center, plane);
  const e = toPlane(edge, plane);
  const radius = Math.hypot(e[0] - c[0], e[1] - c[1]);
  return circlePoints(Math.max(radius, 0.1)).map(([x, y]) => [c[0] + x, c[1] + y] as [number, number]);
}
