import type { VariantSpec } from "./spec";

const FILE_LETTERS = "abcdefghijkl"; // maxFile is a letter: a = 1 file ... l = 12

/** Fairy-Stockfish variant section names: lowercase, alphanumeric + dash. */
export function variantSectionName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Serialize a VariantSpec to a Fairy-Stockfish INI section.
 * The output is deliberately explicit (all six standard piece letters are
 * always emitted) so the result is predictable and easy for an LLM to
 * reason about. Semantic validity (unknown keys are silently ignored by
 * Fairy-Stockfish!) is checked afterwards by ffish.loadVariantConfig plus
 * a board smoke test — never trust this output on its own.
 */
export function compileVariantIni(spec: VariantSpec): string {
  const lines: string[] = [];
  const section = variantSectionName(spec.name);

  lines.push(spec.parent === "none" ? `[${section}]` : `[${section}:${spec.parent}]`);

  if (spec.files !== 8) lines.push(`maxFile = ${FILE_LETTERS[spec.files - 1]}`);
  if (spec.ranks !== 8) lines.push(`maxRank = ${spec.ranks}`);

  if (!spec.castling) lines.push("castling = false");

  const { pieces } = spec;
  lines.push(`pawn = ${pieces.pawn}`);
  lines.push(`knight = ${pieces.knight}`);
  lines.push(`bishop = ${pieces.bishop}`);
  lines.push(`rook = ${pieces.rook}`);
  lines.push(`queen = ${pieces.queen}`);
  lines.push(`king = ${pieces.king}`);
  for (const [type, letter] of Object.entries(pieces.extra)) {
    lines.push(`${type} = ${letter}`);
  }

  spec.customPieces.forEach((cp, i) => {
    lines.push(`customPiece${i + 1} = ${cp.letter}:${cp.betza}`);
  });

  if (spec.promotion) {
    const p = spec.promotion;
    lines.push(`promotionPieceTypes = ${p.pieceTypes}`);
    lines.push(`promotionRegionWhite = ${p.regionWhite ?? `*${spec.ranks}`}`);
    lines.push(`promotionRegionBlack = ${p.regionBlack ?? "*1"}`);
    if (p.mandatory) lines.push("mandatoryPiecePromotion = true");
  }

  if (spec.drops) {
    lines.push(`pieceDrops = ${spec.drops.pieceDrops}`);
    lines.push(`capturesToHand = ${spec.drops.capturesToHand}`);
    if (spec.drops.dropRegionWhite) lines.push(`dropRegionWhite = ${spec.drops.dropRegionWhite}`);
    if (spec.drops.dropRegionBlack) lines.push(`dropRegionBlack = ${spec.drops.dropRegionBlack}`);
  }

  if (spec.win) {
    const w = spec.win;
    if (w.stalemateValue) lines.push(`stalemateValue = ${w.stalemateValue}`);
    if (w.checkmateValue) lines.push(`checkmateValue = ${w.checkmateValue}`);
    if (w.extinctionPieceTypes) lines.push(`extinctionPieceTypes = ${w.extinctionPieceTypes}`);
    if (w.extinctionValue) lines.push(`extinctionValue = ${w.extinctionValue}`);
    if (w.checkCounting) lines.push("checkCounting = true");
    if (w.flagPiece) {
      lines.push(`flagPiece = ${w.flagPiece}`);
      lines.push(`flagRegionWhite = ${w.flagRegionWhite ?? `*${spec.ranks}`}`);
      lines.push(`flagRegionBlack = ${w.flagRegionBlack ?? "*1"}`);
    }
  }

  if (spec.startFen) lines.push(`startFen = ${spec.startFen}`);

  return lines.join("\n") + "\n";
}
