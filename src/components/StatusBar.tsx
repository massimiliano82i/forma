import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { VIEWS } from '../lib/palette';
import { measureMillimeters } from '../lib/scene';
import { UNITS, formatMeasure, snapLabel } from '../lib/units';
import type { BoundsMm, Unit } from '../types';

function label(bounds: BoundsMm | null, unit: Unit): string {
  if (!bounds) return 'Nessun ingombro';
  return `X ${formatMeasure(bounds.x, unit)} · Y ${formatMeasure(bounds.y, unit)} · Z ${formatMeasure(bounds.z, unit)} ${unit}`;
}

export function StatusBar() {
  const objects = useStore((state) => state.project.objects);
  const unit = useStore((state) => state.project.unit);
  const view = useStore((state) => state.view);
  const dragging = useStore((state) => state.dragging);
  const snap = useStore((state) => state.project.snapEnabled);
  const snapStep = useStore((state) => state.project.snapStep);
  const [bounds, setBounds] = useState<BoundsMm | null>(null);

  useEffect(() => {
    if (dragging) return;
    setBounds(measureMillimeters(objects));
  }, [dragging, objects]);

  return (
    <div className="status">
      <div className="pill measures">
        <div className="segment" role="group" aria-label="Unità">
          {UNITS.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={unit === item}
              onClick={() => useStore.getState().setUnit(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <p className="bounds" data-testid="bounds">
          <span className="bounds-k">Ingombro</span>
          <span>{label(bounds, unit)}</span>
        </p>
        {snap && (
          <button type="button" className="step-link" onClick={() => useStore.getState().cycleSnap()}>
            Passo {snapLabel(snapStep)}
          </button>
        )}
      </div>
      <div className="pill segment views" role="group" aria-label="Viste">
        {VIEWS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={view === item.id}
            title={item.id === 'front' ? 'Fronte (1)' : item.id === 'side' ? 'Lato (3)' : item.id === 'top' ? 'Pianta (7)' : item.label}
            onClick={() => useStore.getState().setView(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}
