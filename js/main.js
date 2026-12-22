'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const DT = 1 / 60;

const G = {
  state: 'menu', // menu | play | roundEnd | matchEnd
  paused: false,
  menuSel: 3,
  settings: { humans: 1, bots: 5, wins: 3 },
  slots: [], scores: [], cars: [], feed: [],
  round: 0, time: 0, winner: null, endT: 0, bannerT: 0,
};

// Целый коэффициент масштаба в физических пикселях — иначе пиксели станут разной ширины
function resize() {
  const dpr = window.devicePixelRatio || 1;
  const fit = Math.min(window.innerWidth * dpr / VIEW_W, window.innerHeight * dpr / VIEW_H);
  const f = fit >= 1 ? Math.floor(fit) : fit;
  canvas.style.width = `${VIEW_W * f / dpr}px`;
  canvas.style.height = `${VIEW_H * f / dpr}px`;
}

function startMatch() {
  const s = G.settings;
  G.slots = [];
  for (let i = 0; i < s.humans; i++) G.slots.push({ human: true, pi: i, color: i, name: `P${i + 1}` });
  for (let i = 0; i < s.bots; i++) G.slots.push({ human: false, pi: -1, color: 4 + i, name: `CPU${i + 1}` });
  G.scores = G.slots.map(() => 0);
  G.round = 0;
  startRound();
}

function startRound() {
  G.round++;
  G.time = 0; G.feed = []; G.winner = null; G.bannerT = 2;
  Weapons.list.length = 0;
  FX.reset();
  const spawns = shuffle(Arena.generate(G.slots.length));
  G.cars = G.slots.map((s, i) => Car.create(i, s, spawns[i].x, spawns[i].y, spawns[i].a));
  G.state = 'play';
  Cam.update(0, camTargets(), true);
}

function camTargets() {
  const humans = G.cars.filter(c => c.human && c.alive);
  return humans.length ? humans : G.cars.filter(c => c.alive);
}

function step(dt) {
  G.time += dt;
  G.bannerT -= dt;
  Arena.update(dt);
  for (const c of G.cars) {
    if (!c.alive) continue;
    Car.update(c, c.human ? readHumanControls(c) : Bot.controls(c, dt), dt);
  }
  Car.collideCars(G.cars);
  Weapons.update(dt);
  FX.update(dt);
  for (const f of G.feed) f.t -= dt;
  G.feed = G.feed.filter(f => f.t > 0);

  if (G.state === 'play') {
    const alive = G.cars.filter(c => c.alive);
    if (alive.length <= 1) {
      G.winner = alive[0] || null;
      if (G.winner) G.scores[G.winner.slot]++;
      G.state = 'roundEnd';
      G.endT = 4;
    }
  } else if (G.state === 'roundEnd') {
    G.endT -= dt;
    if (G.endT <= 0) {
      if (G.winner && G.scores[G.winner.slot] >= G.settings.wins) G.state = 'matchEnd';
      else startRound();
    }
  }
}

function handleInput() {
  const s = G.settings;
  if (G.state === 'menu') {
    if (Input.hit('ArrowUp', 'KeyW') || Input.padHit(12)) G.menuSel = (G.menuSel + 3) % 4;
    if (Input.hit('ArrowDown', 'KeyS') || Input.padHit(13)) G.menuSel = (G.menuSel + 1) % 4;
    const d = (Input.hit('ArrowRight', 'KeyD') || Input.padHit(15) ? 1 : 0) - (Input.hit('ArrowLeft', 'KeyA') || Input.padHit(14) ? 1 : 0);
    if (d && G.menuSel === 0) s.humans = clamp(s.humans + d, 1, 4);
    if (d && G.menuSel === 1) s.bots = clamp(s.bots + d, 0, 7);
    if (d && G.menuSel === 2) s.wins = clamp(s.wins + d, 1, 9);
    if (Input.hit('Enter', 'Space') || Input.padHit(0) || Input.padHit(9)) {
      if (s.humans + s.bots < 2) s.bots = 1;
      startMatch();
    }
  } else if (G.state === 'matchEnd') {
    if (Input.hit('Enter', 'Space', 'Escape') || Input.padHit(0) || Input.padHit(9)) G.state = 'menu';
  } else {
    if (Input.hit('Escape', 'KeyP') || Input.padHit(9)) G.paused = !G.paused;
    if (G.paused && (Input.hit('KeyQ') || Input.padHit(1))) { G.paused = false; G.state = 'menu'; }
  }
}

function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = PAL.ink;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  if (G.state === 'menu') {
    UI.drawMenu(ctx);
    UI.drawCursor(ctx);
    return;
  }

  Cam.apply(ctx);
  ctx.drawImage(Arena.ground, 0, 0);
  Weapons.drawMines(ctx);
  Arena.drawObjects(ctx);
  ctx.drawImage(Arena.props, 0, 0);
  for (const c of G.cars) if (c.alive) Car.draw(ctx, c);
  Weapons.draw(ctx);
  FX.draw(ctx);
  Arena.drawZone(ctx);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  UI.drawWorldOverlay(ctx);
  UI.drawHUD(ctx);
  UI.drawOverlay(ctx);
}

let last = performance.now(), acc = 0;
function frame(now) {
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  Input.pollPads();
  handleInput();

  if ((G.state === 'play' || G.state === 'roundEnd') && !G.paused) {
    acc += elapsed;
    while (acc >= DT) {
      // все игроки выбыли — ускоряем досмотр раунда
      const n = G.state === 'play' && !G.cars.some(c => c.human && c.alive) ? 3 : 1;
      for (let i = 0; i < n && G.state !== 'menu'; i++) step(DT);
      acc -= DT;
    }
    Cam.update(elapsed, camTargets());
  } else {
    acc = 0;
  }

  render();
  Input.endFrame();
  requestAnimationFrame(frame);
}

Input.attach(canvas);
window.addEventListener('resize', resize);
resize();
requestAnimationFrame(frame);
