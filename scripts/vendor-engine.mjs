// Copies the Fairy-Stockfish WASM engine into public/engine/ so it can be
// loaded as a plain Web Worker (`new Worker("/engine/stockfish.js")`).
// The package is CJS/fs-dependent, so we serve it as static files instead
// of importing it through the bundler.
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "node_modules", "fairy-stockfish-nnue.wasm");
const dest = join(root, "public", "engine");

mkdirSync(dest, { recursive: true });

for (const file of ["stockfish.js", "stockfish.wasm", "stockfish.worker.js"]) {
  copyFileSync(join(src, file), join(dest, file));
}

// The ffish rules library (move validation) is fetched from public/ too.
copyFileSync(
  join(root, "node_modules", "ffish-es6", "ffish.wasm"),
  join(dest, "ffish.wasm"),
);

console.log(`Vendored Fairy-Stockfish engine and ffish to ${dest}`);
