export function HelpOverlay({ onClose }: { onClose: () => void }) {
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="dialog help" role="dialog" aria-labelledby="help-title" onClick={(event) => event.stopPropagation()}>
        <div className="dialog-head">
          <h2 id="help-title">Aiuto</h2>
          <button type="button" onClick={onClose}>Chiudi</button>
        </div>
        <h3>Mouse</h3>
        <p>Tasto sinistro: seleziona e orbita. Tasto destro o centrale: sposta la vista. Rotella: zoom. Clic destro su un oggetto: comandi.</p>
        <h3>Telefono</h3>
        <p>Un dito ruota la prospettiva. Due dita spostano e ingrandiscono. In pianta, fronte e lato un dito sposta il foglio. Per scolpire o disegnare, un dito agisce sulla forma.</p>
        <h3>Tasti</h3>
        <ul>
          <li><kbd>G</kbd> sposta, <kbd>R</kbd> ruota, <kbd>S</kbd> scala</li>
          <li><kbd>Tab</kbd> modifica vertici, spigoli e facce</li>
          <li><kbd>B</kbd> pennello, <kbd>[</kbd> <kbd>]</kbd> raggio</li>
          <li><kbd>1</kbd> fronte, <kbd>3</kbd> lato, <kbd>7</kbd> pianta, <kbd>F</kbd> inquadra</li>
          <li><kbd>Esc</kbd> annulla, <kbd>Canc</kbd> elimina</li>
          <li><kbd>Ctrl</kbd>+<kbd>Z</kbd> annulla, <kbd>Ctrl</kbd>+<kbd>Y</kbd> ripristina</li>
          <li><kbd>Ctrl</kbd>+<kbd>D</kbd> duplica, <kbd>Ctrl</kbd>+<kbd>S</kbd> salva</li>
        </ul>
      </div>
    </div>
  );
}
