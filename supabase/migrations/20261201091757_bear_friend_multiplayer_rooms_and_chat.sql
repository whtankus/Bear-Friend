create table if not exists public.bear_friend_rooms (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  room_name text not null check (char_length(btrim(room_name)) between 1 and 40),
  invite_code text not null unique check (invite_code ~ '^[A-F0-9]{8}$'),
  max_members integer not null default 8 check (max_members between 2 and 8),
  created_at timestamptz not null default now()
);
create table if not exists public.bear_friend_room_members (
  room_id uuid not null references public.bear_friend_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  member_role text not null default 'member' check (member_role in ('owner','member')),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
create table if not exists public.bear_friend_room_messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.bear_friend_rooms(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  message text not null check (char_length(btrim(message)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists bear_friend_room_members_user_idx on public.bear_friend_room_members(user_id, joined_at desc);
create index if not exists bear_friend_room_messages_room_time_idx on public.bear_friend_room_messages(room_id, created_at desc, id desc);
alter table public.bear_friend_rooms enable row level security;
alter table public.bear_friend_room_members enable row level security;
alter table public.bear_friend_room_messages enable row level security;
drop policy if exists "Room members can read their rooms" on public.bear_friend_rooms;
create policy "Room members can read their rooms" on public.bear_friend_rooms for select to authenticated
using (exists (select 1 from public.bear_friend_room_members m where m.room_id = bear_friend_rooms.id and m.user_id = (select auth.uid())));
drop policy if exists "Room members can read room membership" on public.bear_friend_room_members;
create policy "Room members can read room membership" on public.bear_friend_room_members for select to authenticated
using (exists (select 1 from public.bear_friend_room_members mine where mine.room_id = bear_friend_room_members.room_id and mine.user_id = (select auth.uid())));
drop policy if exists "Room members can read room messages" on public.bear_friend_room_messages;
create policy "Room members can read room messages" on public.bear_friend_room_messages for select to authenticated
using (exists (select 1 from public.bear_friend_room_members m where m.room_id = bear_friend_room_messages.room_id and m.user_id = (select auth.uid())));
drop policy if exists "Room members can send their own messages" on public.bear_friend_room_messages;
create policy "Room members can send their own messages" on public.bear_friend_room_messages for insert to authenticated
with check (sender_id = (select auth.uid()) and char_length(btrim(message)) between 1 and 500
and exists (select 1 from public.bear_friend_room_members m where m.room_id = bear_friend_room_messages.room_id and m.user_id = (select auth.uid())));
revoke all on public.bear_friend_rooms, public.bear_friend_room_members, public.bear_friend_room_messages from anon, public, authenticated;
grant select on public.bear_friend_rooms, public.bear_friend_room_members to authenticated;
grant select, insert on public.bear_friend_room_messages to authenticated;
grant usage, select on sequence public.bear_friend_room_messages_id_seq to authenticated;
create or replace function public.create_bear_friend_room(p_room_name text)
returns table(room_id uuid, invite_code text) language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid()); clean_name text := pg_catalog.btrim(coalesce(p_room_name, '')); new_room_id uuid; new_code text;
begin
 if actor is null then raise exception 'Sign in is required.'; end if;
 if pg_catalog.char_length(clean_name) < 1 or pg_catalog.char_length(clean_name) > 40 then raise exception 'Room name must be between 1 and 40 characters.'; end if;
 loop
  new_code := pg_catalog.substr(pg_catalog.upper(pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', '')), 1, 8);
  exit when not exists (select 1 from public.bear_friend_rooms r where r.invite_code = new_code);
 end loop;
 insert into public.bear_friend_rooms(owner_id, room_name, invite_code) values (actor, clean_name, new_code) returning id into new_room_id;
 insert into public.bear_friend_room_members(room_id, user_id, member_role) values (new_room_id, actor, 'owner');
 return query select new_room_id, new_code;
end; $$;
revoke all on function public.create_bear_friend_room(text) from public, anon;
grant execute on function public.create_bear_friend_room(text) to authenticated;
create or replace function public.join_bear_friend_room(p_invite_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid()); target_room public.bear_friend_rooms%rowtype; member_count integer;
begin
 if actor is null then raise exception 'Sign in is required.'; end if;
 select * into target_room from public.bear_friend_rooms where invite_code = pg_catalog.upper(pg_catalog.btrim(coalesce(p_invite_code, ''))) for update;
 if not found then raise exception 'That room code is not valid.'; end if;
 if exists (select 1 from public.bear_friend_room_members m where m.room_id = target_room.id and m.user_id = actor) then return target_room.id; end if;
 select count(*) into member_count from public.bear_friend_room_members m where m.room_id = target_room.id;
 if member_count >= target_room.max_members then raise exception 'This room is full.'; end if;
 insert into public.bear_friend_room_members(room_id, user_id, member_role) values (target_room.id, actor, 'member') on conflict (room_id, user_id) do nothing;
 return target_room.id;
end; $$;
revoke all on function public.join_bear_friend_room(text) from public, anon;
grant execute on function public.join_bear_friend_room(text) to authenticated;
do $$ begin
 if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='bear_friend_room_members') then alter publication supabase_realtime add table public.bear_friend_room_members; end if;
 if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='bear_friend_room_messages') then alter publication supabase_realtime add table public.bear_friend_room_messages; end if;
end $$;
drop policy if exists "Room members can receive private game broadcasts" on realtime.messages;
create policy "Room members can receive private game broadcasts" on realtime.messages for select to authenticated
using (extension='broadcast' and topic like 'bear-friend-room:%' and exists (select 1 from public.bear_friend_room_members m where m.room_id::text=pg_catalog.split_part(realtime.messages.topic,':',2) and m.user_id=(select auth.uid())));
drop policy if exists "Room members can send private game broadcasts" on realtime.messages;
create policy "Room members can send private game broadcasts" on realtime.messages for insert to authenticated
with check (extension='broadcast' and topic like 'bear-friend-room:%' and exists (select 1 from public.bear_friend_room_members m where m.room_id::text=pg_catalog.split_part(realtime.messages.topic,':',2) and m.user_id=(select auth.uid())));
