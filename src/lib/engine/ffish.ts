import Module, { type FairyStockfish, type ModuleOptions } from "ffish-es6";

// ffish is an Emscripten module: one WASM instance shared for the lifetime
// of the page (or server process). All rule queries go through it.
//
// Binary loading is context-dependent, so callers provide the bytes:
// - Browser: fetch("/engine/ffish.wasm") via getFfish()
// - Node (tests, route handlers): read node_modules/ffish-es6/ffish.wasm
//   from disk and call createFfish()

export function createFfish(wasmBinary: ArrayBuffer): Promise<FairyStockfish> {
  // wasmBinary skips Emscripten's fetch-based instantiation, which needs a
  // resolvable URL (unavailable in Node tests and brittle under bundlers).
  return Module({ wasmBinary } as ModuleOptions).then((ffish) => {
    // variants() returns an empty list until the first loadVariantConfig
    // call; priming with an empty config populates the built-in list.
    ffish.loadVariantConfig("");
    return ffish;
  });
}

let browserInstance: Promise<FairyStockfish> | null = null;

/** Browser entry point: fetches the vendored WASM from public/engine/. */
export function getFfish(): Promise<FairyStockfish> {
  browserInstance ??= fetch("/engine/ffish.wasm").then(async (res) => {
    if (!res.ok) throw new Error(`failed to load ffish.wasm: ${res.status}`);
    return createFfish(await res.arrayBuffer());
  });
  return browserInstance;
}

export function builtinVariantNames(ffish: FairyStockfish): string[] {
  return ffish.variants().split(" ").filter(Boolean);
}

/**
 * Load an INI config and smoke-test the resulting variant. Fairy-Stockfish
 * silently ignores invalid INI (and unknown keys), so we verify the section
 * actually got defined and that its start position has at least one legal
 * move — together these catch most nonsense configs.
 */
export function loadAndProbeVariant(
  ffish: FairyStockfish,
  ini: string,
  sectionName: string,
): { ok: true } | { ok: false; error: string } {
  if (builtinVariantNames(ffish).includes(sectionName)) {
    return { ok: false, error: `"${sectionName}" collides with a built-in variant name` };
  }

  try {
    ffish.loadVariantConfig(ini);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }

  // Invalid INI fails silently (no exception, section simply never defined),
  // and constructing a Board for an unknown variant crashes the WASM runtime
  // — so verify the section exists before touching it.
  if (!builtinVariantNames(ffish).includes(sectionName)) {
    return { ok: false, error: "config did not define the variant (invalid INI?)" };
  }

  try {
    const board = new ffish.Board(sectionName);
    try {
      if (board.numberLegalMoves() === 0) {
        return { ok: false, error: "variant has no legal moves from its start position" };
      }
    } finally {
      board.delete();
    }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }

  return { ok: true };
}
