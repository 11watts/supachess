import { describe, expect, it } from "vitest";
import type { z } from "zod";
import { compileVariantIni, variantSectionName } from "./ini";
import { variantSpecSchema, type VariantSpec } from "./spec";

/** A complete minimal spec input (all required fields present). */
function specInput(): z.input<typeof variantSpecSchema> {
  return {
    name: "Test Variant",
    parent: "chess",
    files: 8,
    ranks: 8,
    castling: true,
    pieces: {
      pawn: "p",
      knight: "n",
      bishop: "b",
      rook: "r",
      queen: "q",
      king: "k",
      extra: [],
    },
    customPieces: [],
    startFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
  };
}

function spec(
  partial: Partial<z.input<typeof variantSpecSchema>> = {},
): VariantSpec {
  return variantSpecSchema.parse({ ...specInput(), ...partial });
}

describe("variantSectionName", () => {
  it("slugifies display names", () => {
    expect(variantSectionName("Storm Chess 2.0")).toBe("storm-chess-2-0");
    expect(variantSectionName("  Weird—Name!! ")).toBe("weird-name");
  });
});

describe("variantSpecSchema", () => {
  it("requires the guided fields outright (lean schema, provider limits)", () => {
    expect(variantSpecSchema.safeParse({ name: "Bare" }).success).toBe(false);
    const s = spec();
    expect(s.parent).toBe("chess");
    expect(s.files).toBe(8);
    expect(s.pieces.king).toBe("k");
  });

  it("rejects duplicate piece letters", () => {
    const result = variantSpecSchema.safeParse({
      ...specInput(),
      pieces: {
        ...specInput().pieces,
        extra: [{ type: "archbishop", letter: "q" }], // q is the queen's letter
      },
    });
    expect(result.success).toBe(false);
  });

  it("allows a custom piece to reuse a built-in letter (movement redefinition)", () => {
    const result = variantSpecSchema.safeParse({
      ...specInput(),
      customPieces: [{ letter: "n", betza: "gQ" }], // n is the knight's letter
    });
    expect(result.success).toBe(true);
  });

  it("rejects duplicate custom piece letters", () => {
    const result = variantSpecSchema.safeParse({
      ...specInput(),
      customPieces: [
        { letter: "e", betza: "NW" },
        { letter: "e", betza: "AD" },
      ],
    });
    expect(result.success).toBe(false);
  });

  it("enforces Fairy-Stockfish board limits", () => {
    expect(variantSpecSchema.safeParse({ ...specInput(), files: 13 }).success).toBe(false);
    expect(variantSpecSchema.safeParse({ ...specInput(), ranks: 11 }).success).toBe(false);
  });
});

describe("compileVariantIni", () => {
  it("emits a minimal explicit config for standard chess", () => {
    const ini = compileVariantIni(spec({ name: "Plain Chess" }));
    expect(ini).toBe(
      [
        "[plain-chess:chess]",
        "pawn = p",
        "knight = n",
        "bishop = b",
        "rook = r",
        "queen = q",
        "king = k",
        "startFen = rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        "",
      ].join("\n"),
    );
  });

  it("compiles a Capablanca-style 10x8 variant with extra built-in pieces", () => {
    const ini = compileVariantIni(
      spec({
        name: "Capablanca",
        files: 10,
        pieces: {
          pawn: "p",
          knight: "n",
          bishop: "b",
          rook: "r",
          queen: "q",
          king: "k",
          extra: [
            { type: "archbishop", letter: "a" },
            { type: "chancellor", letter: "c" },
          ],
        },
        startFen: "rnabqkcbnr/pppppppppp/10/10/10/10/PPPPPPPPPP/RNABQKCBNR w KQkq - 0 1",
      }),
    );
    expect(ini).toContain("[capablanca:chess]");
    expect(ini).toContain("maxFile = j");
    expect(ini).toContain("archbishop = a");
    expect(ini).toContain("chancellor = c");
    expect(ini).toContain("startFen = rnabqkcbnr/pppppppppp/10/10/10/10/PPPPPPPPPP/RNABQKCBNR w KQkq - 0 1");
    expect(ini).not.toContain("maxRank");
  });

  it("compiles custom Betza pieces in order", () => {
    const ini = compileVariantIni(
      spec({
        name: "Zoo",
        customPieces: [
          { letter: "e", betza: "NW", name: "Elephant" },
          { letter: "g", betza: "mRcpR", name: "Grasshopper" },
        ],
      }),
    );
    expect(ini).toContain("customPiece1 = e:NW");
    expect(ini).toContain("customPiece2 = g:mRcpR");
  });

  it("compiles crazyhouse-style drops", () => {
    const ini = compileVariantIni(
      spec({ name: "Drops", drops: { pieceDrops: true, capturesToHand: true } }),
    );
    expect(ini).toContain("pieceDrops = true");
    expect(ini).toContain("capturesToHand = true");
  });

  it("compiles promotion settings", () => {
    const ini = compileVariantIni(
      spec({
        name: "Grand",
        ranks: 10,
        files: 10,
        promotion: {
          pieceTypes: "qac",
          regionWhite: "*10",
          regionBlack: "*1",
          mandatory: false,
        },
      }),
    );
    expect(ini).toContain("promotionPieceTypes = qac");
    expect(ini).toContain("promotionRegionWhite = *10");
    expect(ini).toContain("promotionRegionBlack = *1");
  });

  it("compiles king-of-the-hill style win conditions", () => {
    const ini = compileVariantIni(
      spec({ name: "Hill", win: { flagPiece: "k", flagRegionWhite: "d4e4d5e5", flagRegionBlack: "d4e4d5e5" } }),
    );
    expect(ini).toContain("flagPiece = k");
    expect(ini).toContain("flagRegionWhite = d4e4d5e5");
  });

  it("omits parent inheritance when parent is none", () => {
    const ini = compileVariantIni(spec({ name: "Bare", parent: "none" }));
    expect(ini).toContain("[bare]");
    expect(ini).not.toContain(":none");
  });
});
