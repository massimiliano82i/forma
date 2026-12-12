import { describe, expect, it } from 'vitest';
import { addSolid, createProject } from './model';
import { exportOBJ, exportSTL } from './export';
import { measureMillimeters } from './scene';

function stlBounds(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  const count = view.getUint32(80, true);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let triangle = 0; triangle < count; triangle += 1) {
    const base = 84 + triangle * 50;
    for (let vertex = 0; vertex < 3; vertex += 1) {
      for (let axis = 0; axis < 3; axis += 1) {
        const value = view.getFloat32(base + 12 + vertex * 12 + axis * 4, true);
        min[axis] = Math.min(min[axis] ?? Infinity, value);
        max[axis] = Math.max(max[axis] ?? -Infinity, value);
      }
    }
  }
  return { count, min, max };
}

describe('export', () => {
  it('writes a binary STL in millimeters', async () => {
    const project = addSolid(createProject(), 'box').project;
    const buffer = await exportSTL(project.objects);
    const bounds = stlBounds(buffer);
    expect(bounds.count).toBe(12);
    expect((bounds.max[0] ?? 0) - (bounds.min[0] ?? 0)).toBeCloseTo(800, 0);
    expect((bounds.max[1] ?? 0) - (bounds.min[1] ?? 0)).toBeCloseTo(600, 0);
    expect((bounds.max[2] ?? 0) - (bounds.min[2] ?? 0)).toBeCloseTo(400, 0);
    expect(bounds.min[1] ?? 0).toBeCloseTo(0, 0);
  });

  it('writes an OBJ with vertices', async () => {
    const project = addSolid(createProject(), 'sphere').project;
    const obj = exportOBJ(project.objects);
    expect(obj).toContain('v ');
    expect(measureMillimeters(project.objects)?.x).toBeGreaterThan(400);
  });

  it('keeps a one-nanometer vertex offset in the OBJ', () => {
    const project = addSolid(createProject(), 'box').project;
    const object = project.objects[0];
    if (!object) throw new Error('missing');
    const mesh = {
      positions: [400.000001, 0, 0, -400, 0, 0, 0, 300, 0, 0, -300, 0],
      indices: [0, 2, 1, 0, 1, 3],
    };
    const obj = exportOBJ([{ ...object, type: 'mesh', mesh }]);
    expect(obj).toContain('400.000001');
  });
});
