import { useEffect, useState } from 'react';
import { useStore } from '../store';

export function ContextMenuHost() {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const open = (event: Event) => {
      const detail = (event as CustomEvent<{ x: number; y: number }>).detail;
      setMenu({ x: detail.x, y: detail.y });
    };
    const close = () => setMenu(null);
    window.addEventListener('forma-context', open);
    window.addEventListener('pointerdown', close);
    return () => {
      window.removeEventListener('forma-context', open);
      window.removeEventListener('pointerdown', close);
    };
  }, []);

  if (!menu) return null;
  const left = Math.min(menu.x, window.innerWidth - 220);
  const top = Math.min(menu.y, window.innerHeight - 280);
  const act = (run: () => void) => {
    run();
    setMenu(null);
  };

  return (
    <div className="context-menu" role="menu" style={{ left, top }} onPointerDown={(event) => event.stopPropagation()}>
      <button type="button" role="menuitem" onClick={() => act(() => useStore.getState().setMode('translate'))}>Sposta</button>
      <button type="button" role="menuitem" onClick={() => act(() => useStore.getState().setMode('rotate'))}>Ruota</button>
      <button type="button" role="menuitem" onClick={() => act(() => useStore.getState().setMode('scale'))}>Scala</button>
      <button type="button" role="menuitem" onClick={() => act(() => useStore.getState().beginEdit())}>Modifica</button>
      <button type="button" role="menuitem" onClick={() => act(() => useStore.getState().beginSculpt())}>Scolpisci</button>
      <button type="button" role="menuitem" onClick={() => act(() => useStore.getState().duplicate())}>Duplica</button>
      <button type="button" role="menuitem" onClick={() => act(() => useStore.getState().frame())}>Inquadra</button>
      <button type="button" role="menuitem" className="danger" onClick={() => act(() => useStore.getState().removeSelected())}>Elimina</button>
    </div>
  );
}
