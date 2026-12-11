"use client";

import { useState } from "react";
import ChessBoard from "@/components/ChessBoard";
import type * as cg from "chessgroundx/types.js";

type Mode = "local" | "engine-as-black" | "engine-as-white";

const MODES: { id: Mode; label: string }[] = [
  { id: "local", label: "Two players" },
  { id: "engine-as-black", label: "You as White vs engine" },
  { id: "engine-as-white", label: "You as Black vs engine" },
];

export default function PlayPage() {
  const [mode, setMode] = useState<Mode>("local");

  const engineSide: cg.Color | null =
    mode === "engine-as-black" ? "black" : mode === "engine-as-white" ? "white" : null;
  const orientation: cg.Color = mode === "engine-as-white" ? "black" : "white";

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center gap-6 p-8">
      <h1 className="text-2xl font-bold">Play</h1>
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
          key={mode}
          variant="chess"
          orientation={orientation}
          engineSide={engineSide}
          depth={10}
        />
      </div>
    </main>
  );
}
