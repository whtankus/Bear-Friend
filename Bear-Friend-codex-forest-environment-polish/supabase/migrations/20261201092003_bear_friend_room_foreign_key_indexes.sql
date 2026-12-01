create index if not exists bear_friend_room_messages_sender_id_idx
  on public.bear_friend_room_messages(sender_id);
create index if not exists bear_friend_rooms_owner_id_idx
  on public.bear_friend_rooms(owner_id);
