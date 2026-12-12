import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { OrbitControls as OrbitControlsImpl } from 'three/addons/controls/OrbitControls.js';
import * as THREE from 'three';
import type { Vec3 } from '../types';
import { useStore } from '../store';
import { toBufferGeometry } from '../lib/mesh';
import {
  GROUND_PLANE,
  circleOnPlane,
  embedOnPlane,
  extrudeProfile,
  planeFromNormal,
  profileFromCorners,
  toPlane,
  type PlaneFrame,
} from '../lib/sketch';
import { faceOfTriangle, localToWorld, vertexCentroid, worldNormal } from '../lib/mesh';

function activePlane(): PlaneFrame {
  const state = useStore.getState();
  if (state.sketchPlane === 'face') {
    const object = state.project.objects.find((item) => item.id === state.editId);
    if (object?.mesh && state.pickedTriangles.length) {
      const face = faceOfTriangle(object.mesh, state.pickedTriangles[0] ?? 0);
      if (face) {
        return planeFromNormal(
          localToWorld(object, vertexCentroid(object.mesh, face.vertices)),
          worldNormal(object, face.normal),
        );
      }
    }
  }
  return GROUND_PLANE;
}

function snapPoint(point: Vec3): Vec3 {
  const state = useStore.getState();
  if (!state.project.snapEnabled) return point;
  const step = state.project.snapStep;
  return [
    Math.round(point[0] / step) * step,
    Math.round(point[1] / step) * step,
    Math.round(point[2] / step) * step,
  ];
}

export function SketchLayer() {
  const tool = useStore((state) => state.sketchTool);
  const anchor = useStore((state) => state.sketchAnchor);
  const current = useStore((state) => state.sketchCurrent);
  const points = useStore((state) => state.sketchPoints);
  const cursor = useStore((state) => state.sketchCursor);
  const height = useStore((state) => state.sketchHeight);
  const closed = useStore((state) => state.sketchClosed);
  const planeMode = useStore((state) => state.sketchPlane);
  const get = useThree((state) => state.get);

  useEffect(() => {
    const controls = get().controls as OrbitControlsImpl | null;
    if (!controls || !tool) return undefined;
    const previousRotate = controls.enableRotate;
    const previousLeft = controls.mouseButtons.LEFT;
    const previousOne = controls.touches.ONE;
    controls.enableRotate = false;
    controls.mouseButtons.LEFT = -1 as unknown as typeof previousLeft;
    controls.touches.ONE = -1 as unknown as typeof previousOne;
    return () => {
      controls.enableRotate = previousRotate;
      controls.mouseButtons.LEFT = previousLeft;
      controls.touches.ONE = previousOne;
    };
  }, [get, tool]);

  useFrame(() => {
    if (!tool) return;
    const controls = get().controls as OrbitControlsImpl | null;
    if (!controls) return;
    controls.enableRotate = false;
  });

  const preview = useMemo(() => {
    if (!tool) return null;
    const plane = activePlane();
    let profile: [number, number][] | null = null;
    if (tool === 'rectangle' && anchor && current) profile = profileFromCorners(anchor, current, plane);
    if (tool === 'circle' && anchor && current) profile = circleOnPlane(anchor, current, plane);
    if (tool === 'polyline' && points.length >= 3 && (closed || cursor)) {
      const world = closed || !cursor ? points : [...points, cursor];
      if (world.length >= 3) profile = world.map((point) => toPlane(point, plane));
    }
    if (!profile) return null;
    const mesh = extrudeProfile(profile, height || 1);
    if (!mesh) return null;
    return embedOnPlane(mesh, plane);
  }, [anchor, closed, current, cursor, height, planeMode, points, tool]);

  const geometry = useMemo(() => (preview ? toBufferGeometry(preview.mesh) : null), [preview]);
  useEffect(() => () => geometry?.dispose(), [geometry]);

  if (!tool) return null;
  const plane = activePlane();
  const quaternion = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(plane.normal[0], plane.normal[1], plane.normal[2]),
  );

  const onDown = (event: { stopPropagation: () => void; point: THREE.Vector3; nativeEvent: PointerEvent }) => {
    event.stopPropagation();
    const point = snapPoint([event.point.x * 1000, event.point.y * 1000, event.point.z * 1000]);
    const state = useStore.getState();
    if (tool === 'polyline') {
      const first = state.sketchPoints[0];
      if (first && state.sketchPoints.length >= 3 && Math.hypot(point[0] - first[0], point[1] - first[1], point[2] - first[2]) < Math.max(state.project.snapStep * 2, 40)) {
        state.closeSketch();
        return;
      }
      state.addSketchPoint(point);
      return;
    }
    state.setSketchAnchor(point);
    const move = (ev: PointerEvent) => {
      const hit = pointerOnPlane(ev, plane, get().camera, get().gl.domElement);
      if (hit) useStore.getState().setSketchCurrent(snapPoint(hit));
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      const hit = pointerOnPlane(ev, plane, get().camera, get().gl.domElement);
      if (hit) useStore.getState().setSketchCurrent(snapPoint(hit));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <>
      <mesh
        position={[plane.origin[0] / 1000, plane.origin[1] / 1000, plane.origin[2] / 1000]}
        quaternion={quaternion}
        onPointerDown={onDown}
        onPointerMove={(event) => {
          const point = snapPoint([event.point.x * 1000, event.point.y * 1000, event.point.z * 1000]);
          if (tool === 'polyline') useStore.getState().setSketchCursor(point);
        }}
      >
        <planeGeometry args={[80, 80]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {geometry && preview && (
        <mesh
          geometry={geometry}
          position={[preview.position[0] / 1000, preview.position[1] / 1000, preview.position[2] / 1000]}
        >
          <meshStandardMaterial color="#1f4fd8" transparent opacity={0.4} roughness={0.5} />
        </mesh>
      )}
    </>
  );
}

function pointerOnPlane(
  event: PointerEvent,
  plane: PlaneFrame,
  camera: THREE.Camera,
  canvas: HTMLCanvasElement,
): Vec3 | null {
  const rect = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1,
  );
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(ndc, camera);
  const origin = raycaster.ray.origin;
  const direction = raycaster.ray.direction;
  const from: Vec3 = [origin.x * 1000, origin.y * 1000, origin.z * 1000];
  const dir: Vec3 = [direction.x, direction.y, direction.z];
  const denom = dir[0] * plane.normal[0] + dir[1] * plane.normal[1] + dir[2] * plane.normal[2];
  if (Math.abs(denom) < 1e-8) return null;
  const diff: Vec3 = [plane.origin[0] - from[0], plane.origin[1] - from[1], plane.origin[2] - from[2]];
  const t = (diff[0] * plane.normal[0] + diff[1] * plane.normal[1] + diff[2] * plane.normal[2]) / denom;
  if (t < 0) return null;
  return [from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t];
}
