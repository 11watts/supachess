// Opt-in integration test for the full creator pipeline: real LLM call via
// OpenRouter -> spec -> INI -> start-position checks -> engine validation,
// including the self-correction retry the route uses. Costs a small amount
// of money per run, so it only runs when explicitly enabled:
//
//   RUN_LLM_TESTS=1 npx vitest run pipeline.int
//
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { beforeAll, describe, expect, it } from "vitest";
import type { FairyStockfish } from "ffish-es6";
import { boardDimsFromFen } from "@/lib/variant/fen";
import { generateValidVariant } from "@/lib/variant/generate";
import { createFfish } from "@/lib/engine/ffish";

const require = createRequire(import.meta.url);
const RUN = process.env.RUN_LLM_TESTS === "1";

let ffish: FairyStockfish;

beforeAll(async () => {
  const buf = readFileSync(require.resolve("ffish-es6/ffish.wasm"));
  const binary = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  ffish = await createFfish(binary);
});

describe.skipIf(!RUN)("LLM pipeline integration (hits OpenRouter)", () => {
  it("generates an engine-playable variant from a plain-English prompt", async () => {
    const result = await generateValidVariant(
      ffish,
      "bishops are grasshoppers — they must jump over exactly one piece to move",
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      console.log("Variant:", result.variant.spec.name, "\n" + result.variant.ini);
    }
  }, 180_000);

  it("lays out a real 10x10 start position for a 10x10 request", async () => {
    const result = await generateValidVariant(
      ffish,
      "a 10x10 board with a leaper piece that jumps two squares orthogonally or diagonally",
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      const { spec, ini } = result.variant;
      console.log("Variant:", spec.name, "\n" + ini);
      expect(spec.files).toBe(10);
      expect(spec.ranks).toBe(10);
      expect(spec.startFen).toBeTruthy();
      if (spec.startFen) {
        expect(boardDimsFromFen(spec.startFen)).toEqual({ files: 10, ranks: 10 });
      }
    }
  }, 180_000);

  it("produces a visually sane 10x10 layout when no new pieces are requested", async () => {
    const result = await generateValidVariant(
      ffish,
      "a 10x10 grand chess variant where the queen can only move up to 2 squares",
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      console.log("Variant:", result.variant.spec.name, "\n" + result.variant.ini);
      expect(result.variant.spec.startFen).toBeTruthy();
    }
  }, 180_000);
});
