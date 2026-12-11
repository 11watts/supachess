import type { VariantSpec } from "./spec";
import { boardDimsFromFen } from "./fen";

const STANDARD_LETTERS = new Set(["p", "n", "b", "r", "q", "k"]);

/** Expand one FEN rank into per-file letters (null = empty). Handles "10". */
function parseRank(rank: string): (string | null)[] {
  const squares: (string | null)[] = [];
  let digits = "";
  for (const ch of rank) {
    if (/\d/.test(ch)) {
      digits += ch;
      continue;
    }
    if (digits) {
      for (let i = 0; i < parseInt(digits, 10); i++) squares.push(null);
      digits = "";
    }
    if ("+~|".includes(ch)) continue;
    squares.push(ch.toLowerCase());
  }
  if (digits) {
    for (let i = 0; i < parseInt(digits, 10); i++) squares.push(null);
  }
  return squares;
}

interface Extent {
  empty: boolean;
  first: number;
  last: number;
  left: number;
  right: number;
}

/** First/last occupied files and how many empty files flank them. */
function extent(squares: (string | null)[]): Extent {
  const first = squares.findIndex((s) => s !== null);
  if (first === -1) return { empty: true, first: -1, last: -1, left: 0, right: 0 };
  let last = squares.length - 1;
  while (last >= 0 && squares[last] === null) last--;
  return {
    empty: false,
    first,
    last,
    left: first,
    right: squares.length - 1 - last,
  };
}

/**
 * Letters that introduce a piece NOT covered by the inherited start
 * position. A custom piece that reuses one of the six standard assigned
 * letters is a movement redefinition (the piece is already on the board);
 * anything else — extra built-ins and new custom letters — must be placed
 * by startFen or be reachable only through promotion.
 */
function newPieceLetters(spec: VariantSpec): string[] {
  const assigned = [
    spec.pieces.pawn,
    spec.pieces.knight,
    spec.pieces.bishop,
    spec.pieces.rook,
    spec.pieces.queen,
    spec.pieces.king,
  ]
    .filter((l) => l !== "-")
    .map((l) => l.toLowerCase());
  const standard = new Set([...assigned, ...STANDARD_LETTERS]);

  const letters = new Set<string>();
  for (const { letter } of spec.pieces.extra) {
    if (letter !== "-") letters.add(letter.toLowerCase());
  }
  for (const { letter } of spec.customPieces) {
    if (!standard.has(letter.toLowerCase())) letters.add(letter.toLowerCase());
  }
  return [...letters];
}

/**
 * Catch the "I asked for a 10x10 variant but got normal chess" failure mode.
 *
 * Fairy-Stockfish happily inherits the parent's position when startFen is
 * omitted — so a widened board just gets the standard 8x8 setup in a corner,
 * and brand-new pieces never appear. These checks are intentionally about
 * the start position (the thing the engine silently gets wrong), not
 * general rules validity (ffish probes that separately).
 */
export function validateSpecStart(spec: VariantSpec): string[] {
  const problems: string[] = [];
  const newLetters = newPieceLetters(spec);
  const promo = (spec.promotion?.pieceTypes ?? "").toLowerCase();

  if (!spec.startFen) {
    if (spec.files !== 8 || spec.ranks !== 8) {
      problems.push(
        `the spec says ${spec.files}x${spec.ranks} but no startFen was provided. ` +
          `Fairy-Stockfish then inherits the 8x8 ${spec.parent} setup, leaving the ` +
          `extra files/ranks empty — provide a startFen laid out for ${spec.files}x${spec.ranks}.`,
      );
    }
    const missing = newLetters.filter((l) => !promo.includes(l));
    if (missing.length > 0) {
      problems.push(
        `new piece letter(s) ${missing.join(", ")} never appear in a startFen, ` +
          `so they cannot be played. Place them on the board in startFen ` +
          `(or remove them from pieces.extra/customPieces).`,
      );
    }
  } else {
    const dims = boardDimsFromFen(spec.startFen);
    if (dims.files !== spec.files || dims.ranks !== spec.ranks) {
      problems.push(
        `startFen is ${dims.files}x${dims.ranks} but files/ranks say ` +
          `${spec.files}x${spec.ranks}; they must match exactly.`,
      );
    }
    const placement = (spec.startFen.split(" ")[0] ?? "").toLowerCase();
    const missing = newLetters.filter(
      (l) => !placement.includes(l) && !promo.includes(l),
    );
    if (missing.length > 0) {
      problems.push(
        `new piece letter(s) ${missing.join(", ")} are not in the startFen ` +
          `(and are not promotion choices), so they can never be played.`,
      );
    }

    // Visual sanity: a back rank hugging one edge while the pawns span the
    // whole board (e.g. "rnbqkbnr2" on 10-wide) renders as broken chess.
    const rows = spec.startFen.split(" ")[0]?.split("/") ?? [];
    if (dims.files === spec.files && dims.ranks === spec.ranks && rows.length === spec.ranks) {
      const sides = [
        {
          label: "White",
          back: parseRank(rows[rows.length - 1] ?? ""),
          pawns: parseRank(rows[rows.length - 2] ?? ""),
        },
        {
          label: "Black",
          back: parseRank(rows[0] ?? ""),
          pawns: parseRank(rows[1] ?? ""),
        },
      ];
      for (const { label, back, pawns } of sides) {
        const b = extent(back);
        if (!b.empty && b.left !== b.right) {
          problems.push(
            `${label}'s back rank is lopsided: ${b.left} empty file(s) on the left ` +
              `vs ${b.right} on the right. Fill the whole rank, or center the army ` +
              `with equal empty files on both sides.`,
          );
        }
        if (spec.pieces.pawn !== "-" && !b.empty) {
          const p = extent(pawns);
          if (!p.empty && (p.first !== b.first || p.last !== b.last)) {
            problems.push(
              `${label}'s pawns and back rank do not line up: pawns span files ` +
                `${p.first + 1}-${p.last + 1}, back rank spans ${b.first + 1}-${b.last + 1}. ` +
                `They must start and end on the same files.`,
            );
          }
        }
      }
    }
  }

  return problems;
}
