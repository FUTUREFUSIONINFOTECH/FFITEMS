import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db, type StoredUser } from './store.js';
import type { UserProfile } from './shared/types.js';

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

interface ActiveSession {
  tokenId: string;
  userId: string;
  loginHistoryId: string;
  expiresAt: number;
}

const activeSessions = new Map<string, ActiveSession>();

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function toPublicUser(user: StoredUser): UserProfile {
  const { passwordHash: _ignored, ...rest } = user;
  return rest;
}

export function createSessionToken(userId: string, loginHistoryId: string): string {
  const tokenId = crypto.randomUUID();
  const expiresAt = Date.now() + SESSION_TTL_MS;
  activeSessions.set(tokenId, { tokenId, userId, loginHistoryId, expiresAt });

  const payload = Buffer.from(JSON.stringify({ tokenId, userId, expiresAt })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): ActiveSession | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      tokenId: string;
      userId: string;
      expiresAt: number;
    };
    const session = activeSessions.get(parsed.tokenId);
    if (!session) return null;
    if (Date.now() > session.expiresAt) {
      activeSessions.delete(parsed.tokenId);
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export function revokeSessionToken(token: string): ActiveSession | null {
  const session = verifySessionToken(token);
  if (!session) return null;
  activeSessions.delete(session.tokenId);
  return session;
}

export interface AuthedRequest extends Request {
  authUser?: StoredUser;
  authSession?: ActiveSession;
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Invalid or expired session' });
    return;
  }
  const user = db.get().users.find((u) => u.id === session.userId);
  if (!user) {
    res.status(401).json({ error: 'Account not found' });
    return;
  }
  if (user.status !== 'Active') {
    res.status(403).json({ error: 'Account is inactive. Contact Super Admin.' });
    return;
  }
  req.authUser = user;
  req.authSession = session;
  next();
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.authUser || req.authUser.role !== 'super_admin') {
    res.status(403).json({ error: 'Super Admin authorization required' });
    return;
  }
  next();
}
