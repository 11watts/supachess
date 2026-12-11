import type { VariantSpec } from "./spec";
import { boardDimsFromFen } from "./fen";

const STANDARD_LETTERS = new Set(["p", "n", "b", "r", "q", "k"]);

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
  }

  return problems;
}
