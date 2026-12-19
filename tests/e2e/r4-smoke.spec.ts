import { test, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { cpSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const serveRoot = path.join("/tmp", "chakravyuha-pages");
const PORT = 4173;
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

test("R4 archery arena loads on GitHub Pages subpath with zero external fetches", async ({
  page,
}) => {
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
  const canvas = page.locator("#board");
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  expect(box).toBeTruthy();
  const cx = box!.x + box!.width * 0.55;
  const cy = box!.y + box!.height * 0.48;

  await canvas.click({ position: { x: box!.width * 0.5, y: box!.height * 0.5 } });
  const z0 = await page.evaluate(() => {
    const s = (window as unknown as { __CHAKRA__: { getRaw: () => { player: { pos: { z: number } } } } })
      .__CHAKRA__;
    return s.getRaw().player.pos.z;
  });
  await page.keyboard.down("w");
  await page.waitForTimeout(500);
  await page.keyboard.up("w");
  const z1 = await page.evaluate(() => {
    const s = (window as unknown as { __CHAKRA__: { getRaw: () => { player: { pos: { z: number } } } } })
      .__CHAKRA__;
    return s.getRaw().player.pos.z;
  });
  expect(z1).toBeLessThan(z0);

  await page.mouse.move(cx, cy);
  await page.evaluate(
    ({ x, y }) => {
      const el = document.querySelector("#board")!;
      el.dispatchEvent(new PointerEvent("pointerdown", { clientX: x, clientY: y, button: 0, bubbles: true }));
    },
    { x: cx, y: cy },
  );
  await page.waitForTimeout(480);
  await page.evaluate(
    ({ x, y }) => {
      const el = document.querySelector("#board")!;
      el.dispatchEvent(new PointerEvent("pointerup", { clientX: x, clientY: y, button: 0, bubbles: true }));
    },
    { x: cx, y: cy },
  );
  await page.waitForTimeout(400);

  const shot = await page.waitForFunction(() => {
    const s = (window as unknown as { __CHAKRA__: { getRaw: () => { arrows: unknown[] } } }).__CHAKRA__;
    return s.getRaw().arrows.length > 0;
  });

  await page.keyboard.press("Space");
  await page.waitForTimeout(350);
  expect(shot).toBeTruthy();
});