import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const CARDS_DIR = path.join(__dirname, "cards");
const README_PATH = path.join(ROOT_DIR, "README.md");

async function main() {
  const errors = [];
  const files = (await fs.readdir(CARDS_DIR)).filter((f) => f.endsWith(".svg"));

  if (files.length === 0) {
    throw new Error("No SVG files found in profile/cards/");
  }

  for (const file of files) {
    const content = await fs.readFile(path.join(CARDS_DIR, file), "utf8");
    if (!content.startsWith("<svg ") || !content.trim().endsWith("</svg>")) {
      errors.push(`${file}: invalid SVG root wrapper`);
    }
    if (/<script\b/i.test(content)) {
      errors.push(`${file}: contains forbidden <script> tag`);
    }
    if (/\son[a-z]+\s*=/i.test(content)) {
      errors.push(`${file}: contains forbidden inline event handler`);
    }
    const externalRefs = content.match(/https?:\/\/[^\s"'<>)]+/gi) || [];
    const nonXmlns = externalRefs.filter((u) => u !== "http://www.w3.org/2000/svg");
    if (nonXmlns.length > 0) {
      errors.push(`${file}: contains external URL(s): ${nonXmlns.join(", ")}`);
    }
    if (!content.includes("data:font/woff2;base64,")) {
      errors.push(`${file}: missing embedded base64 JetBrains Mono font`);
    }
    if (!content.includes("prefers-reduced-motion: reduce")) {
      errors.push(`${file}: missing prefers-reduced-motion support`);
    }
    if (!/viewBox="\d+ \d+ \d+ \d+"/.test(content)) {
      errors.push(`${file}: missing valid viewBox`);
    }
  }

  const readme = await fs.readFile(README_PATH, "utf8");
  const imgMatches = [...readme.matchAll(/<img\s+src="([^"]+)"\s+alt="([^"]*)"\s+width="([^"]+)"\s*\/>/g)];
  const sourceMatches = [...readme.matchAll(/<source\s+media="\(prefers-color-scheme:\s*(dark|light)\)"\s+srcset="([^"]+)"\s*\/>/g)];

  if (imgMatches.length === 0) {
    errors.push("README.md: no <img> tags found");
  }
  for (const [, src, alt] of imgMatches) {
    if (!alt.trim()) errors.push(`README.md: empty alt text for ${src}`);
    const abs = path.resolve(ROOT_DIR, src);
    try {
      await fs.access(abs);
    } catch {
      errors.push(`README.md: missing referenced SVG ${src}`);
    }
  }
  for (const [, , srcset] of sourceMatches) {
    const abs = path.resolve(ROOT_DIR, srcset);
    try {
      await fs.access(abs);
    } catch {
      errors.push(`README.md: missing referenced source SVG ${srcset}`);
    }
  }

  if (errors.length > 0) {
    console.error("[validate] Validation failed:");
    for (const e of errors) console.error(` - ${e}`);
    process.exit(1);
  }

  console.log(`[validate] All ${files.length} SVG cards and README.md (${imgMatches.length} images) passed validation.`);
}

main().catch((err) => {
  console.error("[validate] Error:", err.message);
  process.exit(1);
});
