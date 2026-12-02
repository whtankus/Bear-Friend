import { escapeHtml, requireElement } from '../core/util.js';
import { QUESTS } from '../systems/QuestManager.js';
import { BEAR_COLORS, applyBearColor } from '../characters/Bear.js';
import { applySettings } from './Settings.js';

const DIRECTORY = ['Mochi', 'Pip', 'Luna', 'Clover', 'Bubbles', 'Maple', 'Sunny', 'Biscuit', 'Honey Bear'];
const TITLES = { quests: '📜 Daily quests', journal: '📖 Journal', friends: '👥 Friends', settings: '⚙️ Settings & Wardrobe' };

export class Menus {
  constructor(game) {
    this.game = game;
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
    if (!TITLES[panel]) return;
    this.current = panel;
    this.sheet.hidden = false;
    this.title.textContent = TITLES[panel];
    this.render();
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
    const g = this.game, Q = g.save.data, profile = g.account?.profile || {};
    const progress = Object.values(Q.p || {}).reduce((sum, value) => sum + Math.max(0, Number(value) || 0), 0);
    return '<div class="row"><div class="rt"><b>🐻 Your little adventure</b><span>Lv ' + g.quests.level + '</span></div>'
      + '<div class="bar"><i style="width:' + Math.min(100, (g.quests.level - 1) * 20) + '%"></i></div>'
      + '<small>' + Q.cp + ' flower points · ' + progress + ' activities recorded</small></div>'
      + '<div class="row"><b>🌼 Your garden</b><small>' + (Number(profile.garden_flower_count) || 0) + ' flowers · ' + (Number(profile.login_streak) || 0) + ' day streak · ' + (Number(profile.heart_count) || 0) + ' hearts</small></div>'
      + '<div class="row"><b>🌷 Today\'s progress</b><small>Explore the meadow, collect blossoms, visit the garden and share emotes to grow your world.</small></div>';
  }

  _searchResults(query) {
    const Q = this.game.save.data;
    const found = DIRECTORY.filter((n) => n.toLowerCase().includes(query.toLowerCase()) && !Q.fr.includes(n) && n !== Q.name).slice(0, 5);
    if (!found.length) return '<div class="row">No bears found</div>';
    return found.map((n) => '<div class="row rt"><span>🐻 ' + escapeHtml(n) + '</span>'
      + (Q.sent[n] ? '<span>Requested ✓</span>' : '<button class="pill" data-a="add" data-n="' + escapeHtml(n) + '">Add</button>') + '</div>').join('');
  }

  _friends() {
    const Q = this.game.save.data;
    return '<input type="search" id="fs" placeholder="Search players" autocomplete="off"><div id="fres">' + this._searchResults('') + '</div>'
      + (Q.rq.length ? '<b>Friend requests</b>' + Q.rq.map((n) => '<div class="row rt"><span>🐻 ' + escapeHtml(n) + '</span><span>'
        + '<button class="pill" data-a="acc" data-n="' + escapeHtml(n) + '">Accept</button> '
        + '<button class="pill g" data-a="dec" data-n="' + escapeHtml(n) + '">✕</button></span></div>').join('') : '')
      + '<b>Friends</b>'
      + (Q.fr.length ? Q.fr.map((n) => '<div class="row rt"><span>🐻 ' + escapeHtml(n) + '</span><small>' + (n === 'Mochi' ? '🟢 online' : '⚪ offline') + '</small></div>').join('') : '<div class="row">No friends yet</div>')
      + '<small>Preview directory. Use Play with friends for live multiplayer rooms.</small>';
  }

  _settings() {
    const Q = this.game.save.data;
    const toggle = (k, l) => '<label class="row rt"><span>' + l + '</span><input type="checkbox" data-s="' + k + '" ' + (Q.set[k] ? 'checked' : '') + '></label>';
    const range = (k, l, a, b, st) => '<div class="row"><span>' + l + '</span><input type="range" data-s="' + k + '" min="' + a + '" max="' + b + '" step="' + st + '" value="' + Q.set[k] + '" style="width:100%"></div>';
    return '<div class="row"><span>Name</span><input type="text" data-name maxlength="12" value="' + escapeHtml(Q.name) + '"></div>'
      + '<div class="row"><span>Bear colour</span><br>' + BEAR_COLORS.map((f, i) => '<span class="sw' + (Q.fur === i ? ' on' : '') + '" data-a="fur" data-i="' + i + '" style="background:' + f[0] + '"></span>').join('') + '</div>'
      + toggle('snd', 'Sound effects') + toggle('mus', 'Music') + range('vol', 'Volume', 0, 1, .05) + range('sens', 'Camera speed', .5, 2, .1)
      + toggle('cyc', 'Day and night cycle') + range('tod', 'Time of day', 0, 1, .01) + toggle('sh', 'Shadows') + toggle('hq', 'Sharp graphics');
  }

  _onClick(e) {
    const g = this.game, Q = g.save.data, b = e.target.closest('[data-a]');
    if (!b) return;
    const a = b.dataset.a, n = b.dataset.n;
    g.audio.tone(660, .06, .04);
    if (a === 'claim') g.quests.claim(b.dataset.id);
    else if (a === 'add') Q.sent[n] = 1;
    else if (a === 'acc') { Q.rq = Q.rq.filter((x) => x !== n); Q.fr.push(n); g.audio.notes([659, 784, 988], .1, .05); }
    else if (a === 'dec') Q.rq = Q.rq.filter((x) => x !== n);
    else if (a === 'fur') { Q.fur = +b.dataset.i; applyBearColor(g.playerBear, Q.fur); }
    g.save.save();
    g.hud.refresh();
    this.render();
  }

  _onInput(e) {
    const g = this.game, Q = g.save.data, t = e.target;
    if (t.id === 'fs') requireElement('fres').innerHTML = this._searchResults(t.value);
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