import * as THREE from 'three';
import type { BoundsMm, SceneObject } from '../types';
import { toBufferGeometry } from './mesh';
import { materialValues } from './palette';
import { mmToMeters } from './units';

export function makeGeometry(object: SceneObject): THREE.BufferGeometry {
  if (object.type === 'mesh' && object.mesh) return toBufferGeometry(object.mesh);
  const m = mmToMeters;
  switch (object.type) {
    case 'box':
    case 'plane':
      return new THREE.BoxGeometry(Math.max(m(object.width), 1e-5), Math.max(m(object.height), 1e-5), Math.max(m(object.depth), 1e-5));
    case 'cylinder':
      return new THREE.CylinderGeometry(Math.max(m(object.radius), 1e-5), Math.max(m(object.radius), 1e-5), Math.max(m(object.height), 1e-5), 48);
    case 'sphere':
      return new THREE.SphereGeometry(Math.max(m(object.radius), 1e-5), 40, 28);
    case 'cone':
      return new THREE.ConeGeometry(Math.max(m(object.radius), 1e-5), Math.max(m(object.height), 1e-5), 48);
    case 'torus': {
      const geometry = new THREE.TorusGeometry(Math.max(m(object.radius), 1e-5), Math.max(m(object.tube), 1e-5), 18, 48);
      geometry.rotateX(Math.PI / 2);
      return geometry;
    }
    default:
      return new THREE.BoxGeometry(0.001, 0.001, 0.001);
  }
}

export function disposeObject(object: THREE.Object3D) {
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const material = mesh.material;
    if (Array.isArray(material)) material.forEach((item) => item.dispose());
    else material?.dispose();
  });
}

export function buildSceneGroup(objects: SceneObject[], onlyIds?: Set<string>): THREE.Group {
  const byParent = new Map<string | null, SceneObject[]>();
  for (const object of objects) {
    const list = byParent.get(object.parentId) ?? [];
    list.push(object);
    byParent.set(object.parentId, list);
  }
  const root = new THREE.Group();
  const add = (parent: THREE.Object3D, parentId: string | null) => {
    for (const object of byParent.get(parentId) ?? []) {
      const group = new THREE.Group();
      group.name = object.name;
      group.userData.id = object.id;
      group.position.set(mmToMeters(object.position[0]), mmToMeters(object.position[1]), mmToMeters(object.position[2]));
      group.rotation.set(
        (object.rotation[0] * Math.PI) / 180,
        (object.rotation[1] * Math.PI) / 180,
        (object.rotation[2] * Math.PI) / 180,
      );
      if (object.type !== 'group' && (!onlyIds || onlyIds.has(object.id))) {
        const mesh = new THREE.Mesh(makeGeometry(object), new THREE.MeshStandardMaterial({
          color: object.color,
          ...materialValues(object.material),
        }));
        mesh.name = object.name;
        mesh.userData.id = object.id;
        group.add(mesh);
      }
      parent.add(group);
      add(group, object.id);
    }
  };
  add(root, null);
  root.updateMatrixWorld(true);
  return root;
}

export function measureMillimeters(objects: SceneObject[], onlyIds?: Set<string>): BoundsMm | null {
  if (!objects.some((object) => object.type !== 'group' && (!onlyIds || onlyIds.has(object.id)))) return null;
  const root = buildSceneGroup(objects, onlyIds);
  const box = new THREE.Box3().setFromObject(root);
  disposeObject(root);
  if (box.isEmpty()) return null;
  const size = box.getSize(new THREE.Vector3());
  return { x: size.x * 1000, y: size.y * 1000, z: size.z * 1000 };
}

export function buildGridGeometry(minorColor: string, majorColor: string): THREE.BufferGeometry {
  const size = 10;
  const minor = 0.1;
  const major = 1;
  const positions: number[] = [];
  const colors: number[] = [];
  const faint = new THREE.Color(minorColor);
  const strong = new THREE.Color(majorColor);
  const steps = Math.round(size / minor);
  const half = size / 2;
  for (let i = 0; i <= steps; i += 1) {
    const coordinate = -half + i * minor;
    const isMajor = Math.abs(coordinate / major - Math.round(coordinate / major)) < 1e-3;
    const color = isMajor ? strong : faint;
    positions.push(-half, 0, coordinate, half, 0, coordinate, coordinate, 0, -half, coordinate, 0, half);
    for (let n = 0; n < 4; n += 1) colors.push(color.r, color.g, color.b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}
