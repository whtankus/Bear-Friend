import { BEAR_COLORS, applyBearAccessory } from '../characters/Bear.js';

const SUPABASE_URL = 'https://cxnbpdhcahayjwbpbtaz.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_KLRRzvV7K3s9d3QXJMLd-w_g5dpsB86';
const hex = (value) => Number.parseInt(String(value).replace('#', ''), 16);

export function createOnlineClient() {
  const createClient = globalThis.createBearFriendSupabaseClient;
  if (typeof createClient !== 'function') throw new Error('Online services could not load. Check your internet connection and reload.');
  return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
}

export class OnlineService {
  constructor(game, client) {
    this.game = game;
    this.enabled = !!client;
    if (!this.enabled) { this.client = null; this.ready = Promise.resolve(); return; }
    this.client = client;
    this.user = null;
    this.profile = null;
    this.friends = [];
    this.onlineIds = new Set();
    this.incoming = [];
    this.outgoing = [];
    this.invites = [];
    this.searchResults = [];
    this.relationshipIds = new Set();
    this.message = '';
    this.onChange = null;
    this.socialChannel = null;
    this.presenceChannel = null;
    this.onlineIds = new Set();
    this.worldChannel = null;
    this.worldRoomId = null;
    this.worldRole = null;
    this.worldHostId = null;
    this.worldHostSeen = false;
    this.worldElapsed = 0;
    this.remotePlayers = new Map();
    this.joinedAsGuest = false;
    this.worldHostId = null;
    this.worldHostSeen = false;
    this.returnPoint = null;
    this.disposed = false;
    this.ready = this._initialise();
  }

  async _initialise() {
    this.client.auth.onAuthStateChange((_event, session) => {
      if (this.disposed) return;
      if (session?.user) {
        void this._setUser(session.user).catch((error) => { this.message = error.message; this._notify(); });
      } else {
        this._clearUser();
        this._notify();
      }
    });
    try {
      const { data, error } = await this.client.auth.getSession();
      if (error) throw error;
      if (data.session) await this._setUser(data.session.user);
    } catch (error) {
      this.message = error?.message || 'Could not connect to the online service.';
      this._notify();
    }
  }

  _notify() { if (typeof this.onChange === 'function') this.onChange(); }

  async _setUser(user) {
    if (this.user?.id === user.id && this.profile) return;
    this.user = user;
    const { data, error } = await this.client.from('profiles')
      .select('id, username, display_name, avatar_url')
      .eq('id', user.id).maybeSingle();
    if (error) this.message = error.message;
    this.profile = data || null;
    await this._watchSocial();
    await this._watchPresence();
    await this.refreshSocial();
    this._notify();
  }

  _clearUser() {
    this.user = null;
    this.profile = null;
    this.friends = [];
    this.incoming = [];
    this.outgoing = [];
    this.invites = [];
    this.searchResults = [];
    if (this.socialChannel && this.client) this.client.removeChannel(this.socialChannel);
    if (this.presenceChannel && this.client) this.client.removeChannel(this.presenceChannel);
    this.socialChannel = null;
    this.presenceChannel = null;
    this.leaveWorld(false);
  }

  async signUp({ password, username }) {
    const clean = String(username || '').trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(clean)) throw new Error('Username must be 3–20 characters: letters, numbers or underscores.');
    if (String(password || '').length < 8) throw new Error('Password must be at least 8 characters.');
    const { data, error } = await this.client.functions.invoke('username-auth', {
      body: { action: 'signup', username: clean, password },
    });
    if (error) throw error;
    if (data?.error) throw new Error(data.error);
    return this.signIn({ username: clean, password });
  }

  async signIn({ username, password }) {
    const clean = String(username || '').trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(clean)) throw new Error('Enter a valid username.');
    const { data, error } = await this.client.functions.invoke('username-auth', {
      body: { action: 'login', username: clean, password },
    });
    if (error) throw error;
    if (data?.error) throw new Error(data.error);
    const { data: sessionData, error: sessionError } = await this.client.auth.setSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
    });
    if (sessionError) throw sessionError;
    await this._setUser(sessionData.user);
    return sessionData;
  }

  async signOut() {
    const { error } = await this.client.auth.signOut();
    if (error) throw error;
    this._clearUser();
    this._notify();
  }

  async updateUsername(username) {
    if (!this.user) throw new Error('Sign in first.');
    const clean = String(username || '').trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(clean)) throw new Error('Username must be 3–20 characters.');
    const { data, error } = await this.client.from('profiles')
      .update({ username: clean, display_name: clean })
      .eq('id', this.user.id).select('id, username, display_name').single();
    if (error) throw error;
    this.profile = data;
    this._notify();
  }

  async search(query) {
    this.searchResults = [];
    if (!this.user || String(query).trim().length < 2) {
      return [];
    }
    const { data, error } = await this.client.from('profiles')
      .select('id, username, display_name')
      .ilike('username', '%' + String(query).trim().replace(/[%_]/g, '\\$&') + '%')
      .neq('id', this.user.id).order('username').limit(12);
    if (error) throw error;
    const ids = this.relationshipIds;
    this.searchResults = (data || []).filter((p) => !ids.has(p.id));
    return this.searchResults;
  }

  async sendFriendRequest(receiverId) {
    if (!this.user) throw new Error('Sign in first.');
    const { error } = await this.client.from('friend_requests')
      .insert({ sender_id: this.user.id, receiver_id: receiverId });
    if (error) {
      if (error.code === '23505') throw new Error('A request or friendship already exists with this player.');
      throw error;
    }
    await this.refreshSocial();
    this.message = 'Friend request sent.';
    this._notify();
  }

  async respondFriendRequest(requestId, status) {
    if (!['accepted', 'declined'].includes(status)) throw new Error('Invalid response.');
    const { error } = await this.client.from('friend_requests')
      .update({ status }).eq('id', requestId).eq('status', 'pending');
    if (error) throw error;
    await this.refreshSocial();
    this.message = status === 'accepted' ? 'Friend added.' : 'Request declined.';
    this._notify();
  }

  async inviteToWorld(guestId) {
    if (!this.user) throw new Error('Sign in first.');
    const roomId = this.worldRole === 'host' ? this.worldRoomId : null;
    const inviteRow = { host_id: this.user.id, guest_id: guestId, ...(roomId ? { room_id: roomId } : {}) };
    const { data, error } = await this.client.from('world_invites')
      .insert(inviteRow)
      .select('id, host_id, guest_id, room_id, status, expires_at').single();
    if (error) throw error;
    await this._startWorld(data.room_id, 'host');
    await this.refreshSocial();
    this.message = 'World invitation sent. Your friend has five minutes to accept.';
    this._notify();
    return data;
  }

  async respondWorldInvite(invite, status) {
    if (!['accepted', 'declined'].includes(status)) throw new Error('Invalid response.');
    const { error } = await this.client.from('world_invites')
      .update({ status }).eq('id', invite.id).eq('status', 'pending');
    if (error) throw error;
    if (status === 'accepted') await this._startWorld(invite.room_id, 'guest', invite.host_id);
    await this.refreshSocial();
    this.message = status === 'accepted' ? 'Joining your friend’s world…' : 'Invitation declined.';
    this._notify();
  }

  async _watchPresence() {
    if (!this.user) return;
    if (this.presenceChannel) await this.client.removeChannel(this.presenceChannel);
    this.presenceChannel = this.client.channel('bear-friend-online', {
      config: { presence: { key: this.user.id } },
    });
    this.presenceChannel
      .on('presence', { event: 'sync' }, () => {
        const state = this.presenceChannel.presenceState();
        this.onlineIds = new Set(Object.values(state).flat().map((item) => item.userId).filter(Boolean));
        this._notify();
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await this.presenceChannel.track({
            userId: this.user.id,
            username: this.profile?.username || 'Bear',
          });
        }
      });
  }

  async _watchSocial() {
    if (!this.user) return;
    if (this.socialChannel) await this.client.removeChannel(this.socialChannel);
    this.socialChannel = this.client.channel('bear-friend-social:' + this.user.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friend_requests' }, () => {
        void this.refreshSocial().catch((error) => { this.message = error.message; this._notify(); });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'world_invites' }, () => {
        void this.refreshSocial().catch((error) => { this.message = error.message; this._notify(); });
      })
      .subscribe();
  }

  async refreshSocial() {
    if (!this.user) return;
    const uid = this.user.id;
    const [requests, invitations] = await Promise.all([
      this.client.from('friend_requests').select('id, sender_id, receiver_id, status, created_at')
        .or('sender_id.eq.' + uid + ',receiver_id.eq.' + uid),
      this.client.from('world_invites').select('id, host_id, guest_id, room_id, status, created_at, expires_at')
        .or('host_id.eq.' + uid + ',guest_id.eq.' + uid).order('created_at', { ascending: false }).limit(30),
    ]);
    if (requests.error) throw requests.error;
    if (invitations.error) throw invitations.error;
    const rows = requests.data || [];
    this.relationshipIds = new Set(rows.map((r) => r.sender_id === uid ? r.receiver_id : r.sender_id));
    this.incoming = rows.filter((r) => r.receiver_id === uid && r.status === 'pending');
    this.outgoing = rows.filter((r) => r.sender_id === uid && r.status === 'pending');
    const requestIds = [...new Set([...this.incoming.map((r) => r.sender_id), ...this.outgoing.map((r) => r.receiver_id)])];
    if (requestIds.length) {
      const { data: requestProfiles, error: requestError } = await this.client.from('profiles').select('id, username').in('id', requestIds);
      if (requestError) throw requestError;
      this.requestProfiles = requestProfiles || [];
    } else this.requestProfiles = [];
    const accepted = rows.filter((r) => r.status === 'accepted');
    const friendIds = [...new Set(accepted.map((r) => r.sender_id === uid ? r.receiver_id : r.sender_id))];
    if (friendIds.length) {
      const { data, error } = await this.client.from('profiles')
        .select('id, username, display_name').in('id', friendIds).order('username');
      if (error) throw error;
      this.friends = data || [];
    } else this.friends = [];
    this.invites = invitations.data || [];
    this._notify();
  }

  async _startWorld(roomId, role, hostId = this.user?.id) {
    if (!this.user || this.worldRoomId === roomId && this.worldChannel) return;
    await this.leaveWorld(false);
    this.worldRoomId = roomId;
    this.worldRole = role;
    this.worldHostId = hostId;
    this.worldHostSeen = role === 'host';
    this.joinedAsGuest = role === 'guest';
    if (this.joinedAsGuest) {
      const p = this.game.player.physics;
      this.returnPoint = { mode: this.game.terrain.mode, x: p.x, z: p.z, face: p.face };
    }
    this.worldChannel = this.client.channel('bear-friend-world:' + roomId, {
      config: { private: true, broadcast: { self: false }, presence: { key: this.user.id } },
    });
    this.worldChannel
      .on('broadcast', { event: 'state' }, ({ payload }) => this._receiveWorldState(payload))
      .on('broadcast', { event: 'chat' }, ({ payload }) => this.game.chat?.receive(payload))
      .on('broadcast', { event: 'typing' }, ({ payload }) => this.game.chat?.receiveTyping(payload))
      .on('presence', { event: 'sync' }, () => {
        const state = this.worldChannel.presenceState();
        const ids = Object.values(state).flat().map((item) => item.userId).filter(Boolean);
        if (ids.includes(this.worldHostId)) this.worldHostSeen = true;
        else if (this.joinedAsGuest && this.worldHostSeen) {
          this.message = 'The host left the shared world.';
          void this.leaveWorld(true);
          this._notify();
          return;
        }
        this._notify();
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await this.worldChannel.track({
            userId: this.user.id,
            username: this.profile?.username || 'Bear',
            joinedAt: new Date().toISOString(),
          });
        }
      });
  }

  _receiveWorldState(payload) {
    if (!payload || payload.userId === this.user?.id || !this.worldChannel) return;
    if (this.joinedAsGuest && payload.mode && !this._guestSpawned) {
      this._guestSpawned = true;
      this.game.setMode(payload.mode, {
        x: Number(payload.x) + 2.4,
        z: Number(payload.z),
        face: Number(payload.face) || 0,
      });
    }
    let bear = this.remotePlayers.get(payload.userId);
    if (!bear) {
      const color = BEAR_COLORS[Number(payload.fur) || 0] || BEAR_COLORS[0];
      bear = this.game.bearFactory.makeBear(hex(color[0]), hex(color[1]), false, Math.random() * 10, hex(color[1]));
      applyBearAccessory(bear, Number(payload.acc) || 0);
      bear.root.name = 'remote-bear-' + payload.userId;
      this.remotePlayers.set(payload.userId, bear);
    }
    bear.target = { x: Number(payload.x) || 0, y: Number(payload.y) || 0, z: Number(payload.z) || 0 };
    if (!bear._positioned) { bear.root.position.set(bear.target.x, bear.target.y, bear.target.z); bear._positioned = true; this._notify(); }
    bear.root.rotation.y = Number(payload.face) || 0;
    bear.body.rotation.z = Number(payload.tilt) || 0;
    bear.remoteUsername = String(payload.username || 'Bear').slice(0, 20);
  }

  update(dt) {
    if (!this.enabled) return;
    for (const bear of this.remotePlayers.values()) {
      if (bear.target) bear.root.position.lerp(bear.target, Math.min(1, dt * 12));
    }
    if (!this.worldChannel || !this.user) return;
    this.worldElapsed += dt;
    if (this.worldElapsed < .1) return;
    this.worldElapsed = 0;
    const p = this.game.player.physics;
    const payload = {
      userId: this.user.id,
      username: this.profile?.username || 'Bear',
      x: Number(p.x.toFixed(3)),
      y: Number(p.y.toFixed(3)),
      z: Number(p.z.toFixed(3)),
      face: Number(p.face.toFixed(3)),
      mode: this.game.terrain.mode,
      fur: this.game.save.data.fur || 0,
      acc: this.game.save.data.acc || 0,
      tilt: Math.sin(performance.now() * .006) * Math.min(.08, Math.hypot(p.vx, p.vz) * .008),
    };
    this.worldChannel.send({ type: 'broadcast', event: 'state', payload });
  }

  async leaveWorld(restore = true) {
    this.game.chat?.onWorldLeft();
    if (this.worldChannel && this.client) await this.client.removeChannel(this.worldChannel);
    this.worldChannel = null;
    this.worldRoomId = null;
    this.worldRole = null;
    this.worldElapsed = 0;
    this._guestSpawned = false;
    for (const bear of this.remotePlayers.values()) {
      this.game.scene.remove(bear.root);
      bear.root.traverse((obj) => {
        if (obj.geometry && obj.geometry !== this.game.bearFactory.sphere) obj.geometry.dispose();
        const shared = this.game.bearFactory;
        const sharedMaterials = new Set([shared.nose, shared.eye, shared.inner, shared.cheek, shared.pad, shared.white, shared.bowMat]);
        const materials = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
        materials.forEach((material) => { if (!sharedMaterials.has(material)) material.dispose(); });
      });
    }
    this.remotePlayers.clear();
    if (restore && this.returnPoint) {
      const point = this.returnPoint;
      this.returnPoint = null;
      this.game.setMode(point.mode, point);
    }
    this.joinedAsGuest = false;
  }

  dispose() {
    this.disposed = true;
    if (this.socialChannel && this.client) this.client.removeChannel(this.socialChannel);
    if (this.presenceChannel && this.client) this.client.removeChannel(this.presenceChannel);
    this.socialChannel = null;
    this.presenceChannel = null;
    if (this.client) void this.leaveWorld(false);
  }
}
