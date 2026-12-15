import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import subsetFont from "subset-font";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..", "..");

const FONT_PATHS = {
  400: path.join(
    ROOT_DIR,
    "node_modules",
    "@fontsource",
    "jetbrains-mono",
    "files",
    "jetbrains-mono-latin-400-normal.woff2"
  ),
  700: path.join(
    ROOT_DIR,
    "node_modules",
    "@fontsource",
    "jetbrains-mono",
    "files",
    "jetbrains-mono-latin-700-normal.woff2"
  ),
};

const rawFontCache = new Map();

async function getRawFont(weight) {
  if (!rawFontCache.has(weight)) {
    const buf = await fs.readFile(FONT_PATHS[weight]);
    rawFontCache.set(weight, buf);
  }
  return rawFontCache.get(weight);
}

export function escapeXml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function shortHash(text) {
  return crypto.createHash("sha1").update(String(text)).digest("hex").slice(0, 7);
}

export function wrapText(text, maxChars) {
  const words = String(text ?? "").trim().split(/\s+/);
  const lines = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function formatNumber(n) {
  const num = Number(n) || 0;
  return new Intl.NumberFormat("en-US").format(num);
}

export function uniqueChars(text) {
  return Array.from(new Set(String(text ?? ""))).join("");
}

export async function buildEmbeddedFontCss(regularText, boldText = "") {
  const regChars = uniqueChars(`${regularText} `);
  const boldChars = uniqueChars(`${boldText || regularText} `);

  const [regBuf, boldBuf] = await Promise.all([getRawFont(400), getRawFont(700)]);
  const [regSub, boldSub] = await Promise.all([
    subsetFont(regBuf, regChars, { targetFormat: "woff2" }),
    subsetFont(boldBuf, boldChars, { targetFormat: "woff2" }),
  ]);

  return `
@font-face {
  font-family: 'JetBrains Mono';
  font-style: normal;
  font-weight: 400;
  font-display: block;
  src: url('data:font/woff2;base64,${regSub.toString("base64")}') format('woff2');
}
@font-face {
  font-family: 'JetBrains Mono';
  font-style: normal;
  font-weight: 700;
  font-display: block;
  src: url('data:font/woff2;base64,${boldSub.toString("base64")}') format('woff2');
}
`.trim();
}

export function buildDelayClasses(prefix, count, totalDelayWindowSec, cycleSec, animRuleName) {
  const lines = [];
  for (let i = 0; i < count; i += 1) {
    const delay = count > 1 ? ((i / (count - 1)) * totalDelayWindowSec).toFixed(3) : "0.000";
    lines.push(`.${prefix}-${i} { animation: ${animRuleName} ${cycleSec}s ease-in-out ${delay}s infinite; }`);
  }
  return lines.join("\n");
}

export function renderCardShell({
  width,
  height,
  theme,
  colors,
  title,
  desc,
  fontCss,
  css,
  body,
  sampleBadge = false,
}) {
  const titleId = `title-${theme}-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const descId = `desc-${theme}-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

  const sampleBadgeSvg = sampleBadge
    ? `
  <g transform="translate(${width - 122}, 18)">
    <rect x="0" y="0" width="98" height="22" rx="4" fill="${colors.squares[0]}" stroke="${colors.squares[3]}" stroke-width="1"/>
    <rect x="7" y="7" width="8" height="8" rx="1.5" fill="${colors.squares[3]}"/>
    <text x="20" y="15" font-size="10" font-weight="700" fill="${colors.squares[3]}" letter-spacing="0.5">SAMPLE DATA</text>
  </g>`
    : "";

  const cornerPixels = `
  <g opacity="0.65">
    <rect x="12" y="12" width="4" height="4" rx="1" fill="${colors.squares[2]}"/>
    <rect x="18" y="12" width="4" height="4" rx="1" fill="${colors.squares[1]}"/>
    <rect x="12" y="18" width="4" height="4" rx="1" fill="${colors.squares[1]}"/>
    <rect x="${width - 16}" y="${height - 16}" width="4" height="4" rx="1" fill="${colors.squares[2]}"/>
    <rect x="${width - 22}" y="${height - 16}" width="4" height="4" rx="1" fill="${colors.squares[1]}"/>
    <rect x="${width - 16}" y="${height - 22}" width="4" height="4" rx="1" fill="${colors.squares[1]}"/>
  </g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-labelledby="${titleId} ${descId}">
  <title id="${titleId}">${escapeXml(title)}</title>
  <desc id="${descId}">${escapeXml(desc)}</desc>
  <style>
    ${fontCss}
    svg {
      font-family: 'JetBrains Mono', monospace;
    }
    text {
      font-family: 'JetBrains Mono', monospace;
    }
    ${css}
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
      }
      .anim-reset {
        opacity: 1 !important;
        transform: none !important;
      }
    }
  </style>
  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="12" fill="${colors.bg}" stroke="${colors.border}" stroke-width="2"/>
  ${cornerPixels}
  ${body}
  ${sampleBadgeSvg}
</svg>`;
}
