create or replace function private.is_bear_friend_room_member(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.bear_friend_room_members m
    where m.room_id = p_room_id
      and m.user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_bear_friend_room_member(uuid) from public, anon;
grant execute on function private.is_bear_friend_room_member(uuid) to authenticated;

drop policy if exists "Room members can read their rooms" on public.bear_friend_rooms;
create policy "Room members can read their rooms"
  on public.bear_friend_rooms for select to authenticated
  using ((select private.is_bear_friend_room_member(id)));

drop policy if exists "Room members can read room membership" on public.bear_friend_room_members;
create policy "Room members can read room membership"
  on public.bear_friend_room_members for select to authenticated
  using ((select private.is_bear_friend_room_member(room_id)));

drop policy if exists "Room members can read room messages" on public.bear_friend_room_messages;
create policy "Room members can read room messages"
  on public.bear_friend_room_messages for select to authenticated
  using ((select private.is_bear_friend_room_member(room_id)));

drop policy if exists "Room members can send their own messages" on public.bear_friend_room_messages;
create policy "Room members can send their own messages"
  on public.bear_friend_room_messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and char_length(btrim(message)) between 1 and 500
    and (select private.is_bear_friend_room_member(room_id))
  );

drop policy if exists "Room members can receive private game broadcasts" on realtime.messages;
create policy "Room members can receive private game broadcasts"
on realtime.messages for select to authenticated
using (
  extension = 'broadcast'
  and topic like 'bear-friend-room:%'
  and (select private.is_bear_friend_room_member((pg_catalog.split_part(realtime.messages.topic, ':', 2))::uuid))
);

drop policy if exists "Room members can send private game broadcasts" on realtime.messages;
create policy "Room members can send private game broadcasts"
on realtime.messages for insert to authenticated
with check (
  extension = 'broadcast'
  and topic like 'bear-friend-room:%'
  and (select private.is_bear_friend_room_member((pg_catalog.split_part(realtime.messages.topic, ':', 2))::uuid))
);
