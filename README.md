# Chakravyuha — Real-Time 3/4 Archery Arena (R4)

Playable Three.js arena: draw Abhimanyu's bow, dodge Kaurava volleys, pierce rotating Chakravyuha gates, claim the *Garbha* sanctum, and fight back out past Jayadratha. Ships for GitHub Pages (`base: './'`) with Amar Chitra Katha standees and bundled MP3 cues.

See `GDD.md` (v0.4) for the full design spec.

## Run

```bash
npm install
npm run dev
```

```bash
npm test
npm run test:e2e
npm run typecheck
npm run build
```

## Controls

- **WASD / Arrow keys** — move (55% speed while drawing)
- **Hold LMB** — aim with ground trajectory + charge arc; release to loose Quick Shot or Piercing Astra
- **Space / Shift** — dodge-roll (i-frames + cooldown)
- **R** — instant restart
- **M** — mute audio
- **F2** — feedback snapshot modal

Assets: `public/art/ack/` (10 PNGs), `public/audio/` (MP3 cues), and Round 7 tiled PBR surfaces in `public/textures/` (see `CREDITS.md` for Poly Haven CC0 slugs). Regenerate textures with `npm run textures:fetch`. All URLs are relative for `/chakravyuha/` GitHub Pages hosting.