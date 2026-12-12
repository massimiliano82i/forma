import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls as OrbitControlsImpl } from 'three/addons/controls/OrbitControls.js';
import { TransformControls as TransformControlsImpl } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { useShallow } from 'zustand/react/shallow';
import * as THREE from 'three';
import type { SceneObject, ViewId } from '../types';
import { useStore } from '../store';
import { useCoarsePointer } from '../hooks';
import { ORTHO_MOUSE, ORTHO_TOUCH, PERSPECTIVE_MOUSE, PERSPECTIVE_TOUCH } from '../lib/orbit';
import { materialValues } from '../lib/palette';
import { encodePNG } from '../lib/png';
import { buildGridGeometry, buildSceneGroup, disposeObject, makeGeometry } from '../lib/scene';
import { closestEdgeOnTriangle, closestVertexOnTriangle, faceOfTriangle, groupFaces, localToWorld, vertexCentroid, worldToLocal } from '../lib/mesh';
import { MeshEditor } from './MeshEditor';
import { SculptSession } from './SculptSession';
import { SketchLayer } from './SketchLayer';
import { sceneColors } from '../lib/theme';
import { mmToMeters } from '../lib/units';
import { setCaptureHandler } from '../lib/files';

let ignoreMissUntil = 0;
const pointerState = { x: 0, y: 0, moved: false };

interface RegistryApi {
  version: number;
  get: (id: string) => THREE.Group | undefined;
  set: (id: string, group: THREE.Group | null) => void;
}

const RegistryContext = createContext<RegistryApi | null>(null);

function Registry({ children }: { children: ReactNode }) {
  const map = useRef(new Map<string, THREE.Group>());
  const [version, setVersion] = useState(0);
  const set = useCallback((id: string, group: THREE.Group | null) => {
    const current = map.current.get(id) ?? null;
    if (current === group) return;
    if (group) map.current.set(id, group);
    else map.current.delete(id);
    setVersion((value) => value + 1);
  }, []);
  const get = useCallback((id: string) => map.current.get(id), []);
  const api = useMemo(() => ({ version, get, set }), [version, get, set]);
  return <RegistryContext.Provider value={api}>{children}</RegistryContext.Provider>;
}

function publishTouches(controls: OrbitControlsImpl, perspective: boolean) {
  const el = document.querySelector('[data-testid="viewport"]');
  if (!(el instanceof HTMLElement)) return;
  const intended = perspective ? PERSPECTIVE_TOUCH : ORTHO_TOUCH;
  el.dataset.orbitOne = String(intended.ONE);
  el.dataset.orbitTwo = String(intended.TWO);
  el.dataset.appliedOne = String(controls.touches.ONE);
  el.dataset.appliedTwo = String(controls.touches.TWO);
  el.dataset.orbitView = perspective ? 'perspective' : 'ortho';
}

function ActiveCamera({ view }: { view: ViewId }) {
  const set = useThree((state) => state.set);
  const size = useThree((state) => state.size);
  const camera = useMemo(() => {
    if (view === 'perspective') {
      const next = new THREE.PerspectiveCamera(40, 1, 0.05, 200);
      next.position.set(3.4, 2.35, 3.8);
      return next;
    }
    const next = new THREE.OrthographicCamera(-1, 1, 1, -1, -200, 400);
    next.position.set(0, 8, 0);
    if (view === 'top') next.up.set(0, 0, -1);
    return next;
  }, [view]);

  useLayoutEffect(() => {
    set({ camera });
  }, [camera, set]);

  useLayoutEffect(() => {
    if (camera instanceof THREE.OrthographicCamera) {
      camera.left = -size.width / 2;
      camera.right = size.width / 2;
      camera.top = size.height / 2;
      camera.bottom = -size.height / 2;
      camera.updateProjectionMatrix();
    } else {
      camera.aspect = size.width / Math.max(size.height, 1);
      camera.updateProjectionMatrix();
    }
  }, [camera, size.height, size.width]);

  return <primitive object={camera} />;
}

function CameraControls({ view }: { view: ViewId }) {
  const get = useThree((state) => state.get);
  const set = useThree((state) => state.set);
  const gl = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera);
  const ref = useRef<OrbitControlsImpl | null>(null);

  useLayoutEffect(() => {
    const controls = new OrbitControlsImpl(get().camera, gl.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.09;
    controls.minDistance = 0.15;
    controls.maxDistance = 80;
    controls.zoomToCursor = true;
    controls.target.set(0, 0.3, 0);
    const perspective = view === 'perspective';
    controls.enableRotate = perspective;
    controls.mouseButtons = { ...(perspective ? PERSPECTIVE_MOUSE : ORTHO_MOUSE) };
    controls.touches = { ...(perspective ? PERSPECTIVE_TOUCH : ORTHO_TOUCH) };
    ref.current = controls;
    const previous = get().controls;
    set({ controls });
    publishTouches(controls, perspective);
    return () => {
      ref.current = null;
      controls.dispose();
      set({ controls: previous });
    };
  }, [camera, get, gl, set, view]);

  useFrame(() => {
    ref.current?.update();
  });

  return null;
}

function ViewFramer({ view }: { view: ViewId }) {
  const get = useThree((state) => state.get);
  const camera = useThree((state) => state.camera);
  const frameToken = useStore((state) => state.frameToken);

  useLayoutEffect(() => {
    const { camera: cam, size, controls } = get();
    const measured = boundsFromObjects(useStore.getState().project.objects);
    const center = measured?.center ?? new THREE.Vector3(0, 0.25, 0);
    const span = measured?.size ?? new THREE.Vector3(1, 0.6, 1);
    const radius = Math.max(span.x, span.y, span.z, 0.35);
    cam.up.set(0, 1, 0);
    if (view === 'perspective') {
      const fov = cam instanceof THREE.PerspectiveCamera ? cam.fov : 40;
      const distance = (radius * 0.72) / Math.tan(THREE.MathUtils.degToRad(fov / 2));
      const direction = new THREE.Vector3(0.86, 0.62, 1).normalize().multiplyScalar(Math.max(distance * 1.25, 1.15));
      cam.position.copy(center).add(direction);
    } else if (view === 'top') {
      cam.up.set(0, 0, -1);
      cam.position.set(center.x, center.y + Math.max(6, radius * 2), center.z);
    } else if (view === 'front') {
      cam.position.set(center.x, center.y, center.z + Math.max(6, radius * 2));
    } else {
      cam.position.set(center.x + Math.max(6, radius * 2), center.y, center.z);
    }
    cam.lookAt(center);
    if (cam instanceof THREE.OrthographicCamera) {
      const fit = view === 'top'
        ? Math.max(span.x, span.z)
        : view === 'front'
          ? Math.max(span.x, span.y)
          : Math.max(span.z, span.y);
      cam.zoom = Math.min(size.width, size.height) / (Math.max(fit, 0.3) * 1.75);
      cam.updateProjectionMatrix();
    } else if (cam instanceof THREE.PerspectiveCamera) {
      cam.updateProjectionMatrix();
    }
    const orbit = controls as OrbitControlsImpl | null;
    if (orbit) {
      orbit.target.copy(center);
      orbit.update();
    }
  }, [camera, frameToken, get, view]);

  return null;
}

function boundsFromObjects(objects: SceneObject[]): { center: THREE.Vector3; size: THREE.Vector3 } | null {
  if (!objects.some((object) => object.type !== 'group')) return null;
  const root = buildSceneGroup(objects);
  const box = new THREE.Box3().setFromObject(root);
  disposeObject(root);
  if (box.isEmpty()) return null;
  return {
    center: box.getCenter(new THREE.Vector3()),
    size: box.getSize(new THREE.Vector3()),
  };
}

function Studio() {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  useLayoutEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = environment;
    scene.environmentIntensity = 0.62;
    return () => {
      scene.environment = null;
      environment.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

function Lights() {
  const theme = useStore((state) => state.theme);
  const colors = sceneColors(theme);
  return (
    <>
      <hemisphereLight args={[colors.hemiSky, colors.hemiGround, theme === 'dark' ? 0.45 : 0.55]} />
      <ambientLight intensity={theme === 'dark' ? 0.18 : 0.28} />
      <directionalLight
        position={[5.5, 8.5, 3.5]}
        intensity={theme === 'dark' ? 1.7 : 1.85}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={0.5}
        shadow-camera-far={28}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={7}
        shadow-camera-bottom={-7}
        shadow-bias={-0.0006}
      />
    </>
  );
}

function FloorGrid() {
  const visible = useStore((state) => state.project.gridVisible && !state.capturing);
  const theme = useStore((state) => state.theme);
  const colors = sceneColors(theme);
  const geometry = useMemo(
    () => buildGridGeometry(colors.gridMinor, colors.gridMajor),
    [colors.gridMajor, colors.gridMinor],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  if (!visible) return null;
  return (
    <lineSegments geometry={geometry} position={[0, -0.0005, 0]} raycast={() => undefined}>
      <lineBasicMaterial vertexColors />
    </lineSegments>
  );
}

function OriginAxes() {
  const capturing = useStore((state) => state.capturing);
  const selected = useStore((state) => state.selectedIds.length > 0);
  const theme = useStore((state) => state.theme);
  const colors = sceneColors(theme);
  const geometry = useMemo(() => {
    const length = 0.42;
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute([
      0, 0, 0, length, 0, 0,
      0, 0, 0, 0, length, 0,
      0, 0, 0, 0, 0, length,
    ], 3));
    const x = new THREE.Color(colors.axisX);
    const y = new THREE.Color(colors.axisY);
    const z = new THREE.Color(colors.axisZ);
    geom.setAttribute('color', new THREE.Float32BufferAttribute([
      x.r, x.g, x.b, x.r, x.g, x.b,
      y.r, y.g, y.b, y.r, y.g, y.b,
      z.r, z.g, z.b, z.r, z.g, z.b,
    ], 3));
    return geom;
  }, [colors.axisX, colors.axisY, colors.axisZ]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  if (capturing || selected) return null;
  return (
    <lineSegments geometry={geometry} position={[0, 0.0012, 0]} raycast={() => undefined}>
      <lineBasicMaterial vertexColors transparent opacity={0.7} />
    </lineSegments>
  );
}

function ShadowFloor() {
  const opacity = useStore((state) => sceneColors(state.theme).shadow);
  const ref = useRef<THREE.Mesh>(null);
  useLayoutEffect(() => {
    if (ref.current) ref.current.raycast = () => {};
  }, []);
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} receiveShadow>
      <planeGeometry args={[30, 30]} />
      <shadowMaterial opacity={opacity} />
    </mesh>
  );
}

function isHighlighted(objects: SceneObject[], selected: string[], id: string): boolean {
  let current: string | null = id;
  const guard = new Set<string>();
  while (current && !guard.has(current)) {
    if (selected.includes(current)) return true;
    guard.add(current);
    current = objects.find((object) => object.id === current)?.parentId ?? null;
  }
  return false;
}

function SolidMesh({ object, highlighted }: { object: SceneObject; highlighted: boolean }) {
  const theme = useStore((state) => state.theme);
  const colors = sceneColors(theme);
  const geometry = useMemo(
    () => makeGeometry(object),
    [object.type, object.width, object.height, object.depth, object.radius, object.tube, object.mesh],
  );
  const edges = useMemo(() => new THREE.EdgesGeometry(geometry, 20), [geometry]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => edges.dispose(), [edges]);
  const material = materialValues(object.material);
  return (
    <mesh
      geometry={geometry}
      castShadow
      receiveShadow
      userData={{ id: object.id }}
      onContextMenu={(event) => {
        event.stopPropagation();
        event.nativeEvent.preventDefault();
        if (pointerState.moved) return;
        useStore.getState().select(object.id, false);
        window.dispatchEvent(new CustomEvent('forma-context', { detail: { x: event.nativeEvent.clientX, y: event.nativeEvent.clientY } }));
      }}
      onClick={(event) => {
        event.stopPropagation();
        const state = useStore.getState();
        if (state.editId === object.id && object.mesh && event.faceIndex != null) {
          const local = worldToLocal(object, [event.point.x * 1000, event.point.y * 1000, event.point.z * 1000]);
          if (state.editElement === 'face') {
            const face = faceOfTriangle(object.mesh, event.faceIndex);
            if (face) state.pickFace(face.triangles);
          } else if (state.editElement === 'edge') {
            state.pickEdge(closestEdgeOnTriangle(object.mesh, event.faceIndex, local));
          } else {
            state.pickVertex(closestVertexOnTriangle(object.mesh, event.faceIndex, local), Boolean(event.shiftKey || state.multiSelect));
          }
          return;
        }
        const additive = Boolean(event.shiftKey || event.nativeEvent.shiftKey || state.multiSelect);
        state.select(object.id, additive);
      }}
      onDoubleClick={(event) => {
        event.stopPropagation();
        if (object.parentId) useStore.getState().select(object.parentId, false);
      }}
    >
      <meshStandardMaterial
        color={object.color}
        roughness={material.roughness}
        metalness={material.metalness}
        emissive={highlighted ? colors.accent : '#000000'}
        emissiveIntensity={highlighted ? 0.15 : 0}
      />
      <lineSegments geometry={edges} raycast={() => undefined}>
        <lineBasicMaterial color={highlighted ? colors.accent : colors.edge} transparent opacity={highlighted ? 0.95 : 0.22} />
      </lineSegments>
    </mesh>
  );
}

function SceneNode({ id }: { id: string }) {
  const object = useStore((state) => state.project.objects.find((item) => item.id === id));
  const childIds = useStore(useShallow((state) => (
    state.project.objects.filter((item) => item.parentId === id).map((item) => item.id)
  )));
  const highlighted = useStore((state) => isHighlighted(state.project.objects, state.selectedIds, id));
  const editing = useStore((state) => state.editId === id);
  const registry = useContext(RegistryContext);
  const register = registry?.set;
  const groupRef = useRef<THREE.Group>(null);

  useLayoutEffect(() => {
    register?.(id, groupRef.current);
    return () => register?.(id, null);
  }, [id, register]);

  useLayoutEffect(() => {
    const group = groupRef.current;
    if (!group || !object) return;
    const state = useStore.getState();
    if (state.dragging && state.gestureId === id) return;
    group.position.set(mmToMeters(object.position[0]), mmToMeters(object.position[1]), mmToMeters(object.position[2]));
    group.rotation.set(
      (object.rotation[0] * Math.PI) / 180,
      (object.rotation[1] * Math.PI) / 180,
      (object.rotation[2] * Math.PI) / 180,
    );
    group.scale.set(1, 1, 1);
  }, [object]);

  if (!object) return null;
  return (
    <group ref={groupRef}>
      {object.type !== 'group' && <SolidMesh object={object} highlighted={highlighted} />}
      {editing && <MeshEditor object={object} />}
      {childIds.map((childId) => <SceneNode key={childId} id={childId} />)}
    </group>
  );
}

function SceneGraph() {
  const rootIds = useStore(useShallow((state) => (
    state.project.objects.filter((object) => object.parentId === null).map((object) => object.id)
  )));
  return (
    <>
      {rootIds.map((id) => <SceneNode key={id} id={id} />)}
    </>
  );
}

function Gizmo() {
  const registry = useContext(RegistryContext);
  const selectedId = useStore((state) => (state.selectedIds.length === 1 ? state.selectedIds[0] : null));
  const mode = useStore((state) => state.transformMode);
  const object = useStore((state) => state.project.objects.find((item) => item.id === selectedId));
  const capturing = useStore((state) => state.capturing);
  const editing = useStore((state) => state.editId);
  const sculpting = useStore((state) => state.sculptId);
  const target = selectedId ? registry?.get(selectedId) : undefined;
  if (!selectedId || !target || !object || capturing || editing || sculpting) return null;
  if (object.type === 'group' && mode === 'scale') return null;
  return <GizmoControls target={target} id={selectedId} />;
}

function GizmoControls({ target, id }: { target: THREE.Group; id: string }) {
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const getThree = useThree((state) => state.get);
  const mode = useStore((state) => state.transformMode);
  const snapOn = useStore((state) => state.project.snapEnabled);
  const snapStep = useStore((state) => state.project.snapStep);
  const coarse = useCoarsePointer();
  const ref = useRef<TransformControlsImpl | null>(null);

  useLayoutEffect(() => {
    const controls = new TransformControlsImpl(camera, gl.domElement);
    const helper = controls.getHelper();
    scene.add(helper);
    controls.attach(target);
    ref.current = controls;
    const orbit = () => getThree().controls as { enabled: boolean } | null;
    const onDown = () => {
      ignoreMissUntil = performance.now() + 800;
      const current = orbit();
      if (current) current.enabled = false;
      useStore.getState().beginGesture(id);
    };
    const onChange = () => {
      const position = target.position;
      const rotation = target.rotation;
      useStore.getState().applyGesture(
        id,
        [position.x * 1000, position.y * 1000, position.z * 1000],
        [(rotation.x * 180) / Math.PI, (rotation.y * 180) / Math.PI, (rotation.z * 180) / Math.PI],
      );
    };
    const onUp = () => {
      ignoreMissUntil = performance.now() + 400;
      const current = orbit();
      if (current) current.enabled = true;
      const position = target.position;
      const rotation = target.rotation;
      const scale = target.scale;
      useStore.getState().endGesture(
        id,
        [position.x * 1000, position.y * 1000, position.z * 1000],
        [(rotation.x * 180) / Math.PI, (rotation.y * 180) / Math.PI, (rotation.z * 180) / Math.PI],
        [scale.x, scale.y, scale.z],
      );
    };
    controls.addEventListener('mouseDown', onDown);
    controls.addEventListener('objectChange', onChange);
    controls.addEventListener('mouseUp', onUp);
    return () => {
      controls.removeEventListener('mouseDown', onDown);
      controls.removeEventListener('objectChange', onChange);
      controls.removeEventListener('mouseUp', onUp);
      controls.detach();
      scene.remove(helper);
      controls.dispose();
      ref.current = null;
      const current = orbit();
      if (current) current.enabled = true;
    };
  }, [camera, getThree, gl, id, scene, target]);

  useLayoutEffect(() => {
    const controls = ref.current;
    if (!controls) return;
    controls.mode = mode;
    controls.space = mode === 'translate' ? 'world' : 'local';
    controls.translationSnap = snapOn ? snapStep / 1000 : null;
    controls.rotationSnap = snapOn ? THREE.MathUtils.degToRad(15) : null;
    controls.size = coarse ? 1.28 : 0.9;
  }, [coarse, mode, snapOn, snapStep]);

  return null;
}

function ReadyFlag() {
  const done = useRef(false);
  useFrame(() => {
    if (done.current) return;
    done.current = true;
    document.querySelector('[data-testid="viewport"]')?.setAttribute('data-ready', 'true');
  });
  return null;
}

function pixelsToPng(renderer: THREE.WebGLRenderer): Blob {
  const context = renderer.getContext();
  const width = renderer.domElement.width;
  const height = renderer.domElement.height;
  const pixels = new Uint8Array(width * height * 4);
  context.readPixels(0, 0, width, height, context.RGBA, context.UNSIGNED_BYTE, pixels);
  const flipped = new Uint8Array(pixels.length);
  const stride = width * 4;
  for (let y = 0; y < height; y += 1) {
    flipped.set(pixels.subarray((height - 1 - y) * stride, (height - y) * stride), y * stride);
  }
  const png = encodePNG(width, height, flipped);
  const bytes = new ArrayBuffer(png.byteLength);
  new Uint8Array(bytes).set(png);
  return new Blob([bytes], { type: 'image/png' });
}

function CaptureBridge() {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const get = useThree((state) => state.get);
  useEffect(() => {
    setCaptureHandler(async () => {
      useStore.getState().setCapturing(true);
      await new Promise((resolve) => requestAnimationFrame(resolve));
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const camera = get().camera;
      gl.render(scene, camera);
      const blob = pixelsToPng(gl);
      useStore.getState().setCapturing(false);
      return blob;
    });
    return () => setCaptureHandler(null);
  }, [get, gl, scene]);
  return null;
}

function SceneContents({ view }: { view: ViewId }) {
  const theme = useStore((state) => state.theme);
  const background = sceneColors(theme).bg;
  return (
    <>
      <color attach="background" args={[background]} />
      <ActiveCamera view={view} />
      <CameraControls view={view} />
      <ViewFramer view={view} />
      <Lights />
      <Studio />
      <FloorGrid />
      <OriginAxes />
      <ShadowFloor />
      <Registry>
        <SceneGraph />
        <Gizmo />
      </Registry>
      <SketchLayer />
      <SculptSession />
      <ReadyFlag />
      <CaptureBridge />
      <DevBridge />
    </>
  );
}

function DevBridge() {
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  useEffect(() => {
    if (!import.meta.env.DEV) return undefined;
    const bridge = window as Window & {
      __forma?: {
        getState: () => ReturnType<typeof useStore.getState>;
        projectWorld: (x: number, y: number, z: number) => { x: number; y: number };
        vertexScreen: (index: number) => { x: number; y: number } | null;
        frontVertexScreen: () => { index: number; x: number; y: number } | null;
        faceScreen: () => { x: number; y: number } | null;
        debugHit: (x: number, y: number) => { name: string; type: string; faceIndex: number | null | undefined }[];
        topFaceClick: () => { x: number; y: number } | null;
        groundDrag: () => { start: { x: number; y: number }; end: { x: number; y: number } } | null;
      };
    };
    const projectWorld = (x: number, y: number, z: number) => {
      const vector = new THREE.Vector3(x / 1000, y / 1000, z / 1000).project(camera);
      const rect = gl.domElement.getBoundingClientRect();
      return {
        x: rect.left + (vector.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-vector.y * 0.5 + 0.5) * rect.height,
      };
    };
    bridge.__forma = {
      getState: () => useStore.getState(),
      projectWorld,
      vertexScreen: (index: number) => {
        const state = useStore.getState();
        const object = state.project.objects.find((item) => item.id === state.editId);
        if (!object?.mesh) return null;
        const local: [number, number, number] = [
          object.mesh.positions[index * 3] ?? 0,
          object.mesh.positions[index * 3 + 1] ?? 0,
          object.mesh.positions[index * 3 + 2] ?? 0,
        ];
        const world = localToWorld(object, local);
        return projectWorld(world[0], world[1], world[2]);
      },
      frontVertexScreen: () => {
        const state = useStore.getState();
        const object = state.project.objects.find((item) => item.id === state.editId);
        if (!object?.mesh) return null;
        let best: { index: number; x: number; y: number; z: number } | null = null;
        const count = object.mesh.positions.length / 3;
        for (let index = 0; index < count; index += 1) {
          const world = localToWorld(object, [
            object.mesh.positions[index * 3] ?? 0,
            object.mesh.positions[index * 3 + 1] ?? 0,
            object.mesh.positions[index * 3 + 2] ?? 0,
          ]);
          const projected = new THREE.Vector3(world[0] / 1000, world[1] / 1000, world[2] / 1000).project(camera);
          if (projected.z < -1 || projected.z > 1) continue;
          const rect = gl.domElement.getBoundingClientRect();
          const point = {
            index,
            z: projected.z,
            x: rect.left + (projected.x * 0.5 + 0.5) * rect.width,
            y: rect.top + (-projected.y * 0.5 + 0.5) * rect.height,
          };
          if (!best || point.z < best.z) best = point;
        }
        return best;
      },
      faceScreen: () => {
        const state = useStore.getState();
        const object = state.project.objects.find((item) => item.id === state.editId);
        if (!object?.mesh) return null;
        const faces = groupFaces(object.mesh);
        const top = faces.reduce((best, face) => (face.normal[1] > best.normal[1] ? face : best));
        const world = localToWorld(object, vertexCentroid(object.mesh, top.vertices));
        return projectWorld(world[0], world[1], world[2]);
      },
      debugHit: (x: number, y: number) => {
        const rect = gl.domElement.getBoundingClientRect();
        const ndc = new THREE.Vector2(
          ((x - rect.left) / rect.width) * 2 - 1,
          -((y - rect.top) / rect.height) * 2 + 1,
        );
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(ndc, camera);
        return raycaster.intersectObjects(scene.children, true).slice(0, 4).map((hit) => ({
          name: hit.object.name,
          type: hit.object.type,
          faceIndex: hit.faceIndex,
          id: (hit.object.userData as { id?: string }).id ?? '',
        }));
      },
      topFaceClick: () => {
        const rect = gl.domElement.getBoundingClientRect();
        const raycaster = new THREE.Raycaster();
        for (let y = rect.top + 40; y < rect.bottom - 40; y += 14) {
          for (let x = rect.left + 40; x < rect.right - 340; x += 14) {
            const ndc = new THREE.Vector2(
              ((x - rect.left) / rect.width) * 2 - 1,
              -((y - rect.top) / rect.height) * 2 + 1,
            );
            raycaster.setFromCamera(ndc, camera);
            const hits = raycaster.intersectObjects(scene.children, true);
            const meshHit = hits.find((hit) => hit.object.type === 'Mesh' && hit.face);
            if (!meshHit?.face) continue;
            const normal = meshHit.face.normal.clone().transformDirection(meshHit.object.matrixWorld);
            if (normal.y > 0.75) return { x, y };
          }
        }
        return null;
      },
      groundDrag: () => {
        const rect = gl.domElement.getBoundingClientRect();
        const raycaster = new THREE.Raycaster();
        const spots: { x: number; y: number; point: THREE.Vector3 }[] = [];
        for (let y = rect.top + 80; y < rect.bottom - 160; y += 28) {
          for (let x = rect.left + 260; x < rect.right - 360; x += 28) {
            const top = document.elementFromPoint(x, y);
            if (top !== gl.domElement) continue;
            const ndc = new THREE.Vector2(
              ((x - rect.left) / rect.width) * 2 - 1,
              -((y - rect.top) / rect.height) * 2 + 1,
            );
            raycaster.setFromCamera(ndc, camera);
            const hits = raycaster.intersectObjects(scene.children, true);
            const first = hits[0];
            const raw = first && 'material' in first.object ? first.object.material : null;
            const material = raw && !Array.isArray(raw) ? raw as { opacity?: number } : null;
            const opacity = material?.opacity ?? 1;
            if (first?.object.type === 'Mesh' && opacity === 0) spots.push({ x, y, point: first.point });
          }
        }
        for (const start of spots) {
          const end = spots.find((spot) => spot.point.distanceTo(start.point) > 0.45);
          if (end) return { start: { x: start.x, y: start.y }, end: { x: end.x, y: end.y } };
        }
        return null;
      },
    };
    return () => {
      delete bridge.__forma;
    };
  }, [camera, gl, scene]);
  return null;
}

export function Viewport() {
  const view = useStore((state) => state.view);
  const editing = useStore((state) => (state.editId ? state.editElement : ''));
  const sculpting = useStore((state) => (state.sculptId ? state.sculptBrush : ''));
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const down = (event: PointerEvent) => {
      pointerState.x = event.clientX;
      pointerState.y = event.clientY;
      pointerState.moved = false;
    };
    const move = (event: PointerEvent) => {
      if (Math.hypot(event.clientX - pointerState.x, event.clientY - pointerState.y) > 8) pointerState.moved = true;
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
    };
  }, []);

  return (
    <div
      className="viewport"
      data-testid="viewport"
      data-editing={editing}
      data-sculpting={sculpting}
      ref={rootRef}
      onContextMenu={(event) => event.preventDefault()}
    >
      <Canvas
        dpr={[1, 1.75]}
        shadows="percentage"
        gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.NoToneMapping;
          gl.shadowMap.enabled = true;
        }}
        onPointerMissed={() => {
          if (performance.now() < ignoreMissUntil) return;
          if (pointerState.moved || useStore.getState().dragging) return;
          if (useStore.getState().editId) {
            useStore.getState().clearPicks();
            return;
          }
          useStore.getState().clearSelection();
        }}
      >
        <SceneContents view={view} />
      </Canvas>
    </div>
  );
}
