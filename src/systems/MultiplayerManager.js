import { escapeHtml } from '../core/util.js';
import { poseBear } from '../characters/CharacterAnimation.js';

const COLORS = [
  [0xd9a05b, 0x9c6a2e], [0xe9a0a6, 0xb36c75],
  [0x9aa0ab, 0x6c727d], [0x8fae91, 0x5f7d64],
];

export class MultiplayerManager {
  constructor(game, session) {
    this.game = game;
    this.client = session?.client;
    this.user = session?.user;
    this.profile = session?.profile || {};
    this.panel = document.getElementById('multiplayer-panel');
    this.roomId = null;
    this.inviteCode = '';
    this.channel = null;
    this.messages = new Set();
    this.remotePlayers = new Map();
    this._broadcastElapsed = 0;
    this._presenceState = {};
    this._disposed = false;
    this._onSubmit = (event) => { void this._handleSubmit(event); };
    this._onClick = (event) => { void this._handleClick(event); };
    this.panel?.addEventListener('submit', this._onSubmit);
    this.panel?.addEventListener('click', this._onClick);
    this.renderState();
    // A shared invite URL opens the game and joins the room after authentication.
    const sharedCode = new URLSearchParams(location.search).get('room');
    if (sharedCode && /^[A-F0-9]{8}$/i.test(sharedCode)) {
      const input = document.getElementById('mp-join-code');
      if (input) input.value = sharedCode.toUpperCase();
      queueMicrotask(() => {
        this.toggle();
        void this.joinRoom(sharedCode).catch(error => this.setStatus(error?.message || 'Could not join the shared room.', true));
      });
    }
  }

  toggle() {
    if (!this.panel) return;
    this.panel.hidden = !this.panel.hidden;
    if (!this.panel.hidden) this.renderState();
  }

  setStatus(message, error = false) {
    const node = document.getElementById('mp-status');
    if (!node) return;
    node.textContent = message || '';
    node.dataset.state = error ? 'error' : 'normal';
  }

  renderState() {
    const joined = Boolean(this.roomId);
    const lobby = document.getElementById('mp-lobby');
    const room = document.getElementById('mp-room');
    if (lobby) lobby.hidden = joined;
    if (room) room.hidden = !joined;
    const code = document.getElementById('mp-invite-code');
    if (code) code.textContent = this.inviteCode || '--------';
    const name = document.getElementById('mp-room-name-label');
    if (name) name.textContent = this.roomName || 'Friend room';
    this.renderPlayers();
  }

  async createRoom(name) {
    const clean = String(name || 'Little Meadow').trim().slice(0, 40) || 'Little Meadow';
    const { data, error } = await this.client.rpc('create_bear_friend_room', { p_room_name: clean });
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    if (!row?.room_id || !row?.invite_code) throw new Error('The room service returned an incomplete room.');
    this.roomName = clean;
    this.inviteCode = row.invite_code;
    await this.connectRoom(row.room_id);
  }

  async joinRoom(code) {
    const invite = String(code || '').trim().toUpperCase();
    if (!/^[A-F0-9]{8}$/.test(invite)) throw new Error('Enter the eight-character room code.');
    const { data: roomId, error } = await this.client.rpc('join_bear_friend_room', { p_invite_code: invite });
    if (error) throw error;
    if (!roomId) throw new Error('The room service did not return a room.');
    const { data: room, error: roomError } = await this.client.from('bear_friend_rooms')
      .select('room_name,invite_code').eq('id', roomId).single();
    if (roomError) throw roomError;
    this.roomName = room.room_name;
    this.inviteCode = room.invite_code;
    await this.connectRoom(roomId);
  }

  async connectRoom(roomId) {
    await this.disconnectRoom();
    this.roomId = roomId;
    const { data, error } = await this.client.from('bear_friend_room_messages')
      .select('id,room_id,sender_id,message,created_at')
      .eq('room_id', roomId).order('id', { ascending: false }).limit(50);
    if (error) throw error;
    (data || []).reverse().forEach(row => this.appendMessage(row));
    this.channel = this.client.channel('bear-friend-room:' + roomId, {
      config: { private: true, presence: { key: this.user.id } },
    })
      .on('presence', { event: 'sync' }, () => {
        this._presenceState = this.channel?.presenceState?.() || {};
        this.renderPlayers();
      })
      .on('broadcast', { event: 'player-state' }, ({ payload }) => this.receivePlayerState(payload))
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'bear_friend_room_messages',
        filter: 'room_id=eq.' + roomId,
      }, ({ new: row }) => this.appendMessage(row))
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED' && this.channel && !this._disposed) {
          await this.channel.track({
            user_id: this.user.id,
            username: this.profile.username || 'Bear',
            display_name: this.profile.display_name || this.profile.username || 'Bear',
            joined_at: new Date().toISOString(),
          });
          this.setStatus('Connected · invite friends with the room code.');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          this.setStatus('Room connection interrupted. Check your connection.', true);
        }
      });
    this.renderState();
    this.setStatus('Connecting to your room…');
  }

  async disconnectRoom() {
    if (this.channel) {
      const channel = this.channel;
      this.channel = null;
      try { await channel.untrack(); } catch {}
      try { await this.client.removeChannel(channel); } catch {}
    }
    for (const remote of this.remotePlayers.values()) {
      // Keep hidden rigs attached so Game.dispose() can release their GPU resources.
      remote.bear.root.visible = false;
    }
    this._presenceState = {};
    this.roomId = null;
    this.inviteCode = '';
  }

  appendMessage(row) {
    if (!row?.id || this.messages.has(String(row.id))) return;
    this.messages.add(String(row.id));
    const list = document.getElementById('mp-messages');
    if (!list) return;
    const item = document.createElement('article');
    item.className = 'mp-message' + (String(row.sender_id) === String(this.user.id) ? ' is-mine' : '');
    const sender = document.createElement('b');
    sender.textContent = String(row.sender_id) === String(this.user.id)
      ? (this.profile.display_name || this.profile.username || 'You')
      : this.playerName(row.sender_id);
    const content = document.createElement('p');
    content.textContent = String(row.message || '').slice(0, 500);
    const time = document.createElement('small');
    time.textContent = new Date(row.created_at || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    item.append(sender, content, time);
    list.append(item);
    while (list.children.length > 50) list.firstElementChild.remove();
    list.scrollTop = list.scrollHeight;
  }

  playerName(userId) {
    const state = Object.values(this._presenceState).flat().find(entry => String(entry.user_id) === String(userId));
    return state?.display_name || state?.username || 'Friend';
  }

  renderPlayers() {
    const list = document.getElementById('mp-players');
    if (!list) return;
    const players = Object.values(this._presenceState).flat();
    const unique = new Map(players.map(p => [String(p.user_id), p]));
    if (this.user?.id && !unique.has(String(this.user.id))) {
      unique.set(String(this.user.id), { user_id: this.user.id, display_name: this.profile.display_name || this.profile.username || 'You' });
    }
    list.textContent = '';
    for (const player of unique.values()) {
      const line = document.createElement('span');
      line.className = 'mp-player';
      line.textContent = '● ' + (player.display_name || player.username || 'Bear');
      list.append(line);
    }
    const count = document.getElementById('mp-player-count');
    if (count) count.textContent = String(unique.size);
  }

  receivePlayerState(payload) {
    if (!payload?.user_id || payload.user_id === this.user.id || !this.roomId) return;
    if (payload.mode !== this.game.terrain.mode) {
      const old = this.remotePlayers.get(payload.user_id);
      if (old) old.bear.root.visible = false;
      return;
    }
    let remote = this.remotePlayers.get(payload.user_id);
    if (!remote) {
      const color = COLORS[this.remotePlayers.size % COLORS.length];
      const bear = this.game.bearFactory.makeBear(color[0], 0xf3e3d0, true, 0, color[1]);
      remote = { bear, target: { x: payload.x || 0, y: payload.y || 0, z: payload.z || 0, face: payload.face || 0 } };
      this.remotePlayers.set(payload.user_id, remote);
    }
    remote.target = {
      x: Number(payload.x) || 0,
      y: Number(payload.y) || 0,
      z: Number(payload.z) || 0,
      face: Number(payload.face) || 0,
    };
    remote.bear.root.visible = true;
  }

  update(dt, tm) {
    if (!this.roomId || !this.channel || this._disposed) return;
    this._broadcastElapsed += dt;
    if (this._broadcastElapsed >= .12) {
      this._broadcastElapsed = 0;
      const player = this.game.player;
      void this.channel.send({
        type: 'broadcast',
        event: 'player-state',
        payload: {
          user_id: this.user.id,
          username: this.profile.username || 'Bear',
          display_name: this.profile.display_name || this.profile.username || 'Bear',
          x: player.ix, y: player.iy, z: player.iz,
          face: player.physics.face,
          mode: this.game.terrain.mode,
        },
      });
    }
    for (const remote of this.remotePlayers.values()) {
      const { bear, target } = remote;
      const alpha = Math.min(1, dt * 10);
      bear.root.position.x += (target.x - bear.root.position.x) * alpha;
      bear.root.position.y += (target.y - bear.root.position.y) * alpha;
      bear.root.position.z += (target.z - bear.root.position.z) * alpha;
      const delta = Math.atan2(Math.sin(target.face - bear.root.rotation.y), Math.cos(target.face - bear.root.rotation.y));
      bear.root.rotation.y += delta * alpha;
      poseBear(bear, dt, 0, false, 0, 0, tm, { grounded: true, run: false, landing: 0 });
    }
  }

  async _handleSubmit(event) {
    if (event.target.id === 'mp-create-form') {
      event.preventDefault();
      const button = event.target.querySelector('button[type="submit"]');
      button.disabled = true;
      try {
        await this.createRoom(document.getElementById('mp-room-name')?.value);
      } catch (error) {
        this.setStatus(error?.message || 'Could not create room.', true);
      } finally { button.disabled = false; }
    } else if (event.target.id === 'mp-join-form') {
      event.preventDefault();
      const button = event.target.querySelector('button[type="submit"]');
      button.disabled = true;
      try {
        await this.joinRoom(document.getElementById('mp-join-code')?.value);
      } catch (error) {
        this.setStatus(error?.message || 'Could not join room.', true);
      } finally { button.disabled = false; }
    } else if (event.target.id === 'mp-chat-form') {
      event.preventDefault();
      const input = document.getElementById('mp-chat-input');
      const message = String(input?.value || '').trim().slice(0, 500);
      if (!message || !this.roomId) return;
      const { error } = await this.client.from('bear_friend_room_messages').insert({
        room_id: this.roomId, sender_id: this.user.id, message,
      });
      if (error) this.setStatus(error.message || 'Message could not be sent.', true);
      else input.value = '';
    }
  }

  async _handleClick(event) {
    if (event.target.closest('#mp-close')) {
      if (this.panel) this.panel.hidden = true;
      return;
    }
    const action = event.target.closest('[data-mp-action]')?.dataset.mpAction;
    if (action === 'leave') {
      await this.disconnectRoom();
      this.renderState();
      this.setStatus('You left the room on this device.');
    } else if (action === 'copy') {
      const code = this.inviteCode;
      try {
        await navigator.clipboard.writeText(code);
        this.setStatus('Room code copied. Send it to your friend.');
      } catch {
        this.setStatus('Room code: ' + code);
      }
    } else if (action === 'share') {
      const code = this.inviteCode;
      const url = new URL(location.href);
      url.searchParams.set('room', code);
      const shareData = { title: 'Join my Bear-Friend room', text: 'Join my Bear-Friend room with code ' + code, url: url.toString() };
      try {
        if (navigator.share) {
          await navigator.share(shareData);
          this.setStatus('Room invite shared.');
        } else {
          await navigator.clipboard.writeText(url.toString());
          this.setStatus('Invite link copied. Send it to your friend.');
        }
      } catch (error) {
        if (error?.name !== 'AbortError') this.setStatus('Share the room code: ' + code, true);
      }
    }
  }

  dispose() {
    this._disposed = true;
    this.panel?.removeEventListener('submit', this._onSubmit);
    this.panel?.removeEventListener('click', this._onClick);
    void this.disconnectRoom();
  }
}
