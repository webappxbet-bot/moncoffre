-- =====================================================================
-- MonCoffre — Schéma complet Supabase (Comptes Auth, Sync & Partage)
-- =====================================================================

-- 1. Table principale des données financières liées au compte utilisateur (auth.users)
create table if not exists public.user_finance_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.user_finance_state enable row level security;
grant select, insert, update, delete on public.user_finance_state to authenticated;

create policy "Lecture de son propre coffre"
  on public.user_finance_state
  for select
  to authenticated
  using ( (select auth.uid()) = user_id );

create policy "Creation de son propre coffre"
  on public.user_finance_state
  for insert
  to authenticated
  with check ( (select auth.uid()) = user_id );

create policy "Mise a jour de son propre coffre"
  on public.user_finance_state
  for update
  to authenticated
  using ( (select auth.uid()) = user_id )
  with check ( (select auth.uid()) = user_id );

create policy "Suppression de son propre coffre"
  on public.user_finance_state
  for delete
  to authenticated
  using ( (select auth.uid()) = user_id );

-- 2. Table de secours par code secret (pour le mode invité sans compte)
create table if not exists public.user_workspaces (
  workspace_code text primary key,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.user_workspaces enable row level security;
grant select, insert, update, delete on public.user_workspaces to anon, authenticated;

create policy "Acces espace invite par code secret"
  on public.user_workspaces
  for all
  to anon, authenticated
  using (true)
  with check (char_length(workspace_code) >= 8);

-- 3. Table pour le partage en lecture seule d'une épargne individuelle (/e/nom-xxxxx)
create table if not exists public.shared_goals (
  id text primary key,
  user_id uuid references auth.users(id) on delete cascade,
  owner_code text not null default '',
  name text not null,
  current_amount numeric not null default 0,
  target_amount numeric not null default 0,
  deadline text,
  color text not null default '#b8862d',
  icon text not null default 'PiggyBank',
  currency text not null default 'XOF',
  deposits jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists idx_shared_goals_user_id on public.shared_goals(user_id);

alter table public.shared_goals enable row level security;
grant select on public.shared_goals to anon, authenticated;
grant insert, update, delete on public.shared_goals to anon, authenticated;

create policy "Lecture publique d une epargne partagee"
  on public.shared_goals
  for select
  to anon, authenticated
  using (true);

create policy "Creation epargne partagee"
  on public.shared_goals
  for insert
  to anon, authenticated
  with check (
    char_length(id) >= 6
    and (user_id is null or (select auth.uid()) = user_id)
  );

create policy "Mise a jour epargne partagee"
  on public.shared_goals
  for update
  to anon, authenticated
  using (user_id is null or (select auth.uid()) = user_id)
  with check (
    char_length(id) >= 6
    and (user_id is null or (select auth.uid()) = user_id)
  );

create policy "Suppression epargne partagee"
  on public.shared_goals
  for delete
  to anon, authenticated
  using (user_id is null or (select auth.uid()) = user_id);

-- Activer Supabase Realtime sur shared_goals
alter publication supabase_realtime add table public.shared_goals;
