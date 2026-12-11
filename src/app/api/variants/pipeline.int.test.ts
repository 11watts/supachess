// Opt-in integration test for the full creator pipeline: real LLM call via
// OpenRouter -> spec -> INI -> engine validation. Costs a small amount of
// money per run, so it only runs when explicitly enabled:
//
//   RUN_LLM_TESTS=1 npx vitest run pipeline.int
//
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { beforeAll, describe, expect, it } from "vitest";
import { generateText, Output } from "ai";
import type { FairyStockfish } from "ffish-es6";
import { generationSchema, getModel, VARIANT_SYSTEM_PROMPT } from "@/lib/llm";
import { compileVariantIni, variantSectionName } from "@/lib/variant/ini";
import { createFfish, loadAndProbeVariant } from "@/lib/engine/ffish";

const require = createRequire(import.meta.url);
const RUN = process.env.RUN_LLM_TESTS === "1";

let ffish: FairyStockfish;

beforeAll(async () => {
  const buf = readFileSync(require.resolve("ffish-es6/ffish.wasm"));
  const binary = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  ffish = await createFfish(binary);
});

describe.skipIf(!RUN)("LLM pipeline integration (hits OpenRouter)", () => {
  it("generates a valid, engine-playable variant from a plain-English prompt", async () => {
    const result = await generateText({
      model: getModel(),
      output: Output.object({ schema: generationSchema }),
      system: VARIANT_SYSTEM_PROMPT,
      prompt:
        "Invent this chess variant: bishops are grasshoppers — they must jump over exactly one piece to move",
    });
    const generated = result.output;

    console.log("LLM produced:", JSON.stringify(generated, null, 2));

    const ini = compileVariantIni(generated.spec);
    console.log("Compiled INI:\n" + ini);

    const section = variantSectionName(generated.spec.name);
    const probe = loadAndProbeVariant(ffish, ini, section);
    expect(probe).toEqual({ ok: true });
  }, 120_000);
});
