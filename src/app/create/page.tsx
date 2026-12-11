"use client";

import { useState } from "react";
import Link from "next/link";
import { useUser } from "@/lib/supabase/useUser";

interface CreatedVariant {
  id: string;
  name: string;
  description: string;
  ini: string;
}

const EXAMPLES = [
  "Chess but the queen is a grasshopper that must jump over a piece to move",
  "A 10x8 board with two new compound pieces: archbishop and chancellor",
  "Crazyhouse but on a tiny 6x6 board",
  "Win by capturing the enemy queen instead of mating the king",
  "King of the hill: win by bringing your king to the center four squares",
  "Pawns that can charge up to 4 squares forward",
];

export default function CreatePage() {
  const { user, loading: userLoading, error: userError } = useUser();
  const [prompt, setPrompt] = useState("");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<CreatedVariant | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (text: string) => {
    setPending(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/variants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: text }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.detail ? `${data.error}: ${data.detail}` : data.error);
      } else {
        setResult(data);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPending(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-6 p-8">
      <div>
        <h1 className="text-2xl font-bold">Invent a variant</h1>
        <p className="mt-2 leading-relaxed text-zinc-400">
          Describe your chess variant in plain English — new pieces, weird
          boards, different ways to win. The AI turns it into a formal
          rulebook, the engine checks that it actually works, and you&apos;re
          playing within about twenty seconds.
        </p>
        <p className="mt-2 text-sm text-zinc-500">
          Fairy chess physics apply: boards up to 12×10, two players, perfect
          information.
        </p>
      </div>

      {userError && (
        <p className="rounded-lg border border-red-800 bg-red-950/60 p-3 text-sm text-red-300">
          {userError}
        </p>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit(prompt);
        }}
        className="flex flex-col gap-3"
      >
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={4}
          placeholder="e.g. Chess but knights can also move like ferzes…"
          className="w-full rounded-lg border border-zinc-700 bg-zinc-900/50 p-3 text-zinc-100 placeholder-zinc-500 focus:border-amber-500/60 focus:outline-none"
          minLength={10}
          maxLength={2000}
          required
        />
        <button
          type="submit"
          disabled={pending || userLoading || !user || prompt.length < 10}
          className="rounded-lg bg-amber-500 px-6 py-3 font-medium text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
        >
          {pending
            ? "Designing and engine-testing…"
            : userLoading
              ? "Connecting…"
              : "Invent it"}
        </button>
      </form>

      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-500">
          Need inspiration?
        </p>
        <div className="flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              onClick={() => setPrompt(ex)}
              className="rounded-full border border-zinc-700 px-3 py-1 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
            >
              {ex}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p className="rounded-lg border border-red-800 bg-red-950/60 p-3 text-sm text-red-300">
          {error}
        </p>
      )}

      {result && (
        <div className="flex flex-col gap-4 rounded-xl border border-zinc-800 bg-zinc-900/40 p-6">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-amber-400">
              Engine-verified playable
            </p>
            <h2 className="mt-1 text-xl font-bold">{result.name}</h2>
            <p className="mt-1 text-zinc-400">{result.description}</p>
          </div>
          <details className="text-sm">
            <summary className="cursor-pointer text-zinc-500 hover:text-zinc-300">
              The rulebook the engine validated
            </summary>
            <pre className="mt-2 overflow-x-auto rounded bg-zinc-900 p-3 text-xs text-zinc-300">
              {result.ini}
            </pre>
          </details>
          <div className="flex gap-3">
            <Link
              href={`/play?v=${result.id}`}
              className="rounded-lg bg-amber-500 px-6 py-3 font-medium text-zinc-950 hover:bg-amber-400"
            >
              Play it now
            </Link>
            <button
              onClick={() => {
                setResult(null);
                setPrompt("");
              }}
              className="rounded-lg border border-zinc-700 px-6 py-3 font-medium text-zinc-200 hover:bg-zinc-800/60"
            >
              Invent another
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
