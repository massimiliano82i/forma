import { useState } from 'react';
import { useStore } from '../store';
import { useMediaQuery } from '../hooks';
import { SOLID_TYPES, SHAPE_LABEL } from '../lib/palette';
import { snapLabel } from '../lib/units';
import type { SculptBrush, SolidType, TransformMode } from '../types';
import { FileMenu } from './FileMenu';
import {
  IconFrame,
  IconGrid,
  IconMagnet,
  IconMove,
  IconPencil,
  IconRotate,
  IconScale,
  IconSculpt,
  ShapeIcon,
} from './icons';

type GroupId = 'crea' | 'modifica' | 'scolpisci' | 'disegna' | 'booleane' | 'vista';

const GROUPS: { id: GroupId; label: string }[] = [
  { id: 'crea', label: 'Crea' },
  { id: 'modifica', label: 'Modifica' },
  { id: 'scolpisci', label: 'Scolpisci' },
  { id: 'disegna', label: 'Disegna' },
  { id: 'booleane', label: 'Booleane' },
  { id: 'vista', label: 'Vista' },
];

const MODES: { id: TransformMode; label: string; shortcut: string; icon: typeof IconMove }[] = [
  { id: 'translate', label: 'Sposta', shortcut: 'G', icon: IconMove },
  { id: 'rotate', label: 'Ruota', shortcut: 'R', icon: IconRotate },
  { id: 'scale', label: 'Scala', shortcut: 'S', icon: IconScale },
];

const BRUSHES: { id: SculptBrush; label: string }[] = [
  { id: 'draw', label: 'Tira/Spingi' },
  { id: 'inflate', label: 'Gonfia' },
  { id: 'smooth', label: 'Liscia' },
  { id: 'flatten', label: 'Appiattisci' },
  { id: 'pinch', label: 'Pizzica' },
  { id: 'grab', label: 'Afferra' },
];

const DRAW = [
  { id: 'rectangle' as const, label: 'Rettangolo' },
  { id: 'circle' as const, label: 'Cerchio' },
  { id: 'polyline' as const, label: 'Polilinea' },
];

export function ToolDock() {
  const mobile = useMediaQuery('(max-width: 839px)');
  const [group, setGroup] = useState<GroupId>('crea');
  const mode = useStore((state) => state.transformMode);
  const editId = useStore((state) => state.editId);
  const sculptId = useStore((state) => state.sculptId);
  const brush = useStore((state) => state.sculptBrush);
  const sketchTool = useStore((state) => state.sketchTool);
  const snap = useStore((state) => state.project.snapEnabled);
  const snapStep = useStore((state) => state.project.snapStep);
  const grid = useStore((state) => state.project.gridVisible);
  const shown = mobile ? GROUPS.filter((item) => item.id === group) : GROUPS;

  function transform(next: TransformMode) {
    const state = useStore.getState();
    state.endSculpt();
    state.cancelSketch();
    state.endEdit();
    state.setMode(next);
  }

  function sculpt(next: SculptBrush) {
    const state = useStore.getState();
    if (!state.sculptId) state.beginSculpt();
    if (useStore.getState().sculptId) state.setSculptBrush(next);
  }

  return (
    <nav className="dock" aria-label="Comandi">
      {mobile && (
        <button type="button" className="oggetti-link" onClick={() => useStore.getState().toggleList()}>Oggetti</button>
      )}
      {mobile && (
        <div className="group-tabs" role="tablist" aria-label="Gruppi">
          {GROUPS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={group === item.id}
              className={group === item.id ? 'on' : ''}
              onClick={() => setGroup(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
      <div className="dock-groups">
        {shown.map((item) => (
          <section key={item.id} className="tool-group" aria-label={item.label}>
            <h2 className="group-label">{item.label}</h2>
            {item.id === 'crea' && SOLID_TYPES.map((type) => (
              <ToolButton key={type} label={SHAPE_LABEL[type]} onClick={() => useStore.getState().addShape(type as SolidType)}>
                <ShapeIcon type={type} />
              </ToolButton>
            ))}
            {item.id === 'modifica' && (
              <>
                {MODES.map((entry) => (
                  <ToolButton
                    key={entry.id}
                    label={entry.label}
                    shortcut={entry.shortcut}
                    pressed={!sculptId && !sketchTool && !editId && mode === entry.id}
                    onClick={() => transform(entry.id)}
                  >
                    <entry.icon />
                  </ToolButton>
                ))}
                <ToolButton label="Modifica" shortcut="Tab" pressed={Boolean(editId)} onClick={() => useStore.getState().beginEdit()}>
                  <IconPencil />
                </ToolButton>
              </>
            )}
            {item.id === 'scolpisci' && (
              <>
                <ToolButton label="Scolpisci" shortcut="B" pressed={Boolean(sculptId)} onClick={() => useStore.getState().beginSculpt()}>
                  <IconSculpt />
                </ToolButton>
                {BRUSHES.map((entry) => (
                  <ToolButton
                    key={entry.id}
                    label={entry.label}
                    shortcut="B"
                    pressed={Boolean(sculptId) && brush === entry.id}
                    onClick={() => sculpt(entry.id)}
                  >
                    <IconSculpt />
                  </ToolButton>
                ))}
              </>
            )}
            {item.id === 'disegna' && (
              <>
                <ToolButton label="Disegna" pressed={Boolean(sketchTool)} onClick={() => setGroup('disegna')}>
                  <IconPencil />
                </ToolButton>
                {DRAW.map((entry) => (
                  <ToolButton
                    key={entry.id}
                    label={entry.label}
                    pressed={sketchTool === entry.id}
                    onClick={() => useStore.getState().setSketchTool(entry.id)}
                  >
                    <IconPencil />
                  </ToolButton>
                ))}
              </>
            )}
            {item.id === 'booleane' && (
              <>
                <ToolButton label="Unione" onClick={() => useStore.getState().booleanSelected('union')}>
                  <IconPlusMark />
                </ToolButton>
                <ToolButton label="Sottrai" onClick={() => useStore.getState().booleanSelected('subtract')}>
                  <IconMinus />
                </ToolButton>
                <ToolButton label="Interseca" onClick={() => useStore.getState().booleanSelected('intersect')}>
                  <IconIntersect />
                </ToolButton>
              </>
            )}
            {item.id === 'vista' && (
              <>
                <ToolButton label="Inquadra" shortcut="F" onClick={() => useStore.getState().frame()}>
                  <IconFrame />
                </ToolButton>
                <ToolButton label="Griglia" pressed={grid} onClick={() => useStore.getState().toggleGrid()}>
                  <IconGrid />
                </ToolButton>
                <ToolButton
                  label={snap ? `Aggancio ${snapLabel(snapStep)}` : 'Aggancio'}
                  pressed={snap}
                  onClick={() => useStore.getState().toggleSnap()}
                >
                  <IconMagnet />
                </ToolButton>
              </>
            )}
            </section>
        ))}
      </div>
      {!mobile && (
        <div className="dock-file">
          <h2 className="group-label">File</h2>
          <FileMenu side />
        </div>
      )}
    </nav>
  );
}

function ToolButton({
  label,
  shortcut,
  pressed,
  onClick,
  children,
}: {
  label: string;
  shortcut?: string;
  pressed?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      className={pressed ? 'tool-btn on' : 'tool-btn'}
      aria-label={label}
      aria-pressed={pressed || undefined}
      title={shortcut ? `${label} (${shortcut})` : label}
      onClick={onClick}
    >
      {children}
      <span>{label}</span>
      {shortcut && <kbd>{shortcut}</kbd>}
    </button>
  );
}

function IconPlusMark() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
function IconMinus() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M5 12h14" />
    </svg>
  );
}
function IconIntersect() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <circle cx="10" cy="12" r="5" />
      <circle cx="14" cy="12" r="5" />
    </svg>
  );
}
