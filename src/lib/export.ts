import * as THREE from 'three';
import type { SceneObject } from '../types';
import { meshFromObject, objectQuaternion } from './mesh';
import { buildSceneGroup, disposeObject } from './scene';

function asBuffer(data: ArrayBuffer | DataView | string): ArrayBuffer {
  if (typeof data === 'string') {
    const encoded = new TextEncoder().encode(data);
    return encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength) as ArrayBuffer;
  }
  if (data instanceof ArrayBuffer) return data;
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
}

function scaledRoot(objects: SceneObject[], scale: number): import('three').Group {
  const root = buildSceneGroup(objects);
  root.scale.setScalar(scale);
  root.updateMatrixWorld(true);
  return root;
}

export async function exportSTL(objects: SceneObject[]): Promise<ArrayBuffer> {
  const { STLExporter } = await import('three/addons/exporters/STLExporter.js');
  const root = scaledRoot(objects, 1000);
  try {
    const parsed = new STLExporter().parse(root, { binary: true });
    return asBuffer(parsed as ArrayBuffer | DataView);
  } finally {
    disposeObject(root);
  }
}

function formatMm(value: number): string {
  const text = value.toFixed(9);
  return text.replace(/\.?0+$/, '') || '0';
}

/** OBJ in millimeters, written from float64 coordinates so 1 nm survives. */
export function exportOBJ(objects: SceneObject[]): string {
  const lines = ['# Forma', '# unità: mm'];
  let offset = 1;
  const walk = (parentId: string | null, parent: THREE.Matrix4) => {
    for (const object of objects) {
      if (object.parentId !== parentId) continue;
      const local = new THREE.Matrix4().compose(
        new THREE.Vector3(object.position[0], object.position[1], object.position[2]),
        objectQuaternion(object),
        new THREE.Vector3(1, 1, 1),
      );
      const world = parent.clone().multiply(local);
      if (object.type !== 'group') {
        const mesh = meshFromObject(object);
        const vector = new THREE.Vector3();
        for (let i = 0; i < mesh.positions.length; i += 3) {
          vector.set(mesh.positions[i] ?? 0, mesh.positions[i + 1] ?? 0, mesh.positions[i + 2] ?? 0).applyMatrix4(world);
          lines.push(`v ${formatMm(vector.x)} ${formatMm(vector.y)} ${formatMm(vector.z)}`);
        }
        for (let i = 0; i < mesh.indices.length; i += 3) {
          const a = (mesh.indices[i] ?? 0) + offset;
          const b = (mesh.indices[i + 1] ?? 0) + offset;
          const c = (mesh.indices[i + 2] ?? 0) + offset;
          lines.push(`f ${a} ${b} ${c}`);
        }
        offset += mesh.positions.length / 3;
      }
      walk(object.id, world);
    }
  };
  walk(null, new THREE.Matrix4());
  return lines.join('\n');
}

export async function exportGLB(objects: SceneObject[]): Promise<ArrayBuffer> {
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  const root = buildSceneGroup(objects);
  try {
    const exporter = new GLTFExporter();
    const result = await new Promise<ArrayBuffer>((resolve, reject) => {
      exporter.parse(root, (data) => resolve(data as ArrayBuffer), reject, { binary: true });
    });
    return result;
  } finally {
    disposeObject(root);
  }
}
