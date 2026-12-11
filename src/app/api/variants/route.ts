import { z } from "zod";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { FairyStockfish } from "ffish-es6";
import { createClient } from "@/lib/supabase/server";
import { generateValidVariant } from "@/lib/variant/generate";
import { createFfish } from "@/lib/engine/ffish";

const DAILY_LIMIT = 10;

const requestSchema = z.object({
  prompt: z.string().min(10).max(2000),
});

// Server-side ffish singleton (validates every generated variant before it
// is stored). The WASM binary ships with the function via
// outputFileTracingIncludes in next.config.ts. The path is built dynamically
// so Turbopack doesn't rewrite it into its WASM loader machinery.
let ffishPromise: Promise<FairyStockfish> | null = null;

function getServerFfish(): Promise<FairyStockfish> {
  ffishPromise ??= (() => {
    const wasmPath = join(process.cwd(), "node_modules", "ffish-es6", "ffish.wasm");
    const buf = readFileSync(wasmPath);
    const binary = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    return createFfish(binary);
  })();
  return ffishPromise;
}

export async function POST(request: Request) {
  // Auth: anonymous users are real users (signed in from the client before
  // calling this route), so creator_id is always present.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return Response.json({ error: "not authenticated" }, { status: 401 });
  }

  // Rate limit: count variants created today (UTC) by this user.
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const { count } = await supabase
    .from("variants")
    .select("*", { count: "exact", head: true })
    .eq("creator_id", user.id)
    .gte("created_at", dayStart.toISOString());
  if ((count ?? 0) >= DAILY_LIMIT) {
    return Response.json(
      { error: `daily limit reached (${DAILY_LIMIT} variants/day)` },
      { status: 429 },
    );
  }

  const body = requestSchema.safeParse(await request.json().catch(() => ({})));
  if (!body.success) {
    return Response.json(
      { error: "prompt must be 10-2000 characters" },
      { status: 400 },
    );
  }

  const ffish = await getServerFfish();

  const generated = await generateValidVariant(ffish, body.data.prompt);
  if (!generated.ok) {
    const status = generated.error === "generation failed" ? 502 : 422;
    return Response.json(
      { error: generated.error, detail: generated.detail },
      { status },
    );
  }

  const { description, spec, ini } = generated.variant;
  const { data, error } = await supabase
    .from("variants")
    .insert({
      creator_id: user.id,
      name: spec.name,
      description,
      spec,
      ini,
    })
    .select("id")
    .single();
  if (error) {
    return Response.json({ error: "failed to save variant", detail: error.message }, { status: 500 });
  }

  return Response.json({ id: data.id, name: spec.name, description, spec, ini });
}
