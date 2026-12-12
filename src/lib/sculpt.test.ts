import { describe, expect, it } from 'vitest';
import { addSolid, createProject } from './model';
import { groupFaces, isManifold, meshFromObject, signedVolume } from './mesh';
import { sculptDab, triangleCount } from './sculpt';

function box() {
  const object = addSolid(createProject(), 'box').project.objects[0];
  if (!object) throw new Error('missing box');
  return meshFromObject(object);
}

function topCenter(mesh: ReturnType<typeof box>) {
  const faces = groupFaces(mesh);
  const top = faces.reduce((best, face) => (face.normal[1] > best.normal[1] ? face : best));
  const center: [number, number, number] = [0, 0, 0];
  for (const vertex of top.vertices) {
    center[0] += mesh.positions[vertex * 3] ?? 0;
    center[1] += mesh.positions[vertex * 3 + 1] ?? 0;
    center[2] += mesh.positions[vertex * 3 + 2] ?? 0;
  }
  center[0] /= top.vertices.length;
  center[1] /= top.vertices.length;
  center[2] /= top.vertices.length;
  return { center, normal: top.normal };
}

describe('sculpt brushes', () => {
  it('adds triangles under the brush and stays closed', () => {
    const mesh = box();
    const { center, normal } = topCenter(mesh);
    const next = sculptDab(mesh, {
      brush: 'draw',
      center,
      normal,
      radius: 80,
      strength: 0.5,
      softness: 0.6,
      signed: 1,
      grab: [0, 0, 0],
      mirror: 'off',
    });
    expect(triangleCount(next)).toBeGreaterThan(triangleCount(mesh));
    expect(isManifold(next)).toBe(true);
    expect(signedVolume(next)).toBeGreaterThan(signedVolume(mesh));
  });

  it('inflates, smooths, flattens, pinches and grabs', () => {
    const mesh = box();
    const { center, normal } = topCenter(mesh);
    const base = { center, normal, radius: 70, strength: 0.8, softness: 0.4, signed: 0, grab: [0, 0, 0] as [number, number, number], mirror: 'off' as const };
    const inflated = sculptDab(mesh, { ...base, brush: 'inflate' });
    expect(signedVolume(inflated)).toBeGreaterThan(signedVolume(mesh));
    const smoothed = sculptDab(inflated, { ...base, brush: 'smooth' });
    expect(isManifold(smoothed)).toBe(true);
    const flat = sculptDab(inflated, { ...base, brush: 'flatten' });
    expect(isManifold(flat)).toBe(true);
    const pinched = sculptDab(inflated, { ...base, brush: 'pinch' });
    expect(isManifold(pinched)).toBe(true);
    const grabbed = sculptDab(mesh, { ...base, brush: 'grab', grab: [0, 15, 0] });
    expect(signedVolume(grabbed)).not.toBeCloseTo(signedVolume(mesh), 0);
    expect(isManifold(grabbed)).toBe(true);
  });

  it('mirrors a stroke to the other side', () => {
    const mesh = box();
    const { center, normal } = topCenter(mesh);
    const shifted: [number, number, number] = [center[0] + 120, center[1], center[2]];
    const next = sculptDab(mesh, {
      brush: 'inflate',
      center: shifted,
      normal,
      radius: 60,
      strength: 1,
      softness: 0.5,
      signed: 0,
      grab: [0, 0, 0],
      mirror: 'x',
    });
    const left = maxY(next, -1);
    const right = maxY(next, 1);
    expect(left).toBeGreaterThan(300);
    expect(right).toBeGreaterThan(300);
  });
});

function maxY(mesh: ReturnType<typeof box>, side: number): number {
  let best = -Infinity;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const x = mesh.positions[i] ?? 0;
    if (side < 0 && x > -20) continue;
    if (side > 0 && x < 20) continue;
    best = Math.max(best, mesh.positions[i + 1] ?? 0);
  }
  return best;
}
