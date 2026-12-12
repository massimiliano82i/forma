import { useState } from 'react';
import { useStore } from '../store';
import { formatMeasure, parseMeasure } from '../lib/units';
import {
  GROUND_PLANE,
  fromPlane,
  planeFromNormal,
  toPlane,
  type PlaneFrame,
} from '../lib/sketch';
import { faceOfTriangle, localToWorld, vertexCentroid, worldNormal } from '../lib/mesh';
import type { Vec3 } from '../types';

function planeNow(): PlaneFrame {
  const state = useStore.getState();
  if (state.sketchPlane !== 'face') return GROUND_PLANE;
  const object = state.project.objects.find((item) => item.id === state.editId);
  if (!object?.mesh || !state.pickedTriangles.length) return GROUND_PLANE;
  const face = faceOfTriangle(object.mesh, state.pickedTriangles[0] ?? 0);
  if (!face) return GROUND_PLANE;
  return planeFromNormal(localToWorld(object, vertexCentroid(object.mesh, face.vertices)), worldNormal(object, face.normal));
}

export function SketchBar() {
  const tool = useStore((state) => state.sketchTool);
  const anchor = useStore((state) => state.sketchAnchor);
  const current = useStore((state) => state.sketchCurrent);
  const points = useStore((state) => state.sketchPoints);
  const cursor = useStore((state) => state.sketchCursor);
  const height = useStore((state) => state.sketchHeight);
  const unit = useStore((state) => state.project.unit);
  const closed = useStore((state) => state.sketchClosed);
  const canUseFace = useStore((state) => state.pickedTriangles.length > 0);
  const planeMode = useStore((state) => state.sketchPlane);
  if (!tool) return null;
  const plane = planeNow();
  const title = tool === 'rectangle' ? 'Rettangolo' : tool === 'circle' ? 'Cerchio' : 'Polilinea';
  return (
    <div className="sketch-bar" data-testid="sketch-bar">
      <strong>{title}</strong>
      <div className="segment">
        <button type="button" aria-pressed={planeMode === 'ground'} onClick={() => useStore.getState().setSketchPlane('ground')}>Pavimento</button>
        <button type="button" aria-pressed={planeMode === 'face'} disabled={!canUseFace} onClick={() => useStore.getState().setSketchPlane('face')}>Faccia</button>
      </div>
      {tool === 'rectangle' && anchor && current && (
        <RectangleFields anchor={anchor} current={current} plane={plane} />
      )}
      {tool === 'circle' && anchor && current && (
        <RadiusField anchor={anchor} current={current} plane={plane} />
      )}
      {tool === 'polyline' && (
        <PolylineFields points={points} cursor={cursor} closed={closed} />
      )}
      <label className="field sketch-height">
        <span>Altezza</span>
        <input
          aria-label="Altezza estrusione"
          inputMode="decimal"
          value={formatMeasure(height, unit)}
          onChange={(event) => {
            const parsed = parseMeasure(event.target.value, unit);
            if (parsed != null) useStore.getState().setSketchHeight(parsed);
          }}
        />
      </label>
      {tool === 'polyline' && points.length >= 3 && !closed && (
        <button type="button" onClick={() => useStore.getState().closeSketch()}>Chiudi forma</button>
      )}
      <button type="button" className="primary" onClick={() => useStore.getState().commitSketch()}>Crea solido</button>
      <button type="button" onClick={() => useStore.getState().cancelSketch()}>Annulla</button>
    </div>
  );
}

function RectangleFields({ anchor, current, plane }: { anchor: Vec3; current: Vec3; plane: PlaneFrame }) {
  const unit = useStore((state) => state.project.unit);
  const a = toPlane(anchor, plane);
  const b = toPlane(current, plane);
  const width = b[0] - a[0];
  const depth = b[1] - a[1];
  return (
    <>
      <MeasureInput
        label="Larghezza disegno"
        mm={Math.abs(width)}
        onCommit={(value) => {
          const sign = width < 0 ? -1 : 1;
          useStore.getState().setSketchCurrent(fromPlane(a[0] + sign * value, b[1], plane));
        }}
      />
      <MeasureInput
        label="Profondità disegno"
        mm={Math.abs(depth)}
        onCommit={(value) => {
          const sign = depth < 0 ? -1 : 1;
          useStore.getState().setSketchCurrent(fromPlane(b[0], a[1] + sign * value, plane));
        }}
      />
      <span className="live-measure">{formatMeasure(Math.abs(width), unit)} × {formatMeasure(Math.abs(depth), unit)} {unit}</span>
    </>
  );
}

function RadiusField({ anchor, current, plane }: { anchor: Vec3; current: Vec3; plane: PlaneFrame }) {
  const unit = useStore((state) => state.project.unit);
  const a = toPlane(anchor, plane);
  const b = toPlane(current, plane);
  const radius = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return (
    <>
      <MeasureInput
        label="Raggio disegno"
        mm={radius}
        onCommit={(value) => {
          const len = radius || 1;
          const dirx = (b[0] - a[0]) / len;
          const diry = (b[1] - a[1]) / len;
          useStore.getState().setSketchCurrent(fromPlane(a[0] + dirx * value, a[1] + diry * value, plane));
        }}
      />
      <span className="live-measure">Raggio {formatMeasure(radius, unit)} {unit}</span>
    </>
  );
}

function PolylineFields({ points, cursor, closed }: { points: Vec3[]; cursor: Vec3 | null; closed: boolean }) {
  const unit = useStore((state) => state.project.unit);
  const last = points[points.length - 1];
  const prev = points.length >= 2 ? points[points.length - 2] : null;
  const aim = !closed && last && cursor ? cursor : last;
  const segment = last && aim && !closed
    ? Math.hypot(aim[0] - last[0], aim[1] - last[1], aim[2] - last[2])
    : prev && last
      ? Math.hypot(last[0] - prev[0], last[1] - prev[1], last[2] - prev[2])
      : 0;
  return (
    <>
      <span className="live-measure">{points.length} punti · lato {formatMeasure(segment, unit)} {unit}</span>
      <MeasureInput
        label="Lunghezza"
        mm={segment}
        onCommit={(value) => {
          const state = useStore.getState();
          const end = state.sketchPoints[state.sketchPoints.length - 1];
          const target = state.sketchCursor ?? end;
          if (!end || !target) return;
          const dx = target[0] - end[0];
          const dy = target[1] - end[1];
          const dz = target[2] - end[2];
          const len = Math.hypot(dx, dy, dz) || 1;
          state.addSketchPoint([
            end[0] + (dx / len) * value,
            end[1] + (dy / len) * value,
            end[2] + (dz / len) * value,
          ]);
        }}
      />
    </>
  );
}

function MeasureInput({ label, mm, onCommit }: { label: string; mm: number; onCommit: (mm: number) => void }) {
  const unit = useStore((state) => state.project.unit);
  const [text, setText] = useState(() => formatMeasure(mm, unit));
  const [focused, setFocused] = useState(false);
  const shown = focused ? text : formatMeasure(mm, unit);
  return (
    <label className="field">
      <span>{label}</span>
      <input
        aria-label={label}
        inputMode="decimal"
        value={shown}
        onFocus={() => {
          setFocused(true);
          setText(formatMeasure(mm, unit));
        }}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => {
          const parsed = parseMeasure(text, unit);
          if (parsed != null) onCommit(Math.abs(parsed));
          setFocused(false);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
        }}
      />
    </label>
  );
}
