import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { beforeAll, describe, expect, it } from "vitest";
import type { FairyStockfish } from "ffish-es6";
import { builtinVariantNames, createFfish, loadAndProbeVariant } from "./ffish";
import { compileVariantIni, variantSectionName } from "../variant/ini";
import { variantSpecSchema } from "../variant/spec";

const require = createRequire(import.meta.url);

let ffish: FairyStockfish;

beforeAll(async () => {
  const buf = readFileSync(require.resolve("ffish-es6/ffish.wasm"));
  const binary = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  ffish = await createFfish(binary);
});

describe("ffish integration", () => {
  it("lists built-in variants", () => {
    const names = builtinVariantNames(ffish);
    expect(names).toContain("chess");
    expect(names).toContain("crazyhouse");
  });

  it("gives standard chess 20 legal opening moves", () => {
    const board = new ffish.Board("chess");
    try {
      expect(board.numberLegalMoves()).toBe(20);
    } finally {
      board.delete();
    }
  });

  it("accepts a compiled variant with a custom Betza piece", () => {
    const spec = variantSpecSchema.parse({
      name: "Rhino Chess",
      parent: "chess",
      files: 8,
      ranks: 8,
      castling: true,
      pieces: {
        pawn: "p",
        knight: "n",
        bishop: "b",
        rook: "r",
        queen: "h", // grasshopper-queen
        king: "k",
        extra: [],
      },
      customPieces: [{ letter: "h", betza: "gQ", name: "Rhino" }],
      startFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    });
    const ini = compileVariantIni(spec);
    const result = loadAndProbeVariant(ffish, ini, variantSectionName(spec.name));
    expect(result).toEqual({ ok: true });
  });

  it("accepts a compiled 10x10 variant with extra built-in pieces", () => {
    const spec = variantSpecSchema.parse({
      name: "Wide Chess",
      parent: "chess",
      files: 10,
      ranks: 10,
      castling: true,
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
      customPieces: [],
      startFen:
        "rnabqkcbnr/pppppppppp/10/10/10/10/10/10/PPPPPPPPPP/RNABQKCBNR w KQkq - 0 1",
    });
    const ini = compileVariantIni(spec);
    const result = loadAndProbeVariant(ffish, ini, variantSectionName(spec.name));
    expect(result).toEqual({ ok: true });
  });

  it("rejects a name that collides with a built-in variant", () => {
    const ini = compileVariantIni(
      variantSpecSchema.parse({
        name: "Chess",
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
      }),
    );
    const result = loadAndProbeVariant(ffish, ini, "chess");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("collides");
  });

  it("rejects garbage INI that defines nothing", () => {
    const result = loadAndProbeVariant(ffish, "this is not ini ===", "ghost");
    expect(result.ok).toBe(false);
  });
});
