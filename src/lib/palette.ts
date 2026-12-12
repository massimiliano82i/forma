import type { MaterialKind, ShapeType, SolidType, ViewId } from '../types';

export const SWATCHES = [
  { name: 'Terracotta', hex: '#C4622D' },
  { name: 'Blu', hex: '#2A4E86' },
  { name: 'Verde', hex: '#3E6B4F' },
  { name: 'Sabbia', hex: '#D4A574' },
  { name: 'Mattone', hex: '#8E3E3E' },
  { name: 'Antracite', hex: '#3A3936' },
  { name: 'Grigio', hex: '#C5C2BA' },
  { name: 'Avorio', hex: '#F3EFE6' },
] as const;

export const COLOR_CYCLE = SWATCHES.slice(0, 6).map((swatch) => swatch.hex);

export const MATERIALS: { id: MaterialKind; label: string }[] = [
  { id: 'opaco', label: 'Opaco' },
  { id: 'lucido', label: 'Lucido' },
  { id: 'metallo', label: 'Metallo' },
];

export const SHAPE_LABEL: Record<ShapeType, string> = {
  box: 'Cubo',
  cylinder: 'Cilindro',
  sphere: 'Sfera',
  cone: 'Cono',
  torus: 'Toro',
  plane: 'Pannello',
  mesh: 'Solido',
  group: 'Gruppo',
};

export const SOLID_TYPES: SolidType[] = ['box', 'cylinder', 'sphere', 'cone', 'torus', 'plane'];

export const VIEWS: { id: ViewId; label: string }[] = [
  { id: 'perspective', label: 'Prospettiva' },
  { id: 'top', label: 'Pianta' },
  { id: 'front', label: 'Fronte' },
  { id: 'side', label: 'Lato' },
];

export function materialValues(kind: MaterialKind): { roughness: number; metalness: number } {
  if (kind === 'lucido') return { roughness: 0.16, metalness: 0.04 };
  if (kind === 'metallo') return { roughness: 0.38, metalness: 0.78 };
  return { roughness: 0.86, metalness: 0.02 };
}
