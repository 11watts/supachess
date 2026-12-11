"use client";

import { useEffect, useRef, useState } from "react";
// chessgroundx has no "exports" map; its legacy "module" field points at
// chessground.js directly, so import the named export from the deep path.
import { Chessground } from "chessgroundx/chessground.js";
import type { Api } from "chessgroundx/api.js";
import type * as cg from "chessgroundx/types.js";
import type { Board } from "ffish-es6";
import { getFfish } from "@/lib/engine/ffish";
import { startEngine, type Engine } from "@/lib/engine/stockfish";

import "chessgroundx/assets/chessground.base.css";
import "chessgroundx/assets/chessground.brown.css";
// Local copy of the bundled cburnett piece set with selectors rewritten to
// chessgroundx's letter-role classes (piece.p-piece, not piece.pawn).
import "./cburnett.css";

export interface ChessBoardProps {
  /** ffish variant name (built-in or one defined by `ini`). */
  variant?: string;
  /** INI config defining `variant`, loaded before the board is created. */
  ini?: string;
  /** Section name of the variant in `ini` (defaults to `variant`). */
  iniSection?: string;
  /** Overrides the variant's standard start position. */
  startFen?: string;
  orientation?: cg.Color;
  /** If set, the WASM engine plays this side and moves are automatic. */
  engineSide?: cg.Color | null;
  /** Engine search depth (plies). Higher = stronger + slower. */
  depth?: number;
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

/** Board dimensions from the piece-placement part of a FEN. */
function boardDimsFromFen(fen: string): { files: number; ranks: number } {
  const board = fen.split(" ")[0].replace(/\[.*\]/, "");
  const rows = board.split("/");
  let files = 0;
  let digits = "";
  for (const ch of rows[0]) {
    if (/\d/.test(ch)) {
      digits += ch;
    } else {
      if (digits) {
        files += parseInt(digits, 10);
        digits = "";
      }
      if (!"+~|".includes(ch)) files += 1; // skip promoted/promotion markers
    }
  }
  if (digits) files += parseInt(digits, 10);
  return { files, ranks: rows.length };
}

const STANDARD_LETTERS = new Set(["p", "n", "b", "r", "q", "k"]);

/** Simple generated glyph for a non-standard piece letter. */
function letterGlyph(letter: string, white: boolean): string {
  const fill = white ? "#f8f8f8" : "#3a3a3a";
  const text = white ? "#1a1a1a" : "#f8f8f8";
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='45' height='45'>` +
    `<circle cx='22.5' cy='22.5' r='19' fill='${fill}' stroke='${text}' stroke-width='1.5'/>` +
    `<text x='22.5' y='30' font-family='sans-serif' font-size='20' font-weight='bold' ` +
    `text-anchor='middle' fill='${text}'>${letter.toUpperCase()}</text></svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
}

/** Inject CSS glyphs for any piece letters cburnett doesn't cover. */
function ensureCustomGlyphs(fen: string) {
  const letters = new Set<string>();
  for (const ch of fen.split(" ")[0]) {
    if (/[a-zA-Z]/.test(ch)) letters.add(ch.toLowerCase());
  }
  const rules: string[] = [];
  for (const letter of letters) {
    if (STANDARD_LETTERS.has(letter)) continue;
    rules.push(`.cg-wrap piece.${letter}-piece.white { background-image: ${letterGlyph(letter, true)}; }`);
    rules.push(`.cg-wrap piece.${letter}-piece.black { background-image: ${letterGlyph(letter, false)}; }`);
  }
  if (rules.length === 0) return;
  const id = "custom-piece-glyphs";
  let style = document.getElementById(id) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement("style");
    style.id = id;
    document.head.appendChild(style);
  }
  style.textContent = rules.join("\n");
}

export default function ChessBoard({
  variant = "chess",
  ini,
  iniSection,
  startFen,
  orientation = "white",
  engineSide = null,
  depth = 10,
  onMove,
}: ChessBoardProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<Board | null>(null);
  const cgRef = useRef<Api | null>(null);
  const engineRef = useRef<Engine | null>(null);
  const startFenRef = useRef<string>("");
  const engineThinking = useRef(false);
  const [dims, setDims] = useState({ files: 8, ranks: 8 });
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
      const engineTurn = engineSide === turnColor;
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
          color: engineTurn ? undefined : turnColor,
          dests: uciDests(b.legalMoves()),
        },
      });

      if (b.isGameOver()) {
        const result = b.result();
        setStatus(
          result === "1-0"
            ? "White wins"
            : result === "0-1"
              ? "Black wins"
              : "Game over — draw",
        );
      } else {
        setStatus(
          engineTurn
            ? "Engine is thinking…"
            : `${turnColor === "white" ? "White" : "Black"} to move`,
        );
      }

      void maybeEngineMove();
    };

    const maybeEngineMove = async () => {
      const b = boardRef.current;
      const engine = engineRef.current;
      if (!b || !engine || !engineSide || engineThinking.current) return;
      const turnColor: cg.Color = b.turn() ? "white" : "black";
      if (turnColor !== engineSide || b.isGameOver()) return;

      engineThinking.current = true;
      try {
        const moves = b.moveStack().split(" ").filter(Boolean);
        const best = await engine.go(startFenRef.current, moves, depth);
        if (cancelled) return;
        if (!b.push(best)) {
          setError(`engine proposed illegal move: ${best}`);
          return;
        }
        onMove?.(best);
        syncBoard();
      } finally {
        engineThinking.current = false;
      }
    };

    (async () => {
      try {
        const ffish = await getFfish();
        if (cancelled) return;
        if (ini) ffish.loadVariantConfig(ini);

        // NOTE: embind optional args must be OMITTED, not passed as undefined.
        board = startFen
          ? new ffish.Board(variant, startFen)
          : new ffish.Board(variant);
        boardRef.current = board;
        startFenRef.current = startFen ?? ffish.startingFen(variant);

        const d = boardDimsFromFen(startFenRef.current);
        setDims(d);
        ensureCustomGlyphs(startFenRef.current);

        if (!containerRef.current || cancelled) return;
        cgApi = Chessground(containerRef.current, {
          dimensions: { width: d.files, height: d.ranks },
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

        if (engineSide) {
          setStatus("Loading engine…");
          const engine = await startEngine();
          if (cancelled) {
            engine.quit();
            return;
          }
          engineRef.current = engine;
          if (ini) engine.loadVariant(ini, iniSection ?? variant);
          else engine.setVariant(variant);
          await engine.newGame();
        }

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
      engineRef.current?.quit();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variant, ini, iniSection, startFen, orientation, engineSide, depth]);

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div
        ref={containerRef}
        className="w-full max-w-[560px]"
        style={{ aspectRatio: `${dims.files}/${dims.ranks}` }}
        data-testid="chess-board"
      />
      <p className="text-sm text-neutral-500">
        {error ? `Failed to load board: ${error}` : status}
      </p>
    </div>
  );
}
