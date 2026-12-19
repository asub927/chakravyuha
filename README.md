# Chakravyuha — Phase 1 Gray Box

Playable 3D browser toy of the Chakravyuha: three rotating rings, gates, guards, Breach charges, and the Enter → Reverse → Escape loop.

## Run

```bash
npm install
npm run dev
```

```bash
npm test
npm run typecheck
npm run build
```

## Controls

- Click a highlighted sector to Step or Breach
- Click your current sector or **Ride** to hold and ride the spin
- Hover a valid move to preview landing after Beat 2
- **Undo** rewinds one turn
- **R** or **Restart** resets
- **Free Spin** disables rules so rings can be spun as a toy: click or drag a ring, or use **Shift Formation**
- **F2** captures state JSON plus a note
- **M** or the corner button mutes tabletop audio

Standee art lives in `public/art/ack/`. Tactile cues live in `public/audio/`. Day-13 captions appear once per run and reset with **R**.
