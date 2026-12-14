import { createHash } from 'node:crypto';
import { verifyToken } from './security.js';

const subscribers = new Map();
const encoder = new TextEncoder();

function serverFrame(value, opcode = 1) {
  const payload = typeof value === 'string' ? encoder.encode(value) : value;
  let header;
  if (payload.length < 126) header = Buffer.from([0x80 | opcode, payload.length]);
  else { header = Buffer.alloc(4); header[0] = 0x80 | opcode; header[1] = 126; header.writeUInt16BE(payload.length, 2); }
  return Buffer.concat([header, Buffer.from(payload)]);
}

function answerHandshake(socket, key, protocol) {
  const accept = createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\nSec-WebSocket-Protocol: ${protocol}\r\n\r\n`);
}

export function attachRealtime(server) {
  server.on('upgrade', (req, socket) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname !== '/api/live') { socket.destroy(); return; }
    const origin = req.headers.origin;
    if (process.env.CLIENT_ORIGIN && origin && origin !== process.env.CLIENT_ORIGIN) { socket.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
    const protocols = String(req.headers['sec-websocket-protocol'] || '').split(',').map(value => value.trim());
    const bearer = protocols.find(value => value.startsWith('jwt.'))?.slice(4);
    const claims = verifyToken(bearer, process.env.JWT_SECRET);
    const key = req.headers['sec-websocket-key'];
    if (!claims || !key || !protocols.includes('glowline')) { socket.end('HTTP/1.1 401 Unauthorized\r\n\r\n'); return; }
    answerHandshake(socket, key, 'glowline');
    const client = { socket, ownerId: claims.sub };
    const group = subscribers.get(client.ownerId) || new Set(); group.add(client); subscribers.set(client.ownerId, group);
    socket.write(serverFrame(JSON.stringify({ type: 'connected', at: new Date().toISOString() })));
    let buffer = Buffer.alloc(0);
    socket.on('data', chunk => {
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 2) {
        const opcode = buffer[0] & 0x0f, masked = (buffer[1] & 0x80) !== 0;
        let size = buffer[1] & 0x7f, offset = 2;
        if (size === 126) { if (buffer.length < 4) return; size = buffer.readUInt16BE(2); offset = 4; }
        else if (size === 127) { socket.destroy(); return; }
        if (masked) offset += 4;
        if (buffer.length < offset + size) return;
        const maskOffset = offset - (masked ? 4 : 0);
        const payload = Buffer.from(buffer.subarray(offset, offset + size));
        if (masked) for (let i = 0; i < payload.length; i++) payload[i] ^= buffer[maskOffset + (i % 4)];
        buffer = buffer.subarray(offset + size);
        if (opcode === 8) { socket.end(serverFrame(Buffer.alloc(0), 8)); return; }
        if (opcode === 9) socket.write(serverFrame(payload, 10));
      }
    });
    socket.on('close', () => { group.delete(client); if (!group.size) subscribers.delete(client.ownerId); });
    socket.on('error', () => { group.delete(client); if (!group.size) subscribers.delete(client.ownerId); });
  });
}

export function publish(ownerId, event) {
  const message = serverFrame(JSON.stringify({ ...event, at: new Date().toISOString() }));
  for (const client of subscribers.get(ownerId) || []) {
    if (client.socket.destroyed || !client.socket.writable) continue;
    client.socket.write(message);
  }
}
