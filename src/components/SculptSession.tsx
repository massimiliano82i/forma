import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { Vec3 } from '../types';
import { useStore } from '../store';
import { objectQuaternion, worldToLocal } from '../lib/mesh';

export function SculptSession() {
  const sculptId = useStore((state) => state.sculptId);
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const get = useThree((state) => state.get);

  useEffect(() => {
    if (!sculptId) return undefined;
    const canvas = gl.domElement;
    const raycaster = new THREE.Raycaster();
    let stroking = false;
    let lastY = 0;
    let lastLocal: Vec3 | null = null;
    let lastNormal: Vec3 = [0, 1, 0];
    let lastDab = 0;

    const orbit = () => get().controls as { enabled: boolean } | null;

    const pick = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      raycaster.setFromCamera(new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      ), camera);
      const hits = raycaster.intersectObjects(scene.children, true);
      return hits.find((hit) => hit.object.userData?.id === sculptId && hit.face) ?? null;
    };

    const dab = (center: Vec3, normal: Vec3, signed: number, grab: Vec3) => {
      useStore.getState().dabSculpt({ center, normal, signed, grab });
    };

    const down = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      const target = event.target as Node | null;
      if (!canvas.closest('.viewport')?.contains(target)) return;
      const hit = pick(event);
      if (!hit?.face) return;
      const object = useStore.getState().project.objects.find((item) => item.id === sculptId);
      if (!object) return;
      event.preventDefault();
      const controls = orbit();
      if (controls) controls.enabled = false;
      stroking = true;
      lastY = event.clientY;
      lastLocal = worldToLocal(object, [hit.point.x * 1000, hit.point.y * 1000, hit.point.z * 1000]);
      const worldNormal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      const local = new THREE.Vector3(worldNormal.x, worldNormal.y, worldNormal.z)
        .applyQuaternion(objectQuaternion(object).invert())
        .normalize();
      lastNormal = [local.x, local.y, local.z];
      useStore.getState().beginSculptStroke();
      dab(lastLocal, lastNormal, 0.4, [0, 0, 0]);
      lastDab = performance.now();
    };

    const move = (event: PointerEvent) => {
      if (!stroking || !lastLocal) return;
      const now = performance.now();
      if (now - lastDab < 32) return;
      lastDab = now;
      const object = useStore.getState().project.objects.find((item) => item.id === sculptId);
      if (!object) return;
      const signed = (lastY - event.clientY) / 42;
      lastY = event.clientY;
      const hit = pick(event);
      let center = lastLocal;
      let normal = lastNormal;
      if (hit?.face) {
        center = worldToLocal(object, [hit.point.x * 1000, hit.point.y * 1000, hit.point.z * 1000]);
        const worldNormal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
        const local = new THREE.Vector3(worldNormal.x, worldNormal.y, worldNormal.z)
          .applyQuaternion(objectQuaternion(object).invert())
          .normalize();
        normal = [local.x, local.y, local.z];
      }
      const grab: Vec3 = [center[0] - lastLocal[0], center[1] - lastLocal[1], center[2] - lastLocal[2]];
      lastLocal = center;
      lastNormal = normal;
      dab(center, normal, signed, grab);
    };

    const up = () => {
      if (!stroking) return;
      stroking = false;
      lastLocal = null;
      const controls = orbit();
      if (controls) controls.enabled = true;
      useStore.getState().endSculptStroke();
    };

    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      const controls = orbit();
      if (controls) controls.enabled = true;
    };
  }, [camera, get, gl, scene, sculptId]);

  return null;
}
