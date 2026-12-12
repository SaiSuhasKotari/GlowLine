// Draws the Glowline icon (a glowing ring, amber to teal) and writes PNG files without extra libraries.
const zlib = require('zlib'), fs = require('fs');
function png(size) {
  const px = Buffer.alloc(size * size * 4);
  const c = size / 2, R = size * 0.30, w = size * 0.075;
  const lerp = (a, b, t) => a + (b - a) * t;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = x + 0.5 - c, dy = y + 0.5 - c, d = Math.hypot(dx, dy);
    const ang = (Math.atan2(dy, dx) / (2 * Math.PI) + 1) % 1, t = 0.5 - 0.5 * Math.cos(ang * 2 * Math.PI);
    const col = [lerp(255, 46, t), lerp(181, 211, t), lerp(71, 198, t)];
    // rounded-square dark background
    const r = size * 0.22, ax = Math.max(Math.abs(dx) - (c - r), 0), ay = Math.max(Math.abs(dy) - (c - r), 0);
    const inBg = Math.hypot(ax, ay) <= r;
    let out = inBg ? [16, 14, 22, 255] : [0, 0, 0, 0];
    const ring = Math.max(0, 1 - Math.abs(d - R) / w);
    const halo = Math.exp(-Math.pow((d - R) / (w * 2.6), 2)) * 0.55;
    const a = Math.min(1, Math.pow(ring, 0.6) + halo);
    if (inBg && a > 0) out = [lerp(out[0], col[0], a), lerp(out[1], col[1], a), lerp(out[2], col[2], a), 255];
    px.set(out.map(Math.round), (y * size + x) * 4);
  }
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); }
  const crcT = []; for (let n = 0; n < 256; n++) { let k = n; for (let i = 0; i < 8; i++) k = k & 1 ? 0xedb88320 ^ (k >>> 1) : k >>> 1; crcT[n] = k >>> 0; }
  const crc = b => { let k = 0xffffffff; for (const v of b) k = crcT[(k ^ v) & 255] ^ (k >>> 8); return (k ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const cr = Buffer.alloc(4); cr.writeUInt32BE(crc(td)); return Buffer.concat([len, td, cr]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
fs.writeFileSync(require('path').join(__dirname,'..','app','icon.png'), png(256));
console.log('icon written');
