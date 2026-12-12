import { useEffect, useState } from 'react';
import { useStore, startAutosave } from './store';
import { Viewport } from './components/Viewport';
import { TopBar } from './components/TopBar';
import { ToolDock } from './components/ToolDock';
import { StatusBar } from './components/StatusBar';
import { Properties } from './components/Properties';
import { ProjectsDialog } from './components/ProjectsDialog';
import { SculptBar } from './components/SculptBar';
import { SketchBar } from './components/SketchBar';
import { HelpOverlay } from './components/HelpOverlay';
import { ContextMenuHost } from './components/ContextMenu';
import type { SculptBrush } from './types';

export function App() {
  const theme = useStore((state) => state.theme);
  const hint = useStore((state) => state.hint);
  const empty = useStore((state) => state.project.objects.length === 0);
  const storageWarning = useStore((state) => state.storageWarning);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => startAutosave(), []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#141413' : '#F3F2EE');
  }, [theme]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable;
      if (event.key === 'Escape') {
        const state = useStore.getState();
        if (helpOpen) {
          setHelpOpen(false);
          return;
        }
        if (state.sculptId) {
          state.endSculpt();
          return;
        }
        if (state.sketchTool) {
          state.cancelSketch();
          return;
        }
        if (state.editId) {
          state.endEdit();
          return;
        }
        if (projectsOpen) {
          setProjectsOpen(false);
          return;
        }
        if (!typing) {
          state.clearSelection();
          if (state.listOpen) state.toggleList();
        }
        return;
      }
      if (typing || projectsOpen || helpOpen) return;
      const meta = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      const state = useStore.getState();
      if (meta && key === 's') {
        event.preventDefault();
        state.saveNow();
        return;
      }
      if (meta && key === 'z') {
        event.preventDefault();
        if (event.shiftKey) useStore.getState().redo();
        else useStore.getState().undo();
      } else if (meta && key === 'y') {
        event.preventDefault();
        useStore.getState().redo();
      } else if (meta && key === 'd') {
        event.preventDefault();
        useStore.getState().duplicate();
      } else if (meta && key === 'g') {
        event.preventDefault();
        if (event.shiftKey) useStore.getState().ungroup();
        else useStore.getState().group();
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        state.removeSelected();
      } else if (key === 'g' || key === 'r' || key === 's') {
        state.endSculpt();
        state.cancelSketch();
        state.endEdit();
        state.setMode(key === 'g' ? 'translate' : key === 'r' ? 'rotate' : 'scale');
      }
      else if (event.key === 'Tab') {
        event.preventDefault();
        if (state.editId) state.endEdit();
        else state.beginEdit();
      } else if (key === 'f') state.frame();
      else if (key === 'b') {
        const order: SculptBrush[] = ['draw', 'inflate', 'smooth', 'flatten', 'pinch', 'grab'];
        if (!state.sculptId) state.beginSculpt();
        const current = useStore.getState();
        if (!current.sculptId) return;
        const index = order.indexOf(current.sculptBrush);
        current.setSculptBrush(order[(index + 1) % order.length] ?? 'draw');
      } else if (event.key === '[' || event.key === ']') {
        const next = state.sculptRadius * (event.key === ']' ? 1.2 : 1 / 1.2);
        state.setSculptRadius(Math.min(5000, Math.max(1e-6, next)));
      } else if (event.key === '1') state.setView('front');
      else if (event.key === '3') state.setView('side');
      else if (event.key === '7') state.setView('top');
      else if (event.key === '?') setHelpOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [helpOpen, projectsOpen]);

  return (
    <div className="app">
      <h1 className="sr">Forma</h1>
      <Viewport />
      <TopBar onProjects={() => setProjectsOpen(true)} onHelp={() => setHelpOpen(true)} />
      <ToolDock />
      <StatusBar />
      <SketchBar />
      <SculptBar />
      <Properties />
      {empty && (
        <div className="empty">
          <p>Il foglio è vuoto</p>
          <h2>Scegli una forma in Crea.</h2>
        </div>
      )}
      {hint && <div className="toast" role="status">{hint}</div>}
      {storageWarning && !hint && <div className="toast warn" role="status">Salvataggio sul dispositivo non disponibile.</div>}
      {projectsOpen && <ProjectsDialog onClose={() => setProjectsOpen(false)} />}
      {helpOpen && <HelpOverlay onClose={() => setHelpOpen(false)} />}
      <ContextMenuHost />
    </div>
  );
}
