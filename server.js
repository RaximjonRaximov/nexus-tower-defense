const express = require('express');
const cors = require('cors');
const path = require('path');
const { MAPS, TOWERS, ENEMIES, MAX_LEVEL, upgradeCost, towerStats, generateWave, pathLength } = require('./src/game-data');

function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '50kb' }));
  app.use(express.static(path.join(__dirname, 'public')));

  const scores = [
    { name: 'NEXUS-AI', score: 18450, wave: 22, map: 'circuit', date: '2026-12-01T10:00:00Z' },
    { name: 'Raximjon', score: 12600, wave: 17, map: 'serpent', date: '2026-12-02T10:00:00Z' },
    { name: 'Glitch', score: 7400, wave: 11, map: 'vortex', date: '2026-12-03T10:00:00Z' }
  ];

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', service: 'nexus-tower-defense-api', uptime: Math.floor(process.uptime()), maps: Object.keys(MAPS).length, timestamp: new Date().toISOString() });
  });

  app.get('/api/maps', (req, res) => {
    res.json({ maps: Object.values(MAPS).map(m => ({ id: m.id, name: m.name, difficulty: m.difficulty, startGold: m.startGold, lives: m.lives, pathLength: pathLength(m.path) })) });
  });

  app.get('/api/maps/:id', (req, res) => {
    const m = MAPS[req.params.id];
    if (!m) return res.status(404).json({ error: 'Map not found' });
    res.json({ ...m, pathLength: pathLength(m.path) });
  });

  app.get('/api/towers', (req, res) => {
    res.json({
      maxLevel: MAX_LEVEL,
      towers: Object.keys(TOWERS).map(id => ({ ...TOWERS[id], upgrades: [1, 2].map(l => ({ toLevel: l + 1, cost: upgradeCost(id, l), stats: towerStats(id, l + 1) })) }))
    });
  });

  app.get('/api/enemies', (req, res) => res.json({ enemies: Object.values(ENEMIES) }));

  app.get('/api/waves/:n', (req, res) => {
    const n = Number(req.params.n);
    if (!Number.isInteger(n) || n < 1 || n > 200) return res.status(400).json({ error: 'wave must be an integer 1-200' });
    res.json(generateWave(n));
  });

  app.get('/api/scores', (req, res) => {
    const map = req.query.map;
    const list = scores.filter(s => !map || s.map === map).sort((a, b) => b.score - a.score).slice(0, 10);
    res.json({ scores: list });
  });

  app.post('/api/scores', (req, res) => {
    const { name, score, wave, map } = req.body || {};
    const clean = typeof name === 'string' ? name.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 16) : '';
    if (!clean) return res.status(400).json({ error: 'name is required' });
    if (!Number.isInteger(score) || score < 0 || score > 10_000_000) return res.status(400).json({ error: 'invalid score' });
    if (!Number.isInteger(wave) || wave < 1 || wave > 500) return res.status(400).json({ error: 'invalid wave' });
    if (!MAPS[map]) return res.status(400).json({ error: 'unknown map' });
    // Anti-cheat sanity check: score can't exceed the theoretical max for reached wave.
    let maxScore = 0;
    for (let i = 1; i <= wave; i++) maxScore += generateWave(i).totalReward * 12;
    if (score > maxScore) return res.status(422).json({ error: 'score exceeds plausible maximum for this wave' });
    const entry = { name: clean, score, wave, map, date: new Date().toISOString() };
    scores.push(entry);
    const rank = scores.filter(s => s.map === map).sort((a, b) => b.score - a.score).indexOf(entry) + 1;
    res.status(201).json({ entry, rank });
  });

  app.get('/api/stats', (req, res) => {
    const total = scores.length;
    res.json({
      totalRuns: total,
      highestWave: Math.max(...scores.map(s => s.wave)),
      averageScore: Math.round(scores.reduce((a, s) => a + s.score, 0) / total),
      byMap: Object.keys(MAPS).map(id => ({ map: id, runs: scores.filter(s => s.map === id).length }))
    });
  });

  return app;
}

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  createApp().listen(PORT, () => console.log(`Nexus Tower Defense running at http://localhost:${PORT}`));
}

module.exports = { createApp };
