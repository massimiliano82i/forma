import * as THREE from 'three';
import { ADDITION, Brush, Evaluator, INTERSECTION, SUBTRACTION } from 'three-bvh-csg';
import type { BooleanOp, MeshData, SceneObject } from '../types';
import { meshFromBufferGeometry, meshFromObject, objectQuaternion, orientOutward, toBufferGeometry } from './mesh';

const OPS = {
  union: ADDITION,
  subtract: SUBTRACTION,
  intersect: INTERSECTION,
} as const;

function brushFrom(object: SceneObject): Brush {
  const geometry = toBufferGeometry(orientOutward(meshFromObject(object)));
  geometry.computeVertexNormals();
  const brush = new Brush(geometry);
  brush.position.set(object.position[0] / 1000, object.position[1] / 1000, object.position[2] / 1000);
  brush.quaternion.copy(objectQuaternion(object));
  brush.updateMatrixWorld(true);
  return brush;
}

export function booleanObjects(base: SceneObject, tool: SceneObject, operation: BooleanOp): MeshData | null {
  const a = brushFrom(base);
  const b = brushFrom(tool);
  const evaluator = new Evaluator();
  evaluator.useGroups = false;
  evaluator.attributes = ['position', 'normal'];
  const result = evaluator.evaluate(a, b, OPS[operation]);
  const geometry = result.geometry;
  const position = geometry.getAttribute('position');
  if (!position || position.count < 3) return null;
  const mesh = meshFromBufferGeometry(geometry);
  a.geometry.dispose();
  b.geometry.dispose();
  geometry.dispose();
  if (mesh.indices.length < 3) return null;
  return mesh;
}

export function geometryToMeshData(geometry: THREE.BufferGeometry): MeshData {
  return meshFromBufferGeometry(geometry);
}
