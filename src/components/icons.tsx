import type { ReactNode, SVGProps } from 'react';
import type { SolidType } from '../types';

function Svg({ children, ...props }: SVGProps<SVGSVGElement> & { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      {children}
    </svg>
  );
}

export function IconCube() {
  return <Svg><path d="M12 3.5 20 8v8L12 20.5 4 16V8l8-4.5Z" /><path d="M12 12.2 20 8M12 12.2 4 8M12 12.2v8.3" /></Svg>;
}
export function IconCylinder() {
  return <Svg><ellipse cx="12" cy="6.5" rx="6" ry="2.4" /><path d="M6 6.5v11c0 1.3 2.7 2.4 6 2.4s6-1.1 6-2.4v-11" /></Svg>;
}
export function IconSphere() {
  return <Svg><circle cx="12" cy="12" r="7" /><path d="M5 12h14" /><path d="M12 5c2 2.1 3 4.4 3 7s-1 4.9-3 7c-2-2.1-3-4.4-3-7s1-4.9 3-7Z" /></Svg>;
}
export function IconCone() {
  return <Svg><path d="M12 4.2 19.2 18H4.8L12 4.2Z" /><path d="M5.2 18c1.5 1.1 4 1.8 6.8 1.8s5.3-.7 6.8-1.8" /></Svg>;
}
export function IconTorus() {
  return <Svg><ellipse cx="12" cy="13" rx="7.2" ry="3.1" /><ellipse cx="12" cy="13" rx="2.7" ry="1.15" /></Svg>;
}
export function IconPanel() {
  return <Svg><path d="M7 4.5h10v15H7z" /><path d="M9.5 4.5v15" /></Svg>;
}
export function IconPlus() {
  return <Svg><path d="M12 5v14M5 12h14" /></Svg>;
}
export function IconMove() {
  return <Svg><path d="M12 4v16M4 12h16" /><path d="m8 8 4-4 4 4M8 16l4 4 4-4" /></Svg>;
}
export function IconRotate() {
  return <Svg><path d="M20 12a8 8 0 1 1-2.3-5.6" /><path d="M20 4.5V9h-4.5" /></Svg>;
}
export function IconScale() {
  return <Svg><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" /></Svg>;
}
export function IconMagnet() {
  return <Svg><path d="M7 4.5v7.2a5 5 0 0 0 10 0V4.5" /><path d="M7 4.5v3.2M17 4.5v3.2" /></Svg>;
}
export function IconGrid() {
  return <Svg><path d="M5 5h14v14H5zM5 12h14M12 5v14" /></Svg>;
}
export function IconUndo() {
  return <Svg><path d="M8 8H4v4" /><path d="M4.6 12a7.4 7.4 0 1 0 1.8-5.1L4 8" /></Svg>;
}
export function IconRedo() {
  return <Svg><path d="M16 8h4v4" /><path d="M19.4 12a7.4 7.4 0 1 1-1.8-5.1L20 8" /></Svg>;
}
export function IconTrash() {
  return <Svg><path d="M5 7h14M9.5 7V5h5v2M8.2 7l.7 12h6.2l.7-12" /></Svg>;
}
export function IconDuplicate() {
  return <Svg><rect x="8" y="8" width="10" height="10" rx="1.5" /><path d="M6 16V6h10" /></Svg>;
}
export function IconFrame() {
  return <Svg><path d="M8 4H4v4M16 4h4v4M8 20H4v-4M16 20h4v-4" /></Svg>;
}
export function IconSun() {
  return <Svg><circle cx="12" cy="12" r="3.2" /><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6 18 18M18 6l-1.4 1.4M7.4 16.6 6 18" /></Svg>;
}
export function IconMoon() {
  return <Svg><path d="M16 3.6A7.6 7.6 0 1 0 20.2 16 6.6 6.6 0 0 1 16 3.6Z" /></Svg>;
}
export function IconFolder() {
  return <Svg><path d="M4 8.2V18h16V8.2H12.2L10.4 6H4v2.2Z" /></Svg>;
}
export function IconDownload() {
  return <Svg><path d="M12 4.5v10M8 11l4 4 4-4M5.5 19h13" /></Svg>;
}
export function IconClose() {
  return <Svg><path d="M6 6l12 12M18 6 6 18" /></Svg>;
}
export function IconList() {
  return <Svg><path d="M9 7h10M9 12h10M9 17h10" /><path d="M5 7h.01M5 12h.01M5 17h.01" /></Svg>;
}
export function IconSculpt() {
  return <Svg><path d="M12 3c2 3 3 5 3 7a3 3 0 0 1-6 0c0-2 1-4 3-7Z" /><path d="M8 14c-2 1.2-3 3-3 5h14c0-2-1-3.8-3-5" /></Svg>;
}
export function IconPencil() {
  return <Svg><path d="M4 20h4l10.5-10.5a2 2 0 0 0-2.8-2.8L5.2 17.2 4 20Z" /><path d="m13.5 6.5 3 3" /></Svg>;
}
export function IconGroup() {
  return <Svg><rect x="4" y="6" width="8" height="8" rx="1.2" /><rect x="12" y="10" width="8" height="8" rx="1.2" /></Svg>;
}

const SHAPE_ICONS: Record<SolidType, () => ReactNode> = {
  box: IconCube,
  cylinder: IconCylinder,
  sphere: IconSphere,
  cone: IconCone,
  torus: IconTorus,
  plane: IconPanel,
};

export function ShapeIcon({ type }: { type: SolidType }) {
  const Icon = SHAPE_ICONS[type];
  return <Icon />;
}
