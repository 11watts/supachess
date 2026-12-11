/**
 * Board dimensions from the piece-placement part of a FEN.
 *
 * NOTE: never derive dimensions from ffish.startingFen(variant) — for a
 * variant that only widens the board (e.g. maxFile/maxRank) it returns the
 * PARENT's 8x8 FEN, which silently crops the rendered board.
 */
export function boardDimsFromFen(fen: string): { files: number; ranks: number } {
  const board = (fen.split(" ")[0] ?? "").replace(/\[.*\]/, "");
  const rows = board.split("/");
  let files = 0;
  let digits = "";
  for (const ch of rows[0] ?? "") {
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
