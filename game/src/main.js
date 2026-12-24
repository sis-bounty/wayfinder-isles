// Wayfinder Isles — an open-world courier game where the tide redraws your route.
// Walk, bike, scooter, cart and boat across 6 districts and 12 landmarks,
// deliver 9 parcels, stamp your passport, and mind the causeway at high tide.
import { WORLD, TIDE_CYCLE, DISTRICTS, LANDMARKS, landmarkById, ROADS, CAUSEWAY, MARSH,
         RIVER, SEA_Y, BAY, BRIDGES, VEHICLES, QUESTS, NPC_NAMES, NPC_LINES, FEATS } from './data.js';

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = 1280, H = 800;
cv.width = W; cv.height = H;
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const TEST = params.get('test') === '1';

// ---------- deterministic random + decor ----------
let seed = 20261224;
function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
function segDist(px, py, a, b) {
  const vx = b[0] - a[0], vy = b[1] - a[1];
  const t = clamp(((px - a[0]) * vx + (py - a[1]) * vy) / (vx * vx + vy * vy || 1), 0, 1);
  return dist(px, py, a[0] + vx * t, a[1] + vy * t);
}
function lineDist(px, py, line) {
  let m = 1e9;
  for (let i = 0; i + 1 < line.length; i++) m = Math.min(m, segDist(px, py, line[i], line[i + 1]));
  return m;
}

const trees = [], houses = [], flowers = [], rocks = [], shells = [];
for (let i = 0; i < 340; i++) trees.push({ x: 60 + rnd() * (WORLD.w - 120), y: 60 + rnd() * (SEA_Y - 160), s: 0.7 + rnd() * 0.9, pine: rnd() < 0.45 });
for (let i = 0; i < 90; i++) houses.push({ x: 120 + rnd() * (WORLD.w - 240), y: 140 + rnd() * (SEA_Y - 320), w: 54 + rnd() * 40, h: 42 + rnd() * 26, roof: ['#c65b4e','#e08a2e','#5b7fb8','#3f9e6b','#d96f8e','#7a5fb0'][i % 6] });
for (let i = 0; i < 260; i++) flowers.push({ x: rnd() * WORLD.w, y: rnd() * SEA_Y, c: ['#ff7fa5','#ffd166','#ffffff','#c39bff'][i % 4] });
for (let i = 0; i < 70; i++) rocks.push({ x: 2350 + rnd() * 950, y: 900 + rnd() * 1100, s: 8 + rnd() * 22 });
for (let i = 0; i < 30; i++) shells.push({ x: 150 + rnd() * (WORLD.w - 300), y: 250 + rnd() * (SEA_Y - 450), got: false });

// ---------- tide + terrain ----------
const state = {
  t: 0, tideClock: TIDE_CYCLE * 0.18, // start low, rising
  mode: 'title', // title | play | win
  quest: 0, stage: 'pickup', parcel: false, questTime: 0, par: 90,
  coins: 0, stamps: new Set(), shellsGot: 0, feats: new Set(),
  bonuses: 0, ridesTried: new Set(), mapOpen: false, logOpen: false,
  toast: '', toastT: 0, dialogue: '', dialogueT: 0, banner: '',
  route: [], routeKey: '', waypoint: null, finished: false,
};
const player = { x: 1700, y: 1380, vx: 0, vy: 0, dir: 1, walkPhase: 0, vehicle: null, stamina: 1, speedMul: TEST ? 3 : 1 };
const vehicles = VEHICLES.map(v => ({ ...v, ridden: false }));
const npcs = NPC_NAMES.map((name, i) => {
  const lm = LANDMARKS[i % LANDMARKS.length];
  return { name, x: lm.x + (rnd() - 0.5) * 360, y: lm.y + 90 + (rnd() - 0.5) * 200,
           tx: 0, ty: 0, wait: rnd() * 3, hue: (i * 47) % 360, line: NPC_LINES[i % NPC_LINES.length] };
});
npcs.forEach(n => { n.tx = n.x; n.ty = n.y; });

function tideLevel() { return 0.5 - 0.5 * Math.cos((state.tideClock / TIDE_CYCLE) * Math.PI * 2); }
function tideHigh() { return tideLevel() > 0.55; }
function tideLabel() {
  const l = tideLevel(), rising = Math.sin((state.tideClock / TIDE_CYCLE) * Math.PI * 2) > 0;
  if (l > 0.8) return 'HIGH TIDE';
  if (l < 0.2) return 'LOW TIDE';
  return rising ? 'TIDE RISING' : 'TIDE FALLING';
}
function secondsToFlood() { // until level crosses 0.55 rising
  const ph = (state.tideClock / TIDE_CYCLE) % 1;
  const cross = Math.acos(1 - 2 * 0.55) / (Math.PI * 2);
  return ph < cross ? (cross - ph) * TIDE_CYCLE : (1 - ph + cross) * TIDE_CYCLE;
}
function isWater(x, y) {
  // the causeway / marsh corridors and Old Fort Isle override the bay:
  // dry sand at low tide, open water at high tide
  if (lineDist(x, y, CAUSEWAY) < 58) return tideHigh();
  if (lineDist(x, y, MARSH) < 52) return tideHigh();
  if (dist(x, y, landmarkById.fort.x, landmarkById.fort.y) < 165) return false;
  if (dist(x, y, landmarkById.dock.x, landmarkById.dock.y) < 175) return false;
  if (x > 2270 && x < 2530 && y > 1480 && y < 2030) return false; // ferry peninsula
  for (const b of BRIDGES) if (lineDist(x, y, b) < 48) return false;
  if (y > SEA_Y) return true;
  const bx = (x - BAY.x) / BAY.rx, by = (y - BAY.y) / BAY.ry;
  if (bx * bx + by * by < 1 && y > 1620) return true;
  if (lineDist(x, y, RIVER) < 68) return true;
  return false;
}
function isRoad(x, y) {
  for (const r of ROADS) if (lineDist(x, y, r) < 44) return true;
  if (!tideHigh() && lineDist(x, y, CAUSEWAY) < 44) return true;
  if (!tideHigh() && lineDist(x, y, MARSH) < 40) return true;
  return false;
}
function canStand(x, y, inBoat) {
  if (x < 40 || y < 40 || x > WORLD.w - 40 || y > WORLD.h - 40) return false;
  const w = isWater(x, y);
  if (inBoat) return w || dist(x, y, landmarkById.dock.x, landmarkById.dock.y) < 150;
  if (w) return false;
  for (const lm of LANDMARKS) if (lm.kind !== 'dock' && dist(x, y, lm.x, lm.y) < 52) return false;
  return true;
}

// ---------- route finding (A* over a 50px grid; redraws with the tide) ----------
const CELL = 50, COLS = Math.ceil(WORLD.w / CELL), ROWS = Math.ceil(WORLD.h / CELL);
function findRoute(sx, sy, tx, ty, inBoat) {
  const key = (cx, cy) => cy * COLS + cx;
  const pass = (cx, cy) => {
    const x = cx * CELL + CELL / 2, y = cy * CELL + CELL / 2;
    const w = isWater(x, y);
    if (inBoat) return w ? 1.4 : 1e9;
    if (w) return 1e9;
    for (const lm of LANDMARKS) if (lm.kind !== 'dock' && dist(x, y, lm.x, lm.y) < 78) return 1e9;
    return isRoad(x, y) ? 1 : 3.2;
  };
  const nearest = (x, y) => {
    let bx = clamp(Math.floor(x / CELL), 0, COLS - 1), by = clamp(Math.floor(y / CELL), 0, ROWS - 1);
    if (pass(bx, by) < 1e8) return [bx, by];
    for (let r = 1; r < 14; r++)
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const cx = bx + dx, cy = by + dy;
        if (cx >= 0 && cy >= 0 && cx < COLS && cy < ROWS && pass(cx, cy) < 1e8) return [cx, cy];
      }
    return [bx, by];
  };
  const [ax, ay] = nearest(sx, sy), [gx, gy] = nearest(tx, ty);
  const open = [[0, ax, ay]], came = new Map(), gScore = new Map([[key(ax, ay), 0]]);
  const h = (x, y) => Math.hypot(x - gx, y - gy);
  let guard = 0;
  while (open.length && guard++ < 20000) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
    const [, cx, cy] = open.splice(bi, 1)[0];
    if (cx === gx && cy === gy) {
      const pts = []; let k = key(cx, cy), cur = [cx, cy];
      while (cur) { pts.push([cur[0] * CELL + CELL / 2, cur[1] * CELL + CELL / 2]); cur = came.get(k); k = cur ? key(cur[0], cur[1]) : -1; }
      return pts.reverse();
    }
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      const c = pass(nx, ny);
      if (c > 1e8) continue;
      // no corner-cutting through water or buildings on diagonals
      if (dx && dy && (pass(cx + dx, cy) > 1e8 || pass(cx, cy + dy) > 1e8)) continue;
      const g = (gScore.get(key(cx, cy)) ?? 1e9) + c * Math.hypot(dx, dy);
      if (g < (gScore.get(key(nx, ny)) ?? 1e9)) {
        gScore.set(key(nx, ny), g); came.set(key(nx, ny), [cx, cy]);
        open.push([g + h(nx, ny), nx, ny]);
      }
    }
  }
  return [];
}
function questTarget() {
  const q = QUESTS[state.quest];
  if (!q) return null;
  return landmarkById[state.stage === 'pickup' ? q.from : q.to];
}
function refreshRoute(force) {
  const tgt = state.waypoint || questTarget();
  if (!tgt) { state.route = []; return; }
  const key = `${Math.round(player.x / 200)},${Math.round(player.y / 200)}->${tgt.x},${tgt.y}|${tideHigh()}|${player.vehicle?.id || 'foot'}`;
  if (!force && key === state.routeKey) return;
  state.routeKey = key;
  state.route = findRoute(player.x, player.y, tgt.x, tgt.y, !!player.vehicle?.water);
}

// ---------- tiny WebAudio ----------
let AC = null;
function beep(freq, dur = 0.12, type = 'sine', gain = 0.06) {
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, AC.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + dur);
    o.connect(g).connect(AC.destination); o.start(); o.stop(AC.currentTime + dur);
  } catch (e) { /* audio is optional */ }
}
const sfx = {
  pickup: () => { beep(660); setTimeout(() => beep(880), 90); },
  deliver: () => { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.16), i * 95)); },
  stamp: () => beep(1180, 0.14, 'triangle'),
  bell: () => beep(1560, 0.2, 'triangle', 0.05),
  splash: () => beep(220, 0.25, 'sawtooth', 0.025),
  coin: () => beep(1320, 0.09, 'square', 0.03),
};

// ---------- input ----------
const keys = {};
let camX = 0, camY = 0;
addEventListener('keydown', e => {
  keys[e.key.toLowerCase()] = true;
  if (['arrowup','arrowdown','arrowleft','arrowright',' '].includes(e.key.toLowerCase())) e.preventDefault();
  if (state.mode === 'title' && (e.key === 'Enter' || e.key === ' ')) startGame();
  else if (e.key.toLowerCase() === 'e') interact();
  else if (e.key.toLowerCase() === 'm') state.mapOpen = !state.mapOpen;
  else if (e.key.toLowerCase() === 'q') state.logOpen = !state.logOpen;
  else if (e.key === ' ') { sfx.bell(); toast(player.vehicle ? `${player.vehicle.name} bell: ding ding!` : 'You wave at the islanders.'); }
  else if (e.key.toLowerCase() === 'r' && state.mode === 'win') location.reload();
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
cv.addEventListener('click', e => {
  const r = cv.getBoundingClientRect();
  const mx = (e.clientX - r.left) * (W / r.width), my = (e.clientY - r.top) * (H / r.height);
  if (state.mode === 'title') { startGame(); return; }
  if (state.mapOpen) { state.mapOpen = false; return; }
  state.waypoint = { x: mx + camX, y: my + camY, name: 'Waypoint' };
  refreshRoute(true);
  toast('Waypoint set — follow the dashed route. WASD overrides.');
});

function toast(msg) { state.toast = msg; state.toastT = 4; }
function say(msg) { state.dialogue = msg; state.dialogueT = 5; }
function feat(name) {
  if (!state.feats.has(name)) { state.feats.add(name); toast(`Feat unlocked: ${name}`); sfx.stamp(); }
}
function startGame() {
  if (state.mode !== 'title') return;
  state.mode = 'play';
  const q = QUESTS[0];
  say(`Task 1/9: collect the ${q.item.toLowerCase()} at ${landmarkById[q.from].name}. ${q.giver}`);
  refreshRoute(true);
}

function nearVehicle() {
  return vehicles.find(v => !v.ridden && dist(player.x, player.y, v.x, v.y) < (v.water ? 150 : 95)) || null;
}
function nearestLand(x, y) {
  for (let r = 20; r < 520; r += 20)
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 10) {
      const nx = x + Math.cos(a) * r, ny = y + Math.sin(a) * r;
      if (canStand(nx, ny, false)) return [nx, ny];
    }
  return [x, y];
}
function interact() {
  if (state.mode !== 'play') return;
  const q = QUESTS[state.quest], tgt = questTarget();
  const nearV = !player.vehicle ? nearVehicle() : null;
  if (nearV && dist(player.x, player.y, nearV.x, nearV.y) < 62) {
    player.vehicle = nearV; nearV.ridden = true;
    if (nearV.water) { player.x = nearV.x; player.y = nearV.y; }
    state.ridesTried.add(nearV.id);
    if (state.ridesTried.size >= 4) feat('All 4 rides tried');
    toast(`Riding the ${nearV.name}. E to park.`);
    sfx.bell(); refreshRoute(true);
    return;
  }
  if (q && tgt && dist(player.x, player.y, tgt.x, tgt.y) < 200) {
    if (state.stage === 'pickup') {
      state.stage = 'deliver'; state.parcel = true; state.questTime = 0;
      const d = dist(landmarkById[q.from].x, landmarkById[q.from].y, landmarkById[q.to].x, landmarkById[q.to].y);
      state.par = Math.max(35, d / 16);
      sfx.pickup();
      say(`Picked up: ${q.item}. Deliver to ${landmarkById[q.to].name} — follow the dashed route!`);
      refreshRoute(true);
      return;
    }
    // deliver
    const bonus = state.questTime < state.par ? Math.round(q.reward * 0.5) : 0;
    if (bonus) state.bonuses++;
    state.coins += q.reward + bonus;
    state.parcel = false; sfx.deliver();
    feat('First delivery');
    if (state.bonuses >= 3) feat('Speedy (bonus on 3 tasks)');
    toast(`Delivered ${q.item}! +${q.reward} coins${bonus ? ` +${bonus} speed bonus` : ''}`);
    state.quest++; state.stage = 'pickup'; state.waypoint = null;
    if (state.quest >= QUESTS.length) {
      state.mode = 'win'; state.finished = true;
      feat('Festival hero (9 deliveries)');
      say('The Sunmarket festival lanterns are lit. You are the Wayfinder of the Isles!');
    } else {
      const nq = QUESTS[state.quest];
      say(`Task ${state.quest + 1}/9: collect the ${nq.item.toLowerCase()} at ${landmarkById[nq.from].name}. ${nq.giver}`);
    }
    refreshRoute(true);
    return;
  }
  if (player.vehicle) { // dismount
    const v = player.vehicle;
    v.x = player.x; v.y = player.y; v.ridden = false; player.vehicle = null;
    if (v.water && isWater(player.x, player.y)) {
      const [lx, ly] = nearestLand(player.x, player.y);
      player.x = lx; player.y = ly;
    }
    toast(`You park the ${v.name}.`);
    refreshRoute(true);
    return;
  }
  const v = nearVehicle();
  if (v) {
    player.vehicle = v; v.ridden = true;
    if (v.water) { player.x = v.x; player.y = v.y; }
    state.ridesTried.add(v.id);
    if (state.ridesTried.size >= 4) feat('All 4 rides tried');
    toast(`Riding the ${v.name}${v.water ? ' — water only, mind the shallows' : ' — fastest on roads'}. E to park.`);
    sfx.bell(); refreshRoute(true);
    return;
  }
  const npc = npcs.find(n => dist(player.x, player.y, n.x, n.y) < 90);
  if (npc) { say(`${npc.name}: “${npc.line}”`); return; }
  toast('Nothing here — follow the dashed route to the gold marker.');
}

// ---------- simulation ----------
function movePlayer(dt, ix, iy) {
  const v = player.vehicle;
  let speed = v ? v.speed : (keys['shift'] && player.stamina > 0.05 ? 300 : 205);
  if (v && !v.water && isRoad(player.x, player.y)) speed *= v.roadBonus;
  if (!v && keys['shift']) player.stamina = Math.max(0, player.stamina - dt * 0.35);
  else player.stamina = Math.min(1, player.stamina + dt * 0.25);
  speed *= player.speedMul;
  const len = Math.hypot(ix, iy) || 1;
  const nx = player.x + (ix / len) * speed * dt;
  const ny = player.y + (iy / len) * speed * dt;
  const inBoat = !!v?.water;
  if (canStand(nx, player.y, inBoat)) player.x = nx;
  if (canStand(player.x, ny, inBoat)) player.y = ny;
  if (ix) player.dir = ix > 0 ? 1 : -1;
  player.walkPhase += dt * (v ? 6 : 11);
  if (v) { v.x = player.x; v.y = player.y; }
  // feats: crossing the causeway dry vs by boat
  if (lineDist(player.x, player.y, CAUSEWAY) < 60) {
    if (!tideHigh() && !inBoat) feat('Tide walker (cross causeway dry)');
    if (inBoat) feat('Sailor (cross by boat)');
  }
}

function update(dt) {
  state.t += dt;
  const wasHigh = tideHigh();
  state.tideClock += dt;
  if (tideHigh() !== wasHigh) {
    state.banner = tideHigh()
      ? 'HIGH TIDE — causeway + marsh flooded! Route redrawn (boat or wait).'
      : 'LOW TIDE — causeway + marsh dry again! Route redrawn.';
    toast(state.banner); sfx.splash(); refreshRoute(true);
  }
  if (state.toastT > 0) state.toastT -= dt;
  if (state.dialogueT > 0) state.dialogueT -= dt;
  for (const n of npcs) {
    n.wait -= dt;
    if (n.wait <= 0) {
      const lm = LANDMARKS[Math.floor(rnd() * LANDMARKS.length)];
      n.tx = lm.x + (rnd() - 0.5) * 420; n.ty = lm.y + 100 + (rnd() - 0.5) * 220;
      n.wait = 4 + rnd() * 6;
    }
    const d = dist(n.x, n.y, n.tx, n.ty);
    if (d > 8 && !isWater(n.tx, n.ty)) { n.x += (n.tx - n.x) / d * 42 * dt; n.y += (n.ty - n.y) / d * 42 * dt; }
  }
  if (state.mode !== 'play') return;
  if (state.stage === 'deliver') state.questTime += dt;

  let ix = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0);
  let iy = (keys['s'] || keys['arrowdown'] ? 1 : 0) - (keys['w'] || keys['arrowup'] ? 1 : 0);
  if (ix || iy) { state.waypoint = null; movePlayer(dt, ix, iy); }
  else if (state.waypoint || TEST) {
    // follow the drawn route point by point (click-to-travel / autopilot)
    refreshRoute(false);
    const pts = state.route;
    let target = null, closest = 0, cd = 1e18;
    pts.forEach((p, i) => { const d = dist(player.x, player.y, p[0], p[1]); if (d < cd) { cd = d; closest = i; } });
    for (let i = closest; i < pts.length; i++)
      if (dist(player.x, player.y, pts[i][0], pts[i][1]) > 46) { target = pts[i]; break; }
    const end = state.waypoint || questTarget();
    if (!target && end && dist(player.x, player.y, end.x, end.y) > 70) target = [end.x, end.y];
    if (target) movePlayer(dt, target[0] - player.x, target[1] - player.y);
    else if (state.waypoint) { state.waypoint = null; toast('Arrived at waypoint.'); refreshRoute(true); }
  }
  // stamps + shells
  for (const lm of LANDMARKS) {
    if (!state.stamps.has(lm.id) && dist(player.x, player.y, lm.x, lm.y) < 170) {
      state.stamps.add(lm.id); sfx.stamp();
      toast(`Passport stamp: ${lm.name} (${state.stamps.size}/12)`);
      if (state.stamps.size >= 6) feat('6 passport stamps');
      if (state.stamps.size >= 12) feat('12 passport stamps');
    }
  }
  for (const sh of shells) {
    if (!sh.got && dist(player.x, player.y, sh.x, sh.y) < 42) {
      sh.got = true; state.shellsGot++; state.coins += 5; sfx.coin();
      if (state.shellsGot >= 30) feat('30 shells found');
    }
  }
  refreshRoute(false);
  camX = clamp(player.x - W / 2, 0, WORLD.w - W);
  camY = clamp(player.y - H / 2, 0, WORLD.h - H);
}

// ---------- drawing helpers ----------
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function panel(x, y, w, h, fill = 'rgba(20,34,48,0.88)') {
  ctx.fillStyle = fill; rr(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
}
function text(str, x, y, size = 16, color = '#fff', align = 'left', bold = true) {
  ctx.font = `${bold ? '700' : '400'} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillText(str, x + 1.5, y + 1.5);
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
function drawLine(line, width, color, dash) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.setLineDash(dash || []);
  ctx.beginPath();
  line.forEach(([x, y], i) => i ? ctx.lineTo(x - camX, y - camY) : ctx.moveTo(x - camX, y - camY));
  ctx.stroke(); ctx.setLineDash([]);
}

function drawWorld() {
  // sea base
  const sea = ctx.createLinearGradient(0, 0, 0, H);
  sea.addColorStop(0, '#3fa7c4'); sea.addColorStop(1, '#1f6f96');
  ctx.fillStyle = sea; ctx.fillRect(0, 0, W, H);
  // districts (land)
  for (const d of DISTRICTS) {
    ctx.fillStyle = d.color;
    rr(d.x - camX, d.y - camY, d.w, d.h, 46); ctx.fill();
  }
  // southern shore sand
  ctx.fillStyle = '#f7e3ac';
  ctx.fillRect(40 - camX, SEA_Y - 46 - camY, WORLD.w - 80, 60);
  // bay + river
  ctx.fillStyle = '#3598bd';
  ctx.beginPath(); ctx.ellipse(BAY.x - camX, BAY.y - camY, BAY.rx, BAY.ry, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2d98c'; rr(2270 - camX, 1480 - camY, 260, 550, 60); ctx.fill(); // ferry peninsula
  drawLine(RIVER, 136, '#3598bd');
  drawLine(RIVER, 104, '#45aecd');
  for (const b of BRIDGES) {
    drawLine(b, 62, '#a97c50'); drawLine(b, 62, 'rgba(92,64,37,0.55)', [10, 16]);
    const mid = [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2];
    text('BRIDGE', mid[0] - camX, mid[1] - 48 - camY, 15, '#7a5a26', 'center');
  }
  // waves
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3;
  for (let i = 0; i < 46; i++) {
    const wx = ((i * 397 + state.t * 26) % WORLD.w) - camX;
    const wy = SEA_Y + 40 + (i * 53) % 190 - camY;
    if (wy > -20 && wy < H + 20) { ctx.beginPath(); ctx.arc(wx, wy, 16, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
  }
  // roads
  for (const r of ROADS) { drawLine(r, 52, '#cbb27f'); drawLine(r, 40, '#e8d5a3'); }
  // causeway + marsh: dry sand track, or flooded blue with warning posts
  const flooded = tideHigh();
  for (const [line, label] of [[CAUSEWAY, 'CAUSEWAY'], [MARSH, 'MARSH SHORTCUT']]) {
    if (flooded) {
      drawLine(line, 92, 'rgba(53,152,189,0.92)');
      drawLine(line, 92, 'rgba(255,255,255,0.25)', [4, 26]);
    } else {
      drawLine(line, 48, '#d9bd85'); drawLine(line, 36, '#f0dcab');
    }
    const mid = line[1];
    text(flooded ? `${label} FLOODED` : label, mid[0] - camX, mid[1] - 52 - camY, 17,
         flooded ? '#bfe9ff' : '#7a5a26', 'center');
  }
  // district labels
  for (const d of DISTRICTS) text(d.name.toUpperCase(), d.label[0] - camX, d.label[1] - camY, 25, 'rgba(60,80,40,0.55)', 'center');
  // flowers, rocks, shells
  for (const f of flowers) {
    const x = f.x - camX, y = f.y - camY;
    if (x < -10 || y < -10 || x > W + 10 || y > H + 10 || isWater(f.x, f.y)) continue;
    ctx.fillStyle = f.c; ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  for (const r of rocks) {
    const x = r.x - camX, y = r.y - camY;
    if (x < -40 || y < -40 || x > W + 40 || y > H + 40 || isWater(r.x, r.y)) continue;
    ctx.fillStyle = '#a89a86'; ctx.beginPath(); ctx.arc(x, y, r.s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c4b8a2'; ctx.beginPath(); ctx.arc(x - r.s * 0.3, y - r.s * 0.3, r.s * 0.55, 0, Math.PI * 2); ctx.fill();
  }
  for (const sh of shells) {
    if (sh.got) continue;
    const x = sh.x - camX, y = sh.y - camY;
    if (x < -20 || y < -20 || x > W + 20 || y > H + 20 || isWater(sh.x, sh.y)) continue;
    ctx.fillStyle = '#fff3f8'; ctx.beginPath(); ctx.arc(x, y, 7, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#e58bb1'; ctx.lineWidth = 2; ctx.stroke();
  }
  // houses
  for (const hs of houses) {
    const x = hs.x - camX, y = hs.y - camY;
    if (x < -90 || y < -90 || x > W + 90 || y > H + 90 || isWater(hs.x, hs.y)) continue;
    if (LANDMARKS.some(l => dist(hs.x, hs.y, l.x, l.y) < 150)) continue;
    ctx.fillStyle = 'rgba(0,0,0,0.16)'; rr(x - hs.w / 2 + 5, y - hs.h / 2 + 8, hs.w, hs.h, 7); ctx.fill();
    ctx.fillStyle = '#fff6e3'; rr(x - hs.w / 2, y - hs.h / 2, hs.w, hs.h, 7); ctx.fill();
    ctx.fillStyle = hs.roof;
    ctx.beginPath(); ctx.moveTo(x - hs.w / 2 - 5, y - hs.h / 2 + 6); ctx.lineTo(x, y - hs.h / 2 - 22);
    ctx.lineTo(x + hs.w / 2 + 5, y - hs.h / 2 + 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7a5a33'; ctx.fillRect(x - 7, y + 2, 14, hs.h / 2 - 2);
    ctx.fillStyle = '#bfe3f2'; ctx.fillRect(x - hs.w / 2 + 9, y - 6, 13, 13); ctx.fillRect(x + hs.w / 2 - 22, y - 6, 13, 13);
  }
  // trees
  for (const tr of trees) {
    const x = tr.x - camX, y = tr.y - camY;
    if (x < -50 || y < -50 || x > W + 50 || y > H + 50 || isWater(tr.x, tr.y)) continue;
    if (isRoad(tr.x, tr.y)) continue;
    ctx.fillStyle = '#7a5a33'; ctx.fillRect(x - 4, y, 8, 18 * tr.s);
    if (tr.pine) {
      ctx.fillStyle = '#2e7d4f';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.moveTo(x - (30 - i * 7) * tr.s, y + 4 - i * 17 * tr.s);
        ctx.lineTo(x, y - 34 * tr.s - i * 15 * tr.s); ctx.lineTo(x + (30 - i * 7) * tr.s, y + 4 - i * 17 * tr.s);
        ctx.closePath(); ctx.fill();
      }
    } else {
      ctx.fillStyle = '#3f9e57'; ctx.beginPath(); ctx.arc(x, y - 16 * tr.s, 27 * tr.s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#57bb6e'; ctx.beginPath(); ctx.arc(x - 11 * tr.s, y - 26 * tr.s, 17 * tr.s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e0483e';
      ctx.beginPath(); ctx.arc(x + 9, y - 12, 3.6, 0, Math.PI * 2); ctx.arc(x - 13, y - 20, 3.6, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawLandmark(lm) {
  const x = lm.x - camX, y = lm.y - camY;
  if (x < -190 || y < -230 || x > W + 190 || y > H + 190) return;
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.ellipse(x + 8, y + 44, 78, 20, 0, 0, Math.PI * 2); ctx.fill();
  const wall = '#fff6e3';
  if (lm.kind === 'lighthouse') {
    for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? '#e0483e' : '#ffffff'; ctx.fillRect(x - 26 + i * 2, y + 38 - (i + 1) * 34, 52 - i * 4, 34); }
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(x, y - 140, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,225,130,0.35)';
    ctx.beginPath(); ctx.moveTo(x, y - 140); ctx.lineTo(x + 210, y - 185 + Math.sin(state.t) * 26); ctx.lineTo(x + 210, y - 95 + Math.sin(state.t) * 26); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#33414f'; ctx.beginPath(); ctx.moveTo(x - 24, y - 152); ctx.lineTo(x, y - 182); ctx.lineTo(x + 24, y - 152); ctx.closePath(); ctx.fill();
  } else if (lm.kind === 'windmill') {
    ctx.fillStyle = wall; ctx.beginPath(); ctx.moveTo(x - 38, y + 44); ctx.lineTo(x - 22, y - 74); ctx.lineTo(x + 22, y - 74); ctx.lineTo(x + 38, y + 44); ctx.closePath(); ctx.fill();
    ctx.fillStyle = lm.roof; ctx.beginPath(); ctx.moveTo(x - 30, y - 72); ctx.lineTo(x, y - 108); ctx.lineTo(x + 30, y - 72); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(x, y - 62); ctx.rotate(state.t * 0.55);
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); rr(6, -11, 88, 22, 9); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = '#7a5a33'; ctx.fillRect(x - 11, y + 8, 22, 36);
  } else if (lm.kind === 'observ') {
    ctx.fillStyle = wall; rr(x - 58, y - 30, 116, 74, 10); ctx.fill();
    ctx.fillStyle = lm.roof; ctx.beginPath(); ctx.arc(x, y - 30, 52, Math.PI, 0); ctx.fill();
    ctx.save(); ctx.translate(x + 16, y - 66); ctx.rotate(-0.6);
    ctx.fillStyle = '#33414f'; rr(0, -11, 92, 22, 10); ctx.fill();
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(92, 0, 13, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#7a5a33'; ctx.fillRect(x - 12, y + 8, 24, 36);
  } else if (lm.kind === 'clock') {
    ctx.fillStyle = wall; rr(x - 34, y - 96, 68, 140, 8); ctx.fill();
    ctx.fillStyle = lm.roof; ctx.beginPath(); ctx.moveTo(x - 44, y - 94); ctx.lineTo(x, y - 148); ctx.lineTo(x + 44, y - 94); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y - 58, 27, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#33414f'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x, y - 58); ctx.lineTo(x + Math.cos(state.t * 0.4) * 18, y - 58 + Math.sin(state.t * 0.4) * 18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y - 58); ctx.lineTo(x, y - 76); ctx.stroke();
    ctx.fillStyle = '#7a5a33'; ctx.fillRect(x - 12, y + 8, 24, 36);
  } else if (lm.kind === 'fort') {
    ctx.fillStyle = '#b8ab90'; rr(x - 86, y - 44, 172, 92, 8); ctx.fill();
    ctx.fillStyle = '#9a8f7d';
    for (let i = 0; i < 6; i++) ctx.fillRect(x - 86 + i * 30, y - 62, 18, 22);
    ctx.fillRect(x - 104, y - 78, 38, 126); ctx.fillRect(x + 66, y - 78, 38, 126);
    ctx.fillStyle = '#e0483e';
    ctx.beginPath(); ctx.moveTo(x, y - 62); ctx.lineTo(x, y - 116); ctx.lineTo(x + 46, y - 102); ctx.lineTo(x, y - 88); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5c5142'; rr(x - 17, y + 2, 34, 46, 14); ctx.fill();
  } else if (lm.kind === 'quarry') {
    ctx.fillStyle = '#c9b797'; ctx.beginPath(); ctx.ellipse(x, y + 26, 96, 44, 0, 0, Math.PI * 2); ctx.fill();
    const cols = ['#8fd0d8', '#c39bff', '#7fe0c3', '#ffb3d9'];
    for (let i = 0; i < 7; i++) {
      const cx = x - 62 + i * 21, ch = 44 + (i % 3) * 26;
      ctx.fillStyle = cols[i % 4];
      ctx.beginPath(); ctx.moveTo(cx - 13, y + 38); ctx.lineTo(cx, y + 38 - ch); ctx.lineTo(cx + 13, y + 38); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath(); ctx.moveTo(cx, y + 38 - ch); ctx.lineTo(cx + 6, y + 38); ctx.lineTo(cx, y + 38); ctx.closePath(); ctx.fill();
    }
  } else if (lm.kind === 'dock') {
    ctx.fillStyle = '#a97c50'; ctx.fillRect(x - 110, y + 6, 230, 26);
    ctx.fillStyle = '#8a5a33';
    for (let i = 0; i < 8; i++) ctx.fillRect(x - 104 + i * 30, y + 30, 9, 30);
    ctx.fillStyle = wall; rr(x - 52, y - 62, 104, 68, 9); ctx.fill();
    ctx.fillStyle = lm.roof; ctx.beginPath(); ctx.moveTo(x - 62, y - 58); ctx.lineTo(x, y - 100); ctx.lineTo(x + 62, y - 58); ctx.closePath(); ctx.fill();
    text('FERRY', x, y - 34, 19, '#33414f', 'center');
  } else if (lm.kind === 'temple') {
    ctx.fillStyle = '#c65b4e';
    ctx.fillRect(x - 66, y - 78, 15, 122); ctx.fillRect(x + 51, y - 78, 15, 122);
    rr(x - 88, y - 96, 176, 20, 8); ctx.fill(); rr(x - 72, y - 58, 144, 13, 6); ctx.fill();
    ctx.fillStyle = '#3f9e6b'; ctx.beginPath(); ctx.arc(x, y + 6, 40, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(x, y - 8, 12, 0, Math.PI * 2); ctx.fill();
  } else { // lodge / market / bazaar / bakery: hall with awning stalls
    ctx.fillStyle = wall; rr(x - 72, y - 44, 144, 88, 10); ctx.fill();
    ctx.fillStyle = lm.roof;
    ctx.beginPath(); ctx.moveTo(x - 84, y - 40); ctx.lineTo(x, y - 96); ctx.lineTo(x + 84, y - 40); ctx.closePath(); ctx.fill();
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? '#ffffff' : lm.roof;
      ctx.fillRect(x - 72 + i * 36, y - 18, 36, 20);
    }
    ctx.fillStyle = '#7a5a33'; ctx.fillRect(x - 14, y + 6, 28, 38);
    ctx.fillStyle = '#bfe3f2'; ctx.fillRect(x - 58, y + 6, 24, 24); ctx.fillRect(x + 34, y + 6, 24, 24);
    const goods = ['#e0483e', '#ffd166', '#57bb6e', '#ff7fa5'];
    for (let i = 0; i < 8; i++) { ctx.fillStyle = goods[i % 4]; ctx.beginPath(); ctx.arc(x - 56 + i * 16, y + 52, 7, 0, Math.PI * 2); ctx.fill(); }
  }
  // name plate + stamp state
  const label = `${state.stamps.has(lm.id) ? '✓ ' : ''}${lm.name}`;
  ctx.font = '700 17px system-ui, sans-serif';
  const tw = ctx.measureText(label).width + 22;
  panel(x - tw / 2, y + 58, tw, 27, 'rgba(20,34,48,0.78)');
  text(label, x, y + 72, 17, state.stamps.has(lm.id) ? '#9be7a8' : '#ffffff', 'center');
}

function drawVehicle(v, x, y, ridden) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.ellipse(4, 20, 40, 11, 0, 0, Math.PI * 2); ctx.fill();
  if (v.id === 'boat') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(-14, -78); ctx.lineTo(-14, -2); ctx.lineTo(-62, -2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#bfe9ff';
    ctx.beginPath(); ctx.moveTo(-14, -78); ctx.lineTo(-14, -2); ctx.lineTo(30, -2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e0483e';
    ctx.beginPath(); ctx.moveTo(-14, -78); ctx.lineTo(-14, -58); ctx.lineTo(14, -68); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5c4025'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-14, -80); ctx.lineTo(-14, 6); ctx.stroke();
    ctx.fillStyle = '#8a5a33';
    ctx.beginPath(); ctx.moveTo(-68, 0); ctx.lineTo(68, 0); ctx.lineTo(44, 34); ctx.lineTo(-44, 34); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a97c50'; ctx.fillRect(-68, -6, 136, 10);
  } else if (v.id === 'cart') {
    ctx.fillStyle = '#a97c50'; rr(-46, -8, 72, 30, 7); ctx.fill();
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(-24, -14, 17, 0, Math.PI * 2); ctx.arc(2, -16, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6b4a2a';
    ctx.beginPath(); ctx.arc(-30, 26, 14, 0, Math.PI * 2); ctx.arc(16, 26, 14, 0, Math.PI * 2); ctx.fill();
    // horse
    ctx.fillStyle = '#8a5a33'; rr(34, -16, 46, 26, 12); ctx.fill();
    ctx.beginPath(); ctx.moveTo(72, -14); ctx.lineTo(94, -34); ctx.lineTo(104, -24); ctx.lineTo(84, 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5c4025'; ctx.fillRect(42, 8, 8, 26); ctx.fillRect(66, 8, 8, 26);
    ctx.fillStyle = '#33414f'; ctx.beginPath(); ctx.arc(94, -28, 3.4, 0, Math.PI * 2); ctx.fill();
  } else { // bike / scooter
    ctx.strokeStyle = '#33414f'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(-30, 20, 17, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(32, 20, 17, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = v.color; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-30, 20); ctx.lineTo(-4, -8); ctx.lineTo(28, -6); ctx.lineTo(32, 20);
    ctx.moveTo(-4, -8); ctx.lineTo(2, 20); ctx.stroke();
    if (v.id === 'scooter') { ctx.fillStyle = v.color; rr(-16, -20, 46, 20, 10); ctx.fill(); }
    ctx.fillStyle = '#33414f'; rr(-22, -18, 26, 9, 4); ctx.fill(); // saddle
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(36, -12, 6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  if (!ridden) {
    ctx.font = '700 15px system-ui, sans-serif';
    const tw = ctx.measureText(v.name).width + 20;
    panel(x - tw / 2, y - 92, tw, 25, 'rgba(20,34,48,0.75)');
    text(v.name, x, y - 79, 15, '#ffe9a8', 'center');
  }
}

function drawPerson(x, y, opts) {
  const { hue = 200, hat = '#ffd166', parcel = false, phase = 0, dir = 1, name = '' } = opts;
  const bob = Math.abs(Math.sin(phase)) * 3;
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(x, y + 30, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
  // legs
  ctx.strokeStyle = '#33414f'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 6, y + 12 - bob); ctx.lineTo(x - 6 + Math.sin(phase) * 9, y + 30); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 7, y + 12 - bob); ctx.lineTo(x + 7 - Math.sin(phase) * 9, y + 30); ctx.stroke();
  // body
  ctx.fillStyle = `hsl(${hue} 65% 52%)`; rr(x - 15, y - 16 - bob, 30, 32, 11); ctx.fill();
  // arms
  ctx.strokeStyle = `hsl(${hue} 65% 44%)`; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(x - 14, y - 8 - bob); ctx.lineTo(x - 22, y + 10 - bob + Math.sin(phase) * 5); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 14, y - 8 - bob); ctx.lineTo(x + 22, y + 10 - bob - Math.sin(phase) * 5); ctx.stroke();
  // head + hat
  ctx.fillStyle = '#f2c79b'; ctx.beginPath(); ctx.arc(x, y - 30 - bob, 15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = hat;
  ctx.beginPath(); ctx.arc(x, y - 36 - bob, 16, Math.PI, 0); ctx.fill();
  ctx.fillRect(x - 20, y - 38 - bob, 40, 6);
  ctx.fillStyle = '#26313d';
  ctx.beginPath(); ctx.arc(x + dir * 5 - 5, y - 30 - bob, 2.4, 0, Math.PI * 2);
  ctx.arc(x + dir * 5 + 5, y - 30 - bob, 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#26313d'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(x + dir * 4, y - 25 - bob, 5, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  if (parcel) {
    ctx.fillStyle = '#d9a05b'; rr(x + 12, y - 14 - bob, 26, 22, 4); ctx.fill();
    ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x + 25, y - 14 - bob); ctx.lineTo(x + 25, y + 8 - bob); ctx.stroke();
    text('✉', x + 25, y - 3 - bob, 15, '#7a4a1e', 'center');
  }
  if (name) text(name, x, y - 58 - bob, 14, '#ffffff', 'center');
}

// ---------- HUD ----------
function drawMinimap(x, y, w, h, big) {
  panel(x - 8, y - 30, w + 16, h + 40, 'rgba(16,30,44,0.92)');
  text(big ? 'WAYFINDER ISLES — FULL MAP (M to close)' : 'MAP · dashed = your route', x + w / 2, y - 15, big ? 20 : 15, '#ffe9a8', 'center');
  const sx = w / WORLD.w, sy = h / WORLD.h;
  ctx.fillStyle = '#2b7ea6'; rr(x, y, w, h, 8); ctx.fill();
  for (const d of DISTRICTS) { ctx.fillStyle = d.color; ctx.fillRect(x + d.x * sx, y + d.y * sy, d.w * sx, d.h * sy); }
  ctx.fillStyle = '#3598bd';
  ctx.beginPath(); ctx.ellipse(x + BAY.x * sx, y + BAY.y * sy, BAY.rx * sx, BAY.ry * sy, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#e8d5a3'; ctx.lineWidth = big ? 5 : 3; ctx.lineCap = 'round';
  for (const r of ROADS) {
    ctx.beginPath();
    r.forEach(([px, py], i) => i ? ctx.lineTo(x + px * sx, y + py * sy) : ctx.moveTo(x + px * sx, y + py * sy));
    ctx.stroke();
  }
  // causeway state on map
  ctx.strokeStyle = tideHigh() ? '#7fd4ff' : '#f0dcab'; ctx.lineWidth = big ? 7 : 4;
  ctx.setLineDash(tideHigh() ? [6, 6] : []);
  ctx.beginPath();
  CAUSEWAY.forEach(([px, py], i) => i ? ctx.lineTo(x + px * sx, y + py * sy) : ctx.moveTo(x + px * sx, y + py * sy));
  ctx.stroke(); ctx.setLineDash([]);
  // route
  if (state.route.length > 1) {
    ctx.strokeStyle = '#ff4757'; ctx.lineWidth = big ? 6 : 4; ctx.setLineDash([10, 7]);
    ctx.beginPath();
    state.route.forEach(([px, py], i) => i ? ctx.lineTo(x + px * sx, y + py * sy) : ctx.moveTo(x + px * sx, y + py * sy));
    ctx.stroke(); ctx.setLineDash([]);
  }
  for (const lm of LANDMARKS) {
    const lx = x + lm.x * sx, ly = y + lm.y * sy;
    ctx.fillStyle = state.stamps.has(lm.id) ? '#57bb6e' : '#ffffff';
    ctx.beginPath(); ctx.arc(lx, ly, big ? 8 : 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#33414f'; ctx.lineWidth = 2; ctx.stroke();
    if (big) text(lm.name, lx, ly - 18, 16, '#ffffff', 'center');
  }
  const tgt = questTarget();
  if (tgt) {
    const tx = x + tgt.x * sx, ty = y + tgt.y * sy;
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(tx, ty, (big ? 13 : 9) + Math.sin(state.t * 5) * 2.5, 0, Math.PI * 2); ctx.fill();
    text(state.stage === 'pickup' ? '!' : '✉', tx, ty + 1, big ? 19 : 14, '#7a4a1e', 'center');
  }
  // player arrow
  const px = x + player.x * sx, py = y + player.y * sy;
  ctx.fillStyle = '#ff4757';
  ctx.beginPath(); ctx.moveTo(px, py - 11); ctx.lineTo(px - 8, py + 8); ctx.lineTo(px + 8, py + 8); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
  if (big) {
    text(`Causeway: ${tideHigh() ? 'FLOODED — sail or wait for low tide' : 'DRY — walk, bike or cart across'} · Marsh shortcut: ${tideHigh() ? 'flooded' : 'dry'}`,
         x + w / 2, y + h + 22, 17, tideHigh() ? '#bfe9ff' : '#c8f2c8', 'center');
  }
}

function drawHUD() {
  const q = QUESTS[state.quest];
  // top-left: title + wallet
  panel(14, 12, 330, 86);
  text('WAYFINDER ISLES', 30, 36, 24, '#ffe9a8');
  text('the tide redraws your route', 30, 60, 15, '#bfe9ff', 'left', false);
  text(`Coins ${state.coins} · Stamps ${state.stamps.size}/12 · Shells ${state.shellsGot}/30`, 30, 82, 15.5, '#ffffff');
  // top-center: tide gauge
  panel(462, 12, 356, 86);
  const lvl = tideLevel();
  text(`${tideLabel()}  ·  causeway ${tideHigh() ? 'FLOODED' : 'DRY'}`, 640, 34, 19, tideHigh() ? '#7fd4ff' : '#c8f2c8', 'center');
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; rr(486, 50, 308, 16, 8); ctx.fill();
  const grad = ctx.createLinearGradient(486, 0, 794, 0);
  grad.addColorStop(0, '#57bb6e'); grad.addColorStop(0.55, '#ffd166'); grad.addColorStop(1, '#3598bd');
  ctx.fillStyle = grad; rr(486, 50, 308 * Math.max(0.04, lvl), 16, 8); ctx.fill();
  ctx.strokeStyle = '#ff4757'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(486 + 308 * 0.55, 46); ctx.lineTo(486 + 308 * 0.55, 70); ctx.stroke();
  const mins = Math.floor(secondsToFlood() / 60), secs = Math.floor(secondsToFlood() % 60);
  text(tideHigh() ? 'Sail the bay, or wait for the ebb'
                  : `Floods in ${mins}:${String(secs).padStart(2, '0')} — cross dry while you can`,
       640, 84, 14.5, '#ffffff', 'center', false);
  // minimap top-right
  drawMinimap(964, 44, 288, 204, false);
  // quest panel left
  panel(14, 112, 330, 168);
  if (q) {
    const from = landmarkById[q.from], to = landmarkById[q.to], tgt = questTarget();
    text(`TASK ${state.quest + 1}/9 · ${state.stage === 'pickup' ? 'COLLECT' : 'DELIVER'}`, 30, 136, 18, '#ffd166');
    text(state.stage === 'pickup' ? `Collect: ${q.item}` : `Carrying: ${q.item} ✉`, 30, 162, 18, '#ffffff');
    text(`${from.name}  →  ${to.name}`, 30, 186, 15.5, '#bfe9ff', 'left', false);
    const d = Math.round(dist(player.x, player.y, tgt.x, tgt.y) / 10);
    text(`Gold marker: ${tgt.name} · ${d} m`, 30, 210, 15.5, '#ffffff', 'left', false);
    if (state.stage === 'deliver') {
      const left = Math.max(0, state.par - state.questTime);
      text(left > 0 ? `Speed bonus window: ${Math.ceil(left)}s` : 'Speed bonus gone — still pays full fare',
           30, 234, 15, left > 0 ? '#9be7a8' : '#ffb3b3', 'left', false);
    } else text(`Reward ${q.reward} coins (+50% if speedy)`, 30, 234, 15, '#9be7a8', 'left', false);
    text(`Ride: ${player.vehicle ? player.vehicle.name : 'on foot'} · E interact/ride`, 30, 258, 14.5, '#d7e6f2', 'left', false);
  } else {
    text('ALL 9 TASKS DONE!', 30, 140, 20, '#9be7a8');
    text(`Coins ${state.coins} · stamps ${state.stamps.size}/12`, 30, 168, 16, '#ffffff', 'left', false);
    text('Free-roam the isles, or R to restart.', 30, 194, 15, '#bfe9ff', 'left', false);
  }
  // passport strip under quest panel
  panel(14, 292, 330, 112);
  text('PASSPORT — visit all 12 landmarks', 30, 312, 14.5, '#ffe9a8');
  LANDMARKS.forEach((lm, i) => {
    const sx = 30 + (i % 6) * 52, sy = 326 + Math.floor(i / 6) * 38;
    const got = state.stamps.has(lm.id);
    ctx.fillStyle = got ? '#57bb6e' : 'rgba(255,255,255,0.16)';
    rr(sx, sy, 46, 30, 7); ctx.fill();
    text(got ? '✓' : '·', sx + 23, sy + 10, 15, '#ffffff', 'center');
    text(lm.stamp, sx + 23, sy + 24, 10.5, got ? '#eaffea' : '#9fb6c6', 'center');
  });
  // feats / log panel right under minimap
  panel(964, 262, 288, 128);
  text(`FEATS ${state.feats.size}/9 · press Q`, 980, 284, 15, '#ffe9a8');
  FEATS.slice(0, 4).forEach((f, i) => {
    const done = state.feats.has(f);
    text(`${done ? '✓' : '○'} ${f}`, 980, 308 + i * 21, 13.5, done ? '#9be7a8' : '#c9d8e4', 'left', false);
  });
  if (state.logOpen) {
    panel(340, 150, 600, 470, 'rgba(14,26,40,0.96)');
    text('COURIER LOG — 12 landmarks × 9 tasks × 4 rides = 432 journeys', 640, 186, 20, '#ffe9a8', 'center');
    QUESTS.forEach((qq, i) => {
      const done = i < state.quest, cur = i === state.quest;
      text(`${done ? '✓' : cur ? '▶' : '○'} ${i + 1}. ${qq.item}: ${landmarkById[qq.from].name} → ${landmarkById[qq.to].name} (${qq.reward}c)`,
           380, 224 + i * 30, 16.5, done ? '#9be7a8' : cur ? '#ffd166' : '#d7e6f2', 'left', false);
    });
    FEATS.forEach((f, i) => {
      text(`${state.feats.has(f) ? '✓' : '○'} ${f}`, 380 + (i % 2) * 300, 510 + Math.floor(i / 2) * 24, 14,
           state.feats.has(f) ? '#9be7a8' : '#9fb6c6', 'left', false);
    });
  }
  // dialogue + toast + controls
  if (state.dialogueT > 0 && state.dialogue) {
    panel(240, H - 118, 800, 52, 'rgba(255,250,235,0.96)');
    text(state.dialogue, 640, H - 92, 17.5, '#33414f', 'center', false);
  }
  if (state.toastT > 0 && state.toast) {
    ctx.font = '700 17px system-ui, sans-serif';
    const tw = Math.min(980, ctx.measureText(state.toast).width + 44);
    panel(640 - tw / 2, H - 168, tw, 40, 'rgba(122,74,30,0.94)');
    text(state.toast, 640, H - 148, 17, '#fff6e3', 'center');
  }
  panel(14, H - 52, 640, 40, 'rgba(20,34,48,0.82)');
  text('WASD/arrows move · Shift sprint · E collect/deliver/ride · Click = waypoint · M map · Q log · Space bell',
       28, H - 32, 14.5, '#d7e6f2', 'left', false);
  // stamina
  if (!player.vehicle) {
    ctx.fillStyle = 'rgba(255,255,255,0.2)'; rr(14, H - 66, 150, 9, 5); ctx.fill();
    ctx.fillStyle = '#57bb6e'; rr(14, H - 66, 150 * player.stamina, 9, 5); ctx.fill();
  }
  // interact prompt
  const tgt = questTarget();
  let prompt = '';
  if (tgt && dist(player.x, player.y, tgt.x, tgt.y) < 200)
    prompt = state.stage === 'pickup' ? `E — collect ${QUESTS[state.quest].item}` : `E — deliver ${QUESTS[state.quest].item}`;
  else if (player.vehicle) prompt = `E — park the ${player.vehicle.name}`;
  else { const v = nearVehicle(); if (v) prompt = `E — ride the ${v.name}`; }
  if (prompt && state.mode === 'play') {
    ctx.font = '700 19px system-ui, sans-serif';
    const tw = ctx.measureText(prompt).width + 40;
    panel(640 - tw / 2, 112, tw, 42, 'rgba(255,209,102,0.97)');
    text(prompt, 640, 133, 19, '#5c3d10', 'center');
  }
}

function drawRouteAndMarkers() {
  if (state.route.length > 1) {
    drawLine(state.route, 11, 'rgba(255,255,255,0.75)');
    drawLine(state.route, 6.5, '#ff4757', [20, 15]);
  }
  const tgt = questTarget();
  if (tgt && state.mode === 'play') {
    const x = tgt.x - camX, y = tgt.y - camY;
    const pulse = 1 + Math.sin(state.t * 5) * 0.14;
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(x, y + 6, 62 * pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.moveTo(x, y - 128); ctx.lineTo(x - 21, y - 168); ctx.lineTo(x + 21, y - 168); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - 188, 23, 0, Math.PI * 2); ctx.fill();
    text(state.stage === 'pickup' ? '!' : '✉', x, y - 187, 26, '#7a4a1e', 'center');
  }
  if (state.waypoint) {
    const x = state.waypoint.x - camX, y = state.waypoint.y - camY;
    ctx.strokeStyle = '#7fd4ff'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(x, y, 20 + Math.sin(state.t * 6) * 4, 0, Math.PI * 2); ctx.stroke();
    text('⚑', x, y - 30, 26, '#bfe9ff', 'center');
  }
}

function render() {
  drawWorld();
  drawRouteAndMarkers();
  for (const lm of LANDMARKS) drawLandmark(lm);
  for (const v of vehicles) if (!v.ridden) drawVehicle(v, v.x - camX, v.y - camY, false);
  const sorted = [...npcs].sort((a, b) => a.y - b.y);
  for (const n of sorted) {
    const x = n.x - camX, y = n.y - camY;
    if (x < -60 || y < -90 || x > W + 60 || y > H + 60 || isWater(n.x, n.y)) continue;
    drawPerson(x, y, { hue: n.hue, hat: `hsl(${(n.hue + 140) % 360} 70% 62%)`, phase: state.t * 7 + n.hue, name: n.name });
  }
  // player (+ ride underneath)
  const px = player.x - camX, py = player.y - camY;
  if (player.vehicle) drawVehicle(player.vehicle, px, py + 6, true);
  drawPerson(px, py - (player.vehicle ? 16 : 0),
             { hue: 8, hat: '#ffd166', parcel: state.parcel, phase: player.walkPhase, dir: player.dir, name: 'YOU · courier' });
  drawHUD();
  if (state.mapOpen) {
    ctx.fillStyle = 'rgba(10,22,34,0.72)'; ctx.fillRect(0, 0, W, H);
    drawMinimap(150, 96, 980, 600, true);
  }
  if (state.mode === 'title') {
    ctx.fillStyle = 'rgba(12,28,44,0.55)'; ctx.fillRect(0, 0, W, H);
    panel(290, 128, 700, 520, 'rgba(16,34,52,0.95)');
    text('WAYFINDER ISLES', 640, 196, 54, '#ffe9a8', 'center');
    text('The tide redraws your route.', 640, 244, 26, '#7fd4ff', 'center');
    const lines = [
      'An open-world courier game: 6 districts, 12 landmarks,',
      '9 delivery tasks, 4 rides — bike, scooter, horse cart, tide boat.',
      '',
      'Twice a day the sea floods the causeway and the marsh shortcut.',
      'Your dashed route redraws itself: sail, detour, or wait for the ebb.',
      '',
      'Collect parcels, stamp all 12 landmarks, find 30 shells,',
      'and light the Sunmarket festival lanterns.',
      '',
      'WASD move · E collect / deliver / ride · Click waypoint · M map',
    ];
    lines.forEach((l, i) => text(l, 640, 296 + i * 27, 19, '#eaf4fb', 'center', false));
    panel(470, 560, 340, 58, 'rgba(255,209,102,0.97)');
    text('▶  START DELIVERING', 640, 589, 24, '#5c3d10', 'center');
  }
  if (state.mode === 'win') {
    ctx.fillStyle = 'rgba(40,24,60,0.45)'; ctx.fillRect(0, 0, W, H);
    // festival lanterns
    for (let i = 0; i < 26; i++) {
      const lx = 60 + i * 47, ly = 66 + Math.sin(state.t * 2 + i) * 9;
      ctx.fillStyle = ['#ffd166', '#ff7fa5', '#7fd4ff', '#9be7a8'][i % 4];
      ctx.beginPath(); ctx.ellipse(lx, ly, 15, 20, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx, ly - 20); ctx.stroke();
    }
    panel(340, 170, 600, 430, 'rgba(24,20,52,0.95)');
    text('🏮 FESTIVAL LIT! 🏮', 640, 232, 42, '#ffe9a8', 'center');
    text('All 9 deliveries done — Wayfinder of the Isles', 640, 282, 21, '#bfe9ff', 'center');
    const stats = [
      `Coins earned: ${state.coins}`,
      `Passport stamps: ${state.stamps.size}/12 landmarks`,
      `Shells found: ${state.shellsGot}/30`,
      `Feats: ${state.feats.size}/9 · Rides tried: ${state.ridesTried.size}/4`,
      `Speed bonuses: ${state.bonuses}`,
      '',
      'Keep free-roaming (M for the map), or press R to restart.',
    ];
    stats.forEach((l, i) => text(l, 640, 336 + i * 34, 20, '#eaf4fb', 'center', false));
  }
}

// ---------- screenshot staging (real gameplay states, frozen) ----------
function stageShot(name) {
  state.mode = 'play';
  if (name === 'cover') {
    // On the courier bike at Sunmarket, parcel aboard, route to the Lighthouse,
    // tide rising toward the flood — map, character, route, landmarks, task.
    state.quest = 1; state.stage = 'deliver'; state.parcel = true; state.questTime = 12; state.par = 80;
    state.coins = 90; state.shellsGot = 7;
    ['bazaar', 'bakery', 'fish', 'clock'].forEach(id => state.stamps.add(id));
    state.feats.add('First delivery');
    const bike = vehicles.find(v => v.id === 'bike');
    player.vehicle = bike; bike.ridden = true; state.ridesTried.add('bike');
    player.x = 1560; player.y = 1330; player.dir = -1;
    state.tideClock = TIDE_CYCLE * 0.19;
    say('Task 2/9: Keeper Bram — the beam must not go dark tonight. Lamp oil to the Lighthouse!');
    toast('TIDE RISING — causeway floods soon, route redrawn on your map');
  } else if (name === 'boat') {
    // High tide: causeway under water, sailing the bay to Old Fort Isle.
    state.quest = 7; state.stage = 'deliver'; state.parcel = true; state.questTime = 20; state.par = 95;
    state.coins = 640; state.shellsGot = 19;
    LANDMARKS.slice(0, 10).forEach(l => state.stamps.add(l.id));
    ['First delivery', '6 passport stamps', 'Sailor (cross by boat)'].forEach(f => state.feats.add(f));
    const boat = vehicles.find(v => v.id === 'boat');
    player.vehicle = boat; boat.ridden = true;
    ['bike', 'scooter', 'boat'].forEach(id => state.ridesTried.add(id));
    player.x = 2760; player.y = 2040; player.dir = 1;
    state.tideClock = TIDE_CYCLE * 0.5; // peak high tide
    say('Task 8/9: signal flags for Old Fort Isle — the causeway is flooded, so we sail!');
    toast('HIGH TIDE — causeway FLOODED, route redrawn across the bay');
  } else if (name === 'pickup') {
    // On foot at the Observatory collecting star charts, passport half full.
    state.quest = 3; state.stage = 'pickup'; state.parcel = false;
    state.coins = 285; state.shellsGot = 12;
    ['bazaar', 'bakery', 'temple', 'lodge', 'fish', 'lighthouse'].forEach(id => state.stamps.add(id));
    ['First delivery', '6 passport stamps', 'Tide walker (cross causeway dry)'].forEach(f => state.feats.add(f));
    player.x = 420; player.y = 600; player.dir = 1;
    state.tideClock = TIDE_CYCLE * 0.08; // low tide
    say('Task 4/9: collect the star charts at Pinewood Lodge — Professor Alba charts a comet at dusk!');
    toast('LOW TIDE — causeway + marsh shortcut dry');
  } else if (name === 'map') {
    // Festival won; full map + passport + feats over the isles.
    state.quest = 9; state.stage = 'pickup'; state.parcel = false; state.mode = 'win'; state.finished = true;
    state.coins = 1185; state.shellsGot = 30; state.bonuses = 4;
    LANDMARKS.forEach(l => state.stamps.add(l.id));
    FEATS.forEach(f => state.feats.add(f));
    ['bike', 'scooter', 'cart', 'boat'].forEach(id => state.ridesTried.add(id));
    player.x = 1700; player.y = 1380;
    state.tideClock = TIDE_CYCLE * 0.12;
    state.mapOpen = false;
    say('The Sunmarket festival lanterns are lit — all 9 deliveries done!');
    toast('FESTIVAL HERO — 12/12 stamps · 30/30 shells · 9/9 feats');
  }
  state.toastT = 99; state.dialogueT = 99;
  camX = clamp(player.x - W / 2, 0, WORLD.w - W);
  camY = clamp(player.y - H / 2, 0, WORLD.h - H);
  refreshRoute(true);
  
}

// ---------- scripted playthrough (?test=1) ----------
function runTests() {
  const results = [];
  const check = (name, ok) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name}`);
  startGame();
  check('game starts in play mode', state.mode === 'play');
  check('12 landmarks / 9 quests / 4 rides / 6 districts',
        LANDMARKS.length === 12 && QUESTS.length === 9 && VEHICLES.length === 4 && DISTRICTS.length === 6);
  // tide changes terrain + route
  state.tideClock = TIDE_CYCLE * 0.02;
  const dryRoute = findRoute(2400, 1900, landmarkById.fort.x, landmarkById.fort.y, false);
  check('low tide: causeway walkable to Old Fort Isle', dryRoute.length > 3 && !isWater(2720, 1980));
  state.tideClock = TIDE_CYCLE * 0.5;
  const wetRoute = findRoute(2400, 1900, landmarkById.fort.x, landmarkById.fort.y, false);
  const sailRoute = findRoute(2520, 2020, landmarkById.fort.x, landmarkById.fort.y, true);
  check('high tide: causeway flooded, foot route gone', isWater(2720, 1980) && wetRoute.length === 0);
  check('high tide: boat route across the bay exists', sailRoute.length > 3);
  state.tideClock = TIDE_CYCLE * 0.02; // stay dry for the full playthrough
  // ride the bike
  const bike = vehicles.find(v => v.id === 'bike');
  player.x = bike.x; player.y = bike.y;
  interact();
  check('enter courier bike with E', player.vehicle?.id === 'bike');
  interact();
  check('park bike with E', player.vehicle === null);
  // autopilot: follow the drawn route, interact at each gold marker, all 9 tasks
  let steps = 0, lastQuest = -1, stuck = 0, lx = player.x, ly = player.y;
  while (state.mode === 'play' && steps++ < 60000) {
    const tgt = questTarget();
    if (tgt && dist(player.x, player.y, tgt.x, tgt.y) < 190) { interact(); continue; }
    update(0.03);
    if (steps % 200 === 0) {
      if (dist(player.x, player.y, lx, ly) < 6) stuck++; else stuck = 0;
      lx = player.x; ly = player.y;
      if (stuck > 4) break;
    }
    if (state.quest !== lastQuest) { lastQuest = state.quest; }
  }
  check(`autopilot completes all 9 deliveries (quest=${state.quest} stage=${state.stage} mode=${state.mode} steps=${steps} pos=${Math.round(player.x)},${Math.round(player.y)} route=${state.route.length} tgt=${questTarget()?.name})`,
        state.quest >= 9 && state.mode === 'win');
  check(`coins earned (${state.coins})`, state.coins > 500);
  check(`passport stamps collected (${state.stamps.size}/12)`, state.stamps.size >= 9);
  check('festival feat unlocked', state.feats.has('Festival hero (9 deliveries)'));
  const passed = results.filter(r => r.startsWith('PASS')).length;
  const summary = `TEST ${passed}/${results.length} PASS`;
  document.title = summary;
  const el = document.getElementById('status');
  if (el) el.textContent = summary + ' :: ' + results.join(' | ');
  window.__test = { summary, results };
  console.log(summary, results);
}

// ---------- boot ----------
if (SHOT) stageShot(SHOT);
else if (TEST) runTests();
else { camX = clamp(player.x - W / 2, 0, WORLD.w - W); camY = clamp(player.y - H / 2, 0, WORLD.h - H); refreshRoute(true); }
render();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!SHOT && !TEST) { update(dt); render(); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
