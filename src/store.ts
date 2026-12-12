import { create } from 'zustand';
import type { Axis, BooleanOp, EditElement, MaterialKind, MeshData, MirrorAxis, Project, ProjectMeta, SceneObject, SculptBrush, SketchTool, SolidType, Theme, TransformMode, Vec3, ViewId } from './types';
import {
  addSolid,
  bakeScale,
  collectWithDescendants,
  createProject,
  duplicateObjects,
  groupObjects,
  removeObjects,
  sameParent,
  scaleIsIdentity,
  touchProject,
  uid,
  ungroupObjects,
  withSize,
  withTransform,
} from './lib/model';
import { booleanObjects } from './lib/csg';
import {
  chamferVertices,
  faceOfTriangle,
  localToWorld,
  meshBounds,
  meshFromObject,
  mirrorPositions,
  moveVertices,
  pushVertices,
  roundMesh,
  setEdgeLength,
  setVertex,
  smoothMesh,
  subdivideMesh,
  vertexCentroid,
  worldNormal,
} from './lib/mesh';
import { GROUND_PLANE, circleOnPlane, embedOnPlane, extrudeProfile, planeFromNormal, profileFromCorners, toPlane } from './lib/sketch';
import { sculptDab, type SculptDab } from './lib/sculpt';
import { nextSnap } from './lib/units';
import { browserStorage, createRepository, memoryStorage, THEME_KEY, type ProjectRepository } from './lib/storage';

export interface EditorState {
  project: Project;
  projects: ProjectMeta[];
  selectedIds: string[];
  transformMode: TransformMode;
  view: ViewId;
  frameToken: number;
  multiSelect: boolean;
  listOpen: boolean;
  past: string[];
  future: string[];
  dragging: boolean;
  gestureId: string | null;
  gestureBefore: string | null;
  theme: Theme;
  hint: string | null;
  storageWarning: boolean;
  capturing: boolean;
  select: (id: string, additive: boolean) => void;
  clearSelection: () => void;
  setMode: (mode: TransformMode) => void;
  setView: (view: ViewId) => void;
  frame: () => void;
  toggleSnap: () => void;
  cycleSnap: () => void;
  toggleGrid: () => void;
  toggleMulti: () => void;
  toggleList: () => void;
  setUnit: (unit: Project['unit']) => void;
  addShape: (type: SolidType) => void;
  setSize: (id: string, patch: Partial<Pick<SceneObject, 'width' | 'height' | 'depth' | 'radius' | 'tube'>>, history: boolean) => void;
  setPosition: (id: string, position: Vec3, history: boolean) => void;
  setRotation: (id: string, rotation: Vec3, history: boolean) => void;
  setColor: (id: string, color: string) => void;
  setMaterial: (id: string, material: MaterialKind) => void;
  renameObject: (id: string, name: string) => void;
  removeSelected: () => void;
  duplicate: () => void;
  group: () => void;
  ungroup: () => void;
  undo: () => void;
  redo: () => void;
  beginGesture: (id: string) => void;
  applyGesture: (id: string, position: Vec3, rotation: Vec3) => void;
  endGesture: (id: string, position: Vec3, rotation: Vec3, scale: Vec3) => void;
  renameProject: (name: string) => void;
  newProject: () => void;
  openProject: (id: string) => void;
  deleteProject: (id: string) => void;
  renameListedProject: (id: string, name: string) => void;
  importProject: (project: Project) => void;
  setTheme: (theme: Theme) => void;
  setCapturing: (capturing: boolean) => void;
  flash: (message: string) => void;
  saveNow: () => void;
  editId: string | null;
  editElement: EditElement;
  pickedVertices: number[];
  pickedEdge: [number, number] | null;
  pickedTriangles: number[];
  sketchTool: SketchTool | null;
  sketchAnchor: Vec3 | null;
  sketchCurrent: Vec3 | null;
  sketchPoints: Vec3[];
  sketchCursor: Vec3 | null;
  sketchClosed: boolean;
  sketchHeight: number;
  sketchPlane: 'ground' | 'face';
  beginEdit: () => void;
  endEdit: () => void;
  setEditElement: (element: EditElement) => void;
  pickVertex: (index: number, additive: boolean) => void;
  pickEdge: (edge: [number, number]) => void;
  pickFace: (triangles: number[]) => void;
  clearPicks: () => void;
  setEditedVertex: (index: number, position: Vec3) => void;
  setEditedEdgeLength: (length: number) => void;
  previewMove: (delta: Vec3) => void;
  beginComponentDrag: () => void;
  endComponentDrag: () => void;
  pushPull: (distance: number) => void;
  previewPush: (distance: number) => void;
  booleanSelected: (operation: BooleanOp) => void;
  mirrorSelected: (axis: Axis) => void;
  arraySelected: (axis: Axis, count: number, spacing: number) => void;
  smoothSelected: () => void;
  subdivideSelected: () => void;
  chamferSelected: (distance: number) => void;
  roundSelected: () => void;
  setSketchTool: (tool: SketchTool | null) => void;
  setSketchAnchor: (point: Vec3 | null) => void;
  setSketchCurrent: (point: Vec3 | null) => void;
  addSketchPoint: (point: Vec3) => void;
  setSketchCursor: (point: Vec3 | null) => void;
  closeSketch: () => void;
  setSketchHeight: (height: number) => void;
  setSketchPlane: (plane: 'ground' | 'face') => void;
  cancelSketch: () => void;
  commitSketch: () => void;
  sculptId: string | null;
  sculptBrush: SculptBrush;
  sculptRadius: number;
  sculptStrength: number;
  sculptSoftness: number;
  sculptMirror: MirrorAxis;
  beginSculpt: () => void;
  endSculpt: () => void;
  setSculptBrush: (brush: SculptBrush) => void;
  setSculptRadius: (radius: number) => void;
  setSculptStrength: (strength: number) => void;
  setSculptSoftness: (softness: number) => void;
  setSculptMirror: (mirror: MirrorAxis) => void;
  beginSculptStroke: () => void;
  dabSculpt: (dab: Omit<SculptDab, 'brush' | 'radius' | 'strength' | 'softness' | 'mirror'>) => void;
  endSculptStroke: () => void;
}

function snapshot(objects: SceneObject[], selectedIds: string[]): string {
  return JSON.stringify({ objects, selectedIds });
}

function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
  } catch {
    /* private mode */
  }
  return 'light';
}

function bootRepository(): { repo: ProjectRepository; memory: boolean } {
  if (typeof localStorage === 'undefined') return { repo: createRepository(memoryStorage()), memory: true };
  try {
    const probe = '__forma_probe';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return { repo: createRepository(browserStorage()), memory: false };
  } catch {
    return { repo: createRepository(memoryStorage()), memory: true };
  }
}

const booted = bootRepository();
const repository = booted.repo;

function loadInitialProject(): Project {
  const active = repository.activeId();
  if (active) {
    const project = repository.load(active);
    if (project) return project;
  }
  const first = repository.list()[0];
  if (first) {
    const project = repository.load(first.id);
    if (project) return project;
  }
  const project = createProject();
  repository.save(project);
  return project;
}

let hintTimer = 0;

function pushPast(past: string[], entry: string): string[] {
  const next = [...past, entry];
  return next.length > 60 ? next.slice(next.length - 60) : next;
}

function writeMesh(
  get: () => EditorState,
  set: (partial: Partial<EditorState>) => void,
  id: string,
  mesh: MeshData,
  history: boolean,
) {
  const state = get();
  const before = history ? snapshot(state.project.objects, state.selectedIds) : null;
  set({
    project: touchProject(state.project, state.project.objects.map((item) => (
      item.id === id ? { ...item, type: 'mesh', mesh } : item
    ))),
    past: before ? pushPast(state.past, before) : state.past,
    future: before ? [] : state.future,
  });
}

function selectionVertices(state: EditorState, mesh: MeshData): number[] {
  if (state.editElement === 'vertex') return state.pickedVertices;
  if (state.editElement === 'edge' && state.pickedEdge) return [state.pickedEdge[0], state.pickedEdge[1]];
  if (state.editElement === 'face' && state.pickedTriangles.length) {
    return faceOfTriangle(mesh, state.pickedTriangles[0] ?? 0)?.vertices ?? [];
  }
  return [];
}

function mutateSolid(
  get: () => EditorState,
  set: (partial: Partial<EditorState>) => void,
  change: (mesh: MeshData) => MeshData,
) {
  const state = get();
  const id = state.editId ?? state.selectedIds[0];
  const object = state.project.objects.find((item) => item.id === id);
  if (!object || object.type === 'group') return;
  const mesh = object.mesh ?? meshFromObject(object);
  writeMesh(get, set, object.id, change(mesh), true);
}

function meshSpan(mesh: MeshData, axis: 0 | 1 | 2): number {
  const bounds = meshBounds(mesh);
  return Math.max(bounds.max[axis] - bounds.min[axis], 1);
}

function facePlane(state: EditorState) {
  const object = state.project.objects.find((item) => item.id === state.editId);
  if (!object?.mesh || !state.pickedTriangles.length) return null;
  const face = faceOfTriangle(object.mesh, state.pickedTriangles[0] ?? 0);
  if (!face) return null;
  return planeFromNormal(localToWorld(object, vertexCentroid(object.mesh, face.vertices)), worldNormal(object, face.normal));
}

function nextSolidName(objects: SceneObject[]): string {
  const used = new Set(objects.map((object) => object.name));
  let index = 1;
  while (used.has(`Estruso ${index}`)) index += 1;
  return `Estruso ${index}`;
}

export const useStore = create<EditorState>((set, get) => ({
  project: loadInitialProject(),
  projects: repository.list(),
  selectedIds: [],
  transformMode: 'translate',
  view: 'perspective',
  frameToken: 0,
  multiSelect: false,
  listOpen: false,
  past: [],
  future: [],
  dragging: false,
  gestureId: null,
  gestureBefore: null,
  theme: typeof localStorage === 'undefined' ? 'light' : readTheme(),
  hint: null,
  storageWarning: booted.memory,
  capturing: false,
  editId: null,
  editElement: 'vertex',
  pickedVertices: [],
  pickedEdge: null,
  pickedTriangles: [],
  sketchTool: null,
  sketchAnchor: null,
  sketchCurrent: null,
  sketchPoints: [],
  sketchCursor: null,
  sketchClosed: false,
  sketchHeight: 200,
  sketchPlane: 'ground',
  sculptId: null,
  sculptBrush: 'draw',
  sculptRadius: 40,
  sculptStrength: 0.45,
  sculptSoftness: 0.65,
  sculptMirror: 'off',

  flash: (message) => {
    window.clearTimeout(hintTimer);
    set({ hint: message });
    hintTimer = window.setTimeout(() => set({ hint: null }), 2600);
  },

  saveNow: () => {
    const ok = repository.save(get().project);
    set({ projects: repository.list(), storageWarning: !ok });
    get().flash(ok ? 'Progetto salvato sul dispositivo.' : 'Salvataggio non disponibile.');
  },

  select: (id, additive) => {
    const state = get();
    const selectedIds = additive
      ? state.selectedIds.includes(id)
        ? state.selectedIds.filter((item) => item !== id)
        : [...state.selectedIds, id]
      : [id];
    let transformMode = state.transformMode;
    if (selectedIds.length === 1) {
      const object = state.project.objects.find((item) => item.id === selectedIds[0]);
      if (object?.type === 'group' && transformMode === 'scale') transformMode = 'translate';
    }
    set({ selectedIds, transformMode, listOpen: true });
  },

  clearSelection: () => set({ selectedIds: [] }),

  setMode: (transformMode) => {
    const state = get();
    if (transformMode === 'scale' && state.selectedIds.length === 1) {
      const object = state.project.objects.find((item) => item.id === state.selectedIds[0]);
      if (object?.type === 'group') {
        get().flash('La scala si applica alle forme, non al gruppo.');
        return;
      }
    }
    set({ transformMode });
  },

  setView: (view) => set({ view }),
  frame: () => set((state) => ({ frameToken: state.frameToken + 1 })),
  toggleSnap: () => set((state) => ({ project: { ...state.project, snapEnabled: !state.project.snapEnabled, updatedAt: Date.now() } })),
  cycleSnap: () => set((state) => ({ project: { ...state.project, snapStep: nextSnap(state.project.snapStep), updatedAt: Date.now() } })),
  toggleGrid: () => set((state) => ({ project: { ...state.project, gridVisible: !state.project.gridVisible, updatedAt: Date.now() } })),
  toggleMulti: () => set((state) => ({ multiSelect: !state.multiSelect })),
  toggleList: () => set((state) => ({ listOpen: !state.listOpen })),
  setUnit: (unit) => set((state) => ({ project: { ...state.project, unit, updatedAt: Date.now() } })),
  setCapturing: (capturing) => set({ capturing }),

  addShape: (type) => {
    const state = get();
    const before = snapshot(state.project.objects, state.selectedIds);
    const result = addSolid(state.project, type);
    set({
      project: result.project,
      selectedIds: [result.id],
      listOpen: true,
      past: pushPast(state.past, before),
      future: [],
      frameToken: state.project.objects.length === 0 ? state.frameToken + 1 : state.frameToken,
    });
  },

  setSize: (id, patch, history) => {
    const state = get();
    const before = history ? snapshot(state.project.objects, state.selectedIds) : null;
    const objects = state.project.objects.map((object) => (object.id === id ? withSize(object, patch) : object));
    set({
      project: touchProject(state.project, objects),
      past: before ? pushPast(state.past, before) : state.past,
      future: before ? [] : state.future,
    });
  },

  setPosition: (id, position, history) => {
    const state = get();
    const before = history ? snapshot(state.project.objects, state.selectedIds) : null;
    const objects = state.project.objects.map((object) => (
      object.id === id ? withTransform(object, position, object.rotation, true) : object
    ));
    set({
      project: touchProject(state.project, objects),
      past: before ? pushPast(state.past, before) : state.past,
      future: before ? [] : state.future,
    });
  },

  setRotation: (id, rotation, history) => {
    const state = get();
    const before = history ? snapshot(state.project.objects, state.selectedIds) : null;
    const objects = state.project.objects.map((object) => (
      object.id === id ? withTransform(object, object.position, rotation, true) : object
    ));
    set({
      project: touchProject(state.project, objects),
      past: before ? pushPast(state.past, before) : state.past,
      future: before ? [] : state.future,
    });
  },

  setColor: (id, color) => {
    const state = get();
    const before = snapshot(state.project.objects, state.selectedIds);
    const objects = state.project.objects.map((object) => (object.id === id ? { ...object, color } : object));
    set({ project: touchProject(state.project, objects), past: pushPast(state.past, before), future: [] });
  },

  setMaterial: (id, material) => {
    const state = get();
    const before = snapshot(state.project.objects, state.selectedIds);
    const objects = state.project.objects.map((object) => (object.id === id ? { ...object, material } : object));
    set({ project: touchProject(state.project, objects), past: pushPast(state.past, before), future: [] });
  },

  renameObject: (id, name) => {
    const trimmed = name.trim().slice(0, 80);
    if (!trimmed) return;
    set((state) => ({
      project: touchProject(state.project, state.project.objects.map((object) => (
        object.id === id ? { ...object, name: trimmed } : object
      ))),
    }));
  },

  removeSelected: () => {
    const state = get();
    if (!state.selectedIds.length) return;
    const before = snapshot(state.project.objects, state.selectedIds);
    set({
      project: touchProject(state.project, removeObjects(state.project.objects, state.selectedIds)),
      selectedIds: [],
      past: pushPast(state.past, before),
      future: [],
    });
  },

  duplicate: () => {
    const state = get();
    const result = duplicateObjects(state.project.objects, state.selectedIds);
    if (!result) return;
    const before = snapshot(state.project.objects, state.selectedIds);
    set({
      project: touchProject(state.project, result.objects),
      selectedIds: result.newIds,
      past: pushPast(state.past, before),
      future: [],
    });
  },

  group: () => {
    const state = get();
    if (state.selectedIds.length < 2) {
      get().flash('Seleziona almeno due oggetti.');
      return;
    }
    if (!sameParent(state.project.objects, state.selectedIds)) {
      get().flash('Puoi raggruppare solo oggetti sullo stesso livello.');
      return;
    }
    const result = groupObjects(state.project.objects, state.selectedIds);
    if (!result) return;
    const before = snapshot(state.project.objects, state.selectedIds);
    set({
      project: touchProject(state.project, result.objects),
      selectedIds: [result.groupId],
      transformMode: state.transformMode === 'scale' ? 'translate' : state.transformMode,
      past: pushPast(state.past, before),
      future: [],
    });
  },

  ungroup: () => {
    const state = get();
    const id = state.selectedIds.length === 1 ? state.selectedIds[0] : null;
    if (!id) return;
    const objects = ungroupObjects(state.project.objects, id);
    if (!objects) {
      get().flash('Seleziona un gruppo da separare.');
      return;
    }
    const before = snapshot(state.project.objects, state.selectedIds);
    const children = objects.filter((object) => {
      const previous = state.project.objects.find((item) => item.id === object.id);
      return previous?.parentId === id;
    }).map((object) => object.id);
    set({
      project: touchProject(state.project, objects),
      selectedIds: children,
      past: pushPast(state.past, before),
      future: [],
    });
  },

  undo: () => {
    const state = get();
    if (state.dragging || !state.past.length) return;
    const entry = state.past[state.past.length - 1];
    if (!entry) return;
    const data = JSON.parse(entry) as { objects: SceneObject[]; selectedIds: string[] };
    const current = snapshot(state.project.objects, state.selectedIds);
    set({
      project: touchProject(state.project, data.objects),
      selectedIds: data.selectedIds.filter((id) => data.objects.some((object) => object.id === id)),
      past: state.past.slice(0, -1),
      future: [...state.future, current],
    });
  },

  redo: () => {
    const state = get();
    if (state.dragging || !state.future.length) return;
    const entry = state.future[state.future.length - 1];
    if (!entry) return;
    const data = JSON.parse(entry) as { objects: SceneObject[]; selectedIds: string[] };
    const current = snapshot(state.project.objects, state.selectedIds);
    set({
      project: touchProject(state.project, data.objects),
      selectedIds: data.selectedIds.filter((id) => data.objects.some((object) => object.id === id)),
      future: state.future.slice(0, -1),
      past: pushPast(state.past, current),
    });
  },

  beginGesture: (id) => {
    const state = get();
    set({ dragging: true, gestureId: id, gestureBefore: snapshot(state.project.objects, state.selectedIds) });
  },

  applyGesture: (id, position, rotation) => {
    const state = get();
    if (!state.dragging || state.gestureId !== id) return;
    const objects = state.project.objects.map((object) => (
      object.id === id ? withTransform(object, position, rotation, false) : object
    ));
    set({ project: { ...state.project, objects, updatedAt: Date.now() } });
  },

  endGesture: (id, position, rotation, scale) => {
    const state = get();
    if (!state.dragging || state.gestureId !== id) return;
    const objects = state.project.objects.map((object) => {
      if (object.id !== id) return object;
      const moved = withTransform(object, position, rotation, true);
      if (moved.type === 'group' || scaleIsIdentity(scale)) return moved;
      return bakeScale(moved, scale);
    });
    const after = snapshot(objects, state.selectedIds);
    const changed = Boolean(state.gestureBefore && state.gestureBefore !== after);
    set({
      project: touchProject(state.project, objects),
      dragging: false,
      gestureId: null,
      gestureBefore: null,
      past: changed && state.gestureBefore ? pushPast(state.past, state.gestureBefore) : state.past,
      future: changed ? [] : state.future,
    });
  },

  beginSculpt: () => {
    const state = get();
    const id = state.selectedIds.length === 1 ? state.selectedIds[0] : null;
    if (!id) {
      get().flash('Seleziona un solido.');
      return;
    }
    const object = state.project.objects.find((item) => item.id === id);
    if (!object || object.type === 'group') return;
    const before = snapshot(state.project.objects, state.selectedIds);
    const already = object.type === 'mesh' && object.mesh;
    const editable: SceneObject = already ? object : { ...object, type: 'mesh', mesh: meshFromObject(object) };
    const bounds = editable.mesh ? meshBounds(editable.mesh) : null;
    const span = bounds ? Math.max(bounds.max[0] - bounds.min[0], bounds.max[1] - bounds.min[1], bounds.max[2] - bounds.min[2]) : 80;
    set({
      project: already ? state.project : touchProject(state.project, state.project.objects.map((item) => item.id === id ? editable : item)),
      past: already ? state.past : pushPast(state.past, before),
      future: already ? state.future : [],
      sculptId: id,
      sculptRadius: Math.max(span * 0.18, 1),
      editId: null,
      sketchTool: null,
      listOpen: true,
    });
  },
  endSculpt: () => set({ sculptId: null, dragging: false, gestureBefore: null }),
  setSculptBrush: (sculptBrush) => set({ sculptBrush }),
  setSculptRadius: (sculptRadius) => set({ sculptRadius: Math.max(1e-6, sculptRadius) }),
  setSculptStrength: (sculptStrength) => set({ sculptStrength: Math.min(1, Math.max(0.01, sculptStrength)) }),
  setSculptSoftness: (sculptSoftness) => set({ sculptSoftness: Math.min(1, Math.max(0, sculptSoftness)) }),
  setSculptMirror: (sculptMirror) => set({ sculptMirror }),
  beginSculptStroke: () => {
    const state = get();
    if (!state.sculptId || state.dragging) return;
    set({ dragging: true, gestureId: state.sculptId, gestureBefore: snapshot(state.project.objects, state.selectedIds) });
  },
  dabSculpt: (dab) => {
    const state = get();
    const object = state.project.objects.find((item) => item.id === state.sculptId);
    if (!object?.mesh) return;
    const next = sculptDab(object.mesh, {
      ...dab,
      brush: state.sculptBrush,
      radius: state.sculptRadius,
      strength: state.sculptStrength,
      softness: state.sculptSoftness,
      mirror: state.sculptMirror,
    });
    set({
      project: { ...state.project, objects: state.project.objects.map((item) => item.id === object.id ? { ...item, mesh: next } : item) },
    });
  },
  endSculptStroke: () => {
    const state = get();
    if (!state.dragging) return;
    const after = snapshot(state.project.objects, state.selectedIds);
    const changed = Boolean(state.gestureBefore && state.gestureBefore !== after);
    set({
      dragging: false,
      gestureId: null,
      gestureBefore: null,
      past: changed && state.gestureBefore ? pushPast(state.past, state.gestureBefore) : state.past,
      future: changed ? [] : state.future,
      project: touchProject(state.project, state.project.objects),
    });
  },

  beginEdit: () => {
    const state = get();
    const id = state.selectedIds.length === 1 ? state.selectedIds[0] : null;
    if (!id) return;
    const object = state.project.objects.find((item) => item.id === id);
    if (!object || object.type === 'group') return;
    const before = snapshot(state.project.objects, state.selectedIds);
    const already = object.type === 'mesh' && object.mesh;
    const editable: SceneObject = already ? object : { ...object, type: 'mesh', mesh: meshFromObject(object) };
    set({
      project: already ? state.project : touchProject(state.project, state.project.objects.map((item) => item.id === id ? editable : item)),
      past: already ? state.past : pushPast(state.past, before),
      future: already ? state.future : [],
      editId: id,
      editElement: 'vertex',
      pickedVertices: [],
      pickedEdge: null,
      pickedTriangles: [],
      listOpen: true,
      sketchTool: null,
      sculptId: null,
    });
  },

  endEdit: () => set({ editId: null, pickedVertices: [], pickedEdge: null, pickedTriangles: [] }),

  setEditElement: (editElement) => set({ editElement, pickedVertices: [], pickedEdge: null, pickedTriangles: [] }),

  pickVertex: (index, additive) => set((state) => ({
    pickedVertices: additive
      ? state.pickedVertices.includes(index)
        ? state.pickedVertices.filter((item) => item !== index)
        : [...state.pickedVertices, index]
      : [index],
    pickedEdge: null,
    pickedTriangles: [],
  })),

  pickEdge: (edge) => set({ pickedEdge: edge, pickedVertices: [], pickedTriangles: [] }),

  pickFace: (triangles) => set({ pickedTriangles: triangles, pickedVertices: [], pickedEdge: null }),

  clearPicks: () => set({ pickedVertices: [], pickedEdge: null, pickedTriangles: [] }),

  setEditedVertex: (index, position) => {
    const state = get();
    const object = state.project.objects.find((item) => item.id === state.editId);
    if (!object?.mesh) return;
    writeMesh(get, set, object.id, setVertex(object.mesh, index, position), true);
  },

  setEditedEdgeLength: (length) => {
    const state = get();
    const object = state.project.objects.find((item) => item.id === state.editId);
    if (!object?.mesh || !state.pickedEdge) return;
    writeMesh(get, set, object.id, setEdgeLength(object.mesh, state.pickedEdge[0], state.pickedEdge[1], length), true);
  },

  beginComponentDrag: () => {
    const state = get();
    set({ dragging: true, gestureId: state.editId, gestureBefore: snapshot(state.project.objects, state.selectedIds) });
  },

  previewMove: (delta) => {
    const state = get();
    if (!state.dragging || !state.gestureBefore || !state.editId) return;
    const base = JSON.parse(state.gestureBefore) as { objects: SceneObject[] };
    const original = base.objects.find((item) => item.id === state.editId);
    if (!original?.mesh) return;
    const vertices = selectionVertices(state, original.mesh);
    if (!vertices.length) return;
    const mesh = moveVertices(original.mesh, vertices, delta);
    set({
      project: { ...state.project, objects: state.project.objects.map((item) => item.id === state.editId ? { ...item, mesh } : item) },
    });
  },

  previewPush: (distance) => {
    const state = get();
    if (!state.dragging || !state.gestureBefore || !state.editId) return;
    const base = JSON.parse(state.gestureBefore) as { objects: SceneObject[] };
    const original = base.objects.find((item) => item.id === state.editId);
    if (!original?.mesh || !state.pickedTriangles.length) return;
    const face = faceOfTriangle(original.mesh, state.pickedTriangles[0] ?? 0);
    if (!face) return;
    const mesh = pushVertices(original.mesh, face.vertices, face.normal, distance);
    set({
      project: { ...state.project, objects: state.project.objects.map((item) => item.id === state.editId ? { ...item, mesh } : item) },
    });
  },

  endComponentDrag: () => {
    const state = get();
    if (!state.dragging) return;
    const after = snapshot(state.project.objects, state.selectedIds);
    const changed = Boolean(state.gestureBefore && state.gestureBefore !== after);
    set({
      dragging: false,
      gestureId: null,
      gestureBefore: null,
      past: changed && state.gestureBefore ? pushPast(state.past, state.gestureBefore) : state.past,
      future: changed ? [] : state.future,
      project: touchProject(state.project, state.project.objects),
    });
  },

  pushPull: (distance) => {
    const state = get();
    const object = state.project.objects.find((item) => item.id === state.editId);
    if (!object?.mesh || !state.pickedTriangles.length) {
      get().flash('Seleziona una faccia.');
      return;
    }
    const face = faceOfTriangle(object.mesh, state.pickedTriangles[0] ?? 0);
    if (!face) return;
    writeMesh(get, set, object.id, pushVertices(object.mesh, face.vertices, face.normal, distance), true);
  },

  booleanSelected: (operation) => {
    const state = get();
    if (state.selectedIds.length !== 2) {
      get().flash('Seleziona due solidi.');
      return;
    }
    const [firstId, secondId] = state.selectedIds;
    const first = state.project.objects.find((item) => item.id === firstId);
    const second = state.project.objects.find((item) => item.id === secondId);
    if (!first || !second || first.type === 'group' || second.type === 'group') return;
    let mesh: MeshData | null = null;
    try {
      mesh = booleanObjects(first, second, operation);
    } catch {
      get().flash('Operazione non riuscita. I solidi devono toccarsi.');
      return;
    }
    if (!mesh) {
      get().flash('Operazione non riuscita. I solidi devono toccarsi.');
      return;
    }
    const before = snapshot(state.project.objects, state.selectedIds);
    const objects = state.project.objects
      .filter((item) => item.id !== second.id)
      .map((item) => item.id === first.id ? { ...item, type: 'mesh' as const, mesh } : item);
    set({
      project: touchProject(state.project, objects),
      selectedIds: [first.id],
      past: pushPast(state.past, before),
      future: [],
      editId: null,
    });
  },

  mirrorSelected: (axis) => {
    const state = get();
    const id = state.selectedIds[0];
    const object = state.project.objects.find((item) => item.id === id);
    if (!object || object.type === 'group') return;
    const editable = object.type === 'mesh' && object.mesh ? object : { ...object, type: 'mesh' as const, mesh: meshFromObject(object) };
    if (!editable.mesh) return;
    const axisIndex = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
    const mirrored = mirrorPositions(editable.mesh, axisIndex);
    const size = meshSpan(editable.mesh, axisIndex);
    const position: Vec3 = [...editable.position];
    position[axisIndex] += size + 100;
    const copy: SceneObject = {
      ...editable,
      id: uid(),
      name: `${editable.name} specchio`,
      mesh: mirrored,
      position,
    };
    const before = snapshot(state.project.objects, state.selectedIds);
    const objects = state.project.objects.map((item) => item.id === object.id ? editable : item);
    objects.push(copy);
    set({
      project: touchProject(state.project, objects),
      selectedIds: [copy.id],
      past: pushPast(state.past, before),
      future: [],
    });
  },

  arraySelected: (axis, count, spacing) => {
    const state = get();
    const id = state.selectedIds[0];
    const object = state.project.objects.find((item) => item.id === id);
    if (!object || object.type === 'group') return;
    const copies = Math.min(12, Math.max(2, Math.round(count)));
    const step = Number.isFinite(spacing) ? spacing : 0;
    const axisIndex = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
    const before = snapshot(state.project.objects, state.selectedIds);
    const objects = state.project.objects.slice();
    for (let index = 1; index < copies; index += 1) {
      const position: Vec3 = [...object.position];
      position[axisIndex] += step * index;
      objects.push({
        ...object,
        id: uid(),
        name: `${object.name} ${index + 1}`,
        position,
        mesh: object.mesh ? { positions: object.mesh.positions.slice(), indices: object.mesh.indices.slice() } : undefined,
      });
    }
    set({
      project: touchProject(state.project, objects),
      past: pushPast(state.past, before),
      future: [],
    });
  },

  smoothSelected: () => mutateSolid(get, set, (mesh) => smoothMesh(mesh)),
  subdivideSelected: () => mutateSolid(get, set, (mesh) => subdivideMesh(mesh)),
  roundSelected: () => mutateSolid(get, set, (mesh) => roundMesh(mesh)),
  chamferSelected: (distance) => mutateSolid(get, set, (mesh) => chamferVertices(mesh, distance)),

  setSketchTool: (sketchTool) => set({
    sketchTool,
    sketchAnchor: null,
    sketchCurrent: null,
    sketchPoints: [],
    sketchCursor: null,
    sketchClosed: false,
    editId: null,
    sculptId: null,
  }),
  setSketchAnchor: (sketchAnchor) => set({ sketchAnchor, sketchCurrent: sketchAnchor }),
  setSketchCurrent: (sketchCurrent) => set({ sketchCurrent }),
  addSketchPoint: (point) => set((state) => ({ sketchPoints: [...state.sketchPoints, point], sketchClosed: false })),
  setSketchCursor: (sketchCursor) => set({ sketchCursor }),
  closeSketch: () => set({ sketchClosed: true }),
  setSketchHeight: (sketchHeight) => set({ sketchHeight }),
  setSketchPlane: (sketchPlane) => set({ sketchPlane }),
  cancelSketch: () => set({
    sketchTool: null,
    sketchAnchor: null,
    sketchCurrent: null,
    sketchPoints: [],
    sketchCursor: null,
    sketchClosed: false,
  }),

  commitSketch: () => {
    const state = get();
    if (!state.sketchTool) return;
    const plane = state.sketchPlane === 'face' ? facePlane(state) : GROUND_PLANE;
    if (!plane) {
      get().flash('Seleziona una faccia oppure disegna sul pavimento.');
      return;
    }
    let profile: [number, number][] | null = null;
    if (state.sketchTool === 'rectangle' && state.sketchAnchor && state.sketchCurrent) {
      profile = profileFromCorners(state.sketchAnchor, state.sketchCurrent, plane);
    } else if (state.sketchTool === 'circle' && state.sketchAnchor && state.sketchCurrent) {
      profile = circleOnPlane(state.sketchAnchor, state.sketchCurrent, plane);
    } else if (state.sketchTool === 'polyline' && state.sketchPoints.length >= 3) {
      profile = state.sketchPoints.map((point) => toPlane(point, plane));
    }
    if (!profile) {
      get().flash('Chiudi la forma prima di estruderla.');
      return;
    }
    const extruded = extrudeProfile(profile, state.sketchHeight);
    if (!extruded) {
      get().flash('La forma non è valida.');
      return;
    }
    const placed = embedOnPlane(extruded, plane);
    const before = snapshot(state.project.objects, state.selectedIds);
    const solid: SceneObject = {
      id: uid(),
      name: nextSolidName(state.project.objects),
      type: 'mesh',
      parentId: null,
      position: placed.position,
      rotation: [0, 0, 0],
      width: 0,
      height: 0,
      depth: 0,
      radius: 0,
      tube: 0,
      color: '#C4622D',
      material: 'opaco',
      mesh: placed.mesh,
    };
    set({
      project: touchProject(state.project, [...state.project.objects, solid]),
      selectedIds: [solid.id],
      past: pushPast(state.past, before),
      future: [],
      listOpen: true,
      sketchTool: null,
      sketchAnchor: null,
      sketchCurrent: null,
      sketchPoints: [],
      sketchCursor: null,
      sketchClosed: false,
    });
  },

  renameProject: (name) => {
    const trimmed = name.trim().slice(0, 80);
    if (!trimmed) return;
    set((state) => ({ project: { ...state.project, name: trimmed, updatedAt: Date.now() } }));
  },

  newProject: () => {
    repository.save(get().project);
    const project = createProject();
    const saved = repository.save(project);
    set({
      project,
      projects: repository.list(),
      selectedIds: [],
      past: [],
      future: [],
      listOpen: false,
      storageWarning: !saved,
    });
  },

  openProject: (id) => {
    repository.save(get().project);
    const project = repository.load(id);
    if (!project) return;
    repository.setActive(id);
    set({
      project,
      projects: repository.list(),
      selectedIds: [],
      past: [],
      future: [],
      listOpen: false,
    });
  },

  deleteProject: (id) => {
    const active = get().project.id === id;
    repository.remove(id);
    if (!active) {
      set({ projects: repository.list() });
      return;
    }
    const list = repository.list();
    const next = list[0] ? repository.load(list[0].id) : null;
    const project = next ?? createProject();
    if (!next) repository.save(project);
    else repository.setActive(project.id);
    set({
      project,
      projects: repository.list(),
      selectedIds: [],
      past: [],
      future: [],
    });
  },

  renameListedProject: (id, name) => {
    const trimmed = name.trim().slice(0, 80);
    if (!trimmed) return;
    if (get().project.id === id) {
      get().renameProject(trimmed);
      return;
    }
    const project = repository.load(id);
    if (!project) return;
    repository.save({ ...project, name: trimmed, updatedAt: Date.now() });
    set({ projects: repository.list() });
  },

  importProject: (incoming) => {
    repository.save(get().project);
    const collision = repository.load(incoming.id);
    const project = collision
      ? { ...incoming, id: uid(), name: `${incoming.name} importato`.slice(0, 80), updatedAt: Date.now() }
      : { ...incoming, updatedAt: Date.now() };
    repository.save(project);
    set({
      project,
      projects: repository.list(),
      selectedIds: [],
      past: [],
      future: [],
      listOpen: false,
      frameToken: get().frameToken + 1,
    });
  },

  setTheme: (theme) => {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* ignore */
    }
    set({ theme });
  },
}));

export function selectedWithDescendants(): Set<string> {
  const state = useStore.getState();
  return collectWithDescendants(state.project.objects, state.selectedIds);
}

let autosaveTimer = 0;
let lastSaved: Project | null = null;

export function startAutosave(): () => void {
  lastSaved = useStore.getState().project;
  const saveNow = () => {
    window.clearTimeout(autosaveTimer);
    const project = useStore.getState().project;
    lastSaved = project;
    const ok = repository.save(project);
    useStore.setState({ projects: repository.list(), storageWarning: !ok });
  };
  const unsubscribe = useStore.subscribe((state) => {
    if (state.project === lastSaved) return;
    lastSaved = state.project;
    window.clearTimeout(autosaveTimer);
    autosaveTimer = window.setTimeout(saveNow, 200);
  });
  const flush = () => saveNow();
  const onHide = () => {
    if (document.visibilityState === 'hidden') flush();
  };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', flush);
  return () => {
    unsubscribe();
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', flush);
    window.clearTimeout(autosaveTimer);
  };
}
