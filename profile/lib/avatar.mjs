import path from "node:path";
import sharp from "sharp";

function removeOuterBackground(rgba, width, height) {
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const isBgPixel = (idx) => {
    const o = idx * 4;
    const r = rgba[o];
    const g = rgba[o + 1];
    const b = rgba[o + 2];
    const a = rgba[o + 3];
    if (a < 50) return true;
    // Near-white studio cutout background
    return r >= 238 && g >= 238 && b >= 238;
  };

  const enqueue = (x, y) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const idx = y * width + x;
    if (visited[idx]) return;
    if (!isBgPixel(idx)) return;
    visited[idx] = 1;
    queue[tail++] = idx;
  };

  for (let x = 0; x < width; x += 1) {
    enqueue(x, 0);
    enqueue(x, height - 1);
  }
  for (let y = 0; y < height; y += 1) {
    enqueue(0, y);
    enqueue(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    rgba[idx * 4 + 3] = 0;
    const x = idx % width;
    const y = (idx - x) / width;
    enqueue(x + 1, y);
    enqueue(x - 1, y);
    enqueue(x, y + 1);
    enqueue(x, y - 1);
  }
}

/**
 * Loads the avatar image, removes outer white/transparent cutout background,
 * crops squarely to the head/face region, downsamples to gridSize x gridSize,
 * and quantizes foreground pixels into `shadeCount` levels (-1 for background).
 */
export async function buildPixelAvatarGrid(avatarAbsPath, { gridSize = 40, shadeCount = 7 } = {}) {
  const img = sharp(path.resolve(avatarAbsPath)).ensureAlpha();
  const meta = await img.metadata();
  const { width, height } = meta;

  const { data: fullRaw } = await img.raw().toBuffer({ resolveWithObject: true });
  removeOuterBackground(fullRaw, width, height);

  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const alpha = fullRaw[(y * width + x) * 4 + 3];
      if (alpha > 45) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  let cropBox;
  if (maxX > minX && maxY > minY) {
    const fgWidth = maxX - minX + 1;
    const fgHeight = maxY - minY + 1;
    const size = Math.min(Math.round(Math.max(fgWidth * 0.92, fgHeight * 0.68)), width, height);
    const centerX = Math.round((minX + maxX) / 2);
    const left = Math.max(0, Math.min(width - size, centerX - Math.round(size / 2)));
    const top = Math.max(0, Math.min(height - size, Math.max(0, minY - Math.round(size * 0.08))));
    cropBox = { left, top, width: size, height: size };
  } else {
    const size = Math.min(width, height);
    cropBox = {
      left: Math.round((width - size) / 2),
      top: 0,
      width: size,
      height: size,
    };
  }

  const { data } = await sharp(fullRaw, { raw: { width, height, channels: 4 } })
    .extract(cropBox)
    .resize(gridSize, gridSize, { kernel: "lanczos3" })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const lumValues = [];
  const rawGrid = Array.from({ length: gridSize }, () => Array(gridSize).fill(null));

  for (let r = 0; r < gridSize; r += 1) {
    for (let c = 0; c < gridSize; c += 1) {
      const idx = (r * gridSize + c) * 4;
      const red = data[idx];
      const green = data[idx + 1];
      const blue = data[idx + 2];
      const alpha = data[idx + 3];

      if (alpha < 75) {
        rawGrid[r][c] = -1;
      } else {
        const lum = 0.299 * red + 0.587 * green + 0.114 * blue;
        rawGrid[r][c] = lum;
        lumValues.push(lum);
      }
    }
  }

  const sorted = [...lumValues].sort((a, b) => a - b);
  const low = sorted.length > 0 ? sorted[Math.floor(sorted.length * 0.04)] : 0;
  const high = sorted.length > 0 ? sorted[Math.floor(sorted.length * 0.96)] : 255;
  const span = Math.max(1, high - low);

  const grid = Array.from({ length: gridSize }, () => Array(gridSize).fill(-1));
  for (let r = 0; r < gridSize; r += 1) {
    for (let c = 0; c < gridSize; c += 1) {
      const val = rawGrid[r][c];
      if (val === -1) {
        grid[r][c] = -1;
        continue;
      }
      const norm = Math.max(0, Math.min(1, (val - low) / span));
      const curved = Math.pow(norm, 0.92);
      const level = Math.min(shadeCount - 1, Math.floor(curved * shadeCount));
      grid[r][c] = level;
    }
  }

  return grid;
}
