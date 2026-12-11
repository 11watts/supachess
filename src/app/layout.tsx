import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Chimera — invent your own chess",
  description:
    "Describe a chess variant in plain English. An AI designs the rules, a real chess engine verifies them, and you play instantly — against the engine or a friend.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-zinc-950 text-zinc-100">
        <header className="border-b border-zinc-800/80">
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-4">
            <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight">
              <span className="text-2xl text-amber-400">♞</span>
              Chimera
            </Link>
            <nav className="flex items-center gap-1 text-sm font-medium">
              <Link
                href="/play"
                className="rounded-lg px-3 py-2 text-zinc-300 hover:bg-zinc-800/60 hover:text-white"
              >
                Play
              </Link>
              <Link
                href="/create"
                className="rounded-lg bg-amber-500 px-3 py-2 text-zinc-950 hover:bg-amber-400"
              >
                New variant
              </Link>
            </nav>
          </div>
        </header>
        <div className="flex-1">{children}</div>
        <footer className="border-t border-zinc-800/80">
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-4 text-xs text-zinc-500">
            <span>Powered by Fairy-Stockfish, the fairy chess engine.</span>
            <span>GPL-3.0</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
