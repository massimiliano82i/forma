export type Unit = 'nm' | 'µm' | 'mm' | 'cm' | 'm';
export type Theme = 'light' | 'dark';
export type ShapeType = 'box' | 'cylinder' | 'sphere' | 'cone' | 'torus' | 'plane' | 'mesh' | 'group';
export type SolidType = Exclude<ShapeType, 'group' | 'mesh'>;
export type MaterialKind = 'opaco' | 'lucido' | 'metallo';
export type TransformMode = 'translate' | 'rotate' | 'scale';
export type EditElement = 'vertex' | 'edge' | 'face';
export type SketchTool = 'polyline' | 'rectangle' | 'circle';
export type BooleanOp = 'union' | 'subtract' | 'intersect';
export type Axis = 'x' | 'y' | 'z';
export type SculptBrush = 'draw' | 'inflate' | 'smooth' | 'flatten' | 'pinch' | 'grab';
export type MirrorAxis = 'off' | 'x' | 'y' | 'z';

/** Triangle mesh in the object's local space, millimeters. */
export interface MeshData {
  positions: number[];
  indices: number[];
}
export type ViewId = 'perspective' | 'top' | 'front' | 'side';
export type Vec3 = [number, number, number];

export interface SceneObject {
  id: string;
  name: string;
  type: ShapeType;
  parentId: string | null;
  /** Center of the object, in millimeters. */
  position: Vec3;
  /** Euler XYZ in degrees. */
  rotation: Vec3;
  width: number;
  height: number;
  depth: number;
  radius: number;
  tube: number;
  color: string;
  material: MaterialKind;
  mesh?: MeshData;
}

export interface Project {
  version: 1;
  id: string;
  name: string;
  unit: Unit;
  gridVisible: boolean;
  snapEnabled: boolean;
  /** Snap step in millimeters. */
  snapStep: number;
  objects: SceneObject[];
  createdAt: number;
  updatedAt: number;
}

export interface ProjectMeta {
  id: string;
  name: string;
  updatedAt: number;
  objectCount: number;
}

export interface BoundsMm {
  x: number;
  y: number;
  z: number;
}
