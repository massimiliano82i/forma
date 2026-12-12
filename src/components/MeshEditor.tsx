import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { TransformControls as TransformControlsImpl } from 'three/addons/controls/TransformControls.js';
import * as THREE from 'three';
import type { SceneObject, Vec3 } from '../types';
import { useStore } from '../store';
import { useCoarsePointer } from '../hooks';
import {
  faceOfTriangle,
  vertexCentroid,
  worldToLocal,
} from '../lib/mesh';
import { sceneColors } from '../lib/theme';

export function MeshEditor({ object }: { object: SceneObject }) {
  const element = useStore((state) => state.editElement);
  const mesh = object.mesh;
  if (!mesh) return null;
  return (
    <>
      {element === 'vertex' && mesh.positions.length / 3 <= 240 && <VertexMarkers object={object} />}
      {element === 'face' && <FaceHighlight object={object} />}
      {element === 'edge' && <EdgeHighlight object={object} />}
      <ComponentGizmo object={object} />
    </>
  );
}

function VertexMarkers({ object }: { object: SceneObject }) {
  const mesh = object.mesh;
  const picked = useStore((state) => state.pickedVertices);
  const coarse = useCoarsePointer();
  const theme = useStore((state) => state.theme);
  const accent = sceneColors(theme).accent;
  if (!mesh) return null;
  const markers = [];
  for (let index = 0; index < mesh.positions.length / 3; index += 1) {
    markers.push(
      <VertexHandle
        key={index}
        object={object}
        index={index}
        radius={coarse ? 0.034 : 0.02}
        selected={picked.includes(index)}
        accent={accent}
        position={[
          (mesh.positions[index * 3] ?? 0) / 1000,
          (mesh.positions[index * 3 + 1] ?? 0) / 1000,
          (mesh.positions[index * 3 + 2] ?? 0) / 1000,
        ]}
      />,
    );
  }
  return <>{markers}</>;
}

function VertexHandle({
  object,
  index,
  position,
  radius,
  selected,
  accent,
}: {
  object: SceneObject;
  index: number;
  position: [number, number, number];
  radius: number;
  selected: boolean;
  accent: string;
}) {
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const getThree = useThree((state) => state.get);
  return (
    <mesh
      position={position}
      onPointerDown={(event) => {
        event.stopPropagation();
        const additive = Boolean(event.shiftKey || event.nativeEvent.shiftKey || useStore.getState().multiSelect);
        useStore.getState().pickVertex(index, additive);
        if (additive) return;
        const orbit = getThree().controls as { enabled: boolean } | null;
        if (orbit) orbit.enabled = false;
        const origin = worldToLocal(object, [event.point.x * 1000, event.point.y * 1000, event.point.z * 1000]);
        useStore.getState().beginComponentDrag();
        const move = (ev: PointerEvent) => {
          const rect = gl.domElement.getBoundingClientRect();
          const ndc = new THREE.Vector2(
            ((ev.clientX - rect.left) / rect.width) * 2 - 1,
            -((ev.clientY - rect.top) / rect.height) * 2 + 1,
          );
          const raycaster = new THREE.Raycaster();
          raycaster.setFromCamera(ndc, camera);
          const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
            camera.getWorldDirection(new THREE.Vector3()),
            event.point,
          );
          const hit = new THREE.Vector3();
          if (!raycaster.ray.intersectPlane(plane, hit)) return;
          let local = worldToLocal(object, [hit.x * 1000, hit.y * 1000, hit.z * 1000]);
          const step = useStore.getState().project.snapEnabled ? useStore.getState().project.snapStep : 0;
          if (step > 0) {
            const world = [
              object.position[0] + local[0],
              object.position[1] + local[1],
              object.position[2] + local[2],
            ];
            const snapped: Vec3 = [
              Math.round(world[0] / step) * step,
              Math.round(world[1] / step) * step,
              Math.round(world[2] / step) * step,
            ];
            local = [snapped[0] - object.position[0], snapped[1] - object.position[1], snapped[2] - object.position[2]];
          }
          useStore.getState().previewMove([local[0] - origin[0], local[1] - origin[1], local[2] - origin[2]]);
        };
        const up = () => {
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
          if (orbit) orbit.enabled = true;
          useStore.getState().endComponentDrag();
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
      }}
      onClick={(event) => event.stopPropagation()}
    >
      <sphereGeometry args={[radius, 12, 8]} />
      <meshBasicMaterial color={selected ? accent : '#2a2826'} />
    </mesh>
  );
}

function FaceHighlight({ object }: { object: SceneObject }) {
  const triangles = useStore((state) => state.pickedTriangles);
  const theme = useStore((state) => state.theme);
  const geometry = useMemo(() => {
    const mesh = object.mesh;
    if (!mesh || !triangles.length) return null;
    const positions: number[] = [];
    const indices: number[] = [];
    triangles.forEach((triangle) => {
      const base = positions.length / 3;
      for (let corner = 0; corner < 3; corner += 1) {
        const vertex = mesh.indices[triangle * 3 + corner] ?? 0;
        positions.push(
          (mesh.positions[vertex * 3] ?? 0) / 1000,
          (mesh.positions[vertex * 3 + 1] ?? 0) / 1000,
          (mesh.positions[vertex * 3 + 2] ?? 0) / 1000,
        );
        indices.push(base + corner);
      }
    });
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setIndex(indices);
    return geom;
  }, [object.mesh, triangles]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  if (!geometry) return null;
  return (
    <mesh geometry={geometry} renderOrder={2}>
      <meshBasicMaterial
        color={sceneColors(theme).accent}
        transparent
        opacity={0.38}
        depthWrite={false}
        side={THREE.DoubleSide}
        polygonOffset
        polygonOffsetFactor={-2}
      />
    </mesh>
  );
}

function EdgeHighlight({ object }: { object: SceneObject }) {
  const edge = useStore((state) => state.pickedEdge);
  const theme = useStore((state) => state.theme);
  const geometry = useMemo(() => {
    const mesh = object.mesh;
    if (!mesh || !edge) return null;
    const geom = new THREE.BufferGeometry();
    const a = edge[0];
    const b = edge[1];
    geom.setAttribute('position', new THREE.Float32BufferAttribute([
      (mesh.positions[a * 3] ?? 0) / 1000,
      (mesh.positions[a * 3 + 1] ?? 0) / 1000,
      (mesh.positions[a * 3 + 2] ?? 0) / 1000,
      (mesh.positions[b * 3] ?? 0) / 1000,
      (mesh.positions[b * 3 + 1] ?? 0) / 1000,
      (mesh.positions[b * 3 + 2] ?? 0) / 1000,
    ], 3));
    return geom;
  }, [edge, object.mesh]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  if (!geometry) return null;
  return (
    <lineSegments geometry={geometry} raycast={() => undefined}>
      <lineBasicMaterial color={sceneColors(theme).accent} linewidth={2} />
    </lineSegments>
  );
}

function ComponentGizmo({ object }: { object: SceneObject }) {
  const element = useStore((state) => state.editElement);
  const pickedVertices = useStore((state) => state.pickedVertices);
  const pickedEdge = useStore((state) => state.pickedEdge);
  const pickedTriangles = useStore((state) => state.pickedTriangles);
  const dragging = useStore((state) => state.dragging);
  const mesh = object.mesh;
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const getThree = useThree((state) => state.get);
  const coarse = useCoarsePointer();
  const helper = useRef<THREE.Group>(null);
  const start = useRef(new THREE.Vector3());
  const selectionKey = `${element}:${pickedVertices.join('.')}:${pickedEdge?.join('-') ?? ''}:${pickedTriangles.join('.')}`;
  const vertices = useMemo(() => {
    if (!mesh) return [] as number[];
    if (element === 'vertex') return pickedVertices;
    if (element === 'edge' && pickedEdge) return [pickedEdge[0], pickedEdge[1]];
    if (element === 'face' && pickedTriangles.length) return faceOfTriangle(mesh, pickedTriangles[0] ?? 0)?.vertices ?? [];
    return [];
  }, [element, mesh, pickedEdge, pickedTriangles, pickedVertices]);
  const centroid = mesh && vertices.length ? vertexCentroid(mesh, vertices) : null;
  const centroidKey = centroid ? centroid.map((value) => value.toFixed(2)).join(',') : '';

  useLayoutEffect(() => {
    const group = helper.current;
    const state = useStore.getState();
    const live = state.project.objects.find((item) => item.id === object.id)?.mesh;
    const verts = !live ? [] : state.editElement === 'vertex'
      ? state.pickedVertices
      : state.editElement === 'edge' && state.pickedEdge
        ? [state.pickedEdge[0], state.pickedEdge[1]]
        : state.pickedTriangles.length
          ? faceOfTriangle(live, state.pickedTriangles[0] ?? 0)?.vertices ?? []
          : [];
    if (!group || !live || !verts.length) return undefined;
    const center = vertexCentroid(live, verts);
    const controls = new TransformControlsImpl(camera, gl.domElement);
    const gizmo = controls.getHelper();
    scene.add(gizmo);
    controls.attach(group);
    controls.mode = 'translate';
    controls.space = 'local';
    controls.size = coarse ? 1.15 : 0.8;
    start.current.set(center[0] / 1000, center[1] / 1000, center[2] / 1000);
    group.position.copy(start.current);
    const orbit = () => getThree().controls as { enabled: boolean } | null;
    const onDown = () => {
      start.current.copy(group.position);
      const current = orbit();
      if (current) current.enabled = false;
      useStore.getState().beginComponentDrag();
    };
    const onChange = () => {
      const delta = group.position.clone().sub(start.current);
      const state = useStore.getState();
      const currentMesh = state.project.objects.find((item) => item.id === object.id)?.mesh;
      const face = currentMesh && state.pickedTriangles.length ? faceOfTriangle(currentMesh, state.pickedTriangles[0] ?? 0) : null;
      if (state.editElement === 'face' && face) {
        const distance = (delta.x * face.normal[0] + delta.y * face.normal[1] + delta.z * face.normal[2]) * 1000;
        state.previewPush(distance);
      } else {
        state.previewMove([delta.x * 1000, delta.y * 1000, delta.z * 1000]);
      }
    };
    const onUp = () => {
      const current = orbit();
      if (current) current.enabled = true;
      useStore.getState().endComponentDrag();
    };
    controls.addEventListener('mouseDown', onDown);
    controls.addEventListener('objectChange', onChange);
    controls.addEventListener('mouseUp', onUp);
    return () => {
      controls.removeEventListener('mouseDown', onDown);
      controls.removeEventListener('objectChange', onChange);
      controls.removeEventListener('mouseUp', onUp);
      controls.detach();
      scene.remove(gizmo);
      controls.dispose();
      const current = orbit();
      if (current) current.enabled = true;
    };
  }, [camera, coarse, getThree, gl, object.id, scene, selectionKey]);

  useLayoutEffect(() => {
    if (dragging || !centroid || !helper.current) return;
    helper.current.position.set(centroid[0] / 1000, centroid[1] / 1000, centroid[2] / 1000);
    start.current.copy(helper.current.position);
  }, [centroidKey, dragging, centroid]);

  if (!centroid) return null;
  return <group ref={helper} />;
}
