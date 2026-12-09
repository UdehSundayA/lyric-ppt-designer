/**
 * Pure TypeScript RGBA -> PNG encoder (zero native dependencies).
 * Uses valid zlib stored DEFLATE blocks so generated data URLs load reliably
 * in browsers, PptxGenJS, PowerPoint, and LibreOffice Impress.
 */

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

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  const MOD = 65521;
  for (let i = 0; i < bytes.length; i += 1) {
    a = (a + bytes[i]) % MOD;
    b = (b + a) % MOD;
  }
  return ((b << 16) | a) >>> 0;
}

function writeUInt32BE(buf: Uint8Array, offset: number, val: number): void {
  buf[offset] = (val >>> 24) & 0xff;
  buf[offset + 1] = (val >>> 16) & 0xff;
  buf[offset + 2] = (val >>> 8) & 0xff;
  buf[offset + 3] = val & 0xff;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  writeUInt32BE(chunk, 0, data.length);
  for (let i = 0; i < 4; i += 1) {
    chunk[4 + i] = type.charCodeAt(i);
  }
  chunk.set(data, 8);
  const crc = crc32(chunk.subarray(4, 8 + data.length));
  writeUInt32BE(chunk, 8 + data.length, crc);
  return chunk;
}

function deflateStored(raw: Uint8Array): Uint8Array {
  const MAX_BLOCK = 65535;
  const blockCount = Math.max(1, Math.ceil(raw.length / MAX_BLOCK));
  const out = new Uint8Array(2 + raw.length + blockCount * 5 + 4);
  // zlib header: CMF=0x78 (DEFLATE, 32K window), FLG=0x01 (no dict, FCHECK valid)
  out[0] = 0x78;
  out[1] = 0x01;

  let inOffset = 0;
  let outOffset = 2;
  for (let b = 0; b < blockCount; b += 1) {
    const remaining = raw.length - inOffset;
    const len = Math.min(MAX_BLOCK, remaining);
    const isFinal = b === blockCount - 1 ? 1 : 0;

    out[outOffset] = isFinal;
    out[outOffset + 1] = len & 0xff;
    out[outOffset + 2] = (len >>> 8) & 0xff;
    const nlen = (~len) & 0xffff;
    out[outOffset + 3] = nlen & 0xff;
    out[outOffset + 4] = (nlen >>> 8) & 0xff;
    outOffset += 5;

    if (len > 0) {
      out.set(raw.subarray(inOffset, inOffset + len), outOffset);
      inOffset += len;
      outOffset += len;
    }
  }

  writeUInt32BE(out, outOffset, adler32(raw));
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function encodeRgbaToPngBytes(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Uint8Array {
  const w = Math.max(1, Math.floor(width));
  const h = Math.max(1, Math.floor(height));
  const stride = w * 4 + 1;
  const scanlines = new Uint8Array(stride * h);

  for (let y = 0; y < h; y += 1) {
    const rowStart = y * stride;
    scanlines[rowStart] = 0; // filter type 0 (None)
    const srcStart = y * w * 4;
    scanlines.set(rgba.subarray(srcStart, srcStart + w * 4), rowStart + 1);
  }

  const ihdrData = new Uint8Array(13);
  writeUInt32BE(ihdrData, 0, w);
  writeUInt32BE(ihdrData, 4, h);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 6; // color type RGBA
  ihdrData[10] = 0; // compression
  ihdrData[11] = 0; // filter
  ihdrData[12] = 0; // interlace

  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = makePngChunk('IHDR', ihdrData);
  const idat = makePngChunk('IDAT', deflateStored(scanlines));
  const iend = makePngChunk('IEND', new Uint8Array(0));

  const out = new Uint8Array(signature.length + ihdr.length + idat.length + iend.length);
  let pos = 0;
  for (const part of [signature, ihdr, idat, iend]) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}

export function encodeRgbaToPngDataUrl(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): string {
  const bytes = encodeRgbaToPngBytes(rgba, width, height);
  return `data:image/png;base64,${bytesToBase64(bytes)}`;
}
