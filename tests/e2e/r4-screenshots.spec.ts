import { test, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { cpSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const serveRoot = path.join("/tmp", "chakravyuha-shots");
const PORT = 4174;
const BASE = "/chakravyuha/";
const OUT = "/opt/cursor/artifacts";

let server: ReturnType<typeof spawn> | null = null;

test.beforeAll(async () => {
  rmSync(serveRoot, { recursive: true, force: true });
  mkdirSync(path.join(serveRoot, "chakravyuha"), { recursive: true });
  cpSync(path.join(root, "dist"), path.join(serveRoot, "chakravyuha"), { recursive: true });
  mkdirSync(OUT, { recursive: true });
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

test.afterAll(() => {
  server?.kill("SIGTERM");
});

test("capture R4 marketing screenshots", async ({ page }) => {
  await page.goto(`http://127.0.0.1:${PORT}${BASE}`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => (window as unknown as { __CHAKRA__?: unknown }).__CHAKRA__);
  await page.waitForTimeout(800);

  await page.evaluate(() => {
    const api = (
      window as unknown as {
        __CHAKRA__: {
          getRaw: () => {
            player: { drawing: boolean; drawTime: number; aim: { x: number; z: number } };
          };
        };
      }
    ).__CHAKRA__;
    const s = api.getRaw();
    s.player.drawing = true;
    s.player.drawTime = 0.32;
    s.player.aim = { x: 0.85, z: 0.35 };
  });
  const caption = page.locator("[data-testid=story-caption]");
  await expect(caption).toBeVisible({ timeout: 5000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/01-r4-archery-combat.png` });

  await page.evaluate(() => {
    const api = (window as unknown as { __CHAKRA__: { getRaw: () => Record<string, unknown> } }).__CHAKRA__;
    const s = api.getRaw() as {
      player: { pos: { x: number; z: number }; drawing: boolean; drawTime: number };
      enemies: Array<{ kind: string; boss: boolean; alive: boolean; hp: number; maxHp: number; telegraph: number; telegraphKind: string; pos: { x: number; z: number } }>;
      arrows: Array<{ kind: string; pos: { x: number; z: number }; vel: { x: number; z: number }; alive: boolean }>;
    };
    s.player.pos = { x: 14, z: 4 };
    s.player.drawing = false;
    const karna = s.enemies.find((e) => e.kind === "karna") ?? {
      kind: "karna",
      boss: true,
      alive: true,
      hp: 5,
      maxHp: 8,
      telegraph: 0.4,
      telegraphKind: "fan",
      pos: { x: 16, z: 6 },
    };
    if (!s.enemies.some((e) => e.kind === "karna")) s.enemies.push(karna as never);
    else {
      const k = s.enemies.find((e) => e.kind === "karna")!;
      k.alive = true;
      k.hp = 5;
      k.telegraph = 0.4;
      k.telegraphKind = "fan";
    }
    s.arrows.push({
      kind: "astra",
      pos: { x: 15, z: 5 },
      vel: { x: 6, z: 2 },
      alive: true,
    } as never);
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/02-r4-piercing-astra-boss.png` });

  await page.evaluate(() => {
    const s = (window as unknown as { __CHAKRA__: { getRaw: () => Record<string, unknown> } }).__CHAKRA__
      .getRaw() as {
      phase: string;
      sanctumClaimed: boolean;
      exitBeacon: boolean;
      rings: Record<string, { dir: number; speedMult: number }>;
      enemies: Array<{ kind: string; alive: boolean; boss: boolean }>;
    };
    s.sanctumClaimed = true;
    s.phase = "escape";
    s.exitBeacon = true;
    s.rings[3].dir = -1;
    s.rings[2].dir = 1;
    s.rings[1].dir = -1;
    s.rings[3].speedMult = 1.4;
    s.rings[2].speedMult = 1.4;
    s.rings[1].speedMult = 1.4;
    const j = s.enemies.find((e) => e.kind === "jayadratha");
    if (j) j.alive = true;
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/03-r4-sanctum-escape.png` });
});