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
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 p-8">
      <h1 className="text-2xl font-bold">Create a variant</h1>
      <p className="text-neutral-500">
        Describe the chess variant you want. The AI designs it, the engine
        verifies it is actually playable, and then you can play it.
      </p>

      {userError && (
        <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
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
          className="w-full rounded-lg border border-neutral-300 bg-transparent p-3 dark:border-neutral-700"
          minLength={10}
          maxLength={2000}
          required
        />
        <button
          type="submit"
          disabled={pending || userLoading || !user || prompt.length < 10}
          className="rounded-lg bg-neutral-900 px-6 py-3 font-medium text-white hover:bg-neutral-700 disabled:opacity-50 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300"
        >
          {pending
            ? "Designing and engine-testing…"
            : userLoading
              ? "Connecting…"
              : "Invent it"}
        </button>
      </form>

      <div className="flex flex-wrap gap-2">
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            onClick={() => setPrompt(ex)}
            className="rounded-full border border-neutral-300 px-3 py-1 text-xs hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
          >
            {ex}
          </button>
        ))}
      </div>

      {error && (
        <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      )}

      {result && (
        <div className="flex flex-col gap-4 rounded-lg border border-neutral-300 p-6 dark:border-neutral-700">
          <div>
            <h2 className="text-xl font-bold">{result.name}</h2>
            <p className="mt-1 text-neutral-600 dark:text-neutral-400">
              {result.description}
            </p>
          </div>
          <details className="text-sm">
            <summary className="cursor-pointer text-neutral-500">
              Engine configuration
            </summary>
            <pre className="mt-2 overflow-x-auto rounded bg-neutral-100 p-3 text-xs dark:bg-neutral-800">
              {result.ini}
            </pre>
          </details>
          <div className="flex gap-3">
            <Link
              href={`/play?v=${result.id}`}
              className="rounded-lg bg-neutral-900 px-6 py-3 font-medium text-white hover:bg-neutral-700 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300"
            >
              Play it
            </Link>
            <button
              onClick={() => {
                setResult(null);
                setPrompt("");
              }}
              className="rounded-lg border border-neutral-300 px-6 py-3 font-medium hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
            >
              Invent another
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
