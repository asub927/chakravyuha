import { test, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { cpSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const serveRoot = path.join("/tmp", "chakravyuha-pages-r5");
const PORT = 4174;
const BASE = "/chakravyuha/";

const pngAssets = [
  "abhimanyu.png",
  "abhimanyu_draw.png",
  "arrow_quick.png",
  "arrow_astra.png",
  "arrow_enemy.png",
  "hit_spark.png",
  "kaurava_soldier.png",
  "karna.png",
  "dronacharya.png",
  "jayadratha.png",
];

const mp3Assets = [
  "ambient_kurukshetra.mp3",
  "breach_impact.mp3",
  "defeat_stinger.mp3",
  "gate_seal.mp3",
  "guard_hit.mp3",
  "piece_ride.mp3",
  "piece_step.mp3",
  "ring_detent.mp3",
  "ring_rotate.mp3",
  "sanctum_reversal.mp3",
  "story_beat.mp3",
  "ui_hover.mp3",
  "victory_stinger.mp3",
  "bow_draw.mp3",
  "bow_charge_ready.mp3",
  "arrow_loose.mp3",
  "piercing_astra_release.mp3",
  "arrow_hit_flesh.mp3",
  "arrow_hit_shield.mp3",
  "dodge_whoosh.mp3",
  "enemy_volley_tell.mp3",
];

let server: ReturnType<typeof spawn> | null = null;

test.beforeAll(async () => {
  rmSync(serveRoot, { recursive: true, force: true });
  mkdirSync(path.join(serveRoot, "chakravyuha"), { recursive: true });
  cpSync(path.join(root, "dist"), path.join(serveRoot, "chakravyuha"), { recursive: true });
  server = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], {
    stdio: "ignore",
    cwd: serveRoot,
  });
  for (let i = 0; i < 30; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}${BASE}`);
      if (res.ok) break;
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
});

test.afterAll(async () => {
  server?.kill("SIGTERM");
});

test("R5 arena loads with assets and traversal helpers", async ({ page }) => {
  const errors: string[] = [];
  const failed: string[] = [];
  const requests: string[] = [];

  page.on("pageerror", (err) => errors.push(String(err)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("requestfailed", (req) => failed.push(req.url()));
  page.on("request", (req) => requests.push(req.url()));

  await page.goto(`http://127.0.0.1:${PORT}${BASE}`, { waitUntil: "networkidle" });

  for (const file of pngAssets) {
    const res = await page.request.get(`http://127.0.0.1:${PORT}${BASE}art/ack/${file}`);
    expect(res.status(), file).toBe(200);
  }
  for (const file of mp3Assets) {
    const res = await page.request.get(`http://127.0.0.1:${PORT}${BASE}audio/${file}`);
    expect(res.status(), file).toBe(200);
  }

  const external = requests.filter(
    (u) => u.startsWith("http") && !u.includes(`127.0.0.1:${PORT}`),
  );
  expect(external).toEqual([]);
  expect(errors).toEqual([]);
  expect(failed).toEqual([]);

  await page.waitForFunction(() => (window as unknown as { __CHAKRA__?: unknown }).__CHAKRA__);
  await expect(page.locator('[data-testid="objective-pill"]')).toContainText("RING 3");
  await expect(page.locator('[data-testid="focus-pips"]')).toBeVisible();

  const traversed = await page.evaluate(async () => {
    const api = window as unknown as {
      __CHAKRA__: {
        runFrames: (n: number, input: object) => void;
        getRaw: () => {
          player: { pos: { z: number } };
          flags: { ring2Entered: boolean; ring1Entered: boolean };
          sanctumClaimed: boolean;
        };
      };
    };
    const moveIn: object = {
      move: { x: 0, z: -1 },
      aimScreen: { x: 0, z: 0 },
      aimWorld: { x: 0, z: -1 },
      fireHeld: false,
      fireReleased: false,
      dodgePressed: false,
      parryPressed: false,
      astraPressed: false,
      astraSelect: null,
    };
    for (let i = 0; i < 60 * 8; i++) api.__CHAKRA__.runFrames(1, moveIn);
    const s = api.__CHAKRA__.getRaw();
    return {
      z: s.player.pos.z,
      ring2: s.flags.ring2Entered,
    };
  });
  expect(traversed.z).toBeLessThan(29);
});