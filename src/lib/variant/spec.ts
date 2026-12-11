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
 */
export const variantSpecSchema = z
  .object({
    name: z.string().min(1).max(40),
    // Built-in variant to inherit rules from. "none" starts from a bare board.
    parent: z.string().min(1).max(40).default("chess"),
    files: z.number().int().min(4).max(FAIRY_LIMITS.maxFiles).default(8),
    ranks: z.number().int().min(4).max(FAIRY_LIMITS.maxRanks).default(8),
    // Full FEN for the initial position. Required when the pieces or board
    // size differ from the parent's standard setup.
    startFen: z.string().max(300).optional(),
    pieces: z
      .object({
        pawn: pieceAssignment.default("p"),
        knight: pieceAssignment.default("n"),
        bishop: pieceAssignment.default("b"),
        rook: pieceAssignment.default("r"),
        queen: pieceAssignment.default("q"),
        king: pieceAssignment.default("k"),
        // Built-in Fairy-Stockfish piece types beyond the standard six,
        // e.g. { archbishop: "a", chancellor: "c", amazon: "m" }.
        extra: z.record(z.string(), pieceAssignment).default({}),
      })
      .default({
        pawn: "p",
        knight: "n",
        bishop: "b",
        rook: "r",
        queen: "q",
        king: "k",
        extra: {},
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
      .max(FAIRY_LIMITS.maxCustomPieces)
      .default([]),
    promotion: z
      .object({
        // Piece letters a pawn may promote to, e.g. "qrbn" or "ac".
        pieceTypes: z.string().min(1).max(30),
        regionWhite: region.optional(), // defaults to the last rank
        regionBlack: region.optional(), // defaults to the first rank
        mandatory: z.boolean().default(false),
      })
      .optional(),
    drops: z
      .object({
        pieceDrops: z.boolean().default(true),
        capturesToHand: z.boolean().default(true),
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
    castling: z.boolean().default(true),
  })
  .superRefine((spec, ctx) => {
    // Two built-in piece types may not share a letter (ambiguous). A custom
    // piece MAY reuse a built-in assignment's letter — that is exactly how
    // a standard piece's movement gets redefined (queen = h + customPiece1 =
    // h:gQ makes the queen a grasshopper). A custom letter matching no
    // built-in assignment introduces a new piece (via startFen).
    const builtinLetters = new Map<string, string>();
    for (const [type, letter] of Object.entries({
      pawn: spec.pieces.pawn,
      knight: spec.pieces.knight,
      bishop: spec.pieces.bishop,
      rook: spec.pieces.rook,
      queen: spec.pieces.queen,
      king: spec.pieces.king,
      ...spec.pieces.extra,
    })) {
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
