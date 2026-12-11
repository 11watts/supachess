import { z } from "zod";

// Fairy-Stockfish hard limits (128-bit board representation).
export const FAIRY_LIMITS = {
  maxFiles: 12,
  maxRanks: 10,
  maxCustomPieces: 25,
} as const;

const pieceLetter = z
  .string()
  .regex(/^[a-zA-Z]$/, "must be a single letter (a-z)");

// "-" disables a piece type entirely (e.g. knight = "-" removes knights).
const pieceAssignment = z.union([pieceLetter, z.literal("-")]);

// A board region in Fairy-Stockfish syntax, e.g. "*8" (all of rank 8),
// "a1b1c1" (square list), or "*1*2*3". Kept loose: ffish validates semantics.
const region = z.string().min(1).max(100);

const winValue = z.enum(["win", "loss", "draw"]);

/**
 * The structured spec an LLM (or a human editor) produces. This is the
 * presentation-agnostic rule layer; compileVariantIni() turns it into a
 * Fairy-Stockfish INI config, and ffish.loadVariantConfig() validates it.
 *
 * NOTE: fields are deliberately REQUIRED rather than defaulted wherever the
 * model can be guided by the prompt — structured-output providers (AWS-hosted
 * Anthropic in particular) reject schemas with too many optional parameters
 * (limit ~24). Optionality is reserved for genuinely conditional sections.
 */
export const variantSpecSchema = z
  .object({
    name: z.string().min(1).max(40),
    // Built-in variant to inherit rules from. "none" starts from a bare board.
    parent: z.string().min(1).max(40),
    files: z.number().int().min(4).max(FAIRY_LIMITS.maxFiles),
    ranks: z.number().int().min(4).max(FAIRY_LIMITS.maxRanks),
    castling: z.boolean(),
    // Full FEN for the initial position. REQUIRED: models reliably omit
    // optional fields, and a widened board without an explicit position
    // silently inherits the parent's 8x8 setup (the "normal chess" bug).
    // Standard chess variants simply pass the standard start FEN.
    startFen: z.string().min(1).max(300),
    pieces: z.object({
      pawn: pieceAssignment,
      knight: pieceAssignment,
      bishop: pieceAssignment,
      rook: pieceAssignment,
      queen: pieceAssignment,
      king: pieceAssignment,
      // Built-in Fairy-Stockfish piece types beyond the standard six,
      // e.g. [{ type: "archbishop", letter: "a" }]. (Array of pairs rather
      // than a record: structured-output providers reject z.record's
      // propertyNames JSON Schema.)
      extra: z
        .array(
          z.object({
            type: z.string().min(1).max(30),
            letter: pieceAssignment,
          }),
        )
        .max(20),
    }),
    // Truly novel pieces defined with Betza movement notation, e.g.
    // { letter: "e", betza: "NW", name: "Elephant" }. Fairy-Stockfish
    // supports a subset of Betza (no multi-leg or bent-rider moves).
    customPieces: z
      .array(
        z.object({
          letter: pieceLetter,
          betza: z.string().min(1).max(40),
          name: z.string().max(30).optional(),
        }),
      )
      .max(FAIRY_LIMITS.maxCustomPieces),
    promotion: z
      .object({
        // Piece letters a pawn may promote to, e.g. "qrbn" or "ac".
        pieceTypes: z.string().min(1).max(30),
        regionWhite: region, // usually the last rank, e.g. "*8" (or "*10" on 10-rank boards)
        regionBlack: region, // usually the first rank, "*1"
        mandatory: z.boolean(),
      })
      .optional(),
    drops: z
      .object({
        pieceDrops: z.boolean(),
        capturesToHand: z.boolean(),
        dropRegionWhite: region.optional(),
        dropRegionBlack: region.optional(),
      })
      .optional(),
    win: z
      .object({
        stalemateValue: winValue.optional(),
        checkmateValue: winValue.optional(),
        // Extinction: capture ALL of these piece types to win, e.g. "k".
        extinctionPieceTypes: z.string().max(30).optional(),
        extinctionValue: winValue.optional(),
        // Win by giving check N times (three-check style).
        checkCounting: z.boolean().optional(),
        // King-of-the-hill style: move this piece into the region to win.
        flagPiece: pieceLetter.optional(),
        flagRegionWhite: region.optional(),
        flagRegionBlack: region.optional(),
      })
      .optional(),
  })
  .superRefine((spec, ctx) => {
    // Two built-in piece types may not share a letter (ambiguous). A custom
    // piece MAY reuse a built-in assignment's letter — that is exactly how
    // a standard piece's movement gets redefined (queen = h + customPiece1 =
    // h:gQ makes the queen a grasshopper). A custom letter matching no
    // built-in assignment introduces a new piece (via startFen).
    const builtinLetters = new Map<string, string>();
    const assignments: [string, string][] = [
      ["pawn", spec.pieces.pawn],
      ["knight", spec.pieces.knight],
      ["bishop", spec.pieces.bishop],
      ["rook", spec.pieces.rook],
      ["queen", spec.pieces.queen],
      ["king", spec.pieces.king],
      ...spec.pieces.extra.map(
        (e): [string, string] => [e.type, e.letter],
      ),
    ];
    for (const [type, letter] of assignments) {
      if (letter === "-") continue;
      const key = letter.toLowerCase();
      const existing = builtinLetters.get(key);
      if (existing) {
        ctx.addIssue({
          code: "custom",
          message: `piece letter "${letter}" is used by both ${existing} and ${type}`,
        });
      } else {
        builtinLetters.set(key, type);
      }
    }
    const customLetters = new Set<string>();
    for (const cp of spec.customPieces) {
      const key = cp.letter.toLowerCase();
      if (customLetters.has(key)) {
        ctx.addIssue({
          code: "custom",
          message: `custom piece letter "${cp.letter}" is defined more than once`,
        });
      }
      customLetters.add(key);
    }
  });

export type VariantSpec = z.infer<typeof variantSpecSchema>;
