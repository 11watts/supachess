# Supachess

Invent chess variants with an AI, then play them — against the Fairy-Stockfish
engine or a friend. Built for a hackathon.

**Stack:** Next.js 16 (Vercel) · Supabase (auth + Postgres + Realtime) ·
Fairy-Stockfish WASM (engine) · ffish (rules) · chessgroundx (board) ·
OpenRouter (LLM variant designer)

## How it works

1. **Create** (`/create`): describe a variant in plain English. An LLM fills a
   structured spec, which compiles to a Fairy-Stockfish INI config. The real
   engine validates it server-side (loads it, checks the start position has
   legal moves) before it's saved — with one self-correction retry on failure.
2. **Play** (`/play?v=<id>`): the variant loads into ffish in your browser for
   move legality, renders on an arbitrary-size chessgroundx board, and the
   WASM engine (same compiled config!) plays against you. Share the link —
   variants are world-readable.

## Local dev

```bash
cp .env.local.example .env.local   # fill in Supabase + OpenRouter keys
npm install                        # postinstall vendors the engine WASM
npm run dev                        # http://localhost:3000
npm test                           # unit tests (spec, INI compiler, ffish)
RUN_LLM_TESTS=1 npx vitest run pipeline.int   # opt-in: real LLM call ($)
```

## Deploy checklist (Vercel + Supabase)

1. **Supabase dashboard** → Authentication → Providers → enable **Anonymous**
   (guest play). Apply `supabase/migrations/20261210000000_init.sql` in the
   SQL Editor if you haven't.
2. **vercel.com/new** → import this repo.
3. Add env vars in Vercel: `NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `OPENROUTER_API_KEY`.
4. Deploy. Every push to `main` redeploys.

The engine needs COOP/COEP headers (SharedArrayBuffer) — already set in
`next.config.ts`, works on Vercel as-is.

## License

GPL-3.0 (required by the Fairy-Stockfish/ffish/chessgroundx stack).
