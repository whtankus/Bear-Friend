export function applySettings(game) {
  const s = game.save.data.set, cycle = game.dayNight, audio = game.audio;
  cycle.auto = !!s.cyc;
  if (!cycle.auto) cycle.t = +s.tod;
  audio.sfx = !!s.snd; audio.music = !!s.mus; audio.volume = +s.vol;
  game.cameraRig.sens = +s.sens;
  game.lights.sun.castShadow = !!s.sh;
  game.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, s.hq ? 2 : 1));
  game.resize();
}
