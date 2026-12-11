import { describe, expect, it } from "vitest";
import type { z } from "zod";
import { variantSpecSchema, type VariantSpec } from "./spec";
import { boardDimsFromFen } from "./fen";
import { validateSpecStart } from "./validate";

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

/** Simulate a legacy/partial spec that predates the required startFen. */
function withoutStartFen(s: VariantSpec): VariantSpec {
  return { ...s, startFen: undefined } as unknown as VariantSpec;
}

function spec(
  partial: Partial<z.input<typeof variantSpecSchema>> = {},
): VariantSpec {
  return variantSpecSchema.parse({ ...specInput(), ...partial });
}

describe("boardDimsFromFen", () => {
  it("reads standard 8x8", () => {
    expect(
      boardDimsFromFen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"),
    ).toEqual({ files: 8, ranks: 8 });
  });

  it("reads a 10x8 board", () => {
    expect(
      boardDimsFromFen("rnabqkcbnr/pppppppppp/10/10/10/10/PPPPPPPPPP/RNABQKCBNR w - - 0 1"),
    ).toEqual({ files: 10, ranks: 8 });
  });

  it("reads the 10x10 board ffish pads a widened variant into", () => {
    expect(
      boardDimsFromFen("rnbqkbnr2/pppppppp2/10/10/10/10/PPPPPPPP2/RNBQKBNR2/10/10 w - - 0 1"),
    ).toEqual({ files: 10, ranks: 10 });
  });
});

describe("validateSpecStart", () => {
  it("accepts standard chess with a matching startFen", () => {
    expect(validateSpecStart(spec())).toEqual([]);
  });

  it("rejects a widened board with no startFen (the 'normal chess' bug)", () => {
    const problems = validateSpecStart(
      withoutStartFen(spec({ files: 10, ranks: 10 })),
    );
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.join(" ")).toMatch(/startFen/);
    expect(problems.join(" ")).toMatch(/10x10/);
  });

  it("rejects a startFen whose dimensions do not match", () => {
    const problems = validateSpecStart(
      spec({ files: 10, ranks: 10, startFen: "8/8/8/8/8/8/8/8 w - - 0 1" }),
    );
    expect(problems.join(" ")).toMatch(/8x8.*10x10|10x10.*8x8/);
  });

  it("accepts a 10x10 startFen with a new piece placed on the board", () => {
    const problems = validateSpecStart(
      spec({
        files: 10,
        ranks: 10,
        pieces: {
          ...specInput().pieces,
          extra: [{ type: "archbishop", letter: "l" }],
        },
        customPieces: [{ letter: "l", betza: "DA", name: "Leaper" }],
        startFen:
          "rnbqkbnrlr/pppppppppp/10/10/10/10/10/10/PPPPPPPPPP/RNBQKBNRLR w - - 0 1",
      }),
    );
    expect(problems).toEqual([]);
  });

  it("rejects a lopsided back rank (army pushed to one side)", () => {
    const problems = validateSpecStart(
      spec({
        files: 10,
        ranks: 10,
        pieces: {
          ...specInput().pieces,
        },
        startFen:
          "rnbqkbnr2/pppppppppp/10/10/10/10/10/10/PPPPPPPPPP/RNBQKBNR2 w KQkq - 0 1",
      }),
    );
    expect(problems.join(" ")).toMatch(/lopsided/);
  });

  it("rejects pawns that do not line up with the back rank", () => {
    const problems = validateSpecStart(
      spec({
        files: 10,
        ranks: 10,
        startFen:
          "1rnbqkbnr1/pppppppppp/10/10/10/10/10/10/PPPPPPPPPP/1RNBQKBNR1 w - - 0 1",
      }),
    );
    expect(problems.join(" ")).toMatch(/line up/);
  });

  it("accepts a centered army with matching pawn files on a 10x10 board", () => {
    const problems = validateSpecStart(
      spec({
        files: 10,
        ranks: 10,
        startFen:
          "1rnbqkbnr1/1pppppppp1/10/10/10/10/10/10/1PPPPPPPP1/1RNBQKBNR1 w - - 0 1",
      }),
    );
    expect(problems).toEqual([]);
  });

  it("rejects a new piece that is neither placed nor promotable", () => {
    const problems = validateSpecStart(
      spec({
        pieces: {
          ...specInput().pieces,
          extra: [{ type: "amazon", letter: "a" }],
        },
      }),
    );
    expect(problems.join(" ")).toMatch(/letter\(s\) a/);
  });

  it("allows a new piece that is only reachable through promotion", () => {
    const problems = validateSpecStart(
      spec({
        pieces: {
          ...specInput().pieces,
          extra: [{ type: "amazon", letter: "a" }],
        },
        promotion: {
          pieceTypes: "qar",
          regionWhite: "*8",
          regionBlack: "*1",
          mandatory: false,
        },
      }),
    );
    expect(problems).toEqual([]);
  });
});
