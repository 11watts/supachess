// Typed interface over the Fairy-Stockfish WASM UCI engine.
// stockfish.js loads on the main thread as a classic script; its Emscripten
// runtime spawns pthread workers from /engine/stockfish.worker.js, which is
// why the app sends COOP/COEP headers (SharedArrayBuffer requirement).

interface StockfishModule {
  postMessage(cmd: string): void;
  addMessageListener(cb: (line: string) => void): void;
  FS: { writeFile(path: string, data: Uint8Array): void };
}

declare global {
  interface Window {
    Stockfish?: (params?: Record<string, unknown>) => Promise<StockfishModule>;
  }
}

export interface Engine {
  /** Register a custom INI config and select its variant. */
  loadVariant(ini: string, sectionName: string): void;
  /** Select a registered (built-in or previously loaded) variant. */
  setVariant(name: string): void;
  newGame(): Promise<void>;
  /** Ask for the engine's move; resolves with a UCI move string. */
  go(startFen: string, moves: string[], depth?: number): Promise<string>;
  quit(): void;
}

let scriptPromise: Promise<void> | null = null;

function loadStockfishScript(): Promise<void> {
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/engine/stockfish.js";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("failed to load /engine/stockfish.js"));
    document.head.appendChild(script);
  });
  return scriptPromise;
}

export async function startEngine(): Promise<Engine> {
  await loadStockfishScript();

  const res = await fetch("/engine/stockfish.wasm");
  if (!res.ok) throw new Error(`failed to load stockfish.wasm: ${res.status}`);
  const wasmBinary = await res.arrayBuffer();

  const sf = await window.Stockfish!({
    wasmBinary,
    locateFile: (file: string) => `/engine/${file}`,
  });

  const listeners = new Set<(line: string) => void>();
  sf.addMessageListener((line) => listeners.forEach((l) => l(line)));

  const send = (cmd: string) => sf.postMessage(cmd);

  const waitFor = (prefix: string): Promise<string> =>
    new Promise((resolve) => {
      const listener = (line: string) => {
        if (line.startsWith(prefix)) {
          listeners.delete(listener);
          resolve(line);
        }
      };
      listeners.add(listener);
    });

  send("uci");
  await waitFor("uciok");
  send("isready");
  await waitFor("readyok");

  let search: { resolve: (move: string) => void } | null = null;
  listeners.add((line) => {
    if (line.startsWith("bestmove") && search) {
      const [, move] = line.split(" ");
      search.resolve(move);
      search = null;
    }
  });

  return {
    loadVariant(ini, sectionName) {
      sf.FS.writeFile("/variant.ini", new TextEncoder().encode(ini));
      send("load /variant.ini");
      send(`setoption name UCI_Variant value ${sectionName}`);
    },
    setVariant(name) {
      send(`setoption name UCI_Variant value ${name}`);
    },
    async newGame() {
      send("ucinewgame");
      send("isready");
      await waitFor("readyok");
    },
    go(startFen, moves, depth = 10) {
      if (search) return Promise.reject(new Error("engine search already in progress"));
      const suffix = moves.length > 0 ? ` moves ${moves.join(" ")}` : "";
      send(`position fen ${startFen}${suffix}`);
      return new Promise((resolve) => {
        search = { resolve };
        send(`go depth ${depth}`);
      });
    },
    quit() {
      send("quit");
    },
  };
}
