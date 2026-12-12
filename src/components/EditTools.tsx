import { useState } from 'react';
import type { SceneObject } from '../types';
import { useStore } from '../store';
import { edgeLength, meshBounds } from '../lib/mesh';
import { formatMeasure, parseMeasure } from '../lib/units';
import { NumberField } from './NumberField';

export function EditTools({ object }: { object: SceneObject }) {
  const editing = useStore((state) => state.editId === object.id);
  const element = useStore((state) => state.editElement);
  const pickedVertices = useStore((state) => state.pickedVertices);
  const pickedEdge = useStore((state) => state.pickedEdge);
  const pickedTriangles = useStore((state) => state.pickedTriangles);
  if (!editing) {
    return (
      <div className="tool-grid">
        <button type="button" onClick={() => useStore.getState().roundSelected()}>Arrotonda</button>
        <button type="button" onClick={() => useStore.getState().subdivideSelected()}>Suddividi</button>
        <button type="button" onClick={() => useStore.getState().smoothSelected()}>Leviga</button>
        <button type="button" onClick={() => useStore.getState().mirrorSelected('x')}>Specchia X</button>
        <ArrayButton object={object} />
      </div>
    );
  }
  const mesh = object.mesh;
  const vertex = pickedVertices.length === 1 ? pickedVertices[0] : null;
  return (
    <div className="stack">
      <div className="segment">
        <button type="button" aria-pressed={element === 'vertex'} onClick={() => useStore.getState().setEditElement('vertex')}>Vertici</button>
        <button type="button" aria-pressed={element === 'edge'} onClick={() => useStore.getState().setEditElement('edge')}>Spigoli</button>
        <button type="button" aria-pressed={element === 'face'} onClick={() => useStore.getState().setEditElement('face')}>Facce</button>
      </div>
      {vertex != null && mesh && (
        <div className="field-grid">
          <NumberField label="Vertice X" kind="length" value={mesh.positions[vertex * 3] ?? 0} onCommit={(value) => useStore.getState().setEditedVertex(vertex, [value, mesh.positions[vertex * 3 + 1] ?? 0, mesh.positions[vertex * 3 + 2] ?? 0])} />
          <NumberField label="Vertice Y" kind="length" value={mesh.positions[vertex * 3 + 1] ?? 0} onCommit={(value) => useStore.getState().setEditedVertex(vertex, [mesh.positions[vertex * 3] ?? 0, value, mesh.positions[vertex * 3 + 2] ?? 0])} />
          <NumberField label="Vertice Z" kind="length" value={mesh.positions[vertex * 3 + 2] ?? 0} onCommit={(value) => useStore.getState().setEditedVertex(vertex, [mesh.positions[vertex * 3] ?? 0, mesh.positions[vertex * 3 + 1] ?? 0, value])} />
        </div>
      )}
      {pickedVertices.length > 1 && <p className="hint-copy">{pickedVertices.length} vertici. Trascina per spostarli insieme.</p>}
      {pickedEdge && mesh && (
        <NumberField
          label="Lunghezza spigolo"
          kind="length"
          min={0.000001}
          value={edgeLength(mesh, pickedEdge[0], pickedEdge[1])}
          onCommit={(value) => useStore.getState().setEditedEdgeLength(value)}
        />
      )}
      {element === 'face' && (
        <DistanceButton label="Spingi/tira" placeholder="Distanza" onApply={(distance) => useStore.getState().pushPull(distance)} />
      )}
      <DistanceButton label="Smussa" placeholder="Smusso" onApply={(distance) => useStore.getState().chamferSelected(Math.abs(distance))} />
      <div className="tool-grid">
        <button type="button" onClick={() => useStore.getState().roundSelected()}>Arrotonda</button>
        <button type="button" onClick={() => useStore.getState().subdivideSelected()}>Suddividi</button>
        <button type="button" onClick={() => useStore.getState().smoothSelected()}>Leviga</button>
        <button type="button" onClick={() => useStore.getState().endEdit()}>Fine</button>
      </div>
      {!pickedVertices.length && !pickedEdge && !pickedTriangles.length && (
        <p className="hint-copy">Tocca un vertice, uno spigolo o una faccia.</p>
      )}
    </div>
  );
}

function DistanceButton({ label, placeholder, onApply }: { label: string; placeholder: string; onApply: (mm: number) => void }) {
  const unit = useStore((state) => state.project.unit);
  const [text, setText] = useState('');
  return (
    <label className="field">
      <span>{label}</span>
      <input
        aria-label={placeholder}
        inputMode="decimal"
        placeholder="0"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => {
          const parsed = parseMeasure(text, unit);
          if (parsed == null || Math.abs(parsed) < 0.001) return;
          onApply(parsed);
          setText('');
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
        }}
      />
    </label>
  );
}

function ArrayButton({ object }: { object: SceneObject }) {
  const unit = useStore((state) => state.project.unit);
  const bounds = object.mesh ? meshBounds(object.mesh) : null;
  const fallback = bounds ? bounds.max[0] - bounds.min[0] + 100 : object.width + 100;
  const [count, setCount] = useState('3');
  const [step, setStep] = useState(() => formatMeasure(fallback, unit));
  return (
    <div className="array-row">
      <input aria-label="Copie" inputMode="numeric" value={count} onChange={(event) => setCount(event.target.value)} />
      <input aria-label="Passo serie" inputMode="decimal" value={step} onChange={(event) => setStep(event.target.value)} />
      <button
        type="button"
        onClick={() => {
          const spacing = parseMeasure(step, unit);
          const copies = Number(count);
          if (spacing == null || !Number.isFinite(copies)) return;
          useStore.getState().arraySelected('x', copies, spacing);
        }}
      >
        Serie
      </button>
    </div>
  );
}
