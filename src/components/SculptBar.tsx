import { MAX_TRIANGLES } from '../lib/sculpt';
import { useStore } from '../store';
import type { MirrorAxis, SculptBrush } from '../types';
import { NumberField } from './NumberField';

const BRUSHES: { id: SculptBrush; label: string }[] = [
  { id: 'draw', label: 'Tira/Spingi' },
  { id: 'inflate', label: 'Gonfia' },
  { id: 'smooth', label: 'Liscia' },
  { id: 'flatten', label: 'Appiattisci' },
  { id: 'pinch', label: 'Pizzica' },
  { id: 'grab', label: 'Afferra' },
];

const MIRRORS: { id: MirrorAxis; label: string }[] = [
  { id: 'off', label: 'No' },
  { id: 'x', label: 'X' },
  { id: 'y', label: 'Y' },
  { id: 'z', label: 'Z' },
];

export function SculptBar() {
  const sculptId = useStore((state) => state.sculptId);
  const brush = useStore((state) => state.sculptBrush);
  const radius = useStore((state) => state.sculptRadius);
  const strength = useStore((state) => state.sculptStrength);
  const softness = useStore((state) => state.sculptSoftness);
  const mirror = useStore((state) => state.sculptMirror);
  const triangles = useStore((state) => {
    const mesh = state.project.objects.find((item) => item.id === state.sculptId)?.mesh;
    return mesh ? mesh.indices.length / 3 : 0;
  });
  if (!sculptId) return null;
  const capped = triangles >= MAX_TRIANGLES;
  return (
    <div className="sketch-bar sculpt-bar" data-testid="sculpt-bar">
      <strong>Scolpisci</strong>
      <span className="live-measure">{BRUSHES.find((item) => item.id === brush)?.label}</span>
      <NumberField label="Raggio" kind="length" min={0.000001} value={radius} onCommit={(value) => useStore.getState().setSculptRadius(value)} />
      <label className="field">
        <span>Forza {Math.round(strength * 100)}</span>
        <input aria-label="Forza" type="range" min={1} max={100} value={Math.round(strength * 100)} onChange={(event) => useStore.getState().setSculptStrength(Number(event.target.value) / 100)} />
      </label>
      <label className="field">
        <span>Morbidezza {Math.round(softness * 100)}</span>
        <input aria-label="Morbidezza" type="range" min={0} max={100} value={Math.round(softness * 100)} onChange={(event) => useStore.getState().setSculptSoftness(Number(event.target.value) / 100)} />
      </label>
      <div className="segment" role="group" aria-label="Simmetria">
        {MIRRORS.map((item) => (
          <button key={item.id} type="button" aria-pressed={mirror === item.id} onClick={() => useStore.getState().setSculptMirror(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      <span className="live-measure">
        {triangles.toLocaleString('it-IT')} triangoli{capped ? ' · limite' : ''}
      </span>
      <button type="button" onClick={() => useStore.getState().endSculpt()}>Fine</button>
    </div>
  );
}
