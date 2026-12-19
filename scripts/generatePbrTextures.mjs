/**
 * Offline fallback when Poly Haven CDN is unreachable.
 * Writes procedural seamless 512×512 WebP tiles under public/textures/.
 *
 * Prefer: npm run textures:fetch
 */
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SIZE = 512;

/** @type {{ id: string; albedo: string; normal: string; rough: string }[]} */
const SETS = [
  {
    id: "arena-floor",
    albedo: "color=c=0xb8925A:s=512x512",
    normal: "color=c=0x8080FF:s=512x512",
    rough: "color=c=0xE8E8E8:s=512x512",
  },
  {
    id: "ring-wall",
    albedo: "color=c=0x5A524A:s=512x512",
    normal: "color=c=0x8080FF:s=512x512",
    rough: "color=c=0xD0D0D0:s=512x512",
  },
  {
    id: "brass-trim",
    albedo: "color=c=0xC9A04A:s=512x512",
    normal: "color=c=0x8080FF:s=512x512",
    rough: "color=c=0x909090:s=512x512",
  },
];

function writeWebp(dir, name, lavfi) {
  execFileSync(
    "ffmpeg",
    ["-y", "-f", "lavfi", "-i", lavfi, "-q:v", "82", path.join(dir, name)],
    { stdio: "pipe" },
  );
}

for (const set of SETS) {
  const dir = path.join(root, "public", "textures", set.id);
  mkdirSync(dir, { recursive: true });
  writeWebp(dir, "albedo.webp", set.albedo);
  writeWebp(dir, "normal.webp", set.normal);
  writeWebp(dir, "roughness.webp", set.rough);
  writeWebp(dir, "metalness.webp", "color=c=0x101010:s=512x512");
  console.log(`generated ${set.id} (procedural fallback — run textures:fetch for Poly Haven)`);
}