#!/usr/bin/env node
'use strict';

/**
 * Generates crisp icons for Linux/macOS/Windows packaging using only Node.js built-ins:
 *   - assets/icon.png (512x512 RGBA PNG — required by electron-builder for AppImage & macOS .icns/.dmg)
 *   - assets/icon.ico (256x256 PNG-embedded ICO — native Windows .exe installer & app icon)
 */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const PNG_OUT_PATH = path.join(__dirname, '..', 'assets', 'icon.png');
const ICO_OUT_PATH = path.join(__dirname, '..', 'assets', 'icon.ico');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const combined = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([lenBuf, combined, crcBuf]);
}

function pointInPoly(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function roundedRectSdf(x, y, cx, cy, hw, hh, r) {
  const dx = Math.abs(x - cx) - hw + r;
  const dy = Math.abs(y - cy) - hh + r;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

function generatePngBuffer(size) {
  const scale = size / 256;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const boltPoly = [
    [144, 34],
    [84, 136],
    [122, 136],
    [106, 222],
    [176, 112],
    [134, 112]
  ];

  const bars = [
    { x0: 36, x1: 54, y0: 150, y1: 206 },
    { x0: 60, x1: 78, y0: 118, y1: 206 },
    { x0: 178, x1: 196, y0: 110, y1: 206 },
    { x0: 202, x1: 220, y0: 144, y1: 206 }
  ];

  for (let py = 0; py < size; py++) {
    const rowStart = py * (size * 4 + 1);
    raw[rowStart] = 0; // filter type 0
    const y = py / scale;

    for (let px = 0; px < size; px++) {
      const idx = rowStart + 1 + px * 4;
      const x = px / scale;
      const sdf = roundedRectSdf(x, y, 128, 128, 116, 116, 44);
      if (sdf > 1) {
        raw[idx] = 0;
        raw[idx + 1] = 0;
        raw[idx + 2] = 0;
        raw[idx + 3] = 0;
        continue;
      }

      const tx = x / 256;
      const ty = y / 256;
      // Cosmic aurora background gradient
      let r = Math.round(11 + tx * 24 + ty * 12);
      let g = Math.round(16 + (1 - tx) * 18 + ty * 26);
      let b = Math.round(42 + Math.sin(tx * Math.PI) * 55 + (1 - ty) * 28);
      let a = sdf < 0 ? 255 : Math.max(0, Math.min(255, Math.round((1 - sdf) * 255)));

      // Border highlight
      if (sdf > -6 && sdf <= 0.5) {
        r = Math.round(66 + tx * 95);
        g = Math.round(133 + (1 - tx) * 80);
        b = 244;
      }

      // Spectrum bars
      for (const bar of bars) {
        if (x >= bar.x0 && x <= bar.x1 && y >= bar.y0 && y <= bar.y1) {
          const barT = 1 - (y - bar.y0) / (bar.y1 - bar.y0);
          r = Math.round(barT * 161);
          g = Math.round(255 - barT * 110);
          b = Math.round(65 + barT * 180);
        }
      }

      // Iconic golden Winamp lightning bolt
      if (pointInPoly(x, y, boltPoly)) {
        const bt = (y - 34) / 188;
        r = 255;
        g = Math.round(234 - bt * 150);
        b = Math.round(15 + bt * 95);
      }

      raw[idx] = Math.max(0, Math.min(255, r));
      raw[idx + 1] = Math.max(0, Math.min(255, g));
      raw[idx + 2] = Math.max(0, Math.min(255, b));
      raw[idx + 3] = a;
    }
  }

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0))
  ]);
}

function wrapPngAsIco(png256Buffer) {
  // ICONDIR (6 bytes) + 1 ICONDIRENTRY (16 bytes) + PNG payload
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = ICO
  header.writeUInt16LE(1, 4); // count = 1

  const entry = Buffer.alloc(16);
  entry[0] = 0; // width 256 (0 means 256 in ICO spec)
  entry[1] = 0; // height 256
  entry[2] = 0; // color palette
  entry[3] = 0; // reserved
  entry.writeUInt16LE(1, 4); // color planes
  entry.writeUInt16LE(32, 6); // bits per pixel
  entry.writeUInt32LE(png256Buffer.length, 8); // image size
  entry.writeUInt32LE(22, 12); // image offset (6 + 16)

  return Buffer.concat([header, entry, png256Buffer]);
}

fs.mkdirSync(path.dirname(PNG_OUT_PATH), { recursive: true });
const png512 = generatePngBuffer(512);
const png256 = generatePngBuffer(256);
const ico = wrapPngAsIco(png256);

fs.writeFileSync(PNG_OUT_PATH, png512);
fs.writeFileSync(ICO_OUT_PATH, ico);
console.log(`Generated ${PNG_OUT_PATH} (512x512, ${png512.length} bytes)`);
console.log(`Generated ${ICO_OUT_PATH} (256x256 ICO, ${ico.length} bytes)`);
