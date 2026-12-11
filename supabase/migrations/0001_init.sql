-- =============================================================================
-- Listology: initial schema
--
-- Shared shopping list for a household (two people).
-- Paste this whole file into the Supabase SQL Editor and run it once on a
-- fresh project. It is written to be safe to re-run (if not exists /
-- create or replace / drop policy if exists).
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------

-- A household is one shared list. invite_code is how the partner joins.
-- Codes are 6 chars from an alphabet without ambiguous characters
-- (no 0/O, 1/I), generated server-side by create_household().
create table if not exists public.households (
  id          uuid        primary key default gen_random_uuid(),
  name        text        not null default 'Our list',
  invite_code text        not null unique
                          check (invite_code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  created_at  timestamptz not null default now()
);

-- Who belongs to which household. Rows are only created by the RPCs below.
create table if not exists public.household_members (
  household_id uuid        not null references public.households (id) on delete cascade,
  user_id      uuid        not null references auth.users (id) on delete cascade,
  joined_at    timestamptz default now(),
  primary key (household_id, user_id)
);

-- Lookup "which households am I in" by user.
create index if not exists household_members_user_id_idx
  on public.household_members (user_id);

-- Stores known to the household. The plain UNIQUE (household_id, name)
-- constraint is required by the frontend's
-- upsert(..., { onConflict: 'household_id,name', ignoreDuplicates: true }).
create table if not exists public.stores (
  id           uuid        primary key default gen_random_uuid(),
  household_id uuid        not null references public.households (id) on delete cascade,
  name         text        not null,
  created_at   timestamptz default now(),
  constraint stores_household_id_name_key unique (household_id, name)
);

-- Shopping list items. The client may supply its own id so that offline
-- inserts can be retried idempotently. store = null means "any store".
create table if not exists public.items (
  id           uuid        primary key default gen_random_uuid(),
  household_id uuid        not null references public.households (id) on delete cascade,
  name         text        not null check (length(trim(name)) > 0),
  quantity     text        not null default '1',
  store        text        null,
  checked      boolean     not null default false,
  created_by   uuid        default auth.uid() references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  checked_at   timestamptz null
);

create index if not exists items_household_id_idx
  on public.items (household_id);


-- -----------------------------------------------------------------------------
-- 2. Helper: membership check used by RLS
--
-- SECURITY DEFINER so it reads household_members without going through that
-- table's own RLS policy (which itself calls is_member) -> no recursion.
-- -----------------------------------------------------------------------------

create or replace function public.is_member(hid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.household_members m
    where m.household_id = hid
      and m.user_id = (select auth.uid())
  );
$$;


-- -----------------------------------------------------------------------------
-- 3. RPCs: create / join a household
--
-- Households and memberships can't be inserted directly by clients; these
-- SECURITY DEFINER functions do it on the caller's behalf.
-- -----------------------------------------------------------------------------

-- Creates a household with a fresh, unique invite code and adds the caller.
create or replace function public.create_household(p_name text default 'Our list')
returns public.households
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  -- 32 symbols: A-Z without I/O, digits 2-9 (no 0/1).
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes    bytea;
  v_code     text;
  v_row      public.households;
  v_attempt  int := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  loop
    v_attempt := v_attempt + 1;

    -- Bytes 0-5 of a v4 UUID are fully random (CSPRNG). 256 % 32 = 0, so
    -- "byte % 32" picks a symbol without bias.
    v_bytes := uuid_send(gen_random_uuid());
    v_code := '';
    for i in 0..5 loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
    end loop;

    begin
      insert into public.households (name, invite_code)
      values (coalesce(nullif(trim(p_name), ''), 'Our list'), v_code)
      returning * into v_row;
      exit;  -- success
    exception when unique_violation then
      -- Invite code collision: try again with a new code.
      if v_attempt >= 20 then
        raise exception 'could_not_generate_invite_code';
      end if;
    end;
  end loop;

  insert into public.household_members (household_id, user_id)
  values (v_row.id, v_uid);

  return v_row;
end;
$$;

-- Joins the household that owns the given invite code (case-insensitive,
-- surrounding whitespace ignored). Raises 'invalid_code' if none matches.
create or replace function public.join_household(p_code text)
returns public.households
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.households;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- Codes are stored uppercase, so upper() makes the lookup case-insensitive
  -- while still using the unique index.
  select h.* into v_row
  from public.households h
  where h.invite_code = upper(trim(coalesce(p_code, '')));

  if not found then
    raise exception 'invalid_code';
  end if;

  insert into public.household_members (household_id, user_id)
  values (v_row.id, v_uid)
  on conflict (household_id, user_id) do nothing;

  return v_row;
end;
$$;


-- -----------------------------------------------------------------------------
-- 4. Keep-alive ping (called by a Vercel cron so the free project isn't paused)
-- -----------------------------------------------------------------------------

create or replace function public.ping()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select now();
$$;


-- -----------------------------------------------------------------------------
-- 5. Function privileges
--
-- Postgres grants EXECUTE to PUBLIC by default and Supabase additionally
-- grants it to anon/authenticated, so revoke and re-grant explicitly.
-- -----------------------------------------------------------------------------

revoke execute on function public.is_member(uuid)         from public, anon;
revoke execute on function public.create_household(text)  from public, anon;
revoke execute on function public.join_household(text)    from public, anon;

grant execute on function public.is_member(uuid)          to authenticated, service_role;
grant execute on function public.create_household(text)   to authenticated, service_role;
grant execute on function public.join_household(text)     to authenticated, service_role;

grant execute on function public.ping()                   to anon, authenticated, service_role;


-- -----------------------------------------------------------------------------
-- 6. Table privileges
--
-- Don't rely on Supabase's default privileges: reset, then grant exactly what
-- the app needs. RLS (below) further restricts which rows are visible.
-- -----------------------------------------------------------------------------

revoke all on table public.households        from anon, authenticated;
revoke all on table public.household_members from anon, authenticated;
revoke all on table public.stores            from anon, authenticated;
revoke all on table public.items             from anon, authenticated;

-- households: read, and rename only (id / invite_code are not client-writable).
grant select              on table public.households        to authenticated;
grant update (name)       on table public.households        to authenticated;

-- household_members: read, and delete own row (leave household).
grant select, delete      on table public.household_members to authenticated;

-- stores / items: full CRUD, scoped by RLS.
grant select, insert, update, delete on table public.stores to authenticated;
grant select, insert, update, delete on table public.items  to authenticated;

-- Server-side tooling (service_role bypasses RLS but still needs grants).
grant all on table public.households        to service_role;
grant all on table public.household_members to service_role;
grant all on table public.stores            to service_role;
grant all on table public.items             to service_role;


-- -----------------------------------------------------------------------------
-- 7. Row Level Security
-- -----------------------------------------------------------------------------

alter table public.households        enable row level security;
alter table public.household_members enable row level security;
alter table public.stores            enable row level security;
alter table public.items             enable row level security;

-- households: members can see and rename their household.
-- No insert/delete policies -> creation happens only via create_household().
drop policy if exists "households_select_member" on public.households;
create policy "households_select_member" on public.households
  for select to authenticated
  using (public.is_member(id));

drop policy if exists "households_update_member" on public.households;
create policy "households_update_member" on public.households
  for update to authenticated
  using (public.is_member(id))
  with check (public.is_member(id));

-- household_members: members see everyone in their household and can remove
-- themselves. No insert policy -> joining happens only via the RPCs.
drop policy if exists "household_members_select_member" on public.household_members;
create policy "household_members_select_member" on public.household_members
  for select to authenticated
  using (public.is_member(household_id));

drop policy if exists "household_members_delete_self" on public.household_members;
create policy "household_members_delete_self" on public.household_members
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- stores: full CRUD for members of the household.
drop policy if exists "stores_select_member" on public.stores;
create policy "stores_select_member" on public.stores
  for select to authenticated
  using (public.is_member(household_id));

drop policy if exists "stores_insert_member" on public.stores;
create policy "stores_insert_member" on public.stores
  for insert to authenticated
  with check (public.is_member(household_id));

drop policy if exists "stores_update_member" on public.stores;
create policy "stores_update_member" on public.stores
  for update to authenticated
  using (public.is_member(household_id))
  with check (public.is_member(household_id));

drop policy if exists "stores_delete_member" on public.stores;
create policy "stores_delete_member" on public.stores
  for delete to authenticated
  using (public.is_member(household_id));

-- items: full CRUD for members of the household.
drop policy if exists "items_select_member" on public.items;
create policy "items_select_member" on public.items
  for select to authenticated
  using (public.is_member(household_id));

drop policy if exists "items_insert_member" on public.items;
create policy "items_insert_member" on public.items
  for insert to authenticated
  with check (public.is_member(household_id));

drop policy if exists "items_update_member" on public.items;
create policy "items_update_member" on public.items
  for update to authenticated
  using (public.is_member(household_id))
  with check (public.is_member(household_id));

drop policy if exists "items_delete_member" on public.items;
create policy "items_delete_member" on public.items
  for delete to authenticated
  using (public.is_member(household_id));


-- -----------------------------------------------------------------------------
-- 8. Realtime
--
-- Broadcast row changes on items and stores via postgres_changes.
-- REPLICA IDENTITY FULL includes the old row in UPDATE/DELETE events.
-- (Note: with RLS enabled, Supabase only sends the primary key in the old
-- record of DELETE events.)
-- -----------------------------------------------------------------------------

alter table public.items  replica identity full;
alter table public.stores replica identity full;

do $$
begin
  -- Supabase creates this publication on every project; create it if missing.
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'items'
  ) then
    alter publication supabase_realtime add table public.items;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'stores'
  ) then
    alter publication supabase_realtime add table public.stores;
  end if;
end;
$$;
