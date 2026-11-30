import crypto from 'node:crypto';
import { get, run } from './db.js';

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyPassword(pw, stored) {
  try {
    const [algo, s, h] = String(stored).split('$');
    if (algo !== 'scrypt') return false;
    const calc = crypto.scryptSync(String(pw), Buffer.from(s, 'hex'), 64);
    const expected = Buffer.from(h, 'hex');
    return expected.length === calc.length && crypto.timingSafeEqual(calc, expected);
  } catch {
    return false;
  }
}

const SESSION_DAYS = 30;

export function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  run(
    `INSERT INTO sessions(token, user_id, expires_at) VALUES(?,?, datetime('now','localtime','+${SESSION_DAYS} days'))`,
    token, userId
  );
  return token;
}

export function userFromToken(token) {
  if (!token) return null;
  return (
    get(
      `SELECT u.id, u.username, u.name, u.role FROM sessions s JOIN users u ON u.id=s.user_id
       WHERE s.token=? AND s.expires_at > datetime('now','localtime') AND u.active=1`,
      token
    ) || null
  );
}

export function destroySession(token) {
  if (token) run('DELETE FROM sessions WHERE token=?', token);
}

export function cleanupSessions() {
  run(`DELETE FROM sessions WHERE expires_at <= datetime('now','localtime')`);
}

export function sessionCookie(token, maxAgeDays = SESSION_DAYS) {
  return `vs_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAgeDays * 86400}`;
}

export function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
