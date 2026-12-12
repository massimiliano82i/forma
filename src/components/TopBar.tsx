import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { useMediaQuery } from '../hooks';
import { IconButton } from './IconButton';
import { IconFolder, IconMoon, IconRedo, IconSun, IconUndo } from './icons';
import { FileMenu } from './FileMenu';

export function TopBar({ onProjects, onHelp }: { onProjects: () => void; onHelp: () => void }) {
  const mobile = useMediaQuery('(max-width: 839px)');
  const name = useStore((state) => state.project.name);
  const theme = useStore((state) => state.theme);
  const canUndo = useStore((state) => state.past.length > 0);
  const canRedo = useStore((state) => state.future.length > 0);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(name);

  useEffect(() => setText(name), [name]);

  return (
    <header className="topbar">
      <div className="cluster">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          <span className="brand-name">Forma</span>
        </div>
        {editing ? (
          <input
            className="name-input"
            aria-label="Nome progetto"
            value={text}
            autoFocus
            onChange={(event) => setText(event.target.value)}
            onBlur={() => {
              useStore.getState().renameProject(text);
              setEditing(false);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
              if (event.key === 'Escape') {
                setText(name);
                setEditing(false);
              }
            }}
          />
        ) : (
          <button type="button" className="project-name" onClick={() => setEditing(true)}>
            {name}
          </button>
        )}
      </div>
      <div className="cluster actions">
        <IconButton className="top-history" label="Annulla" onClick={() => useStore.getState().undo()}>
          <span className={canUndo ? '' : 'dim'}><IconUndo /></span>
        </IconButton>
        <IconButton className="top-history" label="Ripristina" onClick={() => useStore.getState().redo()}>
          <span className={canRedo ? '' : 'dim'}><IconRedo /></span>
        </IconButton>
        {mobile && <FileMenu />}
        <IconButton label="Aiuto" shortcut="?" onClick={onHelp}>
          <span className="help-mark">?</span>
        </IconButton>
        <IconButton
          label={theme === 'light' ? 'Tema scuro' : 'Tema chiaro'}
          onClick={() => useStore.getState().setTheme(theme === 'light' ? 'dark' : 'light')}
        >
          {theme === 'light' ? <IconMoon /> : <IconSun />}
        </IconButton>
        <IconButton label="Progetti" onClick={onProjects}>
          <IconFolder />
        </IconButton>
      </div>
    </header>
  );
}
