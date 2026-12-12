import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  db,
  DEFAULT_ADMIN_PERMISSIONS,
  parseAdminPermissions,
  recordActivityLog,
  SUPER_ADMIN_PERMISSIONS,
  UPLOADS_DIR,
  type ActivityLogRow,
  type AdminPermissions,
  type AdminRow,
  type BookRequestRow,
  type BookRow,
  type MediaAssetRow,
  type NotificationRow,
  type SiteSettingsRow,
  type UserRow,
} from './server/db.ts';
import {
  hashPassword,
  requireAdminPermission,
  requireAnyAdmin,
  requireAuth,
  requireMember,
  requireSuperAdmin,
  safeStringEqual,
  signSessionToken,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';

const PORT = 3000;
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB

function sanitizeImageUrl(input: unknown): string {
  if (typeof input !== 'string') return '';
  const trimmed = input.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/uploads/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function sanitizeHexColor(input: unknown, fallback: string): string {
  if (typeof input !== 'string') return fallback;
  const trimmed = input.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toLowerCase() : fallback;
}

function detectImageExtension(
  buffer: Buffer,
  declaredMime: string,
): { ext: string; mime: string } | null {
  if (buffer.length < 4) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { ext: 'png', mime: 'image/png' };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }

  // WEBP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }

  // ICO: 00 00 01 00
  if (
    buffer[0] === 0x00 &&
    buffer[1] === 0x00 &&
    buffer[2] === 0x01 &&
    buffer[3] === 0x00 &&
    (declaredMime === 'image/x-icon' || declaredMime === 'image/vnd.microsoft.icon')
  ) {
    return { ext: 'ico', mime: 'image/x-icon' };
  }

  return null;
}

function serializeBook(row: BookRow) {
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    category: row.category,
    description: row.description,
    coverImage: row.cover_image,
    isbn: row.isbn,
    publishedYear: row.published_year,
    totalCopies: row.total_copies,
    availableCopies: row.available_copies,
    isAvailable: row.is_available === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function serializeRequest(
  row: BookRequestRow & { current_available?: number; book_author?: string; book_category?: string },
) {
  return {
    id: row.id,
    userId: row.user_id,
    bookId: row.book_id,
    username: row.username,
    bookTitle: row.book_title,
    bookAuthor: row.book_author ?? '',
    bookCategory: row.book_category ?? '',
    bookCurrentlyAvailable: row.current_available !== undefined ? row.current_available === 1 : undefined,
    status: row.status,
    adminNote: row.admin_note,
    requestDate: row.request_date,
    decidedAt: row.decided_at,
  };
}

function serializeNotification(row: NotificationRow) {
  return {
    id: row.id,
    userId: row.user_id,
    requestId: row.request_id,
    title: row.title,
    message: row.message,
    type: row.type,
    isRead: row.is_read === 1,
    createdAt: row.created_at,
  };
}

function serializeSiteSettings(row: SiteSettingsRow) {
  return {
    siteName: row.site_name,
    siteTagline: row.site_tagline,
    welcomeHeadline: row.welcome_headline,
    welcomeMessage: row.welcome_message,
    siteDescription: row.site_description,
    logoUrl: row.logo_url,
    faviconUrl: row.favicon_url,
    heroBannerUrl: row.hero_banner_url,
    pageBackgroundUrl: row.page_background_url,
    primaryColor: row.primary_color,
    accentColor: row.accent_color,
    surfaceTheme: row.surface_theme,
    heroLayout: row.hero_layout,
    showStatsStrip: row.show_stats_strip === 1,
    showHeroBanner: row.show_hero_banner === 1,
    allowPublicRegistration: row.allow_public_registration === 1,
    maxPendingRequestsPerUser: row.max_pending_requests_per_user,
    updatedAt: row.updated_at,
  };
}

function serializeAdmin(row: AdminRow) {
  return {
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    role: row.role,
    isActive: row.is_active === 1,
    permissions: parseAdminPermissions(row.permissions_json, row.role),
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
  };
}

function serializeMedia(row: MediaAssetRow) {
  return {
    id: row.id,
    filename: row.filename,
    originalName: row.original_name,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    assetKind: row.asset_kind,
    url: row.url,
    uploadedBy: row.uploaded_by,
    createdAt: row.created_at,
  };
}

function serializeActivityLog(row: ActivityLogRow) {
  return {
    id: row.id,
    actorUsername: row.actor_username,
    actorRole: row.actor_role,
    action: row.action,
    targetType: row.target_type,
    targetLabel: row.target_label,
    details: row.details,
    createdAt: row.created_at,
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '8mb' }));

  // Safely serve uploaded raster images from data/uploads
  app.get('/uploads/:filename', (req, res) => {
    const filename = req.params.filename;
    if (!/^[a-f0-9-]+\.(png|jpg|jpeg|webp|ico)$/.test(filename)) {
      res.status(404).end();
      return;
    }
    const resolvedPath = path.resolve(UPLOADS_DIR, filename);
    if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(resolvedPath);
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Public site branding & customization settings
  app.get('/api/site-settings', (_req, res) => {
    try {
      const row = db.prepare('SELECT * FROM site_settings WHERE id = 1').get() as unknown as SiteSettingsRow;
      res.json({ settings: serializeSiteSettings(row) });
    } catch (err) {
      console.error('Site settings error:', err);
      res.status(500).json({ error: 'Unable to load website settings.' });
    }
  });

  // Live system stats (public aggregate counts, zero PII)
  app.get('/api/stats', (_req, res) => {
    try {
      const totalBooks = (db.prepare('SELECT COUNT(*) as c FROM books').get() as { c: number }).c;
      const availableBooks = (
        db.prepare('SELECT COUNT(*) as c FROM books WHERE is_available = 1 AND available_copies > 0').get() as {
          c: number;
        }
      ).c;
      const registeredUsers = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
      const pendingRequests = (
        db.prepare("SELECT COUNT(*) as c FROM book_requests WHERE status = 'Pending'").get() as { c: number }
      ).c;

      res.json({
        totalBooks,
        availableBooks,
        registeredUsers,
        pendingRequests,
      });
    } catch (err) {
      console.error('Stats error:', err);
      res.status(500).json({ error: 'Unable to load library statistics.' });
    }
  });

  // Public catalog list & search
  app.get('/api/books', (req, res) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
      const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
      const availability = typeof req.query.availability === 'string' ? req.query.availability.trim() : '';

      const clauses: string[] = [];
      const params: (string | number)[] = [];

      if (search) {
        clauses.push(
          '(LOWER(title) LIKE ? OR LOWER(author) LIKE ? OR LOWER(category) LIKE ? OR LOWER(description) LIKE ?)',
        );
        const pattern = `%${search}%`;
        params.push(pattern, pattern, pattern, pattern);
      }

      if (category && category !== 'All') {
        clauses.push('category = ?');
        params.push(category);
      }

      if (availability === 'available') {
        clauses.push('is_available = 1 AND available_copies > 0');
      } else if (availability === 'unavailable') {
        clauses.push('(is_available = 0 OR available_copies <= 0)');
      }

      const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
      const rows = db
        .prepare(`SELECT * FROM books ${whereSql} ORDER BY id DESC`)
        .all(...params) as unknown as BookRow[];

      const categoryRows = db
        .prepare('SELECT DISTINCT category FROM books ORDER BY category ASC')
        .all() as unknown as { category: string }[];

      res.json({
        books: rows.map(serializeBook),
        categories: categoryRows.map((c) => c.category),
      });
    } catch (err) {
      console.error('Books query error:', err);
      res.status(500).json({ error: 'Unable to load catalog.' });
    }
  });

  // Member registration
  app.post('/api/auth/register', (req, res) => {
    try {
      const settings = db.prepare('SELECT allow_public_registration FROM site_settings WHERE id = 1').get() as {
        allow_public_registration: number;
      };
      if (settings.allow_public_registration !== 1) {
        res.status(403).json({ error: 'New member registrations are currently paused by the administrator.' });
        return;
      }

      const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
      const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!/^[a-zA-Z0-9_-]{3,30}$/.test(username)) {
        res.status(400).json({
          error: 'Username must be 3 to 30 characters using letters, numbers, underscores, or hyphens.',
        });
        return;
      }

      if (fullName.length > 80) {
        res.status(400).json({ error: 'Full name cannot exceed 80 characters.' });
        return;
      }

      if (password.length < 6 || password.length > 128) {
        res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
        return;
      }

      const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username) as { id: number } | undefined;
      if (existing) {
        res.status(409).json({ error: 'This username is already registered. Please choose another or sign in.' });
        return;
      }

      const existingAdmin = db.prepare('SELECT id FROM admins WHERE username = ?').get(username) as
        | { id: number }
        | undefined;
      const adminUsernameEnv = process.env.ADMIN_USERNAME?.trim();
      if (
        existingAdmin ||
        (adminUsernameEnv && safeStringEqual(username.toLowerCase(), adminUsernameEnv.toLowerCase()))
      ) {
        res.status(409).json({ error: 'This username is reserved.' });
        return;
      }

      const passwordHash = hashPassword(password);
      const created = db
        .prepare(
          `INSERT INTO users (username, full_name, password_hash, role, is_active)
           VALUES (?, ?, ?, 'member', 1)
           RETURNING id, username, full_name, role, created_at`,
        )
        .get(username, fullName || username, passwordHash) as {
        id: number;
        username: string;
        full_name: string;
        role: 'member';
        created_at: string;
      };

      const site = db.prepare('SELECT site_name FROM site_settings WHERE id = 1').get() as { site_name: string };
      db.prepare(`INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'info')`).run(
        created.id,
        `Welcome to ${site.site_name}`,
        `Your library account (${created.username}) is active. Browse available titles and submit a borrow request anytime.`,
      );

      const token = signSessionToken({
        sub: `user:${created.id}`,
        userId: created.id,
        adminId: null,
        username: created.username,
        fullName: created.full_name,
        role: 'member',
      });

      res.status(201).json({
        token,
        user: {
          id: created.id,
          username: created.username,
          fullName: created.full_name,
          role: 'member',
        },
      });
    } catch (err) {
      console.error('Register error:', err);
      res.status(500).json({ error: 'Registration failed. Please try again.' });
    }
  });

  // Member login
  app.post('/api/auth/login', (req, res) => {
    try {
      const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!username || !password) {
        res.status(400).json({ error: 'Username and password are required.' });
        return;
      }

      const user = db
        .prepare('SELECT id, username, full_name, password_hash, role, is_active FROM users WHERE username = ?')
        .get(username) as UserRow | undefined;

      if (!user || !verifyPassword(password, user.password_hash)) {
        res.status(401).json({ error: 'Invalid username or password.' });
        return;
      }

      if (user.is_active !== 1) {
        res.status(403).json({ error: 'Your member account is currently deactivated. Contact an administrator.' });
        return;
      }

      const token = signSessionToken({
        sub: `user:${user.id}`,
        userId: user.id,
        adminId: null,
        username: user.username,
        fullName: user.full_name,
        role: 'member',
      });

      res.json({
        token,
        user: {
          id: user.id,
          username: user.username,
          fullName: user.full_name,
          role: 'member',
        },
      });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Unable to sign in right now.' });
    }
  });

  // Admin status (never exposes credentials)
  app.get('/api/auth/admin/status', (_req, res) => {
    try {
      const envConfigured = Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0);
      const adminCount = (db.prepare('SELECT COUNT(*) as c FROM admins').get() as { c: number }).c;
      res.json({
        configured: envConfigured || adminCount > 0,
        requiresSetup: !envConfigured && adminCount === 0,
      });
    } catch (err) {
      console.error('Admin status error:', err);
      res.status(500).json({ error: 'Unable to check administrator setup status.' });
    }
  });

  // First-run atomic Super Admin setup (locked permanently once any admin exists or env is set)
  app.post('/api/auth/admin/setup', (req, res) => {
    try {
      const envPassword = process.env.ADMIN_PASSWORD?.trim();
      if (envPassword && envPassword.length > 0) {
        res.status(409).json({ error: 'Administrator credentials are already managed via server environment.' });
        return;
      }

      const adminCount = (db.prepare('SELECT COUNT(*) as c FROM admins').get() as { c: number }).c;
      if (adminCount > 0) {
        res.status(409).json({ error: 'Super Admin account has already been configured.' });
        return;
      }

      const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (username.length < 2 || username.length > 40) {
        res.status(400).json({ error: 'Administrator username must be between 2 and 40 characters.' });
        return;
      }

      if (password.length < 6 || password.length > 128) {
        res.status(400).json({ error: 'Administrator password must be between 6 and 128 characters.' });
        return;
      }

      const passwordHash = hashPassword(password);
      const created = db
        .prepare(
          `INSERT INTO admins (username, full_name, password_hash, role, is_active, permissions_json, last_login_at)
           VALUES (?, 'Main Administrator', ?, 'super_admin', 1, ?, datetime('now'))
           RETURNING *`,
        )
        .get(username, passwordHash, JSON.stringify(SUPER_ADMIN_PERMISSIONS)) as unknown as AdminRow;

      recordActivityLog({
        actorUsername: created.username,
        actorRole: 'super_admin',
        action: 'SUPER_ADMIN_CLAIMED',
        targetType: 'admin',
        targetLabel: created.username,
        details: 'Initial Super Admin account established.',
      });

      const token = signSessionToken({
        sub: `admin:${created.id}`,
        userId: null,
        adminId: created.id,
        username: created.username,
        fullName: created.full_name,
        role: 'super_admin',
        permissions: SUPER_ADMIN_PERMISSIONS,
      });

      res.status(201).json({
        token,
        user: {
          id: created.id,
          username: created.username,
          fullName: created.full_name,
          role: 'super_admin',
          permissions: SUPER_ADMIN_PERMISSIONS,
        },
      });
    } catch (err) {
      console.error('Admin setup error:', err);
      res.status(500).json({ error: 'Failed to configure administrator account.' });
    }
  });

  // Admin & Super Admin login
  app.post('/api/auth/admin/login', (req, res) => {
    try {
      const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!username || !password) {
        res.status(400).json({ error: 'Administrator username and password are required.' });
        return;
      }

      // Check database admins first (supports both Super Admin and additional Admins)
      const storedAdmin = db
        .prepare('SELECT * FROM admins WHERE username = ?')
        .get(username) as AdminRow | undefined;

      if (storedAdmin) {
        if (!verifyPassword(password, storedAdmin.password_hash)) {
          res.status(401).json({ error: 'Invalid administrator credentials.' });
          return;
        }
        if (storedAdmin.is_active !== 1) {
          res.status(403).json({ error: 'This administrator account has been deactivated.' });
          return;
        }

        db.prepare("UPDATE admins SET last_login_at = datetime('now') WHERE id = ?").run(storedAdmin.id);
        const permissions = parseAdminPermissions(storedAdmin.permissions_json, storedAdmin.role);

        const token = signSessionToken({
          sub: `admin:${storedAdmin.id}`,
          userId: null,
          adminId: storedAdmin.id,
          username: storedAdmin.username,
          fullName: storedAdmin.full_name,
          role: storedAdmin.role,
          permissions,
        });

        res.json({
          token,
          user: {
            id: storedAdmin.id,
            username: storedAdmin.username,
            fullName: storedAdmin.full_name,
            role: storedAdmin.role,
            permissions,
          },
        });
        return;
      }

      // Fallback to env-configured Main Super Admin if present
      const envPassword = process.env.ADMIN_PASSWORD?.trim();
      const envUsername = process.env.ADMIN_USERNAME?.trim();

      if (envPassword && envPassword.length > 0) {
        const expectedUser = envUsername && envUsername.length > 0 ? envUsername : 'admin';
        const userMatches = safeStringEqual(username.toLowerCase(), expectedUser.toLowerCase());
        const passMatches = safeStringEqual(password, envPassword);

        if (!userMatches || !passMatches) {
          res.status(401).json({ error: 'Invalid administrator credentials.' });
          return;
        }

        const token = signSessionToken({
          sub: 'admin:env',
          userId: null,
          adminId: null,
          username: expectedUser,
          fullName: 'Main Administrator',
          role: 'super_admin',
          permissions: SUPER_ADMIN_PERMISSIONS,
        });

        res.json({
          token,
          user: {
            id: null,
            username: expectedUser,
            fullName: 'Main Administrator',
            role: 'super_admin',
            permissions: SUPER_ADMIN_PERMISSIONS,
          },
        });
        return;
      }

      const anyAdmin = db.prepare('SELECT id FROM admins LIMIT 1').get() as { id: number } | undefined;
      if (!anyAdmin) {
        res.status(403).json({ error: 'Administrator account is not configured yet. Complete first-run setup.' });
        return;
      }

      res.status(401).json({ error: 'Invalid administrator credentials.' });
    } catch (err) {
      console.error('Admin login error:', err);
      res.status(500).json({ error: 'Unable to authenticate administrator.' });
    }
  });

  // Current authenticated user
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const auth = req.auth!;
    if (auth.role === 'admin' || auth.role === 'super_admin') {
      if (auth.adminId) {
        const row = db.prepare('SELECT * FROM admins WHERE id = ?').get(auth.adminId) as AdminRow | undefined;
        if (!row || row.is_active !== 1) {
          res.status(403).json({ error: 'Administrator account inactive or removed.' });
          return;
        }
        const perms = parseAdminPermissions(row.permissions_json, row.role);
        res.json({
          user: {
            id: row.id,
            username: row.username,
            fullName: row.full_name,
            role: row.role,
            permissions: perms,
          },
        });
        return;
      }
      res.json({
        user: {
          id: null,
          username: auth.username,
          fullName: auth.fullName,
          role: 'super_admin',
          permissions: SUPER_ADMIN_PERMISSIONS,
        },
      });
      return;
    }

    res.json({
      user: {
        id: auth.userId,
        username: auth.username,
        fullName: auth.fullName,
        role: 'member',
      },
    });
  });

  // Member: submit a book request
  app.post('/api/requests', requireMember, (req: AuthenticatedRequest, res) => {
    try {
      const bookId = Number(req.body?.bookId);
      if (!Number.isInteger(bookId) || bookId <= 0) {
        res.status(400).json({ error: 'A valid book ID is required.' });
        return;
      }

      const userId = req.auth!.userId!;
      const username = req.auth!.username;

      const settings = db
        .prepare('SELECT max_pending_requests_per_user FROM site_settings WHERE id = 1')
        .get() as { max_pending_requests_per_user: number };
      const activePendingCount = (
        db
          .prepare("SELECT COUNT(*) as c FROM book_requests WHERE user_id = ? AND status = 'Pending'")
          .get(userId) as { c: number }
      ).c;

      if (activePendingCount >= settings.max_pending_requests_per_user) {
        res.status(409).json({
          error: `You have reached the maximum of ${settings.max_pending_requests_per_user} active pending requests.`,
        });
        return;
      }

      const book = db.prepare('SELECT * FROM books WHERE id = ?').get(bookId) as BookRow | undefined;
      if (!book) {
        res.status(404).json({ error: 'Requested book was not found in the catalog.' });
        return;
      }

      if (book.is_available !== 1 || book.available_copies <= 0) {
        res.status(409).json({ error: 'This book is currently unavailable for borrowing.' });
        return;
      }

      const existingPending = db
        .prepare("SELECT id FROM book_requests WHERE user_id = ? AND book_id = ? AND status = 'Pending'")
        .get(userId, bookId) as { id: number } | undefined;

      if (existingPending) {
        res.status(409).json({ error: 'You already have a pending request for this book.' });
        return;
      }

      const inserted = db
        .prepare(
          `INSERT INTO book_requests (user_id, book_id, username, book_title, status)
           VALUES (?, ?, ?, ?, 'Pending')
           RETURNING *`,
        )
        .get(userId, book.id, username, book.title) as unknown as BookRequestRow;

      res.status(201).json({
        request: serializeRequest(inserted),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('UNIQUE') || msg.includes('idx_unique_pending_request')) {
        res.status(409).json({ error: 'You already have a pending request for this book.' });
        return;
      }
      console.error('Create request error:', err);
      res.status(500).json({ error: 'Unable to submit your book request.' });
    }
  });

  // Member: view own requests
  app.get('/api/my/requests', requireMember, (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.auth!.userId!;
      const rows = db
        .prepare(
          `SELECT r.*, b.author as book_author, b.category as book_category, b.is_available as current_available
           FROM book_requests r
           LEFT JOIN books b ON b.id = r.book_id
           WHERE r.user_id = ?
           ORDER BY r.id DESC`,
        )
        .all(userId) as unknown as (BookRequestRow & {
        book_author: string;
        book_category: string;
        current_available: number;
      })[];

      res.json({ requests: rows.map(serializeRequest) });
    } catch (err) {
      console.error('Fetch member requests error:', err);
      res.status(500).json({ error: 'Unable to load your book requests.' });
    }
  });

  // Member: view own notifications
  app.get('/api/my/notifications', requireMember, (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.auth!.userId!;
      const rows = db
        .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50')
        .all(userId) as unknown as NotificationRow[];

      const unreadCount = rows.filter((n) => n.is_read === 0).length;

      res.json({
        notifications: rows.map(serializeNotification),
        unreadCount,
      });
    } catch (err) {
      console.error('Fetch notifications error:', err);
      res.status(500).json({ error: 'Unable to load notifications.' });
    }
  });

  // Member: mark single notification read
  app.patch('/api/my/notifications/:id/read', requireMember, (req: AuthenticatedRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid notification ID.' });
        return;
      }
      const result = db
        .prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?')
        .run(id, req.auth!.userId!);

      if (result.changes === 0) {
        res.status(404).json({ error: 'Notification not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('Mark notification read error:', err);
      res.status(500).json({ error: 'Unable to update notification.' });
    }
  });

  // Member: mark all notifications read
  app.post('/api/my/notifications/read-all', requireMember, (req: AuthenticatedRequest, res) => {
    try {
      db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.auth!.userId!);
      res.json({ ok: true });
    } catch (err) {
      console.error('Mark all notifications read error:', err);
      res.status(500).json({ error: 'Unable to mark notifications as read.' });
    }
  });

  // ---------------- ADMIN MEDIA UPLOAD & MANAGEMENT ----------------

  app.get('/api/admin/media', requireAnyAdmin, (_req, res) => {
    try {
      const rows = db.prepare('SELECT * FROM media_assets ORDER BY id DESC').all() as unknown as MediaAssetRow[];
      res.json({ assets: rows.map(serializeMedia) });
    } catch (err) {
      console.error('Admin media list error:', err);
      res.status(500).json({ error: 'Unable to load uploaded media assets.' });
    }
  });

  app.post('/api/admin/media/upload', requireAdminPermission('manageMedia'), (req: AuthenticatedRequest, res) => {
    try {
      const originalName = typeof req.body?.filename === 'string' ? req.body.filename.trim().slice(0, 140) : 'image';
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : '';
      const dataBase64 = typeof req.body?.dataBase64 === 'string' ? req.body.dataBase64.trim() : '';
      const assetKind = req.body?.assetKind;

      if (
        assetKind !== 'book_cover' &&
        assetKind !== 'logo' &&
        assetKind !== 'favicon' &&
        assetKind !== 'banner' &&
        assetKind !== 'background'
      ) {
        res.status(400).json({ error: 'Invalid asset kind.' });
        return;
      }

      if (!dataBase64) {
        res.status(400).json({ error: 'Image payload is required.' });
        return;
      }

      // Strip optional data URL prefix safely before decoding
      const commaIdx = dataBase64.indexOf(',');
      const rawBase64 = commaIdx >= 0 ? dataBase64.slice(commaIdx + 1) : dataBase64;
      const buffer = Buffer.from(rawBase64, 'base64');

      if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
        res.status(400).json({ error: 'Image file must be non-empty and under 4 MB.' });
        return;
      }

      const detected = detectImageExtension(buffer, mimeType);
      if (!detected) {
        res.status(400).json({
          error: 'Unsupported image format. Please upload a valid PNG, JPEG, WEBP, or ICO image.',
        });
        return;
      }

      const safeFilename = `${crypto.randomUUID()}.${detected.ext}`;
      const targetPath = path.resolve(UPLOADS_DIR, safeFilename);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination.' });
        return;
      }

      fs.writeFileSync(targetPath, buffer);
      const publicUrl = `/uploads/${safeFilename}`;

      const inserted = db
        .prepare(
          `INSERT INTO media_assets (filename, original_name, mime_type, size_bytes, asset_kind, url, uploaded_by)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           RETURNING *`,
        )
        .get(
          safeFilename,
          originalName || safeFilename,
          detected.mime,
          buffer.length,
          assetKind,
          publicUrl,
          req.auth!.username,
        ) as unknown as MediaAssetRow;

      recordActivityLog({
        actorUsername: req.auth!.username,
        actorRole: req.auth!.role,
        action: 'MEDIA_UPLOADED',
        targetType: 'media',
        targetLabel: originalName || safeFilename,
        details: `Uploaded ${assetKind.replace('_', ' ')} (${Math.round(buffer.length / 1024)} KB).`,
      });

      res.status(201).json({ asset: serializeMedia(inserted) });
    } catch (err) {
      console.error('Admin media upload error:', err);
      res.status(500).json({ error: 'Failed to save uploaded image.' });
    }
  });

  app.delete('/api/admin/media/:id', requireAdminPermission('manageMedia'), (req: AuthenticatedRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid media ID.' });
        return;
      }

      const asset = db.prepare('SELECT * FROM media_assets WHERE id = ?').get(id) as MediaAssetRow | undefined;
      if (!asset) {
        res.status(404).json({ error: 'Media asset not found.' });
        return;
      }

      const resolvedPath = path.resolve(UPLOADS_DIR, asset.filename);
      if (resolvedPath.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolvedPath)) {
        fs.unlinkSync(resolvedPath);
      }

      db.prepare('DELETE FROM media_assets WHERE id = ?').run(id);
      // Clear references on books or site_settings if any matched this deleted URL
      db.prepare("UPDATE books SET cover_image = '' WHERE cover_image = ?").run(asset.url);
      db.prepare("UPDATE site_settings SET logo_url = CASE WHEN logo_url = ? THEN '' ELSE logo_url END, favicon_url = CASE WHEN favicon_url = ? THEN '' ELSE favicon_url END, hero_banner_url = CASE WHEN hero_banner_url = ? THEN '' ELSE hero_banner_url END, page_background_url = CASE WHEN page_background_url = ? THEN '' ELSE page_background_url END WHERE id = 1").run(
        asset.url,
        asset.url,
        asset.url,
        asset.url,
      );

      recordActivityLog({
        actorUsername: req.auth!.username,
        actorRole: req.auth!.role,
        action: 'MEDIA_DELETED',
        targetType: 'media',
        targetLabel: asset.original_name,
        details: `Removed ${asset.asset_kind.replace('_', ' ')} image.`,
      });

      res.json({ ok: true });
    } catch (err) {
      console.error('Admin delete media error:', err);
      res.status(500).json({ error: 'Unable to delete media asset.' });
    }
  });

  // ---------------- ADMIN BOOKS CRUD ----------------

  app.post('/api/admin/books', requireAdminPermission('manageBooks'), (req: AuthenticatedRequest, res) => {
    try {
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const author = typeof req.body?.author === 'string' ? req.body.author.trim() : '';
      const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
      const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const isbn = typeof req.body?.isbn === 'string' ? req.body.isbn.trim() : '';
      const coverImage = sanitizeImageUrl(req.body?.coverImage);
      const publishedYearRaw = req.body?.publishedYear;
      const publishedYear =
        publishedYearRaw !== undefined && publishedYearRaw !== null && publishedYearRaw !== ''
          ? Number(publishedYearRaw)
          : null;
      const totalCopies = req.body?.totalCopies !== undefined ? Number(req.body.totalCopies) : 1;
      const isAvailable = req.body?.isAvailable === false ? 0 : 1;

      if (!title || title.length > 160) {
        res.status(400).json({ error: 'Book title is required (max 160 characters).' });
        return;
      }
      if (!author || author.length > 120) {
        res.status(400).json({ error: 'Author name is required (max 120 characters).' });
        return;
      }
      if (!category || category.length > 60) {
        res.status(400).json({ error: 'Category is required (max 60 characters).' });
        return;
      }
      if (!description || description.length > 2000) {
        res.status(400).json({ error: 'Description is required (max 2000 characters).' });
        return;
      }
      if (!Number.isInteger(totalCopies) || totalCopies < 0 || totalCopies > 1000) {
        res.status(400).json({ error: 'Total copies must be an integer between 0 and 1000.' });
        return;
      }
      if (
        publishedYear !== null &&
        (!Number.isInteger(publishedYear) || publishedYear < 1000 || publishedYear > 2100)
      ) {
        res.status(400).json({ error: 'Published year must be a valid four-digit year.' });
        return;
      }

      const availableCopies = isAvailable === 1 ? Math.max(totalCopies, 1) : 0;
      const normalizedTotal = Math.max(totalCopies, availableCopies);

      const created = db
        .prepare(
          `INSERT INTO books (
            title, author, category, description, cover_image,
            isbn, published_year, total_copies, available_copies, is_available
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          RETURNING *`,
        )
        .get(
          title,
          author,
          category,
          description,
          coverImage,
          isbn,
          publishedYear,
          normalizedTotal,
          availableCopies,
          isAvailable,
        ) as unknown as BookRow;

      recordActivityLog({
        actorUsername: req.auth!.username,
        actorRole: req.auth!.role,
        action: 'BOOK_CREATED',
        targetType: 'book',
        targetLabel: created.title,
        details: `Added by ${created.author} (${created.category}, ${created.total_copies} copies).`,
      });

      res.status(201).json({ book: serializeBook(created) });
    } catch (err) {
      console.error('Admin add book error:', err);
      res.status(500).json({ error: 'Failed to add book to catalog.' });
    }
  });

  app.put('/api/admin/books/:id', requireAdminPermission('manageBooks'), (req: AuthenticatedRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid book ID.' });
        return;
      }

      const existing = db.prepare('SELECT * FROM books WHERE id = ?').get(id) as BookRow | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Book not found.' });
        return;
      }

      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : existing.title;
      const author = typeof req.body?.author === 'string' ? req.body.author.trim() : existing.author;
      const category = typeof req.body?.category === 'string' ? req.body.category.trim() : existing.category;
      const description = typeof req.body?.description === 'string' ? req.body.description.trim() : existing.description;
      const isbn = typeof req.body?.isbn === 'string' ? req.body.isbn.trim() : existing.isbn;
      const coverImage =
        req.body?.coverImage !== undefined ? sanitizeImageUrl(req.body.coverImage) : existing.cover_image;
      const publishedYear =
        req.body?.publishedYear !== undefined
          ? req.body.publishedYear === null || req.body.publishedYear === ''
            ? null
            : Number(req.body.publishedYear)
          : existing.published_year;

      if (!title || !author || !category || !description) {
        res.status(400).json({ error: 'Title, author, category, and description are required.' });
        return;
      }

      const totalCopies = req.body?.totalCopies !== undefined ? Number(req.body.totalCopies) : existing.total_copies;
      if (!Number.isInteger(totalCopies) || totalCopies < 0 || totalCopies > 1000) {
        res.status(400).json({ error: 'Total copies must be an integer between 0 and 1000.' });
        return;
      }

      let isAvailable = existing.is_available;
      let availableCopies = existing.available_copies;

      if (typeof req.body?.isAvailable === 'boolean') {
        isAvailable = req.body.isAvailable ? 1 : 0;
        if (isAvailable === 1 && availableCopies === 0) {
          availableCopies = Math.max(1, totalCopies);
        } else if (isAvailable === 0) {
          availableCopies = 0;
        }
      }

      if (req.body?.availableCopies !== undefined) {
        const parsedAvail = Number(req.body.availableCopies);
        if (!Number.isInteger(parsedAvail) || parsedAvail < 0 || parsedAvail > totalCopies) {
          res.status(400).json({ error: 'Available copies must be between 0 and total copies.' });
          return;
        }
        availableCopies = parsedAvail;
        isAvailable = parsedAvail > 0 ? 1 : 0;
      } else {
        availableCopies = Math.min(availableCopies, totalCopies);
      }

      const updated = db
        .prepare(
          `UPDATE books
           SET title = ?, author = ?, category = ?, description = ?, cover_image = ?,
               isbn = ?, published_year = ?, total_copies = ?, available_copies = ?,
               is_available = ?, updated_at = datetime('now')
           WHERE id = ?
           RETURNING *`,
        )
        .get(
          title,
          author,
          category,
          description,
          coverImage,
          isbn,
          publishedYear,
          totalCopies,
          availableCopies,
          isAvailable,
          id,
        ) as unknown as BookRow;

      recordActivityLog({
        actorUsername: req.auth!.username,
        actorRole: req.auth!.role,
        action: 'BOOK_UPDATED',
        targetType: 'book',
        targetLabel: updated.title,
        details: `Updated catalog record (${updated.available_copies}/${updated.total_copies} copies).`,
      });

      res.json({ book: serializeBook(updated) });
    } catch (err) {
      console.error('Admin update book error:', err);
      res.status(500).json({ error: 'Failed to update book.' });
    }
  });

  app.patch(
    '/api/admin/books/:id/availability',
    requireAdminPermission('manageBooks'),
    (req: AuthenticatedRequest, res) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          res.status(400).json({ error: 'Invalid book ID.' });
          return;
        }

        const existing = db.prepare('SELECT * FROM books WHERE id = ?').get(id) as BookRow | undefined;
        if (!existing) {
          res.status(404).json({ error: 'Book not found.' });
          return;
        }

        const nextAvailable =
          typeof req.body?.isAvailable === 'boolean'
            ? req.body.isAvailable
              ? 1
              : 0
            : existing.is_available === 1
            ? 0
            : 1;
        const nextCopies =
          nextAvailable === 1 ? Math.max(1, existing.available_copies || existing.total_copies) : 0;
        const nextTotal = Math.max(existing.total_copies, nextCopies);

        const updated = db
          .prepare(
            `UPDATE books
             SET is_available = ?, available_copies = ?, total_copies = ?, updated_at = datetime('now')
             WHERE id = ?
             RETURNING *`,
          )
          .get(nextAvailable, nextCopies, nextTotal, id) as unknown as BookRow;

        recordActivityLog({
          actorUsername: req.auth!.username,
          actorRole: req.auth!.role,
          action: 'BOOK_AVAILABILITY_CHANGED',
          targetType: 'book',
          targetLabel: updated.title,
          details: `Marked as ${nextAvailable === 1 ? 'Available' : 'Unavailable'}.`,
        });

        res.json({ book: serializeBook(updated) });
      } catch (err) {
        console.error('Toggle availability error:', err);
        res.status(500).json({ error: 'Failed to update book availability.' });
      }
    },
  );

  app.delete('/api/admin/books/:id', requireAdminPermission('manageBooks'), (req: AuthenticatedRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid book ID.' });
        return;
      }

      const existing = db.prepare('SELECT id, title, author FROM books WHERE id = ?').get(id) as
        | { id: number; title: string; author: string }
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Book not found.' });
        return;
      }

      db.prepare('DELETE FROM books WHERE id = ?').run(id);

      recordActivityLog({
        actorUsername: req.auth!.username,
        actorRole: req.auth!.role,
        action: 'BOOK_DELETED',
        targetType: 'book',
        targetLabel: existing.title,
        details: `Removed book by ${existing.author} from catalog.`,
      });

      res.json({ ok: true, deletedTitle: existing.title });
    } catch (err) {
      console.error('Delete book error:', err);
      res.status(500).json({ error: 'Failed to delete book.' });
    }
  });

  // ---------------- ADMIN REQUESTS ----------------

  app.get('/api/admin/requests', requireAdminPermission('manageRequests'), (_req, res) => {
    try {
      const rows = db
        .prepare(
          `SELECT r.*, b.author as book_author, b.category as book_category, b.is_available as current_available
           FROM book_requests r
           LEFT JOIN books b ON b.id = r.book_id
           ORDER BY CASE r.status WHEN 'Pending' THEN 0 WHEN 'Approved' THEN 1 ELSE 2 END, r.id DESC`,
        )
        .all() as unknown as (BookRequestRow & {
        book_author: string;
        book_category: string;
        current_available: number;
      })[];

      res.json({ requests: rows.map(serializeRequest) });
    } catch (err) {
      console.error('Admin fetch requests error:', err);
      res.status(500).json({ error: 'Unable to load book requests.' });
    }
  });

  app.patch('/api/admin/requests/:id', requireAdminPermission('manageRequests'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const decision = req.body?.decision;
    const adminNote = typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim().slice(0, 300) : '';

    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid request ID.' });
      return;
    }

    if (decision !== 'Approved' && decision !== 'Rejected') {
      res.status(400).json({ error: "Decision must be 'Approved' or 'Rejected'." });
      return;
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      const requestRow = db.prepare('SELECT * FROM book_requests WHERE id = ?').get(id) as BookRequestRow | undefined;
      if (!requestRow) {
        db.exec('ROLLBACK');
        res.status(404).json({ error: 'Book request not found.' });
        return;
      }

      if (requestRow.status !== 'Pending') {
        db.exec('ROLLBACK');
        res.status(409).json({ error: `This request has already been ${requestRow.status.toLowerCase()}.` });
        return;
      }

      if (decision === 'Approved') {
        const book = db.prepare('SELECT * FROM books WHERE id = ?').get(requestRow.book_id) as BookRow | undefined;
        if (!book) {
          db.exec('ROLLBACK');
          res.status(404).json({ error: 'Associated book no longer exists in catalog.' });
          return;
        }
        if (book.is_available !== 1 || book.available_copies <= 0) {
          db.exec('ROLLBACK');
          res.status(409).json({
            error:
              'Cannot approve request because no copies are currently available. Update book availability first or reject the request.',
          });
          return;
        }

        const remainingCopies = Math.max(0, book.available_copies - 1);
        const stillAvailable = remainingCopies > 0 ? 1 : 0;

        db.prepare(
          `UPDATE books SET available_copies = ?, is_available = ?, updated_at = datetime('now') WHERE id = ?`,
        ).run(remainingCopies, stillAvailable, book.id);
      }

      const updatedRequest = db
        .prepare(
          `UPDATE book_requests
           SET status = ?, admin_note = ?, decided_at = datetime('now')
           WHERE id = ?
           RETURNING *`,
        )
        .get(decision, adminNote, id) as unknown as BookRequestRow;

      const notifTitle =
        decision === 'Approved'
          ? `Book Request Approved: ${requestRow.book_title}`
          : `Book Request Rejected: ${requestRow.book_title}`;

      const notifMessage =
        decision === 'Approved'
          ? `Your request for "${requestRow.book_title}" has been approved by the librarian.${
              adminNote ? ` Note: ${adminNote}` : ' You may pick up your copy at the circulation desk.'
            }`
          : `Your request for "${requestRow.book_title}" was declined.${
              adminNote ? ` Reason: ${adminNote}` : ' Please check back when additional copies are available.'
            }`;

      db.prepare(
        `INSERT INTO notifications (user_id, request_id, title, message, type) VALUES (?, ?, ?, ?, ?)`,
      ).run(
        requestRow.user_id,
        requestRow.id,
        notifTitle,
        notifMessage,
        decision === 'Approved' ? 'approved' : 'rejected',
      );

      db.exec('COMMIT');

      recordActivityLog({
        actorUsername: req.auth!.username,
        actorRole: req.auth!.role,
        action: decision === 'Approved' ? 'REQUEST_APPROVED' : 'REQUEST_REJECTED',
        targetType: 'request',
        targetLabel: `${requestRow.username} · ${requestRow.book_title}`,
        details: adminNote || `${decision} request #${requestRow.id}.`,
      });

      res.json({ request: serializeRequest(updatedRequest) });
    } catch (err) {
      db.exec('ROLLBACK');
      console.error('Admin decide request error:', err);
      res.status(500).json({ error: 'Failed to process request decision.' });
    }
  });

  // ---------------- ADMIN USER MANAGEMENT ----------------

  app.get('/api/admin/users', requireAdminPermission('viewUsers'), (_req, res) => {
    try {
      const rows = db
        .prepare(
          `SELECT u.id, u.username, u.full_name, u.is_active, u.created_at,
                  COUNT(r.id) as total_requests,
                  SUM(CASE WHEN r.status = 'Pending' THEN 1 ELSE 0 END) as pending_requests
           FROM users u
           LEFT JOIN book_requests r ON r.user_id = u.id
           GROUP BY u.id
           ORDER BY u.id DESC`,
        )
        .all() as unknown as {
        id: number;
        username: string;
        full_name: string;
        is_active: number;
        created_at: string;
        total_requests: number;
        pending_requests: number | null;
      }[];

      res.json({
        users: rows.map((u) => ({
          id: u.id,
          username: u.username,
          fullName: u.full_name,
          isActive: u.is_active === 1,
          createdAt: u.created_at,
          totalRequests: u.total_requests,
          pendingRequests: u.pending_requests ?? 0,
        })),
      });
    } catch (err) {
      console.error('Admin users error:', err);
      res.status(500).json({ error: 'Unable to load registered members.' });
    }
  });

  app.patch('/api/admin/users/:id/status', requireSuperAdmin, (req: AuthenticatedRequest, res) => {
    try {
      const id = Number(req.params.id);
      const isActive = Boolean(req.body?.isActive);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid user ID.' });
        return;
      }
      const existing = db.prepare('SELECT id, username FROM users WHERE id = ?').get(id) as
        | { id: number; username: string }
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Member not found.' });
        return;
      }
      db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(isActive ? 1 : 0, id);
      recordActivityLog({
        actorUsername: req.auth!.username,
        actorRole: req.auth!.role,
        action: 'USER_STATUS_CHANGED',
        targetType: 'user',
        targetLabel: existing.username,
        details: isActive ? 'Reactivated member account.' : 'Deactivated member account.',
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('Toggle user status error:', err);
      res.status(500).json({ error: 'Unable to update member status.' });
    }
  });

  // ---------------- ADMIN NOTIFICATIONS & BROADCAST ----------------

  app.get('/api/admin/notifications', requireAnyAdmin, (_req, res) => {
    try {
      const rows = db
        .prepare(
          `SELECT n.*, u.username as recipient_username
           FROM notifications n
           INNER JOIN users u ON u.id = n.user_id
           ORDER BY n.id DESC
           LIMIT 50`,
        )
        .all() as unknown as (NotificationRow & { recipient_username: string })[];
      res.json({
        notifications: rows.map((r) => ({
          ...serializeNotification(r),
          recipientUsername: r.recipient_username,
        })),
      });
    } catch (err) {
      console.error('Admin notifications list error:', err);
      res.status(500).json({ error: 'Unable to load sent notifications.' });
    }
  });

  app.post('/api/admin/notifications/broadcast', requireAnyAdmin, (req: AuthenticatedRequest, res) => {
    try {
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      const targetUserId = req.body?.targetUserId;

      if (!title || title.length > 140) {
        res.status(400).json({ error: 'Notification title is required (max 140 characters).' });
        return;
      }
      if (!message || message.length > 1000) {
        res.status(400).json({ error: 'Notification message is required (max 1000 characters).' });
        return;
      }

      if (targetUserId === 'all') {
        const activeUsers = db.prepare('SELECT id FROM users WHERE is_active = 1').all() as unknown as { id: number }[];
        if (activeUsers.length === 0) {
          res.status(400).json({ error: 'No active registered members to notify.' });
          return;
        }
        const insert = db.prepare(
          `INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'info')`,
        );
        db.exec('BEGIN');
        try {
          for (const u of activeUsers) {
            insert.run(u.id, title, message);
          }
          db.exec('COMMIT');
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
        recordActivityLog({
          actorUsername: req.auth!.username,
          actorRole: req.auth!.role,
          action: 'NOTIFICATION_BROADCAST',
          targetType: 'notification',
          targetLabel: `All Members (${activeUsers.length})`,
          details: title,
        });
        res.status(201).json({ sentCount: activeUsers.length });
        return;
      }

      const uid = Number(targetUserId);
      if (!Number.isInteger(uid) || uid <= 0) {
        res.status(400).json({ error: 'Select a valid member or All Members.' });
        return;
      }
      const user = db.prepare('SELECT id, username FROM users WHERE id = ?').get(uid) as
        | { id: number; username: string }
        | undefined;
      if (!user) {
        res.status(404).json({ error: 'Target member not found.' });
        return;
      }
      db.prepare(`INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, 'info')`).run(
        user.id,
        title,
        message,
      );
      recordActivityLog({
        actorUsername: req.auth!.username,
        actorRole: req.auth!.role,
        action: 'NOTIFICATION_SENT',
        targetType: 'notification',
        targetLabel: user.username,
        details: title,
      });
      res.status(201).json({ sentCount: 1 });
    } catch (err) {
      console.error('Admin broadcast error:', err);
      res.status(500).json({ error: 'Failed to send notification.' });
    }
  });

  // ---------------- WEBSITE CUSTOMIZATION & BRANDING ----------------

  app.put('/api/admin/site-settings', requireAdminPermission('manageBranding'), (req: AuthenticatedRequest, res) => {
    try {
      const current = db.prepare('SELECT * FROM site_settings WHERE id = 1').get() as unknown as SiteSettingsRow;

      const siteName =
        typeof req.body?.siteName === 'string' && req.body.siteName.trim()
          ? req.body.siteName.trim().slice(0, 80)
          : current.site_name;
      const siteTagline =
        typeof req.body?.siteTagline === 'string'
          ? req.body.siteTagline.trim().slice(0, 120)
          : current.site_tagline;
      const welcomeHeadline =
        typeof req.body?.welcomeHeadline === 'string' && req.body.welcomeHeadline.trim()
          ? req.body.welcomeHeadline.trim().slice(0, 140)
          : current.welcome_headline;
      const welcomeMessage =
        typeof req.body?.welcomeMessage === 'string'
          ? req.body.welcomeMessage.trim().slice(0, 600)
          : current.welcome_message;
      const siteDescription =
        typeof req.body?.siteDescription === 'string'
          ? req.body.siteDescription.trim().slice(0, 400)
          : current.site_description;

      const logoUrl =
        req.body?.logoUrl !== undefined ? sanitizeImageUrl(req.body.logoUrl) : current.logo_url;
      const faviconUrl =
        req.body?.faviconUrl !== undefined ? sanitizeImageUrl(req.body.faviconUrl) : current.favicon_url;
      const heroBannerUrl =
        req.body?.heroBannerUrl !== undefined ? sanitizeImageUrl(req.body.heroBannerUrl) : current.hero_banner_url;
      const pageBackgroundUrl =
        req.body?.pageBackgroundUrl !== undefined
          ? sanitizeImageUrl(req.body.pageBackgroundUrl)
          : current.page_background_url;

      const primaryColor = sanitizeHexColor(req.body?.primaryColor, current.primary_color);
      const accentColor = sanitizeHexColor(req.body?.accentColor, current.accent_color);

      const surfaceTheme =
        req.body?.surfaceTheme === 'light-blue' ||
        req.body?.surfaceTheme === 'crisp-white' ||
        req.body?.surfaceTheme === 'slate-contrast'
          ? req.body.surfaceTheme
          : current.surface_theme;

      const heroLayout =
        req.body?.heroLayout === 'split' ||
        req.body?.heroLayout === 'centered' ||
        req.body?.heroLayout === 'compact'
          ? req.body.heroLayout
          : current.hero_layout;

      const showStatsStrip =
        typeof req.body?.showStatsStrip === 'boolean'
          ? req.body.showStatsStrip
            ? 1
            : 0
          : current.show_stats_strip;
      const showHeroBanner =
        typeof req.body?.showHeroBanner === 'boolean'
          ? req.body.showHeroBanner
            ? 1
            : 0
          : current.show_hero_banner;

      const updated = db
        .prepare(
          `UPDATE site_settings
           SET site_name = ?, site_tagline = ?, welcome_headline = ?, welcome_message = ?,
               site_description = ?, logo_url = ?, favicon_url = ?, hero_banner_url = ?,
               page_background_url = ?, primary_color = ?, accent_color = ?,
               surface_theme = ?, hero_layout = ?, show_stats_strip = ?, show_hero_banner = ?,
               updated_at = datetime('now')
           WHERE id = 1
           RETURNING *`,
        )
        .get(
          siteName,
          siteTagline,
          welcomeHeadline,
          welcomeMessage,
          siteDescription,
          logoUrl,
          faviconUrl,
          heroBannerUrl,
          pageBackgroundUrl,
          primaryColor,
          accentColor,
          surfaceTheme,
          heroLayout,
          showStatsStrip,
          showHeroBanner,
        ) as unknown as SiteSettingsRow;

      const changedParts: string[] = [];
      if (current.site_name !== updated.site_name) changedParts.push(`name to "${updated.site_name}"`);
      if (current.logo_url !== updated.logo_url) changedParts.push('website logo');
      if (current.favicon_url !== updated.favicon_url) changedParts.push('favicon');
      if (current.hero_banner_url !== updated.hero_banner_url) changedParts.push('homepage banner');
      if (current.primary_color !== updated.primary_color) changedParts.push(`primary color (${updated.primary_color})`);
      if (current.hero_layout !== updated.hero_layout || current.surface_theme !== updated.surface_theme) {
        changedParts.push('homepage layout/theme');
      }

      recordActivityLog({
        actorUsername: req.auth!.username,
        actorRole: req.auth!.role,
        action: 'BRANDING_UPDATED',
        targetType: 'branding',
        targetLabel: updated.site_name,
        details: changedParts.length > 0 ? `Updated ${changedParts.join(', ')}.` : 'Published website customization.',
      });

      res.json({ settings: serializeSiteSettings(updated) });
    } catch (err) {
      console.error('Update site settings error:', err);
      res.status(500).json({ error: 'Unable to publish website customization.' });
    }
  });

  // Super Admin ONLY: operational system settings
  app.put('/api/admin/system-settings', requireSuperAdmin, (req: AuthenticatedRequest, res) => {
    try {
      const current = db.prepare('SELECT * FROM site_settings WHERE id = 1').get() as unknown as SiteSettingsRow;
      const allowPublicRegistration =
        typeof req.body?.allowPublicRegistration === 'boolean'
          ? req.body.allowPublicRegistration
            ? 1
            : 0
          : current.allow_public_registration;
      const maxPending =
        req.body?.maxPendingRequestsPerUser !== undefined
          ? Number(req.body.maxPendingRequestsPerUser)
          : current.max_pending_requests_per_user;

      if (!Number.isInteger(maxPending) || maxPending < 1 || maxPending > 50) {
        res.status(400).json({ error: 'Max pending requests per user must be between 1 and 50.' });
        return;
      }

      const updated = db
        .prepare(
          `UPDATE site_settings
           SET allow_public_registration = ?, max_pending_requests_per_user = ?, updated_at = datetime('now')
           WHERE id = 1
           RETURNING *`,
        )
        .get(allowPublicRegistration, maxPending) as unknown as SiteSettingsRow;

      recordActivityLog({
        actorUsername: req.auth!.username,
        actorRole: req.auth!.role,
        action: 'SETTINGS_UPDATED',
        targetType: 'settings',
        targetLabel: 'System Policies',
        details: `Registration ${allowPublicRegistration ? 'enabled' : 'paused'}, max ${maxPending} pending requests/user.`,
      });

      res.json({ settings: serializeSiteSettings(updated) });
    } catch (err) {
      console.error('Update system settings error:', err);
      res.status(500).json({ error: 'Unable to save system settings.' });
    }
  });

  // ---------------- MULTIPLE ADMIN ACCOUNTS (SUPER ADMIN ONLY) ----------------

  app.get('/api/admin/admins', requireSuperAdmin, (_req, res) => {
    try {
      const rows = db
        .prepare('SELECT * FROM admins ORDER BY CASE role WHEN \'super_admin\' THEN 0 ELSE 1 END, id ASC')
        .all() as unknown as AdminRow[];
      res.json({ admins: rows.map(serializeAdmin) });
    } catch (err) {
      console.error('List admins error:', err);
      res.status(500).json({ error: 'Unable to load administrator accounts.' });
    }
  });

  app.post('/api/admin/admins', requireSuperAdmin, (req: AuthenticatedRequest, res) => {
    try {
      const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
      const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const permsInput = req.body?.permissions as Partial<AdminPermissions> | undefined;

      if (!/^[a-zA-Z0-9_.-]{3,35}$/.test(username)) {
        res.status(400).json({
          error: 'Admin username must be 3–35 characters (letters, numbers, underscore, dot, hyphen).',
        });
        return;
      }

      if (password.length < 6 || password.length > 128) {
        res.status(400).json({ error: 'Admin password must be between 6 and 128 characters.' });
        return;
      }

      const existingAdmin = db.prepare('SELECT id FROM admins WHERE username = ?').get(username) as
        | { id: number }
        | undefined;
      if (existingAdmin) {
        res.status(409).json({ error: 'An administrator with that username already exists.' });
        return;
      }

      const permissions: AdminPermissions = {
        manageBooks: permsInput?.manageBooks !== false,
        manageRequests: permsInput?.manageRequests !== false,
        manageMedia: permsInput?.manageMedia !== false,
        viewUsers: permsInput?.viewUsers !== false,
        manageBranding: Boolean(permsInput?.manageBranding),
      };

      const passwordHash = hashPassword(password);
      // Strictly assign role = 'admin' (Super Admin cannot accidentally create duplicate unguarded admins, and regular admins cannot elevate)
      const created = db
        .prepare(
          `INSERT INTO admins (username, full_name, password_hash, role, is_active, permissions_json, created_by)
           VALUES (?, ?, ?, 'admin', 1, ?, ?)
           RETURNING *`,
        )
        .get(
          username,
          fullName || username,
          passwordHash,
          JSON.stringify(permissions),
          req.auth!.adminId ?? null,
        ) as unknown as AdminRow;

      recordActivityLog({
        actorUsername: req.auth!.username,
        actorRole: req.auth!.role,
        action: 'ADMIN_CREATED',
        targetType: 'admin',
        targetLabel: created.username,
        details: `Created admin account with permissions: ${Object.entries(permissions)
          .filter(([, v]) => v)
          .map(([k]) => k)
          .join(', ') || 'none'}.`,
      });

      res.status(201).json({ admin: serializeAdmin(created) });
    } catch (err) {
      console.error('Create admin error:', err);
      res.status(500).json({ error: 'Failed to create administrator account.' });
    }
  });

  app.patch('/api/admin/admins/:id', requireSuperAdmin, (req: AuthenticatedRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid administrator ID.' });
        return;
      }

      const existing = db.prepare('SELECT * FROM admins WHERE id = ?').get(id) as AdminRow | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Administrator account not found.' });
        return;
      }

      if (existing.role === 'super_admin') {
        res.status(403).json({
          error: 'The Main Super Admin account cannot be downgraded, deactivated, or modified here.',
        });
        return;
      }

      const fullName =
        typeof req.body?.fullName === 'string' && req.body.fullName.trim()
          ? req.body.fullName.trim().slice(0, 80)
          : existing.full_name;
      const isActive =
        typeof req.body?.isActive === 'boolean' ? (req.body.isActive ? 1 : 0) : existing.is_active;

      const currentPerms = parseAdminPermissions(existing.permissions_json, existing.role);
      const permsInput = req.body?.permissions as Partial<AdminPermissions> | undefined;
      const nextPerms: AdminPermissions = permsInput
        ? {
            manageBooks: permsInput.manageBooks ?? currentPerms.manageBooks,
            manageRequests: permsInput.manageRequests ?? currentPerms.manageRequests,
            manageMedia: permsInput.manageMedia ?? currentPerms.manageMedia,
            viewUsers: permsInput.viewUsers ?? currentPerms.viewUsers,
            manageBranding: permsInput.manageBranding ?? currentPerms.manageBranding,
          }
        : currentPerms;

      let nextPasswordHash = existing.password_hash;
      const newPassword = typeof req.body?.password === 'string' ? req.body.password : '';
      if (newPassword) {
        if (newPassword.length < 6 || newPassword.length > 128) {
          res.status(400).json({ error: 'New password must be between 6 and 128 characters.' });
          return;
        }
        nextPasswordHash = hashPassword(newPassword);
      }

      const updated = db
        .prepare(
          `UPDATE admins
           SET full_name = ?, is_active = ?, permissions_json = ?, password_hash = ?
           WHERE id = ?
           RETURNING *`,
        )
        .get(fullName, isActive, JSON.stringify(nextPerms), nextPasswordHash, id) as unknown as AdminRow;

      recordActivityLog({
        actorUsername: req.auth!.username,
        actorRole: req.auth!.role,
        action: 'ADMIN_UPDATED',
        targetType: 'admin',
        targetLabel: updated.username,
        details: `Updated admin (${updated.is_active ? 'active' : 'inactive'}).`,
      });

      res.json({ admin: serializeAdmin(updated) });
    } catch (err) {
      console.error('Update admin error:', err);
      res.status(500).json({ error: 'Failed to update administrator account.' });
    }
  });

  app.delete('/api/admin/admins/:id', requireSuperAdmin, (req: AuthenticatedRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid administrator ID.' });
        return;
      }

      const existing = db.prepare('SELECT * FROM admins WHERE id = ?').get(id) as AdminRow | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Administrator account not found.' });
        return;
      }

      if (existing.role === 'super_admin' || existing.id === req.auth!.adminId) {
        res.status(403).json({ error: 'Cannot delete the Main Super Admin account.' });
        return;
      }

      db.prepare('DELETE FROM admins WHERE id = ?').run(id);

      recordActivityLog({
        actorUsername: req.auth!.username,
        actorRole: req.auth!.role,
        action: 'ADMIN_DELETED',
        targetType: 'admin',
        targetLabel: existing.username,
        details: 'Removed additional administrator account.',
      });

      res.json({ ok: true });
    } catch (err) {
      console.error('Delete admin error:', err);
      res.status(500).json({ error: 'Unable to delete administrator account.' });
    }
  });

  // Admin self-service password change
  app.patch('/api/admin/me/password', requireAnyAdmin, (req: AuthenticatedRequest, res) => {
    try {
      if (!req.auth!.adminId) {
        res.status(400).json({
          error: 'Environment-managed Super Admin password must be updated in your Secrets configuration.',
        });
        return;
      }

      const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

      if (!currentPassword || newPassword.length < 6 || newPassword.length > 128) {
        res.status(400).json({ error: 'Provide current password and a new password (6–128 characters).' });
        return;
      }

      const row = db.prepare('SELECT * FROM admins WHERE id = ?').get(req.auth!.adminId) as AdminRow | undefined;
      if (!row || !verifyPassword(currentPassword, row.password_hash)) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }

      db.prepare('UPDATE admins SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), row.id);
      recordActivityLog({
        actorUsername: row.username,
        actorRole: row.role,
        action: 'ADMIN_PASSWORD_CHANGED',
        targetType: 'admin',
        targetLabel: row.username,
        details: 'Administrator updated account password.',
      });

      res.json({ ok: true });
    } catch (err) {
      console.error('Change admin password error:', err);
      res.status(500).json({ error: 'Unable to update password.' });
    }
  });

  // ---------------- ACTIVITY LOGS ----------------

  app.get('/api/admin/activity-logs', requireAnyAdmin, (req, res) => {
    try {
      const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 300);
      const rows = db
        .prepare('SELECT * FROM activity_logs ORDER BY id DESC LIMIT ?')
        .all(limit) as unknown as ActivityLogRow[];
      res.json({ logs: rows.map(serializeActivityLog) });
    } catch (err) {
      console.error('Activity logs error:', err);
      res.status(500).json({ error: 'Unable to load activity logs.' });
    }
  });

  // Vite dev middleware or static dist serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Library Management Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
