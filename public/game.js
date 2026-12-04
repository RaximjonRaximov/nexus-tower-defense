// NEXUS // Tower Defense - client game engine
(() => {
  'use strict';
  const TILE = 44;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const $ = id => document.getElementById(id);

  let TOWERS = {}, ENEMIES = {}, MAX_LEVEL = 3;
  let map, pathPts = [], pathTiles = new Set();
  let state;
  let audio;

  // ---------- Audio (Web Audio synth) ----------
  function beep(freq, dur = 0.06, type = 'square', vol = 0.04) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(vol, audio.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
      o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
    } catch (_) {}
  }

  // ---------- Setup ----------
  async function boot() {
    const [t, e, m] = await Promise.all([fetch('/api/towers'), fetch('/api/enemies'), fetch('/api/maps')].map(p => p.then(r => r.json())));
    MAX_LEVEL = t.maxLevel;
    t.towers.forEach(x => TOWERS[x.id] = x);
    e.enemies.forEach(x => ENEMIES[x.id] = x);
    $('map-select').innerHTML = m.maps.map(x => `<option value="${x.id}">${x.name} (${x.difficulty})</option>`).join('');
    renderShop();
    await loadMap(m.maps[0].id);
    requestAnimationFrame(loop);
  }

  async function loadMap(id) {
    map = await (await fetch(`/api/maps/${id}`)).json();
    canvas.width = map.cols * TILE; canvas.height = map.rows * TILE;
    pathPts = map.path.map(([c, r]) => ({ x: c * TILE + TILE / 2, y: r * TILE + TILE / 2 }));
    pathTiles = new Set();
    for (let i = 1; i < map.path.length; i++) {
      const [c1, r1] = map.path[i - 1], [c2, r2] = map.path[i];
      for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++)
        for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) pathTiles.add(`${c},${r}`);
    }
    resetState();
  }

  function resetState() {
    state = { gold: map.startGold, lives: map.lives, wave: 0, score: 0, towers: [], enemies: [], bullets: [], particles: [],
      spawnQueue: [], waveActive: false, selectedType: null, selectedTower: null, hover: null, speed: 1, over: false, time: 0 };
    $('btn-wave').disabled = false;
    updateHud(); renderSelected(); renderShop();
  }

  // ---------- UI ----------
  function renderShop() {
    $('tower-list').innerHTML = Object.values(TOWERS).map((t, i) => `
      <div class="tower ${state && state.selectedType === t.id ? 'active' : ''} ${state && state.gold < t.cost ? 'locked' : ''}" data-id="${t.id}" style="--c:${t.color}">
        <div class="dot"></div>
        <div class="info"><b>${i + 1}. ${t.name}</b><br>${t.desc}<br>DMG ${t.damage} · RNG ${t.range}</div>
        <div class="cost">${t.cost}</div>
      </div>`).join('');
    document.querySelectorAll('.tower').forEach(el => el.onclick = () => selectType(el.dataset.id));
  }

  function selectType(id) {
    state.selectedType = state.selectedType === id ? null : id;
    state.selectedTower = null;
    renderShop(); renderSelected();
  }

  function renderSelected() {
    const t = state.selectedTower;
    const box = $('selected');
    if (!t) { box.className = 'card muted'; box.innerHTML = 'Click a placed tower to upgrade or sell it.'; return; }
    const def = TOWERS[t.type];
    const up = t.level < MAX_LEVEL ? def.upgrades[t.level - 1] : null;
    box.className = 'card';
    box.innerHTML = `<b style="color:${def.color}">${def.name}</b> · LVL ${t.level}
      <div class="row"><span>Damage</span><b>${t.damage}</b></div>
      <div class="row"><span>Range</span><b>${t.range}</b></div>
      <div class="row"><span>Kills</span><b>${t.kills}</b></div>
      <div class="btns">
        <button class="btn" id="btn-up" ${!up || state.gold < up.cost ? 'disabled' : ''}>${up ? `UPGRADE ${up.cost}` : 'MAX'}</button>
        <button class="btn primary" id="btn-sell">SELL ${Math.round(t.spent * 0.6)}</button>
      </div>`;
    if ($('btn-up')) $('btn-up').onclick = () => upgradeTower(t);
    $('btn-sell').onclick = () => sellTower(t);
  }

  function updateHud() {
    $('gold').textContent = state.gold; $('lives').textContent = state.lives;
    $('wave').textContent = state.wave; $('score').textContent = state.score;
  }

  function banner(text) {
    const b = $('banner'); b.textContent = text; b.classList.add('show');
    setTimeout(() => b.classList.remove('show'), 1400);
  }

  // ---------- Towers ----------
  function placeTower(c, r) {
    const def = TOWERS[state.selectedType];
    if (!def || state.gold < def.cost) return;
    if (pathTiles.has(`${c},${r}`) || state.towers.some(t => t.c === c && t.r === r)) return;
    state.gold -= def.cost;
    const t = { type: def.id, c, r, x: c * TILE + TILE / 2, y: r * TILE + TILE / 2, level: 1, damage: def.damage, range: def.range, cooldown: 0, kills: 0, spent: def.cost, angle: 0 };
    state.towers.push(t);
    burst(t.x, t.y, def.color, 14); beep(660, 0.08, 'triangle');
    updateHud(); renderShop();
  }

  function upgradeTower(t) {
    const up = TOWERS[t.type].upgrades[t.level - 1];
    if (!up || state.gold < up.cost) return;
    state.gold -= up.cost; t.spent += up.cost;
    t.level = up.toLevel; t.damage = up.stats.damage; t.range = up.stats.range;
    burst(t.x, t.y, '#ffffff', 20); beep(880, 0.12, 'sawtooth');
    updateHud(); renderSelected(); renderShop();
  }

  function sellTower(t) {
    state.gold += Math.round(t.spent * 0.6);
    state.towers = state.towers.filter(x => x !== t);
    state.selectedTower = null; burst(t.x, t.y, '#ffd60a', 16); beep(330, 0.1);
    updateHud(); renderSelected(); renderShop();
  }

  // ---------- Waves ----------
  async function startWave() {
    if (state.waveActive || state.over) return;
    state.wave++;
    const w = await (await fetch(`/api/waves/${state.wave}`)).json();
    let t = 0;
    w.groups.forEach(g => { for (let i = 0; i < g.count; i++) { state.spawnQueue.push({ type: g.type, at: t, hpScale: w.hpScale }); t += g.interval; } });
    state.spawnQueue.sort((a, b) => a.at - b.at);
    state.waveTime = 0; state.waveReward = 20 + state.wave * 5;
    state.waveActive = true; $('btn-wave').disabled = true;
    banner(w.boss ? `⚠ BOSS WAVE ${state.wave}` : `WAVE ${state.wave}`);
    beep(220, 0.3, 'sawtooth', 0.05);
    updateHud();
  }

  function spawn(q) {
    const def = ENEMIES[q.type];
    const hp = def.hp * q.hpScale;
    state.enemies.push({ type: q.type, hp, maxHp: hp, speed: def.speed, reward: def.reward, color: def.color, seg: 0, x: pathPts[0].x, y: pathPts[0].y, slow: 0, dist: 0 });
  }

  // ---------- Simulation ----------
  function update(dt) {
    state.time += dt;
    if (state.waveActive) {
      state.waveTime += dt;
      while (state.spawnQueue.length && state.spawnQueue[0].at <= state.waveTime) spawn(state.spawnQueue.shift());
    }

    // Enemies
    for (const e of state.enemies) {
      const spd = e.speed * TILE * (e.slow > 0 ? 0.5 : 1) * dt;
      e.slow = Math.max(0, e.slow - dt);
      let move = spd;
      while (move > 0 && e.seg < pathPts.length - 1) {
        const tgt = pathPts[e.seg + 1];
        const dx = tgt.x - e.x, dy = tgt.y - e.y, d = Math.hypot(dx, dy);
        if (d <= move) { e.x = tgt.x; e.y = tgt.y; e.seg++; move -= d; }
        else { e.x += dx / d * move; e.y += dy / d * move; move = 0; }
      }
      e.dist += spd;
      if (e.seg >= pathPts.length - 1) { e.leaked = true; state.lives -= e.type === 'titan' ? 5 : 1; beep(110, 0.2, 'square', 0.06); }
    }
    state.enemies = state.enemies.filter(e => !e.leaked && e.hp > 0);

    // Towers
    for (const t of state.towers) {
      const def = TOWERS[t.type];
      t.cooldown -= dt;
      const rangePx = t.range * TILE;
      let target = null;
      for (const e of state.enemies) {
        if (Math.hypot(e.x - t.x, e.y - t.y) <= rangePx && (!target || e.dist > target.dist)) target = e;
      }
      if (target) t.angle = Math.atan2(target.y - t.y, target.x - t.x);
      if (target && t.cooldown <= 0) {
        t.cooldown = 1 / def.fireRate;
        if (t.type === 'frost') {
          for (const e of state.enemies) if (Math.hypot(e.x - t.x, e.y - t.y) <= rangePx) { e.slow = 1.2; damage(e, t.damage, t); }
          state.particles.push({ ring: true, x: t.x, y: t.y, r: 4, max: rangePx, color: def.color, life: 0.4 });
        } else if (t.type === 'rail') {
          state.bullets.push({ beam: true, x1: t.x, y1: t.y, x2: target.x, y2: target.y, color: def.color, life: 0.15 });
          damage(target, t.damage, t); beep(1200, 0.05, 'sawtooth', 0.03);
        } else {
          state.bullets.push({ x: t.x, y: t.y, target, speed: t.type === 'cannon' ? 320 : 620, dmg: t.damage, splash: def.splash ? def.splash * TILE : 0, color: def.color, tower: t });
          if (t.type === 'pulse') beep(1400, 0.02, 'square', 0.015);
        }
      }
    }

    // Bullets
    for (const b of state.bullets) {
      if (b.beam) { b.life -= dt; continue; }
      if (!b.target || b.target.hp <= 0) { b.dead = true; continue; }
      const dx = b.target.x - b.x, dy = b.target.y - b.y, d = Math.hypot(dx, dy), step = b.speed * dt;
      if (d <= step) {
        b.dead = true;
        if (b.splash) {
          for (const e of state.enemies) if (Math.hypot(e.x - b.target.x, e.y - b.target.y) <= b.splash) damage(e, b.dmg, b.tower);
          burst(b.target.x, b.target.y, b.color, 18); beep(90, 0.12, 'triangle', 0.05);
        } else damage(b.target, b.dmg, b.tower);
      } else { b.x += dx / d * step; b.y += dy / d * step; }
    }
    state.bullets = state.bullets.filter(b => !b.dead && !(b.beam && b.life <= 0));

    // Particles
    for (const p of state.particles) {
      p.life -= dt;
      if (p.ring) p.r += (p.max / 0.4) * dt; else { p.x += p.vx * dt; p.y += p.vy * dt; }
    }
    state.particles = state.particles.filter(p => p.life > 0);

    // Wave end
    if (state.waveActive && !state.spawnQueue.length && !state.enemies.length) {
      state.waveActive = false; state.gold += state.waveReward; state.score += state.wave * 100;
      $('btn-wave').disabled = false; banner('WAVE CLEARED'); beep(523, 0.1, 'triangle'); setTimeout(() => beep(784, 0.15, 'triangle'), 110);
      renderShop();
    }
    if (state.lives <= 0 && !state.over) gameOver();
    updateHud();
  }

  function damage(e, amount, tower) {
    if (e.hp <= 0) return;
    e.hp -= amount;
    if (e.hp <= 0) {
      state.gold += e.reward; state.score += e.reward * 10;
      if (tower) tower.kills++;
      burst(e.x, e.y, e.color, e.type === 'titan' ? 40 : 10);
      if (state.selectedTower === tower) renderSelected();
    }
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 140;
      state.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, color, life: 0.3 + Math.random() * 0.4 });
    }
  }

  function gameOver() {
    state.over = true; state.lives = 0; state.waveActive = false; state.spawnQueue = [];
    $('btn-wave').disabled = true; beep(70, 0.6, 'sawtooth', 0.08);
    showBoard(true);
  }

  // ---------- Render ----------
  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // grid
    ctx.strokeStyle = 'rgba(0,240,255,0.05)';
    for (let c = 0; c <= map.cols; c++) { ctx.beginPath(); ctx.moveTo(c * TILE, 0); ctx.lineTo(c * TILE, canvas.height); ctx.stroke(); }
    for (let r = 0; r <= map.rows; r++) { ctx.beginPath(); ctx.moveTo(0, r * TILE); ctx.lineTo(canvas.width, r * TILE); ctx.stroke(); }
    // path
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,46,136,0.12)'; ctx.lineWidth = TILE * 0.85; strokePath();
    ctx.strokeStyle = 'rgba(255,46,136,0.7)'; ctx.lineWidth = 2; ctx.shadowColor = '#ff2e88'; ctx.shadowBlur = 12; strokePath(); ctx.shadowBlur = 0;
    // flowing dashes
    ctx.setLineDash([6, 18]); ctx.lineDashOffset = -state.time * 40; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; strokePath(); ctx.setLineDash([]);
    // core & portal
    const end = pathPts[pathPts.length - 1], start = pathPts[0];
    glowCircle(end.x, end.y, 14 + Math.sin(state.time * 4) * 2, '#00f0ff');
    glowCircle(start.x, start.y, 10, '#ff2e88');

    // hover preview
    if (state.hover && state.selectedType) {
      const { c, r } = state.hover, def = TOWERS[state.selectedType];
      const ok = !pathTiles.has(`${c},${r}`) && !state.towers.some(t => t.c === c && t.r === r) && state.gold >= def.cost;
      ctx.fillStyle = ok ? 'rgba(0,240,255,0.12)' : 'rgba(255,46,136,0.2)';
      ctx.fillRect(c * TILE, r * TILE, TILE, TILE);
      ctx.strokeStyle = ok ? def.color : '#ff2e88'; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.arc(c * TILE + TILE / 2, r * TILE + TILE / 2, def.range * TILE, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }

    // towers
    for (const t of state.towers) {
      const def = TOWERS[t.type];
      if (t === state.selectedTower) { ctx.strokeStyle = def.color; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.arc(t.x, t.y, t.range * TILE, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }
      ctx.fillStyle = '#0b0e22'; ctx.strokeStyle = def.color; ctx.lineWidth = 2; ctx.shadowColor = def.color; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.roundRect(t.x - 16, t.y - 16, 32, 32, 6); ctx.fill(); ctx.stroke();
      ctx.save(); ctx.translate(t.x, t.y); ctx.rotate(t.angle);
      ctx.fillStyle = def.color; ctx.fillRect(0, -3, t.type === 'rail' ? 20 : 14, 6);
      ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill(); ctx.restore(); ctx.shadowBlur = 0;
      for (let i = 0; i < t.level; i++) { ctx.fillStyle = '#ffd60a'; ctx.fillRect(t.x - 12 + i * 9, t.y + 12, 6, 3); }
    }

    // enemies
    for (const e of state.enemies) {
      const size = e.type === 'titan' ? 16 : e.type === 'tank' ? 11 : e.type === 'swarm' ? 6 : 8;
      glowCircle(e.x, e.y, size, e.slow > 0 ? '#9b8cff' : e.color);
      const w = size * 2.4;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(e.x - w / 2, e.y - size - 8, w, 4);
      ctx.fillStyle = e.hp / e.maxHp > 0.4 ? '#39ff14' : '#ff2e88'; ctx.fillRect(e.x - w / 2, e.y - size - 8, w * Math.max(0, e.hp / e.maxHp), 4);
    }

    // bullets
    for (const b of state.bullets) {
      if (b.beam) { ctx.strokeStyle = b.color; ctx.lineWidth = 3; ctx.shadowColor = b.color; ctx.shadowBlur = 16; ctx.globalAlpha = b.life / 0.15; ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke(); ctx.globalAlpha = 1; ctx.shadowBlur = 0; }
      else glowCircle(b.x, b.y, b.splash ? 5 : 3, b.color);
    }

    // particles
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2));
      if (p.ring) { ctx.strokeStyle = p.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.stroke(); }
      else { ctx.fillStyle = p.color; ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); }
    }
    ctx.globalAlpha = 1;
  }

  function strokePath() { ctx.beginPath(); pathPts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke(); }
  function glowCircle(x, y, r, color) { ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 14; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (state && !state.over) for (let i = 0; i < state.speed; i++) update(dt);
    if (state) render();
    requestAnimationFrame(loop);
  }

  // ---------- Leaderboard ----------
  async function showBoard(isGameOver) {
    $('modal-title').textContent = isGameOver ? `GAME OVER · WAVE ${state.wave} · ${state.score} PTS` : 'LEADERBOARD';
    $('submit-row').classList.toggle('hidden', !isGameOver || state.score === 0);
    const data = await (await fetch(`/api/scores?map=${map.id}`)).json();
    $('modal-body').innerHTML = `<table><tr><th>#</th><th>PILOT</th><th>WAVE</th><th>SCORE</th></tr>${data.scores.map((s, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(s.name)}</td><td>${s.wave}</td><td>${s.score}</td></tr>`).join('') || '<tr><td colspan="4">No runs yet on this map.</td></tr>'}</table>`;
    $('modal').classList.add('show');
  }
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  // ---------- Input ----------
  canvas.addEventListener('mousemove', e => {
    const r = canvas.getBoundingClientRect();
    state.hover = { c: Math.floor((e.clientX - r.left) / TILE), r: Math.floor((e.clientY - r.top) / TILE) };
  });
  canvas.addEventListener('mouseleave', () => state.hover = null);
  canvas.addEventListener('click', e => {
    const r = canvas.getBoundingClientRect();
    const c = Math.floor((e.clientX - r.left) / TILE), row = Math.floor((e.clientY - r.top) / TILE);
    const existing = state.towers.find(t => t.c === c && t.r === row);
    if (existing) { state.selectedTower = existing; state.selectedType = null; renderShop(); renderSelected(); return; }
    if (state.selectedType) placeTower(c, row);
    else { state.selectedTower = null; renderSelected(); }
  });
  window.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    const ids = Object.keys(TOWERS);
    if (e.key >= '1' && e.key <= String(ids.length)) selectType(ids[Number(e.key) - 1]);
    if (e.code === 'Space') { e.preventDefault(); startWave(); }
    if (e.key === 'Escape') { state.selectedType = null; state.selectedTower = null; renderShop(); renderSelected(); }
  });
  $('btn-wave').onclick = startWave;
  $('btn-speed').onclick = () => { state.speed = state.speed === 1 ? 2 : state.speed === 2 ? 3 : 1; $('btn-speed').textContent = `⏩ x${state.speed}`; };
  $('btn-board').onclick = () => showBoard(false);
  $('btn-close').onclick = () => $('modal').classList.remove('show');
  $('btn-restart').onclick = () => { $('modal').classList.remove('show'); resetState(); };
  $('map-select').onchange = e => loadMap(e.target.value);
  $('btn-submit').onclick = async () => {
    const name = $('player-name').value.trim();
    if (!name) return;
    const res = await fetch('/api/scores', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, score: state.score, wave: state.wave, map: map.id }) });
    const data = await res.json();
    $('submit-row').classList.add('hidden');
    if (res.ok) { banner(`RANK #${data.rank}`); showBoard(false); }
  };

  boot();
})();
