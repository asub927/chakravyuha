import { test, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { cpSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const serveRoot = path.join("/tmp", "chakravyuha-pages-r8-shots");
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
  for (let i = 0; i < 40; i++) {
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

async function pumpFrames(page: import("@playwright/test").Page, count: number, ms = 50): Promise<void> {
  for (let i = 0; i < count; i++) {
    await page.evaluate(() => {
      const api = window as unknown as { __CHAKRA__: { pumpScene: () => void } };
      api.__CHAKRA__.pumpScene();
    });
    await page.waitForTimeout(ms);
  }
}

async function assertNoOverlap(
  page: import("@playwright/test").Page,
  selectors: string[],
): Promise<void> {
  const boxes = await page.evaluate((sels) => {
    return sels.map((sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { sel, x: r.x, y: r.y, w: r.width, h: r.height, hidden: (el as HTMLElement).hidden };
    });
  }, selectors);

  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      if (!a || !b || a.hidden || b.hidden || a.w < 1 || b.w < 1) continue;
      const overlap =
        a.x < b.x + b.w &&
        a.x + a.w > b.x &&
        a.y < b.y + b.h &&
        a.y + a.h > b.y;
      expect(overlap, `${a.sel} vs ${b.sel}`).toBe(false);
    }
  }
}

test("capture R8 polish screenshots", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(String(err)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`http://127.0.0.1:${PORT}${BASE}`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => (window as unknown as { __CHAKRA__?: unknown }).__CHAKRA__);
  await page.locator("#board").click();
  await page.waitForTimeout(500);

  await expect(page.locator('[data-testid="controls-hint"]')).toBeVisible();
  await page.screenshot({ path: `${ARTIFACTS}/01-r8-desktop-landing-controls.png` });

  await page.evaluate(() => {
    const api = window as unknown as {
      __CHAKRA__: { restart: () => void; showcaseR6Ring3Draw: () => void };
    };
    api.__CHAKRA__.restart();
    api.__CHAKRA__.showcaseR6Ring3Draw();
  });
  await pumpFrames(page, 12);
  await page.screenshot({ path: `${ARTIFACTS}/02-r8-desktop-combat-aim-vfx.png` });

  await page.evaluate(() => {
    const api = window as unknown as {
      __CHAKRA__: { restart: () => void; showcaseR6KarnaAstra: () => void };
    };
    api.__CHAKRA__.restart();
    api.__CHAKRA__.showcaseR6KarnaAstra();
  });
  await pumpFrames(page, 14, 45);
  await expect(page.locator(".boss-name")).toContainText("karna");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const api = window as unknown as { __CHAKRA__: { showcaseR6Ring3Draw: () => void } };
    api.__CHAKRA__.showcaseR6Ring3Draw();
  });
  await pumpFrames(page, 8);
  await assertNoOverlap(page, [
    '[data-testid="hp-pips"]',
    '[data-testid="focus-pips"]',
    '[data-testid="objective-pill"]',
    '[data-testid="ring-minimap"]',
    '[data-testid="mute-toggle"]',
    ".touch-astra-row .touch-btn:nth-child(1)",
    ".touch-buttons .touch-btn",
  ]);
  await page.screenshot({ path: `${ARTIFACTS}/03-r8-mobile-390x844-hud.png` });

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.evaluate(() => {
    const api = window as unknown as { __CHAKRA__: { showcaseR6Escape: () => void } };
    api.__CHAKRA__.showcaseR6Escape();
  });
  await pumpFrames(page, 12, 55);
  await page.screenshot({ path: `${ARTIFACTS}/04-r8-sanctum-escape-aa.png` });
  await expect(page.locator('[data-testid="boss-bar"]')).toBeVisible();
  await expect(page.locator(".boss-name")).toContainText("jayadratha");
  expect(errors).toEqual([]);
});