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

// Built-in Fairy-Stockfish variants that work with the current board UI
// (no drops/pockets yet, all standard piece glyphs).
const BUILTIN_VARIANTS = [
  { id: "chess", label: "Standard chess" },
  { id: "atomic", label: "Atomic" },
  { id: "kingofthehill", label: "King of the Hill" },
  { id: "3check", label: "Three-check" },
  { id: "antichess", label: "Antichess" },
  { id: "horde", label: "Horde" },
  { id: "racingkings", label: "Racing Kings" },
];

interface VariantRow {
  id: string;
  name: string;
  description: string | null;
  ini: string;
  spec: {
    drops?: unknown;
    parent?: string;
    customPieces?: { letter: string; betza: string; name?: string }[];
    win?: {
      extinctionPieceTypes?: string;
      checkCounting?: boolean;
      flagPiece?: string;
      stalemateValue?: string;
      checkmateValue?: string;
    };
  } | null;
}

type Selection =
  | { kind: "builtin"; id: string }
  | { kind: "db"; row: VariantRow };

export default function PlayPage() {
  return (
    <Suspense>
      <PlayInner />
    </Suspense>
  );
}

function PlayInner() {
  const params = useSearchParams();
  const deepLinkId = params.get("v");

  const [mode, setMode] = useState<Mode>("local");
  const [selection, setSelection] = useState<Selection>({ kind: "builtin", id: "chess" });
  const [community, setCommunity] = useState<VariantRow[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  // Load community variants (world-readable by design) for the picker.
  useEffect(() => {
    const supabase = createClient();
    supabase
      .from("variants")
      .select("id, name, description, ini, spec")
      .order("created_at", { ascending: false })
      .limit(30)
      .then(({ data, error }) => {
        if (error) {
          setNotice(`community variants unavailable: ${error.message}`);
          return;
        }
        // Drop/pocket variants need a pocket UI the board doesn't have yet.
        setCommunity((data ?? []).filter((row) => !row.spec?.drops));
      });
  }, []);

  // Honor /play?v=<id> deep links (from the creator flow).
  useEffect(() => {
    if (!deepLinkId) return;
    const supabase = createClient();
    supabase
      .from("variants")
      .select("id, name, description, ini, spec")
      .eq("id", deepLinkId)
      .single()
      .then(({ data, error }) => {
        if (error) {
          setNotice(`variant not found: ${error.message}`);
          return;
        }
        if (data.spec?.drops) {
          setNotice("this variant uses piece drops, which the board UI doesn't support yet");
          return;
        }
        setCommunity((prev) =>
          prev.some((r) => r.id === data.id) ? prev : [data, ...prev],
        );
        setSelection({ kind: "db", row: data });
      });
  }, [deepLinkId]);

  const engineSide: cg.Color | null =
    mode === "engine-as-black" ? "black" : mode === "engine-as-white" ? "white" : null;
  const orientation: cg.Color = mode === "engine-as-white" ? "black" : "white";

  const title =
    selection.kind === "db"
      ? selection.row.name
      : (BUILTIN_VARIANTS.find((v) => v.id === selection.id)?.label ?? "Play");
  const subtitle = selection.kind === "db" ? selection.row.description : null;

  const boardKey =
    selection.kind === "db" ? `db-${selection.row.id}-${mode}` : `bi-${selection.id}-${mode}`;

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center gap-5 p-8">
      <h1 className="text-2xl font-bold">{title}</h1>
      {subtitle && <p className="text-center text-neutral-500">{subtitle}</p>}
      {selection.kind === "db" && selection.row.spec && (
        <div className="rounded-lg border border-neutral-200 px-4 py-2 text-center text-xs text-neutral-500 dark:border-neutral-700">
          <span className="font-medium">Custom rules active</span>
          {selection.row.spec.parent && selection.row.spec.parent !== "chess" && (
            <span> · based on {selection.row.spec.parent}</span>
          )}
          {(selection.row.spec.customPieces ?? []).map((cp) => (
            <span key={cp.letter}>
              {" "}
              · {cp.name ?? "custom piece"} ({cp.letter}: {cp.betza})
            </span>
          ))}
          {selection.row.spec.win?.extinctionPieceTypes && (
            <span> · extinction: {selection.row.spec.win.extinctionPieceTypes}</span>
          )}
          {selection.row.spec.win?.checkCounting && <span> · win by checks</span>}
          {selection.row.spec.win?.flagPiece && <span> · king of the hill</span>}
        </div>
      )}

      <div className="flex w-full max-w-[560px] flex-col gap-2">
        <label className="text-sm font-medium text-neutral-500">
          Variant
          <select
            className="mt-1 w-full rounded-lg border border-neutral-300 bg-transparent p-2 dark:border-neutral-700"
            value={selection.kind === "db" ? `db:${selection.row.id}` : `builtin:${selection.id}`}
            onChange={(e) => {
              const v = e.target.value;
              if (v.startsWith("db:")) {
                const row = community.find((r) => r.id === v.slice(3));
                if (row) setSelection({ kind: "db", row });
              } else {
                setSelection({ kind: "builtin", id: v.slice(8) });
              }
            }}
          >
            <optgroup label="Community variants">
              {community.length === 0 && (
                <option disabled>none yet — create one!</option>
              )}
              {community.map((row) => (
                <option key={row.id} value={`db:${row.id}`}>
                  {row.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="Built-in variants">
              {BUILTIN_VARIANTS.map((v) => (
                <option key={v.id} value={`builtin:${v.id}`}>
                  {v.label}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        {notice && <p className="text-xs text-amber-600">{notice}</p>}
      </div>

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
        <ChessBoard
          key={boardKey}
          variant={selection.kind === "db" ? variantSectionName(selection.row.name) : selection.id}
          ini={selection.kind === "db" ? selection.row.ini : undefined}
          orientation={orientation}
          engineSide={engineSide}
          depth={10}
        />
      </div>
    </main>
  );
}
