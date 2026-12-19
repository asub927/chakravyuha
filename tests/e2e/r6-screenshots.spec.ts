import { test, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { cpSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const serveRoot = path.join("/tmp", "chakravyuha-pages-r6-shots");
const PORT = 4177;
const BASE = "/chakravyuha/";
const ARTIFACTS = "/opt/cursor/artifacts";

let server: ReturnType<typeof spawn> | null = null;

test.beforeAll(async () => {
  rmSync(serveRoot, { recursive: true, force: true });
  mkdirSync(path.join(serveRoot, "chakravyuha"), { recursive: true });
  cpSync(path.join(root, "dist"), path.join(serveRoot, "chakravyuha"), { recursive: true });
  mkdirSync(ARTIFACTS, { recursive: true });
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

async function pointerDraw(page: import("@playwright/test").Page, ms: number): Promise<void> {
  const box = await page.locator("#board").boundingBox();
  if (!box) return;
  const x = box.x + box.width * 0.55;
  const y = box.y + box.height * 0.48;
  await page.mouse.move(x, y);
  await page.evaluate(
    ({ cx, cy }) => {
      const el = document.querySelector("#board")!;
      el.dispatchEvent(
        new PointerEvent("pointerdown", { clientX: cx, clientY: cy, button: 0, bubbles: true }),
      );
    },
    { cx: x, cy: y },
  );
  await page.waitForTimeout(ms);
}

test("capture R6 screenshots", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`http://127.0.0.1:${PORT}${BASE}`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => (window as unknown as { __CHAKRA__?: unknown }).__CHAKRA__);
  await page.waitForTimeout(800);

  await page.evaluate(() => {
    const api = window as unknown as {
      __CHAKRA__: {
        getRaw: () => {
          player: { pos: { x: number; z: number } };
          flags: { ring3Entered: boolean };
        };
      };
    };
    const s = api.__CHAKRA__.getRaw();
    s.player.pos = { x: 2, z: -16 };
    s.flags.ring3Entered = true;
  });
  await pointerDraw(page, 620);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${ARTIFACTS}/01-r6-perfect-ribbon-gates.png` });

  await page.evaluate(() => {
    const api = window as unknown as {
      __CHAKRA__: {
        getRaw: () => {
          player: { pos: { x: number; z: number }; selectedAstra: number };
          flags: { ring2Entered: boolean };
        };
        runFrames: (n: number, input: object) => void;
      };
    };
    const s = api.__CHAKRA__.getRaw();
    s.player.pos = { x: -12, z: 4 };
    s.flags.ring2Entered = true;
    s.player.selectedAstra = 2;
    api.__CHAKRA__.runFrames(1, {
      move: { x: 0, z: 0 },
      aimScreen: { x: 0, z: 0 },
      aimWorld: { x: 1, z: 0 },
      fireHeld: false,
      fireReleased: false,
      dodgePressed: false,
      parryPressed: false,
      astraPressed: true,
      astraSelect: null,
    });
    for (let i = 0; i < 90; i++) {
      api.__CHAKRA__.runFrames(1, {
        move: { x: 0, z: 0 },
        aimScreen: { x: 0, z: 0 },
        aimWorld: { x: 1, z: 0 },
        fireHeld: true,
        fireReleased: false,
        dodgePressed: false,
        parryPressed: false,
        astraPressed: false,
        astraSelect: null,
      });
    }
    api.__CHAKRA__.runFrames(1, {
      move: { x: 0, z: 0 },
      aimScreen: { x: 0, z: 0 },
      aimWorld: { x: 1, z: 0 },
      fireHeld: false,
      fireReleased: true,
      dodgePressed: false,
      parryPressed: false,
      astraPressed: false,
      astraSelect: null,
    });
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${ARTIFACTS}/02-r6-astra-beam-decal-karna.png` });

  await page.evaluate(() => {
    const api = window as unknown as { __CHAKRA__: { showcaseEscape: () => void } };
    api.__CHAKRA__.showcaseEscape();
  });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${ARTIFACTS}/03-r6-sanctum-escape-jayadratha.png` });

  await expect(page.locator('[data-testid="boss-bar"]')).toBeVisible();
  await expect(page.locator(".boss-name")).toContainText("jayadratha");
});