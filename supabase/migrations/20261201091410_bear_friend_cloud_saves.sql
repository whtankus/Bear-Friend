create table if not exists public.bear_friend_game_saves (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  save_data jsonb not null default '{}'::jsonb check (jsonb_typeof(save_data) = 'object'),
  revision bigint not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);

alter table public.bear_friend_game_saves enable row level security;
drop policy if exists "Players read their own Bear-Friend save" on public.bear_friend_game_saves;
create policy "Players read their own Bear-Friend save"
  on public.bear_friend_game_saves for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "Players create their own Bear-Friend save" on public.bear_friend_game_saves;
create policy "Players create their own Bear-Friend save"
  on public.bear_friend_game_saves for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "Players update their own Bear-Friend save" on public.bear_friend_game_saves;
create policy "Players update their own Bear-Friend save"
  on public.bear_friend_game_saves for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.bear_friend_game_saves from anon, public, authenticated;
grant select, insert, update on public.bear_friend_game_saves to authenticated;
create index if not exists bear_friend_game_saves_updated_at_idx on public.bear_friend_game_saves(updated_at desc);
