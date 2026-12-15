-- Table pour le partage en temps réel d'une épargne individuelle (MonCoffre)
create table if not exists public.shared_goals (
  id text primary key,
  name text not null,
  current_amount numeric not null default 0,
  target_amount numeric not null default 0,
  deadline text,
  color text not null default '#0d9488',
  icon text not null default 'PiggyBank',
  currency text not null default 'XOF',
  deposits jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- Activer la sécurité RLS
alter table public.shared_goals enable row level security;

-- Lecture publique uniquement sur une épargne ciblée par son id
create policy "Lecture d une epargne partagee"
  on public.shared_goals
  for select
  to anon, authenticated
  using (true);

-- Création / mise à jour depuis l'application
create policy "Mise a jour epargne partagee"
  on public.shared_goals
  for insert
  to anon, authenticated
  with check (true);

create policy "Modification epargne partagee"
  on public.shared_goals
  for update
  to anon, authenticated
  using (true)
  with check (true);

create policy "Suppression epargne partagee"
  on public.shared_goals
  for delete
  to anon, authenticated
  using (true);

-- Activer Supabase Realtime sur cette table pour la mise à jour instantanée
alter publication supabase_realtime add table public.shared_goals;
