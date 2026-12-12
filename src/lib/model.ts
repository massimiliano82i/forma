import { Euler, Quaternion, Vector3 } from 'three';
import type { MaterialKind, Project, SceneObject, ShapeType, SolidType, Vec3 } from '../types';
import { meshBounds, scaleMesh } from './mesh';
import { NM_IN_MM, roundToNanometer } from './units';
import { COLOR_CYCLE, SHAPE_LABEL } from './palette';

const MIN_DIM = NM_IN_MM;
const MAX_DIM = 100_000;

export function uid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;
}

function roundMm(value: number): number {
  return roundToNanometer(value);
}

export function clampDim(value: number): number {
  if (!Number.isFinite(value)) return MIN_DIM;
  return Math.min(MAX_DIM, Math.max(MIN_DIM, roundMm(Math.abs(value))));
}

export function clampPos(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1_000_000, Math.max(-1_000_000, roundMm(value)));
}

export function normalizeDeg(value: number): number {
  if (!Number.isFinite(value)) return 0;
  let degrees = value % 360;
  if (degrees > 180) degrees -= 360;
  if (degrees < -180) degrees += 360;
  return Math.round(degrees * 100) / 100;
}

function vec(x = 0, y = 0, z = 0): Vec3 {
  return [x, y, z];
}

function blankObject(partial: Pick<SceneObject, 'id' | 'name' | 'type'> & Partial<SceneObject>): SceneObject {
  return {
    parentId: null,
    position: vec(),
    rotation: vec(),
    width: 0,
    height: 0,
    depth: 0,
    radius: 0,
    tube: 0,
    color: COLOR_CYCLE[0],
    material: 'opaco',
    ...partial,
  };
}

const DEFAULTS: Record<SolidType, Pick<SceneObject, 'width' | 'height' | 'depth' | 'radius' | 'tube'>> = {
  box: { width: 800, height: 600, depth: 400, radius: 0, tube: 0 },
  cylinder: { width: 0, height: 600, depth: 0, radius: 200, tube: 0 },
  sphere: { width: 0, height: 0, depth: 0, radius: 250, tube: 0 },
  cone: { width: 0, height: 600, depth: 0, radius: 250, tube: 0 },
  torus: { width: 0, height: 0, depth: 0, radius: 220, tube: 60 },
  plane: { width: 1200, height: 800, depth: 18, radius: 0, tube: 0 },
};

export function halfHeight(object: SceneObject): number {
  switch (object.type) {
    case 'box':
    case 'plane':
    case 'cylinder':
    case 'cone':
      return object.height / 2;
    case 'sphere':
      return object.radius;
    case 'torus':
      return object.tube;
    default:
      return 0;
  }
}

export function spanX(object: SceneObject): number {
  switch (object.type) {
    case 'box':
    case 'plane':
      return object.width;
    case 'sphere':
      return object.radius * 2;
    case 'cylinder':
    case 'cone':
      return object.radius * 2;
    case 'torus':
      return (object.radius + object.tube) * 2;
    case 'mesh': {
      if (!object.mesh) return 400;
      const bounds = meshBounds(object.mesh);
      return Math.max(bounds.max[0] - bounds.min[0], 1);
    }
    default:
      return 0;
  }
}

function quatFromDeg(rotation: Vec3): Quaternion {
  return new Quaternion().setFromEuler(
    new Euler(
      (rotation[0] * Math.PI) / 180,
      (rotation[1] * Math.PI) / 180,
      (rotation[2] * Math.PI) / 180,
      'XYZ',
    ),
  );
}

export function worldPositionMm(objects: SceneObject[], id: string): Vec3 {
  const chain: SceneObject[] = [];
  const guard = new Set<string>();
  let current = objects.find((object) => object.id === id);
  while (current && !guard.has(current.id)) {
    guard.add(current.id);
    chain.push(current);
    current = current.parentId ? objects.find((object) => object.id === current?.parentId) : undefined;
  }
  chain.reverse();
  const position = new Vector3();
  const quaternion = new Quaternion();
  for (const node of chain) {
    const local = new Vector3(node.position[0], node.position[1], node.position[2]);
    local.applyQuaternion(quaternion);
    position.add(local);
    quaternion.multiply(quatFromDeg(node.rotation));
  }
  return [position.x, position.y, position.z];
}

function rightEdge(objects: SceneObject[], id: string): number {
  const object = objects.find((item) => item.id === id);
  if (!object) return 0;
  if (object.type !== 'group') {
    return worldPositionMm(objects, id)[0] + spanX(object) / 2;
  }
  const children = objects.filter((item) => item.parentId === id);
  if (!children.length) return worldPositionMm(objects, id)[0];
  return Math.max(...children.map((child) => rightEdge(objects, child.id)));
}

function nextName(objects: SceneObject[], type: ShapeType): string {
  const label = SHAPE_LABEL[type];
  const used = new Set(objects.filter((object) => object.type === type).map((object) => object.name));
  let index = 1;
  while (used.has(`${label} ${index}`)) index += 1;
  return `${label} ${index}`;
}

export function createProject(name = 'Senza titolo'): Project {
  const now = Date.now();
  return {
    version: 1,
    id: uid(),
    name,
    unit: 'cm',
    gridVisible: true,
    snapEnabled: true,
    snapStep: 10,
    objects: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function touchProject(project: Project, objects: SceneObject[]): Project {
  return { ...project, objects, updatedAt: Date.now() };
}

function draftSolid(objects: SceneObject[], type: SolidType): SceneObject {
  const solids = objects.filter((object) => object.type !== 'group').length;
  return blankObject({
    id: uid(),
    name: nextName(objects, type),
    type,
    ...DEFAULTS[type],
    color: COLOR_CYCLE[solids % COLOR_CYCLE.length] ?? COLOR_CYCLE[0],
  });
}

export function placeSolid(objects: SceneObject[], draft: SceneObject): SceneObject {
  const y = halfHeight(draft);
  const roots = objects.filter((object) => object.parentId === null);
  if (!roots.length) return { ...draft, position: [0, y, 0] };
  const right = Math.max(...roots.map((root) => rightEdge(objects, root.id)));
  return { ...draft, position: [right + 120 + spanX(draft) / 2, y, 0] };
}

export function addSolid(project: Project, type: SolidType): { project: Project; id: string } {
  const draft = placeSolid(project.objects, draftSolid(project.objects, type));
  return { project: touchProject(project, [...project.objects, draft]), id: draft.id };
}

export function withSize(
  object: SceneObject,
  patch: Partial<Pick<SceneObject, 'width' | 'height' | 'depth' | 'radius' | 'tube'>>,
): SceneObject {
  const bottom = object.position[1] - halfHeight(object);
  const next: SceneObject = { ...object, position: [...object.position] };
  if (patch.width != null) next.width = clampDim(patch.width);
  if (patch.height != null) next.height = clampDim(patch.height);
  if (patch.depth != null) next.depth = clampDim(patch.depth);
  if (patch.radius != null) next.radius = clampDim(patch.radius);
  if (patch.tube != null) next.tube = clampDim(patch.tube);
  next.position = [object.position[0], bottom + halfHeight(next), object.position[2]];
  return next;
}

export function withTransform(object: SceneObject, position: Vec3, rotation: Vec3, normalize: boolean): SceneObject {
  return {
    ...object,
    position: [clampPos(position[0]), clampPos(position[1]), clampPos(position[2])],
    rotation: normalize
      ? [normalizeDeg(rotation[0]), normalizeDeg(rotation[1]), normalizeDeg(rotation[2])]
      : [rotation[0], rotation[1], rotation[2]],
  };
}

export function bakeScale(object: SceneObject, scale: Vec3): SceneObject {
  const sx = Math.max(Math.abs(scale[0]), 1e-4);
  const sy = Math.max(Math.abs(scale[1]), 1e-4);
  const sz = Math.max(Math.abs(scale[2]), 1e-4);
  const next: SceneObject = { ...object, position: [...object.position] };
  switch (object.type) {
    case 'box':
    case 'plane':
      next.width = clampDim(object.width * sx);
      next.height = clampDim(object.height * sy);
      next.depth = clampDim(object.depth * sz);
      break;
    case 'cylinder':
    case 'cone':
      next.radius = clampDim(object.radius * ((sx + sz) / 2));
      next.height = clampDim(object.height * sy);
      break;
    case 'sphere':
      next.radius = clampDim(object.radius * ((sx + sy + sz) / 3));
      break;
    case 'torus': {
      const uniform = (sx + sy + sz) / 3;
      next.radius = clampDim(object.radius * uniform);
      next.tube = clampDim(object.tube * uniform);
      break;
    }
    case 'mesh':
      if (object.mesh) next.mesh = scaleMesh(object.mesh, sx, sy, sz);
      break;
    default:
      break;
  }
  return next;
}

export function scaleIsIdentity(scale: Vec3): boolean {
  return Math.abs(scale[0] - 1) < 1e-4 && Math.abs(scale[1] - 1) < 1e-4 && Math.abs(scale[2] - 1) < 1e-4;
}

export function collectWithDescendants(objects: SceneObject[], ids: string[]): Set<string> {
  const set = new Set(ids);
  let grew = true;
  while (grew) {
    grew = false;
    for (const object of objects) {
      if (object.parentId && set.has(object.parentId) && !set.has(object.id)) {
        set.add(object.id);
        grew = true;
      }
    }
  }
  return set;
}

export function removeObjects(objects: SceneObject[], ids: string[]): SceneObject[] {
  const drop = collectWithDescendants(objects, ids);
  return objects.filter((object) => !drop.has(object.id));
}

export function duplicateObjects(objects: SceneObject[], ids: string[]): { objects: SceneObject[]; newIds: string[] } | null {
  if (!ids.length) return null;
  const set = collectWithDescendants(objects, ids);
  const idMap = new Map<string, string>();
  for (const id of set) idMap.set(id, uid());

  let minX = Infinity;
  let maxX = -Infinity;
  for (const id of set) {
    const object = objects.find((item) => item.id === id);
    if (!object || object.type === 'group') continue;
    const x = worldPositionMm(objects, id)[0];
    const half = spanX(object) / 2;
    minX = Math.min(minX, x - half);
    maxX = Math.max(maxX, x + half);
  }
  const offset = Number.isFinite(minX) ? maxX - minX + 100 : 300;
  const copies: SceneObject[] = [];
  for (const id of set) {
    const object = objects.find((item) => item.id === id);
    if (!object) continue;
    const parentInSet = Boolean(object.parentId && set.has(object.parentId));
    copies.push({
      ...object,
      id: idMap.get(id) ?? uid(),
      name: parentInSet ? object.name : `${object.name} copia`,
      parentId: parentInSet ? idMap.get(object.parentId ?? '') ?? object.parentId : object.parentId,
      position: parentInSet
        ? [...object.position]
        : [object.position[0] + offset, object.position[1], object.position[2]],
      mesh: object.mesh ? { positions: object.mesh.positions.slice(), indices: object.mesh.indices.slice() } : undefined,
    });
  }
  const copyIds = new Set(copies.map((copy) => copy.id));
  const newIds = copies.filter((copy) => !copy.parentId || !copyIds.has(copy.parentId)).map((copy) => copy.id);
  return { objects: [...objects, ...copies], newIds };
}

export function groupObjects(objects: SceneObject[], ids: string[]): { objects: SceneObject[]; groupId: string } | null {
  const unique = [...new Set(ids)];
  if (unique.length < 2) return null;
  const selected = unique
    .map((id) => objects.find((object) => object.id === id))
    .filter((object): object is SceneObject => Boolean(object));
  if (selected.length < 2) return null;
  const parentId = selected[0]?.parentId ?? null;
  if (!selected.every((object) => object.parentId === parentId)) return null;
  const center: Vec3 = [0, 0, 0];
  for (const object of selected) {
    center[0] += object.position[0];
    center[1] += object.position[1];
    center[2] += object.position[2];
  }
  center[0] /= selected.length;
  center[1] /= selected.length;
  center[2] /= selected.length;
  const group = blankObject({
    id: uid(),
    name: nextName(objects, 'group'),
    type: 'group',
    parentId,
    position: center,
    color: '#8a867e',
  });
  const selectedIds = new Set(selected.map((object) => object.id));
  const next = objects.map((object) => {
    if (!selectedIds.has(object.id)) return object;
    return {
      ...object,
      parentId: group.id,
      position: [
        object.position[0] - center[0],
        object.position[1] - center[1],
        object.position[2] - center[2],
      ] as Vec3,
    };
  });
  next.push(group);
  return { objects: next, groupId: group.id };
}

export function ungroupObjects(objects: SceneObject[], groupId: string): SceneObject[] | null {
  const group = objects.find((object) => object.id === groupId);
  if (!group || group.type !== 'group') return null;
  const groupQuat = quatFromDeg(group.rotation);
  return objects
    .filter((object) => object.id !== groupId)
    .map((object) => {
      if (object.parentId !== groupId) return object;
      const local = new Vector3(object.position[0], object.position[1], object.position[2]).applyQuaternion(groupQuat);
      const worldQuat = groupQuat.clone().multiply(quatFromDeg(object.rotation));
      const euler = new Euler().setFromQuaternion(worldQuat, 'XYZ');
      return {
        ...object,
        parentId: group.parentId,
        position: [
          group.position[0] + local.x,
          group.position[1] + local.y,
          group.position[2] + local.z,
        ] as Vec3,
        rotation: [
          (euler.x * 180) / Math.PI,
          (euler.y * 180) / Math.PI,
          (euler.z * 180) / Math.PI,
        ] as Vec3,
      };
    });
}

function num(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asVec(value: unknown, fallback: Vec3): Vec3 {
  if (!Array.isArray(value) || value.length < 3) return fallback;
  return [num(value[0], fallback[0]), num(value[1], fallback[1]), num(value[2], fallback[2])];
}

const TYPES = new Set<ShapeType>(['box', 'cylinder', 'sphere', 'cone', 'torus', 'plane', 'mesh', 'group']);
const MATERIALS = new Set<MaterialKind>(['opaco', 'lucido', 'metallo']);

function sanitizeObject(raw: unknown): SceneObject | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Partial<SceneObject>;
  if (typeof data.type !== 'string' || !TYPES.has(data.type as ShapeType)) return null;
  const type = data.type as ShapeType;
  const defaults = type === 'group' || type === 'mesh' ? DEFAULTS.box : DEFAULTS[type];
  const color = typeof data.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(data.color) ? data.color : COLOR_CYCLE[0];
  return blankObject({
    id: typeof data.id === 'string' && data.id ? data.id : uid(),
    name: typeof data.name === 'string' && data.name.trim() ? data.name.trim().slice(0, 80) : SHAPE_LABEL[type],
    type,
    parentId: typeof data.parentId === 'string' ? data.parentId : null,
    position: asVec(data.position, vec()),
    rotation: asVec(data.rotation, vec()),
    width: num(data.width, defaults.width),
    height: num(data.height, defaults.height),
    depth: num(data.depth, defaults.depth),
    radius: num(data.radius, defaults.radius),
    tube: num(data.tube, defaults.tube),
    color,
    material: typeof data.material === 'string' && MATERIALS.has(data.material as MaterialKind)
      ? (data.material as MaterialKind)
      : 'opaco',
    mesh: sanitizeMesh((data as { mesh?: unknown }).mesh),
  });
}

function sanitizeMesh(raw: unknown): SceneObject['mesh'] {
  if (!raw || typeof raw !== 'object') return undefined;
  const data = raw as { positions?: unknown; indices?: unknown };
  if (!Array.isArray(data.positions) || !Array.isArray(data.indices)) return undefined;
  if (data.positions.length < 9 || data.positions.length % 3 !== 0) return undefined;
  if (data.indices.length < 3 || data.indices.length % 3 !== 0) return undefined;
  const positions = data.positions.map((value) => (typeof value === 'number' && Number.isFinite(value) ? value : 0));
  const vertexCount = positions.length / 3;
  const indices: number[] = [];
  for (const value of data.indices) {
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value >= vertexCount) return undefined;
    indices.push(value);
  }
  return { positions, indices };
}

function breakCycles(objects: SceneObject[]): SceneObject[] {
  const ids = new Set(objects.map((object) => object.id));
  return objects.map((object) => {
    if (object.parentId && !ids.has(object.parentId)) return { ...object, parentId: null };
    const seen = new Set<string>([object.id]);
    let parent = object.parentId;
    while (parent) {
      if (seen.has(parent)) return { ...object, parentId: null };
      seen.add(parent);
      parent = objects.find((item) => item.id === parent)?.parentId ?? null;
    }
    return object;
  });
}

export function sanitizeProject(input: unknown): Project | null {
  if (!input || typeof input !== 'object') return null;
  const data = input as Partial<Project>;
  if (data.version !== 1 || !Array.isArray(data.objects)) return null;
  const objects: SceneObject[] = [];
  const seen = new Set<string>();
  for (const raw of data.objects) {
    const object = sanitizeObject(raw);
    if (!object) return null;
    if (seen.has(object.id)) object.id = uid();
    seen.add(object.id);
    objects.push(object);
  }
  const rawUnit = (data as { unit?: string }).unit;
  const unit = rawUnit === 'um' || rawUnit === 'µm'
    ? 'µm'
    : rawUnit === 'nm' || rawUnit === 'mm' || rawUnit === 'cm' || rawUnit === 'm'
      ? rawUnit
      : 'cm';
  const now = Date.now();
  return {
    version: 1,
    id: typeof data.id === 'string' && data.id ? data.id : uid(),
    name: typeof data.name === 'string' && data.name.trim() ? data.name.trim().slice(0, 80) : 'Senza titolo',
    unit,
    gridVisible: data.gridVisible !== false,
    snapEnabled: data.snapEnabled !== false,
    snapStep: num(data.snapStep, 10) || 10,
    objects: breakCycles(objects),
    createdAt: num(data.createdAt, now),
    updatedAt: num(data.updatedAt, now),
  };
}

export function parseProjectFile(text: string): Project | null {
  try {
    return sanitizeProject(JSON.parse(text));
  } catch {
    return null;
  }
}

export function sameParent(objects: SceneObject[], ids: string[]): boolean {
  const selected = ids
    .map((id) => objects.find((object) => object.id === id))
    .filter((object): object is SceneObject => Boolean(object));
  if (selected.length < 2) return false;
  const parentId = selected[0]?.parentId ?? null;
  return selected.every((object) => object.parentId === parentId);
}
