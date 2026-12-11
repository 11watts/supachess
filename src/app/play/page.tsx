"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import ChessBoard from "@/components/ChessBoard";
import type * as cg from "chessgroundx/types.js";
import { createClient } from "@/lib/supabase/client";
import { variantSectionName } from "@/lib/variant/ini";

type Mode = "local" | "engine-as-black" | "engine-as-white";

const MODES: { id: Mode; label: string }[] = [
  { id: "local", label: "Two players" },
  { id: "engine-as-black", label: "You as White vs engine" },
  { id: "engine-as-white", label: "You as Black vs engine" },
];

interface VariantRow {
  id: string;
  name: string;
  description: string | null;
  ini: string;
}

export default function PlayPage() {
  return (
    <Suspense>
      <PlayInner />
    </Suspense>
  );
}

function PlayInner() {
  const params = useSearchParams();
  const variantId = params.get("v");

  const [mode, setMode] = useState<Mode>("local");
  const [variant, setVariant] = useState<VariantRow | null>(null);
  const [variantError, setVariantError] = useState<string | null>(null);

  useEffect(() => {
    if (!variantId) {
      setVariant(null);
      return;
    }
    const supabase = createClient();
    supabase
      .from("variants")
      .select("id, name, description, ini")
      .eq("id", variantId)
      .single()
      .then(({ data, error }) => {
        if (error) setVariantError(error.message);
        else setVariant(data);
      });
  }, [variantId]);

  const engineSide: cg.Color | null =
    mode === "engine-as-black" ? "black" : mode === "engine-as-white" ? "white" : null;
  const orientation: cg.Color = mode === "engine-as-white" ? "black" : "white";

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center gap-6 p-8">
      <h1 className="text-2xl font-bold">{variant ? variant.name : "Play"}</h1>
      {variant?.description && (
        <p className="text-center text-neutral-500">{variant.description}</p>
      )}
      {variantError && (
        <p className="text-sm text-red-600">Could not load variant: {variantError}</p>
      )}
      {variantId && !variant && !variantError && (
        <p className="text-sm text-neutral-500">Loading variant…</p>
      )}

      <div className="flex flex-wrap justify-center gap-2">
        {MODES.map((m) => (
          <button
            key={m.id}
            onClick={() => setMode(m.id)}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${
              mode === m.id
                ? "bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900"
                : "border border-neutral-300 hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="w-full max-w-[560px]">
        {(!variantId || variant) && (
          <ChessBoard
            key={`${variant?.id ?? "chess"}-${mode}`}
            variant={variant ? variantSectionName(variant.name) : "chess"}
            ini={variant?.ini}
            orientation={orientation}
            engineSide={engineSide}
            depth={10}
          />
        )}
      </div>
    </main>
  );
}
