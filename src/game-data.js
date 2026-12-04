// Shared game rules: maps, towers, enemies and wave generation.
const MAPS = {
  circuit: {
    id: 'circuit', name: 'Circuit Board', difficulty: 'easy', startGold: 220, lives: 25,
    cols: 20, rows: 12,
    path: [[0,2],[5,2],[5,8],[10,8],[10,3],[15,3],[15,9],[19,9]]
  },
  serpent: {
    id: 'serpent', name: 'Neon Serpent', difficulty: 'medium', startGold: 180, lives: 20,
    cols: 20, rows: 12,
    path: [[0,1],[18,1],[18,4],[1,4],[1,7],[18,7],[18,10],[0,10]]
  },
  vortex: {
    id: 'vortex', name: 'Data Vortex', difficulty: 'hard', startGold: 150, lives: 15,
    cols: 20, rows: 12,
    path: [[0,6],[3,6],[3,1],[16,1],[16,10],[6,10],[6,4],[12,4],[12,7],[19,7]]
  }
};

const TOWERS = {
  pulse:  { id: 'pulse',  name: 'Pulse Laser',   cost: 50,  range: 2.6, damage: 9,  fireRate: 4,   color: '#00f0ff', desc: 'Fast single-target laser.' },
  cannon: { id: 'cannon', name: 'Plasma Cannon', cost: 90,  range: 2.3, damage: 34, fireRate: 0.9, splash: 1.1, color: '#ff9f1c', desc: 'Slow splash damage shells.' },
  frost:  { id: 'frost',  name: 'Cryo Field',    cost: 70,  range: 2.0, damage: 3,  fireRate: 2,   slow: 0.5, color: '#9b8cff', desc: 'Slows enemies by 50%.' },
  rail:   { id: 'rail',   name: 'Rail Sniper',   cost: 140, range: 5.5, damage: 95, fireRate: 0.45, color: '#ff2e88', desc: 'Huge range, piercing shot.' }
};

const ENEMIES = {
  drone:  { id: 'drone',  hp: 40,  speed: 1.6, reward: 6,  color: '#39ff14' },
  tank:   { id: 'tank',   hp: 160, speed: 0.8, reward: 14, color: '#ffd60a' },
  swarm:  { id: 'swarm',  hp: 18,  speed: 2.6, reward: 3,  color: '#00f0ff' },
  titan:  { id: 'titan',  hp: 900, speed: 0.55, reward: 80, color: '#ff2e88' }
};

const UPGRADE_COST_FACTOR = 0.75;
const MAX_LEVEL = 3;

function upgradeCost(towerId, level) {
  const t = TOWERS[towerId];
  if (!t || level >= MAX_LEVEL) return null;
  return Math.round(t.cost * UPGRADE_COST_FACTOR * level);
}

function towerStats(towerId, level = 1) {
  const t = TOWERS[towerId];
  if (!t) return null;
  const m = 1 + (level - 1) * 0.45;
  return { ...t, level, damage: +(t.damage * m).toFixed(1), range: +(t.range * (1 + (level - 1) * 0.1)).toFixed(2) };
}

// Deterministic wave composition: scales HP with wave number, boss every 10 waves.
function generateWave(n) {
  if (!Number.isInteger(n) || n < 1) throw new Error('wave must be a positive integer');
  const hpScale = +(1 + (n - 1) * 0.18).toFixed(2);
  const groups = [{ type: 'drone', count: 6 + n * 2, interval: 0.7 }];
  if (n >= 3) groups.push({ type: 'swarm', count: 4 + n * 3, interval: 0.3 });
  if (n >= 5) groups.push({ type: 'tank', count: Math.floor(n / 2), interval: 1.6 });
  if (n % 10 === 0) groups.push({ type: 'titan', count: n / 10, interval: 4 });
  const totalHp = groups.reduce((s, g) => s + g.count * ENEMIES[g.type].hp * hpScale, 0);
  const totalReward = groups.reduce((s, g) => s + g.count * ENEMIES[g.type].reward, 0) + 20 + n * 5;
  return { wave: n, hpScale, groups, boss: n % 10 === 0, totalHp: Math.round(totalHp), totalReward };
}

function pathLength(path) {
  let len = 0;
  for (let i = 1; i < path.length; i++) {
    len += Math.abs(path[i][0] - path[i - 1][0]) + Math.abs(path[i][1] - path[i - 1][1]);
  }
  return len;
}

module.exports = { MAPS, TOWERS, ENEMIES, MAX_LEVEL, upgradeCost, towerStats, generateWave, pathLength };
