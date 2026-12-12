import { describe, expect, it } from 'vitest';
import {
  addSolid,
  bakeScale,
  createProject,
  groupObjects,
  parseProjectFile,
  ungroupObjects,
  withSize,
  worldPositionMm,
} from './model';
import { blankForTest } from './model.test.helpers';
import type { SceneObject } from '../types';

describe('model', () => {
  it('places a box on the floor and the next one beside it', () => {
    const first = addSolid(createProject(), 'box');
    const box = first.project.objects[0];
    expect(box?.position[1]).toBe(300);
    expect(box?.position[0]).toBe(0);
    const second = addSolid(first.project, 'box');
    expect(second.project.objects[1]?.position[0]).toBe(920);
  });

  it('keeps the base still when the height changes', () => {
    const project = addSolid(createProject(), 'box').project;
    const box = project.objects[0];
    if (!box) throw new Error('missing box');
    const taller = withSize(box, { height: 800 });
    expect(taller.height).toBe(800);
    expect(taller.position[1]).toBe(400);
    expect(taller.position[1] - taller.height / 2).toBe(0);
  });

  it('bakes a scale into the width without moving the center', () => {
    const project = addSolid(createProject(), 'box').project;
    const box = project.objects[0];
    if (!box) throw new Error('missing box');
    const scaled = bakeScale(box, [2, 1, 1]);
    expect(scaled.width).toBe(1600);
    expect(scaled.position).toEqual(box.position);
  });

  it('groups and ungroups without moving the world position', () => {
    const child = blankForTest({
      id: 'child',
      name: 'Cubo',
      type: 'box',
      parentId: 'group',
      position: [100, 0, 0],
      width: 10,
      height: 10,
      depth: 10,
    });
    const group: SceneObject = blankForTest({
      id: 'group',
      name: 'Gruppo',
      type: 'group',
      position: [0, 0, 0],
      rotation: [0, 90, 0],
    });
    const objects = [group, child];
    const world = worldPositionMm(objects, 'child');
    expect(world[0]).toBeCloseTo(0, 3);
    expect(world[2]).toBeCloseTo(-100, 3);
    const flat = ungroupObjects(objects, 'group');
    if (!flat) throw new Error('ungroup failed');
    const again = worldPositionMm(flat, 'child');
    expect(again[0]).toBeCloseTo(world[0], 3);
    expect(again[1]).toBeCloseTo(world[1], 3);
    expect(again[2]).toBeCloseTo(world[2], 3);
    expect(flat.find((object) => object.id === 'child')?.parentId).toBeNull();
  });

  it('builds a group around the centroid', () => {
    const project = addSolid(addSolid(createProject(), 'box').project, 'sphere').project;
    const ids = project.objects.map((object) => object.id);
    const before = worldPositionMm(project.objects, ids[0] ?? '');
    const grouped = groupObjects(project.objects, ids);
    if (!grouped) throw new Error('group failed');
    const child = grouped.objects.find((object) => object.id === ids[0]);
    if (!child) throw new Error('missing child');
    const after = worldPositionMm(grouped.objects, child.id);
    expect(after[0]).toBeCloseTo(before[0], 3);
    expect(after[1]).toBeCloseTo(before[1], 3);
    expect(after[2]).toBeCloseTo(before[2], 3);
  });

  it('rejects a file that is not a Forma project', () => {
    expect(parseProjectFile('{')).toBeNull();
    expect(parseProjectFile('{"version":2,"objects":[]}')).toBeNull();
    const project = parseProjectFile(JSON.stringify({
      version: 1,
      name: 'Muro',
      unit: 'cm',
      objects: [{
        id: 'muro',
        name: 'Muro',
        type: 'box',
        position: [0, 500, 0],
        rotation: [0, 0, 0],
        width: 1000,
        height: 1000,
        depth: 200,
      }],
    }));
    expect(project?.name).toBe('Muro');
    expect(project?.objects[0]?.width).toBe(1000);
  });
});
