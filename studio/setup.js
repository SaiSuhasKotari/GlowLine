import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
if (existsSync('.env')) {
  console.log('Existing .env preserved. Set AUTH_REQUIRED=true and use a private JWT_SECRET (32+ characters).');
} else {
  const template = readFileSync('.env.example','utf8');
  writeFileSync('.env',template.replace(/^JWT_SECRET=.*$/m, 'JWT_SECRET='+randomBytes(48).toString('hex')), {flag:'wx',mode:0o600});
  console.log('Created private .env. Keep this file out of Git.');
}
