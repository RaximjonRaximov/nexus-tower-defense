# NEXUS // Tower Defense 🛡️⚡

A neon cyberpunk tower defense game built on HTML5 Canvas, backed by a Node.js/Express API for maps, tower balance, wave generation and a validated global leaderboard.

## Features
- **3 maps** with rising difficulty: Circuit Board, Neon Serpent, Data Vortex
- **4 towers**: Pulse Laser (rapid fire), Plasma Cannon (splash), Cryo Field (50% slow), Rail Sniper (long-range beam)
- **3-level upgrades** and selling (60% refund)
- **Server-generated waves**: HP scales every wave, boss Titan every 10th wave
- Smart targeting (furthest-along enemy), particle effects, Web Audio synth SFX
- Game speed x1 / x2 / x3, keyboard shortcuts (`1-4`, `Space`, `Esc`)
- **Leaderboard** per map with input sanitizing and anti-cheat score ceiling

## Stack
| Layer | Tech |
|---|---|
| Frontend | HTML5 Canvas, vanilla ES2022, CSS3, Web Audio API |
| Backend | Node.js 20, Express, CORS |
| Tests | `node:test` (7 tests) |
| DevOps | Dockerfile, GitHub Actions CI |

## Run locally
```bash
git clone https://github.com/RaximjonRaximov/nexus-tower-defense.git
cd nexus-tower-defense
npm install
npm test
npm start   # http://localhost:3000
```

### Docker
```bash
docker build -t nexus-td .
docker run -p 3000:3000 nexus-td
```

## API
| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Service status |
| GET | `/api/maps` · `/api/maps/:id` | Map list / full path geometry |
| GET | `/api/towers` | Tower stats with upgrade costs |
| GET | `/api/enemies` | Enemy types |
| GET | `/api/waves/:n` | Wave composition (1-200) |
| GET | `/api/scores?map=` | Top 10 scores |
| POST | `/api/scores` | Submit `{name, score, wave, map}` → rank |
| GET | `/api/stats` | Aggregate run stats |

## License
MIT © Raximjon Raximov
