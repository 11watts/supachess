import { generateText, Output } from "ai";
import { z } from "zod";
import type { FairyStockfish } from "ffish-es6";
import { generationSchema, getModel, VARIANT_SYSTEM_PROMPT } from "@/lib/llm";
import { compileVariantIni, variantSectionName } from "@/lib/variant/ini";
import { validateSpecStart } from "@/lib/variant/validate";
import { loadAndProbeVariant } from "@/lib/engine/ffish";
import type { VariantSpec } from "@/lib/variant/spec";

export interface GeneratedVariant {
  description: string;
  spec: VariantSpec;
  ini: string;
  section: string;
}

export type GenerationResult =
  | { ok: true; variant: GeneratedVariant }
  | { ok: false; error: string; detail: string | null };

/**
 * Ask the model for a spec, compile it, and prove it with the real engine.
 *
 * Includes one self-correction pass: if the spec's start position is wrong
 * (the classic failure is a widened board with no startFen, which silently
 * inherits the 8x8 setup) or the engine rejects the INI, the model is told
 * exactly what failed and gets a second attempt.
 */
export async function generateValidVariant(
  ffish: FairyStockfish,
  prompt: string,
  attempts = 3,
): Promise<GenerationResult> {
  let feedback: string | null = null;

  for (let attempt = 0; attempt < attempts; attempt++) {
    let generated: z.infer<typeof generationSchema>;
    try {
      const result = await generateText({
        model: getModel(),
        output: Output.object({ schema: generationSchema }),
        system: VARIANT_SYSTEM_PROMPT,
        prompt:
          `Invent this chess variant: ${prompt}` +
          (feedback
            ? `\n\nYour previous attempt failed validation with: ${feedback}\nFix it.`
            : ""),
      });
      generated = result.output;
    } catch (e) {
      return {
        ok: false,
        error: "generation failed",
        detail: e instanceof Error ? e.message : String(e),
      };
    }

    const { description, spec } = generated;
    const ini = compileVariantIni(spec);
    const section = variantSectionName(spec.name);

    const startProblems = validateSpecStart(spec);
    if (startProblems.length > 0) {
      feedback =
        `${startProblems.join(" ")} Your previous attempt had files=${spec.files}, ` +
        `ranks=${spec.ranks}, startFen=${JSON.stringify(spec.startFen)}, ` +
        `extra=${JSON.stringify(spec.pieces.extra)}, customPieces=${JSON.stringify(spec.customPieces)}. ` +
        `Rewrite the spec with a correct startFen.`;
      continue;
    }

    const probe = loadAndProbeVariant(ffish, ini, section);
    if (!probe.ok) {
      feedback = probe.error;
      continue;
    }

    return { ok: true, variant: { description, spec, ini, section } };
  }

  return {
    ok: false,
    error: "the model could not produce a valid variant for that prompt",
    detail: feedback,
  };
}
