-- Supachess initial schema.
--
-- Authority model (casual-first): clients validate move legality with ffish.
-- The database enforces only cheap integrity: participation, turn order, and
-- append-only moves. Variants and games are world-readable by id so that
-- share links work for anonymous users.

-- ---------------------------------------------------------------------------
-- profiles: one row per auth user (anonymous or OAuth-upgraded)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 40),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles are visible to everyone"
  on public.profiles for select
  using (true);

create policy "users insert their own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "users update their own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Create a profile row for every new auth user.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- variants: LLM-authored chess variants. spec is the structured JSON the LLM
-- produces; ini is the compiled Fairy-Stockfish config derived from spec.
-- ---------------------------------------------------------------------------
create table public.variants (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text check (description is null or char_length(description) <= 2000),
  spec jsonb not null,
  ini text not null check (char_length(ini) <= 20000),
  created_at timestamptz not null default now()
);

create index variants_creator_idx on public.variants (creator_id);

alter table public.variants enable row level security;

create policy "variants are readable by anyone with the link"
  on public.variants for select
  using (true);

create policy "users create their own variants"
  on public.variants for insert
  with check (auth.uid() = creator_id);

create policy "creators update their own variants"
  on public.variants for update
  using (auth.uid() = creator_id)
  with check (auth.uid() = creator_id);

create policy "creators delete their own variants"
  on public.variants for delete
  using (auth.uid() = creator_id);

-- ---------------------------------------------------------------------------
-- games: human-vs-human games. Moves are UCI strings in a jsonb array; the
-- array on the game row is the source of truth (Realtime Broadcast is only a
-- low-latency hint). vs-engine games are client-only and never stored.
-- ---------------------------------------------------------------------------
create table public.games (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid references public.variants (id) on delete set null,
  white_id uuid not null references auth.users (id) on delete cascade,
  black_id uuid references auth.users (id) on delete cascade,
  status text not null default 'waiting'
    check (status in ('waiting', 'active', 'finished', 'aborted')),
  result text check (result in ('1-0', '0-1', '1/2-1/2')),
  moves jsonb not null default '[]'::jsonb
    check (jsonb_typeof(moves) = 'array' and jsonb_array_length(moves) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index games_white_idx on public.games (white_id);
create index games_black_idx on public.games (black_id);

alter table public.games enable row level security;

create policy "games are readable by anyone with the link"
  on public.games for select
  using (true);

create policy "users create games as white"
  on public.games for insert
  with check (auth.uid() = white_id and black_id is null);

create policy "join the open seat or play as a participant"
  on public.games for update
  using (black_id is null or auth.uid() in (white_id, black_id))
  with check (auth.uid() in (white_id, black_id));

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger games_set_updated_at
  before update on public.games
  for each row execute function public.set_updated_at();

-- Cheap game integrity: seat claiming, turn order, append-only moves.
-- Move *legality* is deliberately not checked here (casual-first).
create or replace function public.enforce_game_integrity()
returns trigger
language plpgsql
as $$
begin
  -- Claiming the open black seat: only black_id (and status/result) may change.
  if old.black_id is null and new.black_id is not null then
    if new.black_id = old.white_id then
      raise exception 'cannot play both sides';
    end if;
    if new.moves is distinct from old.moves
       or new.white_id is distinct from old.white_id
       or new.variant_id is distinct from old.variant_id then
      raise exception 'only the black seat can be claimed';
    end if;
    return new;
  end if;

  if new.moves is distinct from old.moves then
    if old.black_id is null then
      raise exception 'cannot move before the game starts';
    end if;
    if new.status is distinct from old.status and old.status = 'finished' then
      raise exception 'game is finished';
    end if;
    -- Exactly one move appended, past moves unchanged.
    if jsonb_array_length(new.moves) <> jsonb_array_length(old.moves) + 1 then
      raise exception 'exactly one move must be appended';
    end if;
    if not (
      select coalesce(bool_and(new.moves -> i = old.moves -> i), true)
      from generate_series(0, jsonb_array_length(old.moves) - 1) as i
    ) then
      raise exception 'past moves cannot be changed';
    end if;
    -- Even ply = white to move, odd ply = black to move.
    if (jsonb_array_length(old.moves) % 2 = 0 and auth.uid() is distinct from old.white_id)
       or (jsonb_array_length(old.moves) % 2 = 1 and auth.uid() is distinct from old.black_id) then
      raise exception 'not your turn';
    end if;
  end if;

  return new;
end;
$$;

create trigger games_enforce_integrity
  before update on public.games
  for each row execute function public.enforce_game_integrity();
