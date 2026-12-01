// Daily quest definitions: id, title, goal count (n), reward (r), progress key (k).
export const QUESTS = [
  { id: 'hug', t: 'Give 3 hugs', n: 3, r: 5, k: 'hug' },
  { id: 'dance', t: 'Dance twice', n: 2, r: 5, k: 'dance' },
  { id: 'kiss', t: 'Blow a kiss', n: 1, r: 3, k: 'kiss' },
  { id: 'bl', t: 'Collect 8 blossoms', n: 8, r: 6, k: 'collect' },
  { id: 'jp', t: 'Jump 10 times', n: 10, r: 4, k: 'jump' },
  { id: 'vs', t: 'Visit the garden', n: 1, r: 3, k: 'visit' },
];

// Care points, levels and daily-quest progress on top of SaveManager.
export class QuestManager {
  constructor(game) {
    this.game = game;
  }

  get level() {
    return Math.floor(this.game.save.data.cp / 50) + 1;
  }

  hasClaimable() {
    const Q = this.game.save.data;
    return QUESTS.some((q) => (Q.p[q.k] || 0) >= q.n && !Q.c[q.id]);
  }

  gain(n) {
    const g = this.game, Q = g.save.data, before = this.level;
    Q.cp += n;
    g.save.save();
    if (this.level > before) g.audio.notes([523, 659, 784, 1047], .1, .06);
    g.hud.refresh();
  }

  track(key, n = 1) {
    const g = this.game, Q = g.save.data;
    Q.p[key] = (Q.p[key] || 0) + n;
    g.save.save();
    g.hud.refresh();
    if (g.menus.current === 'quests') g.menus.render();
  }

  claim(id) {
    const g = this.game, Q = g.save.data, q = QUESTS.find((x) => x.id === id);
    if (q && !Q.c[q.id]) {
      Q.c[q.id] = 1;
      this.gain(q.r);
      g.audio.notes([784, 988, 1319], .08, .06);
    }
  }
}
