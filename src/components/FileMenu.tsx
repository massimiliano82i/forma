import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { exportGLB, exportOBJ, exportSTL } from '../lib/export';
import { captureCanvas, saveFile, slugName } from '../lib/files';
import { parseProjectFile } from '../lib/model';
import { IconButton } from './IconButton';
import { IconDownload } from './icons';

export function FileMenu({ side = false }: { side?: boolean }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  async function withShapes(run: (name: string) => Promise<void>) {
    const project = useStore.getState().project;
    if (!project.objects.some((object) => object.type !== 'group')) {
      useStore.getState().flash('Aggiungi una forma prima di esportare.');
      return;
    }
    setOpen(false);
    try {
      await run(slugName(project.name));
    } catch {
      useStore.getState().flash('Esportazione non riuscita.');
    }
  }

  return (
    <div className="menu-root" ref={rootRef} data-menu-root>
      <IconButton label="File" pressed={open} onClick={() => setOpen((value) => !value)}>
        <IconDownload />
      </IconButton>
      {open && (
        <div className={side ? 'menu menu-side' : 'menu'} role="menu">
          <button type="button" role="menuitem" onClick={() => void withShapes(async (name) => {
            const buffer = await exportSTL(useStore.getState().project.objects);
            await saveFile(`${name}.stl`, new Blob([buffer], { type: 'model/stl' }));
          })}
          >
            STL
            <small>stampa 3D, millimetri</small>
          </button>
          <button type="button" role="menuitem" onClick={() => void withShapes(async (name) => {
            const text = await exportOBJ(useStore.getState().project.objects);
            await saveFile(`${name}.obj`, new Blob([text], { type: 'text/plain' }));
          })}
          >
            OBJ
            <small>millimetri</small>
          </button>
          <button type="button" role="menuitem" onClick={() => void withShapes(async (name) => {
            const buffer = await exportGLB(useStore.getState().project.objects);
            await saveFile(`${name}.glb`, new Blob([buffer], { type: 'model/gltf-binary' }));
          })}
          >
            GLB
            <small>metri</small>
          </button>
          <button type="button" role="menuitem" onClick={() => void (async () => {
            setOpen(false);
            const blob = await captureCanvas();
            if (!blob) {
              useStore.getState().flash('Immagine non disponibile.');
              return;
            }
            await saveFile(`${slugName(useStore.getState().project.name)}.png`, blob);
          })()}
          >
            PNG
            <small>vista attuale</small>
          </button>
          <button type="button" role="menuitem" onClick={() => void (async () => {
            const project = useStore.getState().project;
            setOpen(false);
            await saveFile(
              `${slugName(project.name)}.json`,
              new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }),
            );
          })()}
          >
            JSON
            <small>progetto</small>
          </button>
          <button type="button" role="menuitem" onClick={() => inputRef.current?.click()}>
            Importa JSON
          </button>
        </div>
      )}
      <input
        ref={inputRef}
        data-testid="import-json"
        className="file-input"
        type="file"
        accept="application/json,.json"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          void file.text().then((text) => {
            const project = parseProjectFile(text);
            if (!project) {
              useStore.getState().flash('Questo file non è un progetto Forma.');
              return;
            }
            useStore.getState().importProject(project);
            setOpen(false);
          });
        }}
      />
    </div>
  );
}
