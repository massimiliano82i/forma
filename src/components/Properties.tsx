import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { useMediaQuery } from '../hooks';
import { collectWithDescendants } from '../lib/model';
import { MATERIALS, SHAPE_LABEL, SWATCHES } from '../lib/palette';
import { measureMillimeters } from '../lib/scene';
import { formatMeasure } from '../lib/units';
import type { SceneObject } from '../types';
import { IconButton } from './IconButton';
import { NumberField } from './NumberField';
import { IconClose, IconDuplicate, IconGroup, IconTrash } from './icons';
import { EditTools } from './EditTools';

function rows(objects: SceneObject[], parentId: string | null, depth: number): { object: SceneObject; depth: number }[] {
  const list: { object: SceneObject; depth: number }[] = [];
  for (const object of objects) {
    if (object.parentId !== parentId) continue;
    list.push({ object, depth });
    list.push(...rows(objects, object.id, depth + 1));
  }
  return list;
}

export function Properties() {
  const mobile = useMediaQuery('(max-width: 839px)');
  const objects = useStore((state) => state.project.objects);
  const selectedIds = useStore((state) => state.selectedIds);
  const listOpen = useStore((state) => state.listOpen);
  const multi = useStore((state) => state.multiSelect);
  const unit = useStore((state) => state.project.unit);
  const editing = useStore((state) => Boolean(state.editId));
  const [expanded, setExpanded] = useState(false);
  const [showList, setShowList] = useState(false);
  const selectedKey = selectedIds.join(',');

  useEffect(() => {
    if (mobile) setExpanded(false);
  }, [mobile, selectedKey]);

  const show = mobile ? listOpen && objects.length > 0 : objects.length > 0;
  if (!show) return null;

  const selected = objects.filter((object) => selectedIds.includes(object.id));
  const single = selected.length === 1 ? selected[0] : undefined;

  return (
    <aside className={expanded || !mobile ? 'panel' : 'panel collapsed'} data-testid="properties">
      <div className="panel-head">
        {selected.length > 0 && (
          <button type="button" className="text-btn" onClick={() => setShowList(true)}>
            Oggetti
          </button>
        )}
        {mobile ? (
          <button
            type="button"
            className="panel-toggle"
            aria-label={expanded ? 'Chiudi proprietà' : 'Apri proprietà'}
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            <strong>{single ? single.name : selected.length > 1 ? `${selected.length} oggetti` : 'Oggetti'}</strong>
            <span>{single ? SHAPE_LABEL[single.type] : 'elenco'}</span>
          </button>
        ) : (
          <div className="panel-title">
            <strong>{single ? single.name : selected.length > 1 ? `${selected.length} oggetti` : 'Oggetti'}</strong>
            {single && <span>{SHAPE_LABEL[single.type]}</span>}
          </div>
        )}
        <IconButton label="Chiudi" onClick={() => {
          useStore.getState().clearSelection();
          if (mobile) useStore.getState().toggleList();
        }}>
          <IconClose />
        </IconButton>
      </div>
      <div className="panel-body">
        {(selected.length === 0 || (showList && !editing)) && (
          <ObjectList
            objects={objects}
            multi={multi}
            onPick={(additive) => setShowList(additive)}
          />
        )}
        {selected.length > 1 && <MultiSelection />}
        {single && (!showList || editing) && <SingleSelection object={single} objects={objects} unitLabel={unit} />}
      </div>
    </aside>
  );
}

function ObjectList({ objects, multi, onPick }: { objects: SceneObject[]; multi: boolean; onPick: (additive: boolean) => void }) {
  return (
    <div className="object-list">
      <button
        type="button"
        className={multi ? 'text-btn on' : 'text-btn'}
        aria-pressed={multi}
        onClick={() => useStore.getState().toggleMulti()}
      >
        Selezione multipla
      </button>
      {rows(objects, null, 0).map(({ object, depth }) => {
        const selected = useStore.getState().selectedIds.includes(object.id);
        return (
          <button
            key={object.id}
            type="button"
            className={selected ? 'obj-row on' : 'obj-row'}
            style={{ paddingLeft: 10 + depth * 14 }}
            onClick={(event) => {
              const additive = multi || event.shiftKey;
              useStore.getState().select(object.id, additive);
              onPick(additive);
            }}
          >
            <i style={{ background: object.type === 'group' ? 'transparent' : object.color }} />
            <span>{object.name}</span>
          </button>
        );
      })}
    </div>
  );
}

function MultiSelection() {
  return (
    <div className="stack">
      <p className="hint-copy">Stesso livello per creare un gruppo.</p>
      <div className="action-row">
        <button type="button" onClick={() => useStore.getState().group()}><IconGroup /> Raggruppa</button>
        <button type="button" onClick={() => useStore.getState().duplicate()}><IconDuplicate /> Duplica</button>
        <button type="button" className="danger" onClick={() => useStore.getState().removeSelected()}><IconTrash /> Elimina</button>
      </div>
    </div>
  );
}

function SingleSelection({ object, objects, unitLabel }: { object: SceneObject; objects: SceneObject[]; unitLabel: string }) {
  const sculpting = useStore((state) => state.sculptId === object.id);
  const sketching = useStore((state) => Boolean(state.sketchTool));
  const [name, setName] = useState(object.name);
  useEffect(() => setName(object.name), [object.name]);
  const bounds = measureMillimeters(objects, collectWithDescendants(objects, [object.id]));
  const parent = object.parentId ? objects.find((item) => item.id === object.parentId) : undefined;
  const childCount = objects.filter((item) => item.parentId === object.id).length;

  return (
    <div className="stack">
      <label className="field">
        <span>Nome</span>
        <input
          aria-label="Nome oggetto"
          value={name}
          onChange={(event) => setName(event.target.value)}
          onBlur={() => useStore.getState().renameObject(object.id, name)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
          }}
        />
      </label>

      {sculpting && <p className="hint-copy">Trascina sul solido. [ e ] cambiano il raggio, B cambia pennello.</p>}
      {sketching && <p className="hint-copy">Chiudi la forma e premi Crea solido. Esc annulla il disegno.</p>}
      {!sculpting && !sketching && object.type !== 'group' && object.type !== 'mesh' && <SizeFields object={object} />}
      {!sculpting && !sketching && object.type !== 'group' && <EditTools object={object} />}
      {object.type === 'group' && <p className="hint-copy">{childCount} forme nel gruppo.</p>}

      <div className="field-grid">
        <NumberField label="Posizione X" kind="length" value={object.position[0]} onCommit={(value) => useStore.getState().setPosition(object.id, [value, object.position[1], object.position[2]], true)} />
        <NumberField label="Posizione Y" kind="length" value={object.position[1]} onCommit={(value) => useStore.getState().setPosition(object.id, [object.position[0], value, object.position[2]], true)} />
        <NumberField label="Posizione Z" kind="length" value={object.position[2]} onCommit={(value) => useStore.getState().setPosition(object.id, [object.position[0], object.position[1], value], true)} />
        <NumberField label="Rotazione X" kind="angle" value={object.rotation[0]} onCommit={(value) => useStore.getState().setRotation(object.id, [value, object.rotation[1], object.rotation[2]], true)} />
        <NumberField label="Rotazione Y" kind="angle" value={object.rotation[1]} onCommit={(value) => useStore.getState().setRotation(object.id, [object.rotation[0], value, object.rotation[2]], true)} />
        <NumberField label="Rotazione Z" kind="angle" value={object.rotation[2]} onCommit={(value) => useStore.getState().setRotation(object.id, [object.rotation[0], object.rotation[1], value], true)} />
      </div>

      {object.type !== 'group' && (
        <>
          <div className="swatches" role="group" aria-label="Colore">
            {SWATCHES.map((swatch) => (
              <button
                key={swatch.hex}
                type="button"
                className={object.color.toLowerCase() === swatch.hex.toLowerCase() ? 'swatch on' : 'swatch'}
                style={{ background: swatch.hex }}
                aria-label={`Colore ${swatch.name}`}
                aria-pressed={object.color.toLowerCase() === swatch.hex.toLowerCase()}
                onClick={() => useStore.getState().setColor(object.id, swatch.hex)}
              />
            ))}
            <label className="swatch custom">
              <span className="sr">Colore personalizzato</span>
              <input
                type="color"
                value={/^#[0-9a-fA-F]{6}$/.test(object.color) ? object.color : '#c4622d'}
                aria-label="Colore personalizzato"
                onChange={(event) => useStore.getState().setColor(object.id, event.target.value)}
              />
            </label>
          </div>
          <div className="segment materials" role="group" aria-label="Materiale">
            {MATERIALS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={object.material === item.id}
                onClick={() => useStore.getState().setMaterial(object.id, item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </>
      )}

      {bounds && (
        <p className="selection-bounds">
          Ingombro {formatMeasure(bounds.x, useStore.getState().project.unit)} × {formatMeasure(bounds.y, useStore.getState().project.unit)} × {formatMeasure(bounds.z, useStore.getState().project.unit)} {unitLabel}
        </p>
      )}

      {parent && (
        <button type="button" className="text-btn" onClick={() => useStore.getState().select(parent.id, false)}>
          Gruppo: {parent.name}
        </button>
      )}

      <div className="action-row">
        {object.type === 'group' && (
          <button type="button" onClick={() => useStore.getState().ungroup()}><IconGroup /> Separa</button>
        )}
        <button type="button" onClick={() => useStore.getState().duplicate()}><IconDuplicate /> Duplica</button>
        <button type="button" className="danger" onClick={() => useStore.getState().removeSelected()}><IconTrash /> Elimina</button>
      </div>
    </div>
  );
}

function SizeFields({ object }: { object: SceneObject }) {
  const set = (patch: Partial<Pick<SceneObject, 'width' | 'height' | 'depth' | 'radius' | 'tube'>>) => {
    useStore.getState().setSize(object.id, patch, true);
  };
  if (object.type === 'box') {
    return (
      <div className="field-grid">
        <NumberField label="Larghezza" kind="length" min={0.000001} value={object.width} onCommit={(width) => set({ width })} />
        <NumberField label="Altezza" kind="length" min={0.000001} value={object.height} onCommit={(height) => set({ height })} />
        <NumberField label="Profondità" kind="length" min={0.000001} value={object.depth} onCommit={(depth) => set({ depth })} />
      </div>
    );
  }
  if (object.type === 'plane') {
    return (
      <div className="field-grid">
        <NumberField label="Larghezza" kind="length" min={0.000001} value={object.width} onCommit={(width) => set({ width })} />
        <NumberField label="Altezza" kind="length" min={0.000001} value={object.height} onCommit={(height) => set({ height })} />
        <NumberField label="Spessore" kind="length" min={0.000001} value={object.depth} onCommit={(depth) => set({ depth })} />
      </div>
    );
  }
  if (object.type === 'sphere') {
    return (
      <div className="field-grid">
        <NumberField label="Raggio" kind="length" min={0.000001} value={object.radius} onCommit={(radius) => set({ radius })} />
      </div>
    );
  }
  if (object.type === 'torus') {
    return (
      <div className="field-grid">
        <NumberField label="Raggio" kind="length" min={0.000001} value={object.radius} onCommit={(radius) => set({ radius })} />
        <NumberField label="Tubo" kind="length" min={0.000001} value={object.tube} onCommit={(tube) => set({ tube })} />
      </div>
    );
  }
  return (
    <div className="field-grid">
      <NumberField label="Raggio" kind="length" min={0.000001} value={object.radius} onCommit={(radius) => set({ radius })} />
      <NumberField label="Altezza" kind="length" min={0.000001} value={object.height} onCommit={(height) => set({ height })} />
    </div>
  );
}
