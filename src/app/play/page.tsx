import ChessBoard from "@/components/ChessBoard";

export default function PlayPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center gap-6 p-8">
      <h1 className="text-2xl font-bold">Local play</h1>
      <p className="text-neutral-500">
        Standard chess, two players sharing this device. Engine opponent and
        online play are next.
      </p>
      <div className="w-full max-w-[560px]">
        <ChessBoard variant="chess" />
      </div>
    </main>
  );
}
