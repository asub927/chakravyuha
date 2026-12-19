# Chakravyuha — Game Design Document (v0.4 — Real-Time 3/4 Action Archery Arena)

> **Status:** **v0.4 LOCKED** (Option A — 3/4 Angled Real-Time Action Archery Arena, *Starglade* / *Hades* feel; replaces v0.1–v0.2 turn-based grid loop while preserving v0.3 Day-13 Story Spine & Amar Chitra Katha Cast Sheet)
> **Target:** Playable Three.js 3D browser game on GitHub Pages (`asub927/chakravyuha`, `< 15 MB`) & YC Astra Games showcase
> **Source of truth for:** `@Game Producer`, `@Game Designer`, `@Game Builder`, `@Game Art`, `@Game Sound`, `@Game Critic`

---

## 1. Anantha's Brief (Verbatim)
- *"I am focusing a game on chakravyuha"*
- *"can we do chakravyuha 3d game? Look at the rule and lets create a interactive template first and then we can iterate"*
- *"It need not be just a board game @Game Producer lets be ambitious initially"*
- *"Lets get the story also locked down."*
- *"Lets create a demo first @Game Producer"*
- *"The sprites should have distinction, main characters should be different than regular soldiers."*
- *"I want these to reflect the same designs based on the representation in amar chitra katha. Lets use the story to generate some character sprites"*
- *"This is an archery game and need to support real fight not just rotating on the screen"*
- *"Option A"* *(3/4 Angled Real-Time Action Archery Arena)*

---

## 2. One-Page Concept (v0.4)

### Target Feeling (MDA Framework)
**Kinetic archery flow inside a living labyrinth** — the rush of drawing Abhimanyu's *Raudra* bow, threading piercing arrows through moving Chakravyuha gates while dodging incoming volleys, then triggering the center reversal and fighting your way back out.

### Core Verbs (3 Composable Actions)
1. **Move (`WASD` / Arrow Keys):** Crisp, responsive 8-direction movement across the circular arena floors.
2. **Draw & Loose (`Hold LMB` to aim & charge, `Release` to fire):**
   - **Quick Shot** (`< 0.35s` hold): Fast arrow, **1 damage**, keeps combat momentum.
   - **Piercing Astra** (`≥ 0.45s` hold, golden flash + chime cue): High-velocity golden shaft, **2 damage**, **pierces through multiple enemies**, **shatters Kaurava shields**, and **blasts open Cracked Chakravyuha Gates**.
   - While drawing, Abhimanyu still moves at **55% speed** (never roots the player dead in place).
3. **Dodge-Roll (`Space` or `Shift`):** Snappy burst dash with **0.25s invulnerability frames (i-frames)**, saffron trail, and a **0.65s cooldown** (with **120ms input buffer** so frantic dodges never feel dropped).

### The Toy Lens (Fun Before Score)
Before any boss bar or win screen matters, **drawing the bow with a crisp live aim trajectory line, loosing a Piercing Astra with 45ms hitstop + screen punch + shield/gate shatter sparks, and weaving through slowly rotating Chakravyuha walls** must feel immediately tactile and addictive in the first 5 seconds.

### Three Design Pillars
1. **Real Archery Combat First:** Aiming, timing full-draw Piercing Astras, and dodging telegraphed enemy volleys are the heart of every second—no clicking menu buttons or waiting for turns.
2. **The Living Chakravyuha Serves the Fight:** Three concentric sandstone rings slowly wheel around you (alternating CW/CCW), constantly shifting cover, sightlines, and gate openings. Wait for an open gate, or charge a Piercing Astra under fire to blast through a Cracked Gate.
3. **Easy to Enter, Brutal to Escape (The Abhimanyu Twist):** Fighting into the Center Sanctum (*Garbha*) is Act I. Claiming the Sanctum reverses and accelerates every ring and summons **Jayadratha** at the outer exit—you must shoot your way back out.

---

## 3. Smallest Playable Combat Spec (for `@Game Builder`)

### Camera & Diegetic Readability (Option A — 3/4 Arena)
- **Elevated 3/4 angled camera** (~48–55° pitch) smoothly tracking Abhimanyu with subtle **mouse-aim look-ahead** (camera shifts slightly toward cursor so incoming archers/bosses are always readable).
- **2.5D Paper-Theatre Standees:** All 5 existing **Amar Chitra Katha PNG standees** (`/workspace/chakravyuha/art/ack/`) billboard cleanly toward the camera with ground contact shadows, white hit-flash on damage, and subtle squash-and-stretch on dodge/draw/attack.
- **Diegetic Aim & Charge:** Live ground aim trajectory line from Abhimanyu toward the mouse cursor; a golden charge arc fills directly at Abhimanyu's feet/reticle and flashes bright gold when **Piercing Astra** is ready.
- **Minimal HUD:**
  - **Top-left:** 5 lotus/heart HP pips for Abhimanyu (with brief red pulse + 0.6s post-hit i-frames on damage).
  - **Top-right:** Compact **Ring Minimap** showing the 3 rotating rings, open/cracked gates, Abhimanyu (gold), active Maharathi (crimson diamond), and current objective marker (Sanctum → Exit).
  - **Bottom-center:** 1–2 line ACK comic captions on the 4 Day-13 story beats (auto-fade after 3.5s, never pause or block controls) + subtle boss HP bar only when actively dueling a Maharathi.
- **Controls & Dev Tools:** `WASD`/Arrows move, Mouse aim + Hold/Release LMB shoot, `Space`/`Shift` dodge-roll, `R` instant restart, `M` mute, `F2` state-snapshot feedback modal.

### Arena Geometry & Living Rings
- **3 concentric rotatable sandstone wall rings** + **fixed Center Sanctum (*Garbha*)** + **Outer Courtyard Rim**:
  - **Ring 3 (Outer wall):** Radius ~26u, rotates slowly **CW** (`6°/sec`). 2 Open Gates + 1 **Cracked Gate** (destructible with 1 Piercing Astra).
  - **Ring 2 (Middle wall):** Radius ~18u, rotates slowly **CCW** (`8°/sec`). 2 Open Gates + 1 **Cracked Gate**.
  - **Ring 1 (Inner wall):** Radius ~10.5u, rotates slowly **CW** (`10°/sec`). 2 Open Gates + 1 **Cracked Gate**.
  - **Center Sanctum (*Garbha*):** Radius ~6u, golden lotus altar at `(0, 0)`.
- **Wall & Projectile Rules:**
  - Solid ring walls block movement and normal arrows (wooden thud + dust sparks).
  - Open gates and shattered Cracked Gates let both Abhimanyu and arrows pass cleanly.
  - **The Reversal (at Sanctum):** Claiming the *Garbha* Altar reverses all 3 ring spin directions, boosts rotation speed **1.4×**, heals Abhimanyu **+2 HP** (up to max 5), and spawns **Jayadratha** guarding the Outer Exit Gate.

### Enemies & Named Maharathis (Anti-Dominant-Strategy Combat)
*Why Quick-Shot kiting alone fails:* **Shieldbearers** deflect frontal Quick Shots (forcing a Dodge-flank or charged Piercing Astra), while **Archers** and **Maharathi telegraphs** punish standing still to over-charge.

| Enemy | Ring | HP | Attack Pattern & Telegraph | Counterplay |
|---|---|---|---|---|
| **Kaurava Spearman** (*Padati*) | 3, 2, 1 | 2 | Closes distance; telegraphs a **0.45s crimson lunge cone** before thrusting | Quick Shot stagger or Dodge-roll through |
| **Kaurava Archer** (*Padati*) | 3, 2, 1 | 2 | Holds near walls; **0.70s red aim-line telegraph** before loosing a fast arrow | Break sightline behind rotating wall, dodge, or snipe first |
| **Kaurava Shieldbearer** (*Padati*) | 2, 1 | 3 | Raises bronze *dhal* shield—**deflects frontal Quick Shots** (metallic clank spark) | **Piercing Astra** shatters shield + kills, OR Dodge behind to flank |
| **Karna** *(Maharathi Boss)* | Ring 2 | 8 | Agile duelist; **0.75s golden 3-arrow fan telegraph** (*Vijaya* bow), strafes laterally along Ring 2 | Use Ring 2 walls as moving cover; punish between volleys with Piercing Astra |
| **Guru Drona** *(Maharathi Boss)* | Ring 1 | 10 | Guards the *Garbha* Sanctum; **0.85s 5-arrow lotus burst** + briefly surges Ring 1 spin speed | Dodge through burst gap; thread Piercing Astra while he recovers |
| **Jayadratha** *(Escape Boss)* | Ring 3 Exit *(Escape Phase)* | 8 | Spawns after Sanctum Reversal to block the Outer Exit; **0.65s crimson shockwave slam** (*gada* mace) + calls 2 Spearmen | Kite around Ring 3 gates, dodge the shockwave ring, finish him to open the Exit |

### Juice & Input Forgiveness Checklist (Mandatory for Round 4)
- **Hitstop:** `45ms` micro-freeze on Piercing Astra hit / shield shatter / Maharathi kill.
- **Screen Shake:** Directional micro-kick on arrow release (subtle), stronger punch on Piercing Astra / Cracked Gate shatter / player damage.
- **Arrow Forgiveness:** Slight aim-assist cone (`~4°`) on enemy standee hitboxes so 3/4 angled shots feel fair and crisp.
- **Dodge Forgiveness:** `120ms` input buffer + `0.25s` i-frames; arrows passing through during i-frames trigger a crisp *whoosh* near-miss feedback.
- **Combat Readability:** Every enemy attack has a ground telegraph (`0.45s–0.85s`) *before* active damage frames—zero unfair instant hits.

---

## 4. Pacing & Day-13 Story Spine (Kishotenketsu — 3–5 Minute Run)
*Zero lore walls — 1–2 line comic captions tied directly to gameplay triggers.*

1. **Ki — The Oath (Start, Outer Courtyard → Ring 3):**
   - Caption: *"Only I know how to break the Chakravyuha."*
   - Fight 3 Kaurava Spearmen + 1 Archer; learn Quick Shot, Piercing Astra (optional Cracked Gate shortcut), and shooting through moving gates.
2. **Sho — The Betrayal (Enter Ring 2):**
   - Caption: **Jayadratha:** *"The Pandavas go no further."*
   - Shieldbearers force Piercing Astra / flanking; duel **Karna** and his 3-arrow *Vijaya* volleys.
3. **Ten — The Twist (Enter Ring 1 → Claim *Garbha* Sanctum):**
   - Caption: **Guru Drona:** *"You learned to enter, boy—did Arjuna teach you the way out?"*
   - Defeat **Guru Drona** and step onto the golden *Garbha* Lotus Altar.
   - Reversal Caption: **Abhimanyu:** *"Then I will carve my own!"* — Rings reverse & speed up `1.4×`, +2 HP heal, Exit beacon lights up on the Outer Rim.
4. **Ketsu — The Escape (Fight Out Past Jayadratha):**
   - Weave back through the reversed rings, defeat **Jayadratha** guarding the Outer Exit Gate, and cross the Outer Rim to win!
   - **Win:** Escape past Ring 3 after claiming the *Garbha* Sanctum (shows run time, accuracy, Piercing Astra kills, and instant `Play Again`).
   - **Loss:** Abhimanyu hits 0 HP (instant `R` retry, zero friction).

---

## 5. Cast Sheet & Visual/Audio Asset Hooks (v0.3–v0.4)

### Amar Chitra Katha Cast Sheet (Existing Standees Ready in `/workspace/chakravyuha/art/ack/`)
*Zero European plate armor or helmets. Authentic Mahabharata attire: dhotis, angavastras, gold ornaments, Indian bows/maces/spears, bold ink outlines, vibrant flat cel colors.*

| Tier & Character | Combat Role | Scale | Visual Cues & Signature Weapon |
|---|---|---|---|
| **Hero — Abhimanyu** | Player | `1.15×` | Youthful, saffron *dhoti*, vermilion *angavastra*, tall gold *mukut*, curved **Raudra bow** |
| **Rank-and-File — Kaurava Soldier (*Padati*)** | Spearman / Archer / Shieldbearer | `0.85×` | Compact, muted slate/ochre *dhoti*, red headband, zero royal ornaments; spear / bow / bronze *dhal* tint |
| **Maharathi — Karna** | Ring 2 Boss | `1.20×` | Golden sun **Kavacha** & **Kundala**, royal plum/crimson *dhoti*, heavy **Vijaya bow** |
| **Maharathi — Guru Drona** | Ring 1 Boss | `1.20×` | Long white beard, white *shikha* topknot, white/cream *angavastra*, tall **great bow** |
| **Maharathi — Jayadratha** | Ring 3 Escape Boss | `1.20×` | Stocky, thick black mustache, dark indigo *dhoti*, heavy iron-bound **gada mace** |

### Optional Polish Pass (After Core Combat Playtests Green)
- **`@Game Art`:** Full-draw archery pose for Abhimanyu + hand-inked golden Piercing Astra trail & shield-shatter/hit-flash VFX sprites.
- **`@Game Sound`:** Bowstring draw creak, crisp arrow loose *twang*, Piercing Astra harmonic chime, shield *clank* deflect, and arrow-impact thud (layered cleanly alongside the existing 13 cues).
