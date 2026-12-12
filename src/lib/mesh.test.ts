import { describe, expect, it } from 'vitest';
import { addSolid, createProject } from './model';
import { booleanObjects } from './csg';
import {
  chamferVertices,
  faceOfTriangle,
  groupFaces,
  isManifold,
  meshBounds,
  meshFromObject,
  moveVertices,
  pushVertices,
  roundMesh,
  setVertex,
  signedVolume,
  subdivideMesh,
} from './mesh';
import { GROUND_PLANE, embedOnPlane, extrudeProfile, rectanglePoints } from './sketch';

function boxMesh() {
  const project = addSolid(createProject(), 'box').project;
  const object = project.objects[0];
  if (!object) throw new Error('missing box');
  return meshFromObject(object);
}

describe('editable meshes', () => {
  it('welds a box into eight corners and a closed solid', () => {
    const mesh = boxMesh();
    expect(mesh.positions.length / 3).toBe(8);
    expect(isManifold(mesh)).toBe(true);
    expect(signedVolume(mesh)).toBeCloseTo(800 * 600 * 400, -2);
    const bounds = meshBounds(mesh);
    expect(bounds.max[1] - bounds.min[1]).toBeCloseTo(600, 1);
  });

  it('moves a vertex and the solid follows', () => {
    const mesh = boxMesh();
    const moved = setVertex(mesh, 0, [
      (mesh.positions[0] ?? 0) + 150,
      mesh.positions[1] ?? 0,
      mesh.positions[2] ?? 0,
    ]);
    expect(moved.positions[0]).toBeCloseTo((mesh.positions[0] ?? 0) + 150, 3);
    expect(meshBounds(moved).max[0] - meshBounds(moved).min[0]).toBeGreaterThan(800);
  });

  it('push/pulls the top face along its normal', () => {
    const mesh = boxMesh();
    const faces = groupFaces(mesh);
    const top = faces.reduce((best, face) => (face.normal[1] > best.normal[1] ? face : best));
    expect(top.normal[1]).toBeGreaterThan(0.9);
    const pulled = pushVertices(mesh, top.vertices, top.normal, 200);
    expect(meshBounds(pulled).max[1] - meshBounds(pulled).min[1]).toBeCloseTo(800, 1);
    expect(signedVolume(pulled)).toBeGreaterThan(signedVolume(mesh));
    expect(isManifold(pulled)).toBe(true);
    const hit = faceOfTriangle(mesh, top.triangles[0] ?? 0);
    expect(hit?.vertices.length).toBe(top.vertices.length);
  });

  it('extrudes a rectangle into a solid of the requested size', () => {
    const profile = extrudeProfile(rectanglePoints(1000, 400), 250);
    if (!profile) throw new Error('extrude failed');
    const placed = embedOnPlane(profile, GROUND_PLANE);
    const bounds = meshBounds(placed.mesh);
    expect(bounds.max[0] - bounds.min[0]).toBeCloseTo(1000, 0);
    expect(bounds.max[1] - bounds.min[1]).toBeCloseTo(250, 0);
    expect(bounds.max[2] - bounds.min[2]).toBeCloseTo(400, 0);
    expect(isManifold(placed.mesh)).toBe(true);
    expect(signedVolume(placed.mesh)).toBeGreaterThan(0);
  });

  it('subtracts overlapping mesh boxes', () => {
    const base = addSolid(createProject(), 'box').project.objects[0];
    if (!base) throw new Error('missing');
    const a = { ...base, type: 'mesh' as const, mesh: meshFromObject(base), position: [0, 300, 0] as [number, number, number] };
    const b = {
      ...base,
      id: 'b',
      type: 'mesh' as const,
      mesh: meshFromObject({ ...base, width: 300, height: 300, depth: 300 }),
      position: [100, 300, 0] as [number, number, number],
    };
    const result = booleanObjects(a, b, 'subtract');
    expect(result).not.toBeNull();
    expect((result?.indices.length ?? 0)).toBeGreaterThan(12);
  });

  it('subtracts an extruded profile from a box', () => {
    const profile = extrudeProfile(rectanglePoints(400, 300), 200);
    if (!profile) throw new Error('profile');
    const placed = embedOnPlane(profile, GROUND_PLANE);
    const box = addSolid(createProject(), 'box').project.objects[0];
    if (!box) throw new Error('box');
    const extrusion = {
      ...box,
      id: 'extrusion',
      type: 'mesh' as const,
      mesh: placed.mesh,
      position: [100, 300, 0] as [number, number, number],
      rotation: [0, 0, 0] as [number, number, number],
    };
    const base = { ...box, type: 'mesh' as const, mesh: meshFromObject(box) };
    expect(isManifold(placed.mesh)).toBe(true);
    expect(booleanObjects(base, extrusion, 'subtract')?.indices.length ?? 0).toBeGreaterThan(12);
    expect(booleanObjects(base, extrusion, 'subtract')?.indices.length ?? 0).toBeGreaterThan(12);
  });

  it('subtracts from a box after a vertex move and a push', () => {
    let mesh = boxMesh();
    mesh = setVertex(mesh, 0, [(mesh.positions[0] ?? 0) + 120, mesh.positions[1] ?? 0, mesh.positions[2] ?? 0]);
    const top = groupFaces(mesh).reduce((best, face) => (face.normal[1] > best.normal[1] ? face : best));
    mesh = pushVertices(mesh, top.vertices, top.normal, 200);
    const baseObject = addSolid(createProject(), 'box').project.objects[0];
    if (!baseObject) throw new Error('missing');
    const base = { ...baseObject, type: 'mesh' as const, mesh };
    const tool = {
      ...base,
      id: 'tool',
      mesh: meshFromObject({ ...baseObject, width: 300, height: 300, depth: 300 }),
      position: [100, 300, 0] as [number, number, number],
    };
    const result = booleanObjects(base, tool, 'subtract');
    expect(result).not.toBeNull();
    expect(result?.indices.length ?? 0).toBeGreaterThan(36);
  });

  it('subtracts one box from another', () => {
    const project = addSolid(createProject(), 'box').project;
    const base = project.objects[0];
    if (!base) throw new Error('missing base');
    const tool = {
      ...base,
      id: 'tool',
      position: [0, 500, 0] as [number, number, number],
      width: 300,
      height: 400,
      depth: 300,
    };
    const result = booleanObjects(base, tool, 'subtract');
    if (!result) throw new Error('boolean failed');
    expect(result.indices.length).toBeGreaterThan(12);
    expect(Math.abs(signedVolume(result))).toBeLessThan(Math.abs(signedVolume(meshFromObject(base))));
  });

  it('chamfers corners, subdivides and smooths without opening the solid', () => {
    const mesh = boxMesh();
    const cut = chamferVertices(mesh, 40);
    expect(isManifold(cut)).toBe(true);
    expect(Math.abs(signedVolume(cut))).toBeLessThan(Math.abs(signedVolume(mesh)));
    const smooth = roundMesh(mesh);
    expect(isManifold(smooth)).toBe(true);
    expect(smooth.indices.length).toBeGreaterThan(mesh.indices.length);
    expect(subdivideMesh(mesh).indices.length).toBe(mesh.indices.length * 4);
  });

  it('moves several vertices together', () => {
    const mesh = boxMesh();
    const moved = moveVertices(mesh, [0, 1], [0, 25, 0]);
    expect(moved.positions[1]).toBeCloseTo((mesh.positions[1] ?? 0) + 25, 3);
    expect(moved.positions[4]).toBeCloseTo((mesh.positions[4] ?? 0) + 25, 3);
  });
});
