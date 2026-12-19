/**
 * Fetches CC0 Poly Haven PBR maps at 1k, resizes to 512×512 WebP into public/textures/<setId>/.
 * Run: node scripts/fetchPolyhavenPbr.mjs
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outRoot = path.join(root, "public", "textures");

/** @type {{ id: string; slug: string; credit: string }[]} */
const SETS = [
  {
    id: "arena-floor",
    slug: "slate_floor_02",
    credit: "Slate Floor 02 (Poly Haven, CC0) — dark temple basalt / soapstone flagstones",
  },
  {
    id: "ring-wall",
    slug: "sandstone_blocks_04",
    credit: "Sandstone Blocks 04 (Poly Haven, CC0) — warm weathered carved fortress masonry",
  },
  {
    id: "brass-trim",
    slug: "metal_plate_02",
    credit: "Metal Plate 02 (Poly Haven, CC0) — warm-tinted as tarnished brass trim",
  },
];

const RES = "1k";
const SIZE = 512;

async function phFiles(slug) {
  const res = await fetch(`https://api.polyhaven.com/files/${slug}`);
  if (!res.ok) throw new Error(`Poly Haven files API ${res.status} for ${slug}`);
  return res.json();
}

function urlFor(files, key, ext = "jpg") {
  const node = files[key]?.[RES]?.[ext] ?? files[key]?.["2k"]?.[ext] ?? files[key]?.["1k"]?.[ext];
  if (!node?.url) throw new Error(`Missing ${key} ${RES} for asset`);
  return node.url;
}

async function download(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed ${res.status}: ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

function toWebp(inputBuffer, destPath, quality = 82) {
  const tmpIn = `${destPath}.src.jpg`;
  writeFileSync(tmpIn, inputBuffer);
  try {
    execFileSync(
      "ffmpeg",
      ["-y", "-i", tmpIn, "-vf", `scale=${SIZE}:${SIZE}`, "-q:v", String(quality), destPath],
      { stdio: "pipe" },
    );
  } finally {
    rmSync(tmpIn, { force: true });
  }
}

function armMetalnessToWebp(inputBuffer, destPath) {
  const tmpIn = `${destPath}.arm.jpg`;
  writeFileSync(tmpIn, inputBuffer);
  try {
    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-i",
        tmpIn,
        "-vf",
        `scale=${SIZE}:${SIZE},format=rgb24,extractplanes=b`,
        "-q:v",
        "82",
        destPath,
      ],
      { stdio: "pipe" },
    );
  } finally {
    rmSync(tmpIn, { force: true });
  }
}

async function processSet({ id, slug }) {
  const files = await phFiles(slug);
  const dir = path.join(outRoot, id);
  mkdirSync(dir, { recursive: true });

  const diffUrl = urlFor(files, "Diffuse");
  const norUrl = urlFor(files, "nor_gl");
  const roughUrl = urlFor(files, "Rough");

  const [diffBuf, norBuf, roughBuf] = await Promise.all([
    download(diffUrl),
    download(norUrl),
    download(roughUrl),
  ]);

  toWebp(diffBuf, path.join(dir, "albedo.webp"));
  toWebp(norBuf, path.join(dir, "normal.webp"));
  toWebp(roughBuf, path.join(dir, "roughness.webp"));

  if (files.arm) {
    const armUrl = urlFor(files, "arm");
    const armBuf = await download(armUrl);
    armMetalnessToWebp(armBuf, path.join(dir, "metalness.webp"));
  } else {
    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-f",
        "lavfi",
        "-i",
        `color=c=black:s=${SIZE}x${SIZE}`,
        "-q:v",
        "82",
        path.join(dir, "metalness.webp"),
      ],
      { stdio: "pipe" },
    );
  }

  console.log(`OK ${id} <= ${slug}`);
  return slug;
}

const credits = [];
for (const set of SETS) {
  await processSet(set);
  credits.push(`- **${set.id}**: ${set.credit} — \`${set.slug}\``);
}

const creditsPath = path.join(root, "CREDITS.md");
writeFileSync(
  creditsPath,
  `# Asset credits\n\n## Round 8 PBR textures (Poly Haven, CC0)\n\n${credits.join("\n")}\n\n[Poly Haven](https://polyhaven.com) assets are CC0.\n`,
);
console.log("Wrote CREDITS.md");