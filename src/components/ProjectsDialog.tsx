import { useRef, useState } from 'react';
import { useStore } from '../store';
import { parseProjectFile } from '../lib/model';

const dateFormat = new Intl.DateTimeFormat('it-IT', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

export function ProjectsDialog({ onClose }: { onClose: () => void }) {
  const projects = useStore((state) => state.projects);
  const currentId = useStore((state) => state.project.id);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="backdrop" onClick={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="projects-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="dialog-head">
          <h2 id="projects-title">Progetti</h2>
          <button type="button" onClick={onClose}>Chiudi</button>
        </header>
        <p className="hint-copy">Salvati su questo dispositivo.</p>
        <ul className="project-list">
          {projects.map((project) => (
            <li key={project.id} className={project.id === currentId ? 'current' : ''}>
              <div>
                {renameId === project.id ? (
                  <input
                    aria-label="Nuovo nome"
                    value={renameText}
                    autoFocus
                    onChange={(event) => setRenameText(event.target.value)}
                    onBlur={() => {
                      useStore.getState().renameListedProject(project.id, renameText);
                      setRenameId(null);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') event.currentTarget.blur();
                    }}
                  />
                ) : (
                  <strong>{project.name}</strong>
                )}
                <span>
                  {project.objectCount} forme · {dateFormat.format(project.updatedAt)}
                  {project.id === currentId ? ' · aperto' : ''}
                </span>
              </div>
              <div className="row-actions">
                {project.id !== currentId && (
                  <button type="button" onClick={() => { useStore.getState().openProject(project.id); onClose(); }}>Apri</button>
                )}
                <button type="button" onClick={() => { setRenameId(project.id); setRenameText(project.name); }}>Rinomina</button>
                {confirmId === project.id ? (
                  <button type="button" className="danger" onClick={() => { useStore.getState().deleteProject(project.id); setConfirmId(null); }}>
                    Conferma
                  </button>
                ) : (
                  <button type="button" onClick={() => setConfirmId(project.id)}>Elimina</button>
                )}
              </div>
            </li>
          ))}
        </ul>
        <footer className="dialog-foot">
          <button type="button" className="primary" onClick={() => { useStore.getState().newProject(); onClose(); }}>
            Nuovo progetto
          </button>
          <button type="button" onClick={() => inputRef.current?.click()}>Importa JSON</button>
          <input
            ref={inputRef}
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
                onClose();
              });
            }}
          />
        </footer>
        <p className="shortcuts">1 sposta · 2 ruota · 3 scala · Ctrl+Z annulla · Ctrl+D duplica · Canc elimina</p>
      </div>
    </div>
  );
}
