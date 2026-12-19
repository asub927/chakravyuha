import { test, expect } from "@playwright/test";
import { spawn, execSync } from "node:child_process";
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const serveRoot = path.join("/tmp", "chakravyuha-pages-r9");
const PORT = 4188;
const BASE = "/chakravyuha/";
const ARTIFACTS = "/opt/cursor/artifacts";
const FRAME_DIR = path.join("/tmp", "r9-turntable-frames");

let server: ReturnType<typeof spawn> | null = null;

test.beforeAll(async () => {
  rmSync(serveRoot, { recursive: true, force: true });
  mkdirSync(path.join(serveRoot, "chakravyuha"), { recursive: true });
  cpSync(path.join(root, "dist"), path.join(serveRoot, "chakravyuha"), { recursive: true });
  mkdirSync(ARTIFACTS, { recursive: true });
  rmSync(FRAME_DIR, { recursive: true, force: true });
  mkdirSync(FRAME_DIR, { recursive: true });
  server = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], {
    stdio: "ignore",
    cwd: serveRoot,
  });
  for (let i = 0; i < 50; i++) {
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
  await new Promise((r) => setTimeout(r, 200));
});

async function pump(page: import("@playwright/test").Page, count: number, ms = 40): Promise<void> {
  for (let i = 0; i < count; i++) {
    await page.evaluate(() => {
      (window as unknown as { __CHAKRA__: { pumpScene: (dt?: number) => void } }).__CHAKRA__.pumpScene(
        1 / 24,
      );
    });
    await page.waitForTimeout(ms);
  }
}

test("R9 Abhimanyu 3D — gameplay, showcase, turntable MP4 & screenshots", async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(String(err)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  await page.setViewportSize({ width: 1280, height: 720 });

  await page.goto(`http://127.0.0.1:${PORT}${BASE}`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => (window as unknown as { __CHAKRA__?: unknown }).__CHAKRA__);
  await page.locator("#board").click();
  await pump(page, 20, 35);
  await page.screenshot({ path: `${ARTIFACTS}/03-r9-abhimanyu-ingame-combat.png` });

  await page.evaluate(() => {
    const api = window as unknown as {
      __CHAKRA__: { restart: () => void; showcaseR6Ring3Draw: () => void };
    };
    api.__CHAKRA__.restart();
    api.__CHAKRA__.showcaseR6Ring3Draw();
  });
  await pump(page, 16, 40);
  await page.screenshot({ path: `${ARTIFACTS}/02-r9-abhimanyu-fulldraw-bow.png` });

  await page.keyboard.press(" ");
  await pump(page, 8, 45);
  await page.screenshot({ path: `${ARTIFACTS}/04-r9-abhimanyu-dodgeroll-cloth.png` });

  const showcaseUrl = `http://127.0.0.1:${PORT}${BASE}?showcase=abhimanyu`;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await page.goto(showcaseUrl, { waitUntil: "domcontentloaded", timeout: 15_000 });
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 400));
      if (attempt === 4) throw new Error("showcase server unreachable");
    }
  }
  await page.waitForFunction(() => (window as unknown as { __CHAKRA__?: unknown }).__CHAKRA__);
  await pump(page, 30, 30);
  await page.screenshot({ path: `${ARTIFACTS}/01-r9-abhimanyu-closeup-front.png` });

  const fps = 24;
  const frames = 216;
  const batchSize = 24;
  let frameIndex = 0;
  for (let b = 0; b < frames / batchSize; b++) {
    const dataUrls = await page.evaluate((count) => {
      const api = window as unknown as { __CHAKRA__: { pumpScene: (dt?: number) => void } };
      const canvas = document.querySelector<HTMLCanvasElement>("#board")!;
      const urls: string[] = [];
      for (let i = 0; i < count; i++) {
        api.__CHAKRA__.pumpScene(1 / 24);
        urls.push(canvas.toDataURL("image/png"));
      }
      return urls;
    }, batchSize);
    for (const url of dataUrls) {
      const base64 = url.replace(/^data:image\/png;base64,/, "");
      writeFileSync(
        path.join(FRAME_DIR, `frame_${String(frameIndex).padStart(4, "0")}.png`),
        Buffer.from(base64, "base64"),
      );
      frameIndex++;
    }
  }
  execSync(
    `ffmpeg -y -framerate ${fps} -i frame_%04d.png -frames:v ${frames} -vf scale=1280:720 -c:v libx264 -pix_fmt yuv420p "${ARTIFACTS}/abhimanyu-3d-turntable.mp4"`,
    { cwd: FRAME_DIR, stdio: "pipe" },
  );

  expect(errors).toEqual([]);
});