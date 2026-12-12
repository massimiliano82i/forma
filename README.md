# Forma

App minima per disegnare oggetti 3D prima di costruirli. Pensata per un geometra: quote dal nanometro al metro, viste ortogonali, scultura e esportazione per la stampa 3D. Funziona nel browser, sul computer e sull'iPhone, senza account.

I comandi sono raggruppati: **Crea**, **Modifica**, **Scolpisci**, **Disegna**, **Booleane**, **Vista** e **File**. Sul computer la barra sta a sinistra e le proprietà a destra. Il tasto **Aiuto** elenca i gesti e le scorciatoie.

## Online

L'app è già pubblicata su <https://massimiliano82i.github.io/forma/>. Su iPhone: Safari → **Condividi → Aggiungi a Home**.

## Aprire l'app

```bash
npm install
npm run dev
```

Poi apri l'indirizzo che compare nel terminale (di solito `http://127.0.0.1:5173`).

Per una copia già compilata:

```bash
npm run build
npm run preview
```

Su iPhone, in Safari: **Condividi → Aggiungi a Home**. L'icona si chiama Forma. I progetti restano salvati sul telefono.

## Cosa si può fare

- Aggiungere cubo, cilindro, sfera, cono, toro e pannello.
- Modificare un solido: vertici, spigoli e facce, con maniglie e quote.
- Scolpire la superficie con i pennelli Tira/Spingi, Gonfia, Liscia, Appiattisci, Pizzica e Afferra. Il dettaglio si infittisce sotto il pennello.
- Quote in nanometri, micrometri, millimetri, centimetri o metri. Il passo di aggancio scende fino a 1 nm.
- Spingi/tira una faccia, come in SketchUp.
- Disegnare un rettangolo, un cerchio o una polilinea sul pavimento o su una faccia, vedere le lunghezze e estrudere il solido.
- Unione, sottrazione e intersezione tra due solidi.
- Smussare gli spigoli, arrotondare, suddividere, levigare, specchiare e fare una serie.
- Spostare, ruotare e scalare con le maniglie, oppure scrivere le misure.
- Scegliere colore e materiale.
- Griglia e aggancio, con l'ingombro complessivo in X, Y e Z.
- Duplicare, eliminare, annullare, raggruppare.
- Viste: prospettiva, pianta, fronte, lato.
- Salvataggio automatico sul dispositivo. Elenco progetti, rinomina, elimina, importa JSON.
- Esporta STL e OBJ in millimetri, GLB in metri, PNG della vista, JSON del progetto.

Un dito ruota la prospettiva, il pizzico ingrandisce, due dita spostano la vista. In pianta, fronte e lato un dito sposta il foglio.

## Verifiche

```bash
npm test
npm run test:e2e
```
