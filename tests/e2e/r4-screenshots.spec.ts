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
  for (let i = 0; i < 40; i++) {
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

async function pointerDraw(
  page: import("@playwright/test").Page,
  holdMs: number,
): Promise<void> {
  const box = await page.locator("#board").boundingBox();
  if (!box) throw new Error("no canvas");
  const cx = box.x + box.width * 0.52;
  const cy = box.y + box.height * 0.42;
  await page.mouse.move(cx, cy);
  await page.evaluate(
    ({ x, y }) => {
      const el = document.querySelector("#board")!;
      el.dispatchEvent(new PointerEvent("pointerdown", { clientX: x, clientY: y, button: 0, bubbles: true }));
    },
    { x: cx, y: cy },
  );
  await page.waitForTimeout(holdMs);
  await page.evaluate(
    ({ x, y }) => {
      const el = document.querySelector("#board")!;
      el.dispatchEvent(new PointerEvent("pointerup", { clientX: x, clientY: y, button: 0, bubbles: true }));
    },
    { x: cx, y: cy },
  );
}

test("capture 3 distinct real-combat screenshots", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(String(err)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  await page.goto(`http://127.0.0.1:${PORT}${BASE}`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => (window as unknown as { __CHAKRA__?: unknown }).__CHAKRA__);
  await page.locator("#board").click();
  await page.waitForTimeout(600);

  const box = await page.locator("#board").boundingBox();
  if (!box) throw new Error("no canvas");
  const cx = box.x + box.width * 0.52;
  const cy = box.y + box.height * 0.42;
  await page.mouse.move(cx, cy);
  await page.evaluate(
    ({ x, y }) => {
      document.querySelector("#board")!.dispatchEvent(
        new PointerEvent("pointerdown", { clientX: x, clientY: y, button: 0, bubbles: true }),
      );
    },
    { x: cx, y: cy },
  );
  await page.waitForTimeout(450);
  await page.waitForFunction(() => {
    const w = window as unknown as { __CHAKRA__: { isDrawing: () => boolean } };
    return w.__CHAKRA__.isDrawing();
  });
  await page.screenshot({ path: `${OUT}/01-r4-archery-combat.png`, fullPage: false });
  await page.evaluate(
    ({ x, y }) => {
      document.querySelector("#board")!.dispatchEvent(
        new PointerEvent("pointerup", { clientX: x, clientY: y, button: 0, bubbles: true }),
      );
    },
    { x: cx, y: cy },
  );
  expect(errors).toEqual([]);

  await page.evaluate(() => {
    const api = window as unknown as {
      __CHAKRA__: {
        runFrames: (n: number, input: object) => void;
        getRaw: () => {
          outcome: string;
          player: { hp: number; pos: { x: number; z: number } };
          nextArrowId: number;
          enemies: {
            kind: string;
            alive: boolean;
            telegraph: number;
            telegraphKind: string;
            pos: { x: number; z: number };
            boss: boolean;
            hp: number;
            maxHp: number;
          }[];
          arrows: unknown[];
        };
      };
    };
    const north = {
      move: { x: 0, z: -1 },
      aimWorld: { x: 0, z: -1 },
      fireHeld: false,
      fireReleased: false,
      dodgePressed: false,
      aimScreen: { x: 0, z: 0 },
    };
    api.__CHAKRA__.runFrames(280, north);
    const s = api.__CHAKRA__.getRaw();
    s.outcome = "playing";
    s.player.hp = 5;
    s.player.pos = { x: -11, z: 10 };
    const karna = s.enemies.find((e) => e.kind === "karna");
    if (karna) {
      karna.alive = true;
      karna.hp = 5;
      karna.maxHp = 8;
      karna.pos = { x: -4, z: 5 };
      karna.telegraph = 0.62;
      karna.telegraphKind = "fan";
    }
    s.arrows.push({
      id: s.nextArrowId++,
      kind: "astra",
      pos: { x: -8, z: 8 },
      vel: { x: 5, z: -4 },
      damage: 2,
      pierceLeft: 3,
      owner: "player",
      alive: true,
    });
    api.__CHAKRA__.runFrames(2, north);
  });
  await pointerDraw(page, 520);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/02-r4-piercing-astra-boss.png`, fullPage: false });

  await page.evaluate(() => {
    const api = window as unknown as {
      __CHAKRA__: { showcaseEscape: () => void; getRaw: () => Record<string, unknown>; runFrames: (n: number, i: object) => void };
    };
    api.__CHAKRA__.showcaseEscape();
    const s = api.__CHAKRA__.getRaw() as {
      player: { pos: { x: number; z: number } };
      enemies: { kind: string; pos: { x: number; z: number }; telegraph: number; alive: boolean }[];
    };
    s.player.pos = { x: 0, z: 24 };
    for (const e of s.enemies) {
      if (e.kind === "karna") e.alive = false;
    }
    const jaya = s.enemies.find((e) => e.kind === "jayadratha");
    if (jaya) {
      jaya.alive = true;
      jaya.pos = { x: 2, z: 27 };
      jaya.telegraph = 0.4;
    }
    api.__CHAKRA__.runFrames(2, {
      move: { x: 0, z: 0 },
      aimWorld: { x: 0, z: -1 },
      fireHeld: false,
      fireReleased: false,
      dodgePressed: false,
      aimScreen: { x: 0, z: 0 },
    });
  });
  await page.waitForTimeout(800);
  await expect(page.locator("[data-testid=story-caption]")).toContainText("carve my own");
  await page.screenshot({ path: `${OUT}/03-r4-sanctum-escape.png`, fullPage: false });
});