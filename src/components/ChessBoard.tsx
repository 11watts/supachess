"use client";

import { useEffect, useRef, useState } from "react";
// chessgroundx has no "exports" map; its legacy "module" field points at
// chessground.js directly, so import the named export from the deep path.
import { Chessground } from "chessgroundx/chessground.js";
import type { Api } from "chessgroundx/api.js";
import type * as cg from "chessgroundx/types.js";
import type { Board, FairyStockfish } from "ffish-es6";
import { getFfish } from "@/lib/engine/ffish";

import "chessgroundx/assets/chessground.base.css";
import "chessgroundx/assets/chessground.brown.css";
import "chessgroundx/assets/chessground.cburnett.css";

export interface ChessBoardProps {
  /** ffish variant name (built-in or one defined by `ini`). */
  variant?: string;
  /** INI config defining `variant`, loaded before the board is created. */
  ini?: string;
  /** Overrides the variant's standard start position. */
  startFen?: string;
  orientation?: cg.Color;
  /** Called after every legal move applied on the board (UCI string). */
  onMove?: (uci: string) => void;
}

/** Parse ffish UCI legal moves ("e2e4 e7e8q N@f3 …") into chessground dests. */
function uciDests(legalMoves: string): cg.Dests {
  const dests: cg.Dests = new Map();
  for (const mv of legalMoves.split(" ")) {
    if (!mv) continue;
    if (mv.includes("@")) continue; // drops come from pockets, not board squares
    const orig = mv.slice(0, 2) as cg.Key;
    const dest = mv.slice(2, 4) as cg.Key;
    const list = dests.get(orig) ?? [];
    if (!list.includes(dest)) list.push(dest);
    dests.set(orig, list);
  }
  return dests;
}

export default function ChessBoard({
  variant = "chess",
  ini,
  startFen,
  orientation = "white",
  onMove,
}: ChessBoardProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const ffishRef = useRef<FairyStockfish | null>(null);
  const boardRef = useRef<Board | null>(null);
  const cgRef = useRef<Api | null>(null);
  const [status, setStatus] = useState("Loading rules engine…");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let board: Board | null = null;
    let cgApi: Api | null = null;

    const syncBoard = () => {
      const b = boardRef.current;
      const api = cgRef.current;
      if (!b || !api) return;

      const turnColor: cg.Color = b.turn() ? "white" : "black";
      const lastMove = b
        .moveStack()
        .split(" ")
        .filter(Boolean)
        .at(-1);

      api.set({
        fen: b.fen(),
        turnColor,
        check: b.isCheck() ? turnColor : false,
        lastMove: lastMove && !lastMove.includes("@")
          ? [lastMove.slice(0, 2) as cg.Key, lastMove.slice(2, 4) as cg.Key]
          : undefined,
        movable: {
          color: turnColor,
          dests: uciDests(b.legalMoves()),
        },
      });

      if (b.isGameOver()) {
        const result = b.result();
        setStatus(
          result === "1-0"
            ? "Checkmate — White wins"
            : result === "0-1"
              ? "Checkmate — Black wins"
              : "Game over — draw",
        );
      } else {
        setStatus(`${turnColor === "white" ? "White" : "Black"} to move`);
      }
    };

    (async () => {
      try {
        const ffish = await getFfish();
        if (cancelled) return;
        ffishRef.current = ffish;
        if (ini) ffish.loadVariantConfig(ini);

        board = new ffish.Board(variant, startFen);
        boardRef.current = board;

        if (!containerRef.current || cancelled) return;
        cgApi = Chessground(containerRef.current, {
          orientation,
          coordinates: true,
          movable: {
            free: false,
            showDests: true,
            events: {
              after: (orig, dest) => {
                const b = boardRef.current;
                if (!b) return;
                const candidates = b
                  .legalMoves()
                  .split(" ")
                  .filter((m) => m.startsWith(`${orig}${dest}`));
                if (candidates.length === 0) return;
                // Promotion choice UI is a TODO; auto-queen for now.
                const uci = candidates.find((m) => m.endsWith("q")) ?? candidates[0];
                b.push(uci);
                onMove?.(uci);
                syncBoard();
              },
            },
          },
        });
        cgRef.current = cgApi;
        syncBoard();
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : String(e));
        }
      }
    })();

    return () => {
      cancelled = true;
      cgApi?.destroy();
      board?.delete();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variant, ini, startFen, orientation]);

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div
        ref={containerRef}
        className="aspect-square w-full max-w-[560px]"
        data-testid="chess-board"
      />
      <p className="text-sm text-neutral-500">
        {error ? `Failed to load board: ${error}` : status}
      </p>
    </div>
  );
}
