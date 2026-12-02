import { escapeHtml, requireElement } from '../core/util.js';
import { QUESTS, LANDMARKS, BOND_RANKS } from '../systems/QuestManager.js';
import { BEAR_COLORS, BEAR_ACCESSORIES, applyBearColor, applyBearAccessory } from '../characters/Bear.js';
import { applySettings } from './Settings.js';

// Mock directory used by the friend search (no server yet).
const DIRECTORY = ['Mochi', 'Pip', 'Luna', 'Clover', 'Bubbles', 'Maple', 'Sunny', 'Biscuit', 'Honey Bear'];
const TITLES = { quests: '📜 Daily quests', journal: '📖 Journal & Bond', friends: '👥 Friends', settings: '⚙️ Settings & Wardrobe' };

// The side sheet with the Daily quests, Journal, Friends and Settings panels.
// Every name that reaches innerHTML goes through escapeHtml.
export class Menus {
  constructor(game) {
    this.game = game;
    this.online = game.online;
    if (this.online) this.online.onChange = () => { if (this.current === 'friends') this.render(); };
    this.current = null;
    this.sheet = requireElement('sheet');
    this.body = requireElement('sh-b');
    this.title = requireElement('sh-t');
    const d = game.disposer;
    d.on(requireElement('sh-x'), 'click', () => this.close());
    d.on(this.sheet, 'click', (e) => this._onClick(e));
    d.on(this.sheet, 'input', (e) => this._onInput(e));
  }

  open(panel) {
    this.current = panel;
    this.sheet.hidden = false;
    this.title.textContent = TITLES[panel];
    this.render();
    if (panel === 'friends' && this.online?.user) void this.online.refreshSocial();
  }

  close() {
    this.current = null;
    this.sheet.hidden = true;
  }

  render() {
    if (this.current === 'quests') this.body.innerHTML = this._quests();
    else if (this.current === 'journal') this.body.innerHTML = this._journal();
    else if (this.current === 'friends') this.body.innerHTML = this._friends();
    else if (this.current === 'settings') this.body.innerHTML = this._settings();
  }

  _quests() {
    const Q = this.game.save.data;
    return QUESTS.map((q) => {
      const v = Math.min(q.n, Q.p[q.k] || 0), done = v >= q.n, claimed = Q.c[q.id];
      return '<div class="row"><div class="rt"><b>' + q.t + '</b><span>' + (claimed ? '✓ Done' : '+' + q.r + ' 🌸') + '</span></div>'
        + '<div class="bar"><i style="width:' + v / q.n * 100 + '%"></i></div>'
        + '<div class="rs"><small>' + v + '/' + q.n + '</small>'
        + (done && !claimed ? '<button class="pill" data-a="claim" data-id="' + q.id + '">Claim</button>' : '') + '</div></div>';
    }).join('') + '<small>Quests reset every day.</small>';
  }

  _journal() {
    const g = this.game, Q = g.save.data;
    const bond = Q.bond || 0;
    const rank = g.quests.bondRank();
    const nextRank = BOND_RANKS.find((r) => r.min > bond);
    const bondPct = nextRank ? Math.min(100, ((bond - rank.min) / (nextRank.min - rank.min)) * 100) : 100;
    const disc = Q.disc || {};
    const foundCount = LANDMARKS.filter((l) => disc[l.id]).length;
    const today = new Date().toDateString();
    const mailDone = !!(Q.mail && Q.mail[today]);
    const card = g.interaction ? g.interaction.todayPostcard() : null;

    return '<div class="row"><div class="rt"><b>🐻‍❄️ Companion Bond</b><span>' + escapeHtml(rank.label) + '</span></div>'
      + '<div class="bar"><i style="width:' + bondPct + '%"></i></div>'
      + '<small>' + bond + (nextRank ? ' / ' + nextRank.min + ' bond to ' + escapeHtml(nextRank.label) : ' bond (Max rank!)') + ' · Pet or feed berries to Mochi &amp; Bunny!</small></div>'
      + '<div class="row"><div class="rt"><b>📬 Today\'s Postcard</b><span>' + (mailDone ? '✓ Checked' : 'Unread!') + '</span></div>'
      + (mailDone && card
        ? '<small>From <b>' + escapeHtml(card.from) + '</b>: “' + escapeHtml(card.text) + '”</small>'
        : '<small>Visit the blue mailbox outside Bear Home and press F to read today\'s postcard (+3 🌸).</small>')
      + '</div>'
      + '<b>🗺️ Meadow Landmarks (' + foundCount + '/' + LANDMARKS.length + ')</b>'
      + LANDMARKS.map((lm) => {
        const ok = !!disc[lm.id];
        return '<div class="row"><div class="rt"><span>' + lm.icon + ' <b>' + lm.name + '</b></span><span>' + (ok ? '✓ Found' : '+' + lm.reward + ' 🌸') + '</span></div>'
          + '<small>' + (ok ? 'Discovered!' : lm.hint) + '</small></div>';
      }).join('');
  }

  _onlineSearchResults() {
    const online = this.online;
    if (!online.searchResults.length) return '<div class="row">No matching players found</div>';
    return online.searchResults.map((p) => '<div class="row rt"><span>🐻 <b>' + escapeHtml(p.username) + '</b></span>'
      + '<button class="pill" data-a="friend-add" data-id="' + escapeHtml(p.id) + '">Add friend</button></div>').join('');
  }

  _onlineFriends() {
    const online = this.online;
    if (!online?.enabled) return '<div class="row"><b>Online services unavailable</b><small>The game is still playable offline. Check your connection and reload to enable accounts and friends.</small></div>';
    if (!online.user) {
      return '<div class="row"><b>Join the Bear-Friend community</b><small>Create an account to choose a username, find friends and visit their worlds.</small></div>'
        + '<div class="row"><label>Email</label><input id="auth-email" type="email" autocomplete="email" placeholder="you@example.com">'
        + '<label>Password</label><input id="auth-password" type="password" autocomplete="current-password" placeholder="At least 8 characters">'
        + '<label>Username (for new accounts)</label><input id="auth-username" type="text" maxlength="20" autocomplete="username" placeholder="your_bear_name">'
        + '<div class="rt"><button class="pill" data-a="auth-signin">Log in</button><button class="pill" data-a="auth-signup">Create account</button></div></div>'
        + '<small>Use a unique username with 3–20 lowercase letters, numbers or underscores. Email confirmation may be required.</small>'
        + '<div id="online-msg" class="row">' + escapeHtml(online.message || '') + '</div>';
    }
    const profile = online.profile || {};
    const incoming = online.incoming.length
      ? '<b>Friend requests</b>' + online.incoming.map((r) => {
        const p = online.requestProfiles?.find((x) => x.id === r.sender_id);
        return '<div class="row rt"><span>🐻 <b>' + escapeHtml(p?.username || 'Player') + '</b></span><span><button class="pill" data-a="friend-accept" data-id="' + r.id + '">Accept</button> <button class="pill g" data-a="friend-decline" data-id="' + r.id + '">Decline</button></span></div>';
      }).join('')
      : '<small>No pending friend requests.</small>';
    const friends = online.friends.length
      ? online.friends.map((p) => '<div class="row rt"><span>🐻 <b>' + escapeHtml(p.username) + '</b> <small>' + (online.onlineIds?.has(p.id) ? '🟢 online' : '⚪ offline') + '</small></span>' + (online.worldRole === 'guest' ? '' : '<button class="pill" data-a="world-invite" data-id="' + p.id + '">Invite to world</button>') + '</div>').join('')
      : '<div class="row">No friends yet. Search for a username above.</div>';
    const invitations = online.invites.filter((i) => i.guest_id === online.user.id && i.status === 'pending' && Date.parse(i.expires_at) > Date.now());
    const inviteHtml = invitations.length
      ? '<b>World invitations</b>' + invitations.map((i) => '<div class="row rt"><span>🏡 Invitation to join a friend</span><span><button class="pill" data-a="world-accept" data-id="' + i.id + '">Join</button> <button class="pill g" data-a="world-decline" data-id="' + i.id + '">Decline</button></span></div>').join('')
      : '';
    const outgoing = online.outgoing.length ? '<small>' + online.outgoing.length + ' friend request(s) awaiting a reply.</small>' : '';
    const worldStatus = online.worldChannel ? '<div class="row rt"><span>🌍 ' + (online.worldRole === 'host' ? 'Hosting a shared world' : 'Visiting a friend’s world') + '</span><button class="pill g" data-a="world-leave">Leave world</button></div>' : '';
    return '<div class="row rt"><span>Signed in as <b>@' + escapeHtml(profile.username || 'loading') + '</b></span><button class="pill g" data-a="auth-signout">Log out</button></div>' + worldStatus
      + '<input type="search" id="fs" placeholder="Search by username…" autocomplete="off"><div id="fres"><small>Enter at least 2 characters to search.</small></div>'
      + incoming + outgoing + '<b>Friends</b>' + friends + inviteHtml
      + '<div id="online-msg" class="row">' + escapeHtml(online.message || '') + '</div>'
      + '<small>World invitations expire after five minutes. Joining a friend places your bear in their current room or meadow.</small>';
  }

  _friends() {
    return this.online ? this._onlineFriends() : '<div class="row">Online services are unavailable.</div>';
  }


  _settings() {
    const Q = this.game.save.data;
    const currentAcc = Q.acc || 0;
    const toggle = (k, l) => '<label class="row rt"><span>' + l + '</span><input type="checkbox" data-s="' + k + '" ' + (Q.set[k] ? 'checked' : '') + '></label>';
    const range = (k, l, a, b, st) => '<div class="row"><span>' + l + '</span><input type="range" data-s="' + k + '" min="' + a + '" max="' + b + '" step="' + st + '" value="' + Q.set[k] + '" style="width:100%"></div>';
    return '<div class="row"><span>Name</span><input type="text" data-name maxlength="12" value="' + escapeHtml(Q.name) + '"></div>'
      + '<div class="row"><span>Bear colour</span><br>' + BEAR_COLORS.map((f, i) => '<span class="sw' + (Q.fur === i ? ' on' : '') + '" data-a="fur" data-i="' + i + '" style="background:' + f[0] + '"></span>').join('') + '</div>'
      + '<div class="row"><span>Bear accessory (unlock with 🌸)</span><div class="acc-grid">'
      + BEAR_ACCESSORIES.map((acc, i) => {
        const unlocked = Q.cp >= acc.req;
        const cls = 'acc-btn' + (currentAcc === i ? ' on' : '') + (!unlocked ? ' lock' : '');
        return '<button type="button" class="' + cls + '" data-a="acc" data-i="' + i + '"' + (!unlocked ? ' disabled' : '') + '>'
          + '<span>' + acc.icon + ' ' + acc.name + '</span>'
          + '<small>' + (unlocked ? (currentAcc === i ? '✓' : '') : '🔒 ' + acc.req) + '</small></button>';
      }).join('')
      + '</div></div>'
      + toggle('snd', 'Sound effects') + toggle('mus', 'Music') + range('vol', 'Volume', 0, 1, .05) + range('sens', 'Camera speed', .5, 2, .1)
      + toggle('cyc', 'Day and night cycle') + range('tod', 'Time of day', 0, 1, .01) + toggle('sh', 'Shadows') + toggle('hq', 'Sharp graphics');
  }

  async _onClick(e) {
    const g = this.game, Q = g.save.data, b = e.target.closest('[data-a]');
    if (!b) return;
    const a = b.dataset.a, n = b.dataset.n;
    if (a.startsWith('auth-') || a.startsWith('friend-') || a.startsWith('world-')) {
      const online = this.online;
      const value = (id) => this.body.querySelector('#' + id)?.value || '';
      try {
        online.message = '';
        if (a === 'auth-signup') await online.signUp({ email: value('auth-email'), password: value('auth-password'), username: value('auth-username') });
        else if (a === 'auth-signin') await online.signIn({ email: value('auth-email'), password: value('auth-password') });
        else if (a === 'auth-signout') await online.signOut();
        else if (a === 'world-leave') { await online.leaveWorld(true); online.message = 'You left the shared world.'; }
        else if (a === 'friend-add') await online.sendFriendRequest(b.dataset.id);
        else if (a === 'friend-accept') await online.respondFriendRequest(b.dataset.id, 'accepted');
        else if (a === 'friend-decline') await online.respondFriendRequest(b.dataset.id, 'declined');
        else if (a === 'world-invite') await online.inviteToWorld(b.dataset.id);
        else if (a === 'world-accept' || a === 'world-decline') {
          const invite = online.invites.find((item) => item.id === b.dataset.id);
          if (!invite) throw new Error('This invitation is no longer available.');
          await online.respondWorldInvite(invite, a === 'world-accept' ? 'accepted' : 'declined');
        }
      } catch (error) {
        online.message = error?.message || 'Something went wrong. Please try again.';
      }
      this.render();
      return;
    }
    g.audio.tone(660, .06, .04);
    if (a === 'claim') g.quests.claim(b.dataset.id);
    else if (a === 'add') Q.sent[n] = 1;
    else if (a === 'acc' && b.dataset.i !== undefined) {
      const idx = +b.dataset.i;
      const spec = BEAR_ACCESSORIES[idx];
      if (spec && Q.cp >= spec.req) {
        Q.acc = idx;
        applyBearAccessory(g.playerBear, idx);
      }
    }
    else if (a === 'acc') { Q.rq = Q.rq.filter((x) => x !== n); Q.fr.push(n); g.audio.notes([659, 784, 988], .1, .05); }
    else if (a === 'dec') Q.rq = Q.rq.filter((x) => x !== n);
    else if (a === 'fur') { Q.fur = +b.dataset.i; applyBearColor(g.playerBear, Q.fur); }
    g.save.save();
    g.hud.refresh();
    this.render();
  }

  _onInput(e) {
    const g = this.game, Q = g.save.data, t = e.target;
    if (t.id === 'fs') {
      const results = requireElement('fres');
      if (t.value.trim().length < 2) { results.innerHTML = '<small>Enter at least 2 characters to search.</small>'; return; }
      results.innerHTML = '<small>Searching…</small>';
      this.online.search(t.value).then(() => {
        if (this.current === 'friends' && requireElement('fs')?.value === t.value) {
          requireElement('fres').innerHTML = this._onlineSearchResults();
        }
      }).catch((error) => { results.textContent = error.message || 'Search failed.'; });
    }
    else if (t.dataset.s) {
      Q.set[t.dataset.s] = t.type === 'checkbox' ? (t.checked ? 1 : 0) : +t.value;
      applySettings(g);
      g.save.save();
    } else if (t.dataset.name !== undefined) {
      Q.name = t.value.slice(0, 12) || 'Bear';
      g.save.save();
      g.hud.refresh();
    }
  }
}
