const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../server');
const { generateWave, upgradeCost, towerStats, pathLength, MAPS } = require('../src/game-data');

let server, base;
test.before(async () => {
  server = createApp().listen(0);
  await new Promise(r => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

test('health endpoint reports ok', async () => {
  const d = await (await fetch(`${base}/api/health`)).json();
  assert.equal(d.status, 'ok');
  assert.equal(d.maps, 3);
});

test('maps list and detail include path data', async () => {
  const list = await (await fetch(`${base}/api/maps`)).json();
  assert.equal(list.maps.length, 3);
  const m = await (await fetch(`${base}/api/maps/circuit`)).json();
  assert.ok(m.path.length > 2);
  assert.equal((await fetch(`${base}/api/maps/nope`)).status, 404);
});

test('towers expose upgrade costs and scaled stats', async () => {
  const d = await (await fetch(`${base}/api/towers`)).json();
  assert.equal(d.towers.length, 4);
  const pulse = d.towers.find(t => t.id === 'pulse');
  assert.equal(pulse.upgrades[0].cost, upgradeCost('pulse', 1));
  assert.ok(pulse.upgrades[1].stats.damage > pulse.damage);
});

test('waves scale and spawn a boss every 10 waves', async () => {
  const w1 = await (await fetch(`${base}/api/waves/1`)).json();
  const w10 = await (await fetch(`${base}/api/waves/10`)).json();
  assert.equal(w1.boss, false);
  assert.equal(w10.boss, true);
  assert.ok(w10.totalHp > w1.totalHp);
  assert.equal((await fetch(`${base}/api/waves/0`)).status, 400);
});

test('score submission validates input and returns rank', async () => {
  const bad = await fetch(`${base}/api/scores`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: '', score: 10, wave: 1, map: 'circuit' }) });
  assert.equal(bad.status, 400);
  const cheat = await fetch(`${base}/api/scores`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Hax', score: 9_000_000, wave: 1, map: 'circuit' }) });
  assert.equal(cheat.status, 422);
  const ok = await fetch(`${base}/api/scores`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Tester<script>', score: 900, wave: 3, map: 'circuit' }) });
  assert.equal(ok.status, 201);
  const d = await ok.json();
  assert.equal(d.entry.name, 'Testerscript');
  assert.ok(d.rank >= 1);
  const board = await (await fetch(`${base}/api/scores?map=circuit`)).json();
  assert.ok(board.scores.some(s => s.name === 'Testerscript'));
});

test('stats aggregate runs per map', async () => {
  const d = await (await fetch(`${base}/api/stats`)).json();
  assert.ok(d.totalRuns >= 3);
  assert.equal(d.byMap.length, 3);
});

test('game-data helpers are consistent', () => {
  assert.throws(() => generateWave(-1));
  assert.equal(upgradeCost('pulse', 3), null);
  assert.equal(towerStats('cannon', 1).damage, 34);
  assert.ok(pathLength(MAPS.vortex.path) > pathLength(MAPS.circuit.path));
});
