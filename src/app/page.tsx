import Link from "next/link";

const STEPS = [
  {
    n: "1",
    title: "Describe it",
    body: "Pawns that charge four squares? Queens that must hop? A 10×10 board with two extra pieces? Say it in plain English — no rulebook syntax to learn.",
  },
  {
    n: "2",
    title: "We build & verify it",
    body: "The AI writes a formal rulebook for your idea, then a real chess engine loads it and proves the game actually works — before you ever see a board.",
  },
  {
    n: "3",
    title: "Play & share it",
    body: "Battle the engine at your own game, or send the link to a friend. Every variant ever created is playable from the picker.",
  },
];

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col items-center gap-14 px-6 py-16">
      <section className="flex max-w-2xl flex-col items-center gap-6 text-center">
        <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium tracking-wide text-amber-300">
          AI-invented chess variants
        </span>
        <h1 className="text-5xl font-bold tracking-tight sm:text-6xl">
          Invent your own <span className="text-amber-400">chess</span>.
        </h1>
        <p className="text-lg leading-relaxed text-zinc-400">
          Chimera turns plain-English ideas into playable chess variants. The
          AI designs the rules, the Fairy-Stockfish engine proves they work,
          and you play the result in your browser — against the engine or a
          friend.
        </p>
        <div className="flex flex-wrap justify-center gap-4">
          <Link
            href="/create"
            className="rounded-lg bg-amber-500 px-7 py-3 font-medium text-zinc-950 hover:bg-amber-400"
          >
            Invent a variant
          </Link>
          <Link
            href="/play"
            className="rounded-lg border border-zinc-700 px-7 py-3 font-medium text-zinc-200 hover:bg-zinc-800/60"
          >
            Play a variant
          </Link>
        </div>
      </section>

      <section className="grid w-full gap-4 sm:grid-cols-3">
        {STEPS.map((step) => (
          <div
            key={step.n}
            className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-6"
          >
            <div className="mb-3 flex size-8 items-center justify-center rounded-full bg-amber-500/15 text-sm font-bold text-amber-400">
              {step.n}
            </div>
            <h2 className="mb-2 font-semibold">{step.title}</h2>
            <p className="text-sm leading-relaxed text-zinc-400">{step.body}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
