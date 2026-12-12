import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import {
  db,
  parseAdminPermissions,
  SUPER_ADMIN_PERMISSIONS,
  type AdminPermissions,
  type AdminRow,
} from './db.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_SECRET;
}

export interface SessionPayload {
  sub: string;
  userId: number | null;
  adminId: number | null;
  username: string;
  fullName: string;
  role: 'member' | 'admin' | 'super_admin';
  permissions?: AdminPermissions;
  iat: number;
  exp: number;
}

export interface AuthenticatedRequest extends Request {
  auth?: SessionPayload;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const original = Buffer.from(originalHex, 'hex');
    if (derived.length !== original.length) return false;
    return crypto.timingSafeEqual(derived, original);
  } catch {
    return false;
  }
}

export function safeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function signSessionToken(
  payload: Omit<SessionPayload, 'iat' | 'exp'>,
  ttlSeconds = 60 * 60 * 12,
): string {
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: SessionPayload = {
    ...payload,
    iat: now,
    exp: now + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  if (!safeStringEqual(providedSig, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    if (parsed.role !== 'member' && parsed.role !== 'admin' && parsed.role !== 'super_admin') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Your session has expired or is invalid. Please sign in again.' });
    return;
  }
  req.auth = payload;
  next();
}

export function requireMember(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (!req.auth || req.auth.role !== 'member' || !req.auth.userId) {
      res.status(403).json({ error: 'Member account required to perform this action.' });
      return;
    }
    const existing = db
      .prepare('SELECT id, username, full_name, role, is_active FROM users WHERE id = ?')
      .get(req.auth.userId) as
      | { id: number; username: string; full_name: string; role: 'member'; is_active: number }
      | undefined;
    if (!existing) {
      res.status(401).json({ error: 'Account no longer exists. Please register or sign in again.' });
      return;
    }
    if (existing.is_active !== 1) {
      res.status(403).json({ error: 'Your member account has been deactivated by an administrator.' });
      return;
    }
    req.auth.username = existing.username;
    req.auth.fullName = existing.full_name;
    next();
  });
}

export function requireAnyAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (!req.auth || (req.auth.role !== 'admin' && req.auth.role !== 'super_admin')) {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }

    // Env-configured super admin
    if (req.auth.sub === 'admin:env') {
      req.auth.role = 'super_admin';
      req.auth.permissions = { ...SUPER_ADMIN_PERMISSIONS };
      next();
      return;
    }

    if (!req.auth.adminId) {
      res.status(401).json({ error: 'Invalid administrator session.' });
      return;
    }

    const adminRow = db
      .prepare('SELECT * FROM admins WHERE id = ?')
      .get(req.auth.adminId) as AdminRow | undefined;

    if (!adminRow) {
      res.status(401).json({ error: 'Administrator account no longer exists.' });
      return;
    }

    if (adminRow.is_active !== 1) {
      res.status(403).json({ error: 'This administrator account has been deactivated.' });
      return;
    }

    // Always bind live role & permissions from the database, never from token claims alone
    req.auth.role = adminRow.role;
    req.auth.username = adminRow.username;
    req.auth.fullName = adminRow.full_name;
    req.auth.permissions = parseAdminPermissions(adminRow.permissions_json, adminRow.role);
    next();
  });
}

export function requireSuperAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  requireAnyAdmin(req, res, () => {
    if (!req.auth || req.auth.role !== 'super_admin') {
      res.status(403).json({ error: 'Super Admin privileges are required for this operation.' });
      return;
    }
    next();
  });
}

export function requireAdminPermission(perm: keyof AdminPermissions) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    requireAnyAdmin(req, res, () => {
      if (!req.auth) {
        res.status(403).json({ error: 'Administrator privileges required.' });
        return;
      }
      if (req.auth.role === 'super_admin') {
        next();
        return;
      }
      if (!req.auth.permissions || !req.auth.permissions[perm]) {
        res.status(403).json({ error: 'Your administrator account does not have permission for this action.' });
        return;
      }
      next();
    });
  };
}
