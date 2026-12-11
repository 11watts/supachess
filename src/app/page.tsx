import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center gap-8 p-8 text-center">
      <h1 className="text-5xl font-bold tracking-tight">Supachess</h1>
      <p className="text-lg text-neutral-600 dark:text-neutral-400">
        Invent chess variants with an AI, then play them against the engine or
        a friend.
      </p>
      <div className="flex flex-wrap justify-center gap-4">
        <Link
          href="/create"
          className="rounded-lg bg-neutral-900 px-6 py-3 font-medium text-white hover:bg-neutral-700 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300"
        >
          Create a variant
        </Link>
        <Link
          href="/play"
          className="rounded-lg border border-neutral-300 px-6 py-3 font-medium hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
        >
          Play chess
        </Link>
      </div>
    </main>
  );
}
