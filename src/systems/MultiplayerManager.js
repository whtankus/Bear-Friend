import { createClient } from '@supabase/supabase-js';
import { RemoteBear } from '../characters/RemoteBear.js';
import { escapeHtml } from '../core/util.js';

const BROADCAST_ACTIVE_MS = 50;   // 20 Hz while moving/emoting
const BROADCAST_IDLE_MS = 500;    // 2 Hz heartbeat while idle
const PEER_TIMEOUT_MS = 10000;    // Remove silent peers after 10s
const HAND_REQUEST_TTL_MS = 15000;

function q3(n) {
  return Math.round(n * 1000) / 1000;
}

function makePeerId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID().slice(0, 12);
  }
  return 'bear_' + Math.random().toString(36).slice(2, 10);
}

function makeRoomCode() {
  const hex = '0123456789ABCDEF';
  let out = '';
  for (let i = 0; i < 8; i++) out += hex[(Math.random() * 16) | 0];
  return out;
}

// Handles room creation/joining, live player synchronization (Supabase Realtime
// when configured, or BroadcastChannel local-tab rooms as zero-setup fallback),
// room chat, reconnects, and mutual-consent Hold Hands signaling.
export class MultiplayerManager {
  constructor(game) {
    this.game = game;
    this.peerId = makePeerId();
    this.roomCode = null;
    this.roomName = 'Little Meadow';
    this.connected = false;
    this.transportKind = 'none';
    this.peers = new Map(); // peerId -> RemoteBear
    this.messages = [];

    // Hold-hands state
    this.handPartnerId = null;
    this.handSide = 0; // -1 = partner on our left, +1 = partner on our right
    this.handLeaderId = null;
    this.outgoingHandRequest = null; // { toId, toName, expiresAt }
    this.incomingHandRequest = null; // { fromId, fromName, expiresAt }

    this._channel = null;
    this._bc = null;
    this._supabase = null;
    this._lastSendAt = 0;
    this._lastStateSig = '';
    this._reconnectTimer = null;
    this._panelOpen = false;

    this._initSupabase();
    this._bindUI();

    game.disposer.add(() => this.dispose());
  }

  _initSupabase() {
    const env = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {};
    const url = env.VITE_SUPABASE_URL;
    const key = env.VITE_SUPABASE_ANON_KEY;
    if (url && key) {
      try {
        this._supabase = createClient(url, key, {
          realtime: { params: { eventsPerSecond: 25 } },
        });
      } catch {
        this._supabase = null;
      }
    }
  }

  _byId(id) {
    return typeof document !== 'undefined' ? document.getElementById(id) : null;
  }

  _bindUI() {
    const d = this.game.disposer;
    const panel = this._byId('multiplayer-panel');
    if (!panel) return;

    const closeBtn = this._byId('mp-close');
    if (closeBtn) d.on(closeBtn, 'click', () => this.togglePanel(false));

    const createForm = this._byId('mp-create-form');
    if (createForm) {
      d.on(createForm, 'submit', (e) => {
        e.preventDefault();
        const input = this._byId('mp-room-name');
        const name = (input ? input.value : '').trim() || 'Little Meadow';
        this.createRoom(name);
      });
    }

    const joinForm = this._byId('mp-join-form');
    if (joinForm) {
      d.on(joinForm, 'submit', (e) => {
        e.preventDefault();
        const input = this._byId('mp-join-code');
        const code = (input ? input.value : '').trim().toUpperCase();
        if (!/^[A-F0-9]{8}$/.test(code)) {
          this._setStatus('Enter an 8-character hex invite code.', true);
          return;
        }
        this.joinRoom(code);
      });
    }

    const chatForm = this._byId('mp-chat-form');
    if (chatForm) {
      d.on(chatForm, 'submit', (e) => {
        e.preventDefault();
        const input = this._byId('mp-chat-input');
        const text = (input ? input.value : '').trim();
        if (!text) return;
        if (input) input.value = '';
        this.sendChat(text);
      });
    }

    d.on(panel, 'click', (e) => {
      const act = e.target.closest('[data-mp-action]');
      if (!act) return;
      const action = act.dataset.mpAction;
      if (action === 'leave') this.leaveRoom();
      else if (action === 'copy') this._copyInvite();
      else if (action === 'hand-accept') this.acceptHandRequest();
      else if (action === 'hand-decline') this.declineHandRequest();
      else if (action === 'hand-release') this.releaseHands(true);
    });

    // Auto-join if ?room=XXXXXXXX is in the URL
    if (typeof window !== 'undefined' && window.location && window.location.search) {
      const params = new URLSearchParams(window.location.search);
      const room = (params.get('room') || '').trim().toUpperCase();
      if (/^[A-F0-9]{8}$/.test(room)) {
        this.game.disposer.timeout(() => this.joinRoom(room), 150);
      }
    }
  }

  togglePanel(force) {
    const panel = this._byId('multiplayer-panel');
    if (!panel) return;
    this._panelOpen = typeof force === 'boolean' ? force : panel.hidden;
    panel.hidden = !this._panelOpen;
    if (this._panelOpen) this._renderRoomUI();
  }

  _setStatus(msg, isError = false) {
    const el = this._byId('mp-status');
    if (!el) return;
    el.textContent = msg || '';
    el.dataset.state = isError ? 'error' : 'ok';
  }

  _copyInvite() {
    if (!this.roomCode) return;
    const url = typeof window !== 'undefined' && window.location
      ? `${window.location.origin}${window.location.pathname}?room=${this.roomCode}`
      : this.roomCode;
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(
        () => this._setStatus(`Invite link copied! (${this.roomCode})`),
        () => this._setStatus(`Room code: ${this.roomCode}`)
      );
    } else {
      this._setStatus(`Room code: ${this.roomCode}`);
    }
  }

  createRoom(name = 'Little Meadow') {
    const code = makeRoomCode();
    this.roomName = (name || 'Little Meadow').slice(0, 40);
    return this.joinRoom(code, this.roomName);
  }

  joinRoom(code, customName) {
    const normalized = String(code || '').trim().toUpperCase();
    if (!/^[A-F0-9]{8}$/.test(normalized)) {
      this._setStatus('Invalid room code. Use 8 hex characters.', true);
      return false;
    }
    this.leaveRoom(true);
    this.roomCode = normalized;
    if (customName) this.roomName = customName;
    this.messages = [];

    if (this._supabase) {
      this._connectSupabase(normalized);
    } else {
      this._connectBroadcastChannel(normalized);
    }
    this._renderRoomUI();
    return true;
  }

  _connectBroadcastChannel(code) {
    this.transportKind = 'local';
    if (typeof BroadcastChannel === 'undefined') {
      this.connected = true;
      this._setStatus(`Room ${code} ready (single-tab mode).`);
      return;
    }
    const bc = new BroadcastChannel(`bear-friend-room-${code}`);
    this._bc = bc;
    bc.onmessage = (ev) => {
      if (ev && ev.data) this._onPacket(ev.data);
    };
    this.connected = true;
    this._setStatus(`Joined room ${code} (local multi-tab sync active).`);
    this._sendRaw({ type: 'hello', from: this.peerId, payload: this._localSnapshot() });
  }

  _connectSupabase(code) {
    this.transportKind = 'supabase';
    this._setStatus(`Connecting to room ${code}…`);
    const ch = this._supabase.channel(`bear-room-${code}`, {
      config: { broadcast: { self: false }, presence: { key: this.peerId } },
    });
    this._channel = ch;

    ch.on('broadcast', { event: 'mp' }, ({ payload }) => {
      if (payload) this._onPacket(payload);
    });
    ch.on('presence', { event: 'leave' }, ({ key }) => {
      if (key && key !== this.peerId) this._removePeer(key, true);
    });
    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        this.connected = true;
        this._setStatus(`Connected to room ${code}!`);
        ch.track({ name: this.game.save.data.name || 'Bear' });
        this._sendRaw({ type: 'hello', from: this.peerId, payload: this._localSnapshot() });
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        this.connected = false;
        this._setStatus('Connection lost. Reconnecting…', true);
        this._scheduleReconnect(code);
      }
    });
  }

  _scheduleReconnect(code) {
    if (this._reconnectTimer || this.game._disposed) return;
    this._reconnectTimer = this.game.disposer.timeout(() => {
      this._reconnectTimer = null;
      if (this.roomCode === code && !this.connected) {
        this.joinRoom(code, this.roomName);
      }
    }, 2500);
  }

  leaveRoom(silent = false) {
    this.releaseHands(true);
    this.outgoingHandRequest = null;
    this.incomingHandRequest = null;
    if (this._bc) {
      this._sendRaw({ type: 'bye', from: this.peerId });
      this._bc.close();
      this._bc = null;
    }
    if (this._channel && this._supabase) {
      this._sendRaw({ type: 'bye', from: this.peerId });
      this._supabase.removeChannel(this._channel);
      this._channel = null;
    }
    for (const id of [...this.peers.keys()]) {
      this._removePeer(id, false);
    }
    this.connected = false;
    this.roomCode = null;
    this.transportKind = 'none';
    if (!silent) this._setStatus('Left the room.');
    this._renderRoomUI();
  }

  _sendRaw(packet) {
    if (this._bc) {
      try { this._bc.postMessage(packet); } catch { /* ignore closed */ }
    }
    if (this._channel && this.connected) {
      this._channel.send({ type: 'broadcast', event: 'mp', payload: packet }).catch(() => {});
    }
  }

  _localSnapshot() {
    const g = this.game;
    const P = g.player.physics;
    const Q = g.save.data;
    const sitting = !!(g.interaction && g.interaction.sitting);
    const sp = Math.hypot(P.vx, P.vz);
    return {
      name: Q.name || 'Bear',
      mode: g.terrain.mode,
      x: q3(P.x),
      y: q3(P.y),
      z: q3(P.z),
      vx: q3(P.vx),
      vy: q3(P.vy),
      vz: q3(P.vz),
      face: q3(P.face),
      grounded: !!P.ground,
      run: !!(g.player._axes.run && sp > 5.4),
      sit: sitting,
      fur: Q.fur || 0,
      acc: Q.acc || 0,
      handPartner: this.handPartnerId,
      handSide: this.handSide,
    };
  }

  broadcastEmote(emoteId) {
    if (!this.roomCode || !this.connected) return;
    this._sendRaw({ type: 'emote', from: this.peerId, payload: { emote: emoteId } });
  }

  sendChat(text) {
    if (!this.roomCode) return;
    const name = this.game.save.data.name || 'Bear';
    const msg = {
      from: this.peerId,
      name,
      text: String(text).slice(0, 500),
      at: Date.now(),
    };
    this._appendChat(msg, true);
    this._sendRaw({ type: 'chat', from: this.peerId, payload: msg });
  }

  _appendChat(msg, mine) {
    this.messages.push({ ...msg, mine });
    if (this.messages.length > 60) this.messages.shift();
    this._renderMessages();
  }

  _onPacket(packet) {
    if (!packet || packet.from === this.peerId) return;
    const from = packet.from;
    const payload = packet.payload || {};

    if (packet.type === 'hello') {
      const isNew = !this.peers.has(from);
      this._upsertPeer(from, payload);
      if (isNew) {
        this._sendRaw({ type: 'state', from: this.peerId, payload: this._localSnapshot() });
        if (this.game.hud && this.game.hud.toast) {
          this.game.hud.toast('Friend Joined!', `${payload.name || 'A bear'} entered the world`, '🐻');
        }
      }
      return;
    }

    if (packet.type === 'state') {
      this._upsertPeer(from, payload);
      return;
    }

    if (packet.type === 'bye') {
      this._removePeer(from, true);
      return;
    }

    if (packet.type === 'emote') {
      const peer = this.peers.get(from);
      if (peer && payload.emote) {
        peer.state.emote = payload.emote;
        peer.state.emoteT = 0;
      }
      return;
    }

    if (packet.type === 'chat') {
      this._appendChat(payload, false);
      if (!this._panelOpen && this.game.hud && this.game.hud.toast) {
        this.game.hud.toast(payload.name || 'Friend', (payload.text || '').slice(0, 48), '💬');
      }
      return;
    }

    // Hold Hands signaling (addressed to this peer)
    if (payload.to && payload.to !== this.peerId) return;

    if (packet.type === 'hand_request') {
      const peer = this.peers.get(from);
      const fromName = payload.fromName || (peer ? peer.state.name : 'Friend');
      this.incomingHandRequest = {
        fromId: from,
        fromName,
        expiresAt: Date.now() + HAND_REQUEST_TTL_MS,
      };
      if (this.game.hud && this.game.hud.toast) {
        this.game.hud.toast('Hold Hands?', `${fromName} wants to hold hands! Press F or tap prompt`, '🤝');
      }
      this._renderRoomUI();
      return;
    }

    if (packet.type === 'hand_accept') {
      if (this.outgoingHandRequest && this.outgoingHandRequest.toId === from) {
        this.outgoingHandRequest = null;
        this._startHoldingHands(from, -1, this.peerId);
      }
      return;
    }

    if (packet.type === 'hand_decline') {
      if (this.outgoingHandRequest && this.outgoingHandRequest.toId === from) {
        this.outgoingHandRequest = null;
        if (this.game.hud && this.game.hud.toast) {
          this.game.hud.toast('Maybe later', `${payload.fromName || 'Friend'} is exploring solo right now`, '🐾');
        }
      }
      return;
    }

    if (packet.type === 'hand_release') {
      if (this.handPartnerId === from) {
        this.releaseHands(false);
      }
    }
  }

  _upsertPeer(id, state) {
    let peer = this.peers.get(id);
    if (!peer) {
      peer = new RemoteBear(this.game, id, state);
      this.peers.set(id, peer);
      this._renderRoomUI();
    } else {
      peer.pushState(state);
    }
  }

  _removePeer(id, notify) {
    const peer = this.peers.get(id);
    if (!peer) return;
    const name = peer.state.name || 'Friend';
    if (this.handPartnerId === id) this.releaseHands(false);
    if (this.incomingHandRequest && this.incomingHandRequest.fromId === id) this.incomingHandRequest = null;
    if (this.outgoingHandRequest && this.outgoingHandRequest.toId === id) this.outgoingHandRequest = null;
    peer.dispose();
    this.peers.delete(id);
    this._renderRoomUI();
    if (notify && this.game.hud && this.game.hud.toast) {
      this.game.hud.toast('Friend Left', `${name} disconnected`, '👋');
    }
  }

  // ---- Hold Hands mutual-consent workflow -----------------------------------------
  requestHoldHands(targetPeerId) {
    const peer = this.peers.get(targetPeerId);
    if (!peer || !this.connected) return false;
    if (this.handPartnerId) this.releaseHands(true);
    this.outgoingHandRequest = {
      toId: targetPeerId,
      toName: peer.state.name || 'Friend',
      expiresAt: Date.now() + HAND_REQUEST_TTL_MS,
    };
    this._sendRaw({
      type: 'hand_request',
      from: this.peerId,
      payload: { to: targetPeerId, fromName: this.game.save.data.name || 'Bear' },
    });
    if (this.game.hud && this.game.hud.toast) {
      this.game.hud.toast('Request Sent', `Asked ${peer.state.name || 'Friend'} to hold hands`, '🤝');
    }
    return true;
  }

  acceptHandRequest() {
    const req = this.incomingHandRequest;
    if (!req) return false;
    this.incomingHandRequest = null;
    this._sendRaw({
      type: 'hand_accept',
      from: this.peerId,
      payload: { to: req.fromId, fromName: this.game.save.data.name || 'Bear' },
    });
    // Partner initiated, so partner is leader and on our left (+1 = our right hand reaches left, -1 vice versa)
    this._startHoldingHands(req.fromId, 1, req.fromId);
    this._renderRoomUI();
    return true;
  }

  declineHandRequest() {
    const req = this.incomingHandRequest;
    if (!req) return false;
    this.incomingHandRequest = null;
    this._sendRaw({
      type: 'hand_decline',
      from: this.peerId,
      payload: { to: req.fromId, fromName: this.game.save.data.name || 'Bear' },
    });
    this._renderRoomUI();
    return true;
  }

  _startHoldingHands(partnerId, side, leaderId) {
    this.handPartnerId = partnerId;
    this.handSide = side;
    this.handLeaderId = leaderId;
    const peer = this.peers.get(partnerId);
    const name = peer ? peer.state.name : 'Friend';
    if (this.game.hud && this.game.hud.toast) {
      this.game.hud.toast('Holding Hands!', `You and ${name} are walking together`, '🤝');
    }
    if (this.game.audio) this.game.audio.notes([523, 659, 784], 0.08, 0.05);
    this._renderRoomUI();
  }

  releaseHands(notifyPeer = true) {
    if (!this.handPartnerId) return;
    const partnerId = this.handPartnerId;
    this.handPartnerId = null;
    this.handSide = 0;
    this.handLeaderId = null;
    if (notifyPeer && this.connected) {
      this._sendRaw({
        type: 'hand_release',
        from: this.peerId,
        payload: { to: partnerId },
      });
    }
    this._renderRoomUI();
  }

  // Called in fixedUpdate / Player to keep follower smoothly walking beside leader.
  syncHandHoldingPhysics(dt) {
    if (!this.handPartnerId) return;
    const partner = this.peers.get(this.handPartnerId);
    if (!partner || partner.state.mode !== this.game.terrain.mode) {
      this.releaseHands(true);
      return;
    }
    // If we are the follower, smoothly walk beside the leader at shoulder distance 1.05.
    if (this.handLeaderId && this.handLeaderId !== this.peerId) {
      const P = this.game.player.physics;
      const leaderFace = partner.curFace;
      // Perpendicular to leader's facing direction
      const sideX = Math.cos(leaderFace) * 1.05 * (-this.handSide);
      const sideZ = -Math.sin(leaderFace) * 1.05 * (-this.handSide);
      const goalX = partner.curX + sideX;
      const goalZ = partner.curZ + sideZ;
      const dx = goalX - P.x;
      const dz = goalZ - P.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 6.5) {
        this.releaseHands(true);
        return;
      }
      const followRate = 1 - Math.exp(-10 * Math.max(0, dt));
      P.x += dx * followRate;
      P.z += dz * followRate;
      P.vx = partner.state.vx;
      P.vz = partner.state.vz;
      P.y = this.game.terrain.height(P.x, P.z);
      P.ground = true;
      const dFace = Math.atan2(Math.sin(leaderFace - P.face), Math.cos(leaderFace - P.face));
      P.face += dFace * followRate;
    }
  }

  update(dt, tm) {
    const now = Date.now();
    if (this.incomingHandRequest && now > this.incomingHandRequest.expiresAt) {
      this.incomingHandRequest = null;
      this._renderRoomUI();
    }
    if (this.outgoingHandRequest && now > this.outgoingHandRequest.expiresAt) {
      this.outgoingHandRequest = null;
    }

    const localMode = this.game.terrain.mode;
    for (const [id, peer] of [...this.peers.entries()]) {
      if (now - peer.lastPacketAt > PEER_TIMEOUT_MS) {
        this._removePeer(id, true);
        continue;
      }
      peer.update(dt, tm, localMode);
    }

    if (!this.roomCode || !this.connected) return;
    const snap = this._localSnapshot();
    const sig = `${snap.mode}|${snap.x}|${snap.y}|${snap.z}|${snap.face}|${snap.fur}|${snap.acc}|${snap.handPartner}|${snap.sit}`;
    const moving = Math.hypot(snap.vx, snap.vz) > 0.05 || !snap.grounded || sig !== this._lastStateSig;
    const interval = moving ? BROADCAST_ACTIVE_MS : BROADCAST_IDLE_MS;
    if (now - this._lastSendAt >= interval) {
      this._lastSendAt = now;
      this._lastStateSig = sig;
      this._sendRaw({ type: 'state', from: this.peerId, payload: snap });
    }
  }

  _renderRoomUI() {
    const lobby = this._byId('mp-lobby');
    const room = this._byId('mp-room');
    if (!lobby || !room) return;
    const inRoom = !!this.roomCode;
    lobby.hidden = inRoom;
    room.hidden = !inRoom;
    if (!inRoom) return;

    const nameEl = this._byId('mp-room-name-label');
    if (nameEl) nameEl.textContent = this.roomName;
    const codeEl = this._byId('mp-invite-code');
    if (codeEl) codeEl.textContent = this.roomCode;
    const countEl = this._byId('mp-player-count');
    if (countEl) countEl.textContent = String(1 + this.peers.size);

    const playersEl = this._byId('mp-players');
    if (playersEl) {
      const localName = escapeHtml(this.game.save.data.name || 'Bear');
      const chips = [`<span class="mp-player">🐻 ${localName} (you)</span>`];
      for (const peer of this.peers.values()) {
        const badge = this.handPartnerId === peer.id ? ' 🤝' : '';
        chips.push(`<span class="mp-player">🐻 ${escapeHtml(peer.state.name || 'Friend')}${badge}</span>`);
      }
      if (this.incomingHandRequest) {
        chips.push(
          `<div style="width:100%;margin-top:6px;padding:8px;border-radius:12px;background:#fff0f4;font-size:12px">`
          + `🤝 <b>${escapeHtml(this.incomingHandRequest.fromName)}</b> wants to hold hands! `
          + `<button class="pill" data-mp-action="hand-accept" type="button">Accept</button> `
          + `<button class="pill" data-mp-action="hand-decline" type="button">Decline</button></div>`
        );
      } else if (this.handPartnerId) {
        chips.push(`<button class="pill" data-mp-action="hand-release" type="button">Release hands</button>`);
      }
      playersEl.innerHTML = chips.join('');
    }
    this._renderMessages();
  }

  _renderMessages() {
    const box = this._byId('mp-messages');
    if (!box) return;
    box.innerHTML = this.messages.map((m) => {
      const cls = m.mine ? 'mp-message is-mine' : 'mp-message';
      return `<div class="${cls}"><b>${escapeHtml(m.name || 'Bear')}</b><p>${escapeHtml(m.text || '')}</p></div>`;
    }).join('');
    box.scrollTop = box.scrollHeight;
  }

  dispose() {
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
    this.leaveRoom(true);
  }
}
