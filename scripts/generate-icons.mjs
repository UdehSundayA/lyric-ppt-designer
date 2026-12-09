import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function encodePng(rgba, width, height) {
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0;
    Buffer.from(rgba.buffer, y * width * 4, width * 4).copy(raw, rowStart + 1);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function insideRoundedRect(x, y, rx, ry, rw, rh, radius) {
  if (x < rx || x > rx + rw || y < ry || y > ry + rh) return false;
  const cx = Math.max(rx + radius, Math.min(x, rx + rw - radius));
  const cy = Math.max(ry + radius, Math.min(y, ry + rh - radius));
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= radius * radius;
}

function renderBrandIcon(size, maskable = false) {
  const rgba = new Uint8ClampedArray(size * size * 4);
  const pad = maskable ? size * 0.14 : 0;
  const innerSize = size - pad * 2;
  const corner = maskable ? 0 : size * 0.22;

  for (let y = 0; y < size; y += 1) {
    const ny = y / Math.max(1, size - 1);
    for (let x = 0; x < size; x += 1) {
      const nx = x / Math.max(1, size - 1);
      const idx = (y * size + x) * 4;

      if (!maskable && !insideRoundedRect(x, y, 0, 0, size - 1, size - 1, corner)) {
        rgba[idx + 3] = 0;
        continue;
      }

      // Indigo -> Royal Violet -> Warm Amber gradient
      const t = Math.min(1, Math.max(0, nx * 0.55 + ny * 0.45));
      let r = t < 0.65 ? lerp(24, 67, t / 0.65) : lerp(67, 240, (t - 0.65) / 0.35);
      let g = t < 0.65 ? lerp(27, 56, t / 0.65) : lerp(56, 158, (t - 0.65) / 0.35);
      let b = t < 0.65 ? lerp(75, 202, t / 0.65) : lerp(202, 24, (t - 0.65) / 0.35);

      const ix = (x - pad) / innerSize;
      const iy = (y - pad) / innerSize;

      // Inner dark 16:9 slide frame
      const inFrame = insideRoundedRect(
        ix,
        iy,
        0.18,
        0.24,
        0.64,
        0.38,
        0.06,
      );
      const inBorder =
        inFrame &&
        !insideRoundedRect(ix, iy, 0.205, 0.265, 0.59, 0.33, 0.045);

      if (inBorder) {
        r = 253;
        g = 230;
        b = 138;
      } else if (inFrame) {
        r = lerp(r, 15, 0.72);
        g = lerp(g, 23, 0.72);
        b = lerp(b, 42, 0.72);
      }

      // Lyric bars inside slide frame
      const bar1 = ix >= 0.3 && ix <= 0.7 && iy >= 0.36 && iy <= 0.415;
      const bar2 = ix >= 0.36 && ix <= 0.64 && iy >= 0.46 && iy <= 0.51;
      // Projector stand accent line
      const stand = ix >= 0.37 && ix <= 0.63 && iy >= 0.69 && iy <= 0.75;

      if (bar1 || bar2) {
        r = 248;
        g = 250;
        b = 252;
      } else if (stand) {
        r = 253;
        g = 224;
        b = 115;
      }

      rgba[idx] = Math.round(r);
      rgba[idx + 1] = Math.round(g);
      rgba[idx + 2] = Math.round(b);
      rgba[idx + 3] = 255;
    }
  }

  return encodePng(rgba, size, size);
}

function buildIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // ICON
  header.writeUInt16LE(entries.length, 4);

  const dirBuffers = [];
  let offset = 6 + entries.length * 16;

  for (const { size, png } of entries) {
    const dir = Buffer.alloc(16);
    dir[0] = size >= 256 ? 0 : size;
    dir[1] = size >= 256 ? 0 : size;
    dir[2] = 0;
    dir[3] = 0;
    dir.writeUInt16LE(1, 4);
    dir.writeUInt16LE(32, 6);
    dir.writeUInt32LE(png.length, 8);
    dir.writeUInt32LE(offset, 12);
    dirBuffers.push(dir);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirBuffers, ...entries.map((e) => e.png)]);
}

const pwaDir = path.resolve('public/icons');
const tauriDir = path.resolve('src-tauri/icons');
fs.mkdirSync(pwaDir, { recursive: true });
fs.mkdirSync(tauriDir, { recursive: true });

fs.writeFileSync(path.join(pwaDir, 'icon-192.png'), renderBrandIcon(192, false));
fs.writeFileSync(path.join(pwaDir, 'icon-512.png'), renderBrandIcon(512, false));
fs.writeFileSync(path.join(pwaDir, 'icon-512-maskable.png'), renderBrandIcon(512, true));
fs.writeFileSync(path.join(pwaDir, 'apple-touch-icon.png'), renderBrandIcon(180, false));

const png32 = renderBrandIcon(32, false);
const png128 = renderBrandIcon(128, false);
const png512 = renderBrandIcon(512, false);
fs.writeFileSync(path.join(tauriDir, '32x32.png'), png32);
fs.writeFileSync(path.join(tauriDir, '128x128.png'), png128);
fs.writeFileSync(path.join(tauriDir, 'icon.png'), png512);
fs.writeFileSync(
  path.join(tauriDir, 'icon.ico'),
  buildIco([
    { size: 32, png: png32 },
    { size: 128, png: png128 },
  ]),
);

console.log('Generated PWA and Tauri icons successfully.');
