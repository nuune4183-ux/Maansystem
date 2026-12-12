import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_PATH = path.join(DATA_DIR, 'library.db');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

export interface AdminPermissions {
  manageBooks: boolean;
  manageRequests: boolean;
  manageMedia: boolean;
  viewUsers: boolean;
  manageBranding: boolean;
}

export const DEFAULT_ADMIN_PERMISSIONS: AdminPermissions = {
  manageBooks: true,
  manageRequests: true,
  manageMedia: true,
  viewUsers: true,
  manageBranding: false,
};

export const SUPER_ADMIN_PERMISSIONS: AdminPermissions = {
  manageBooks: true,
  manageRequests: true,
  manageMedia: true,
  viewUsers: true,
  manageBranding: true,
};

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    full_name TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member')),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS admin_credentials (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    claimed_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    full_name TEXT NOT NULL DEFAULT 'Library Administrator',
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('super_admin', 'admin')),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    permissions_json TEXT NOT NULL DEFAULT '{"manageBooks":true,"manageRequests":true,"manageMedia":true,"viewUsers":true,"manageBranding":false}',
    created_by INTEGER REFERENCES admins(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    last_login_at TEXT
  );

  CREATE TABLE IF NOT EXISTS site_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    site_name TEXT NOT NULL DEFAULT 'Athenaeum',
    site_tagline TEXT NOT NULL DEFAULT 'Civic & Academic Library System',
    welcome_headline TEXT NOT NULL DEFAULT 'Curated Knowledge, Managed With Precision',
    welcome_message TEXT NOT NULL DEFAULT 'Search the complete library catalog in real time, verify shelf availability across subject collections, and request loans directly from your member account.',
    site_description TEXT NOT NULL DEFAULT 'A professional Library Management System with real-time catalog search, member book requests, notifications, and role-based administrator management.',
    logo_url TEXT NOT NULL DEFAULT '',
    favicon_url TEXT NOT NULL DEFAULT '',
    hero_banner_url TEXT NOT NULL DEFAULT '/src/assets/images/hero_library_atrium_1797083787499.jpg',
    page_background_url TEXT NOT NULL DEFAULT '',
    primary_color TEXT NOT NULL DEFAULT '#1d4ed8',
    accent_color TEXT NOT NULL DEFAULT '#0f172a',
    surface_theme TEXT NOT NULL DEFAULT 'light-blue' CHECK (surface_theme IN ('light-blue', 'crisp-white', 'slate-contrast')),
    hero_layout TEXT NOT NULL DEFAULT 'split' CHECK (hero_layout IN ('split', 'centered', 'compact')),
    show_stats_strip INTEGER NOT NULL DEFAULT 1 CHECK (show_stats_strip IN (0, 1)),
    show_hero_banner INTEGER NOT NULL DEFAULT 1 CHECK (show_hero_banner IN (0, 1)),
    allow_public_registration INTEGER NOT NULL DEFAULT 1 CHECK (allow_public_registration IN (0, 1)),
    max_pending_requests_per_user INTEGER NOT NULL DEFAULT 5 CHECK (max_pending_requests_per_user >= 1 AND max_pending_requests_per_user <= 50),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS media_assets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    filename TEXT NOT NULL UNIQUE,
    original_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    asset_kind TEXT NOT NULL CHECK (asset_kind IN ('book_cover', 'logo', 'favicon', 'banner', 'background')),
    url TEXT NOT NULL,
    uploaded_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_username TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_label TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS books (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    cover_image TEXT NOT NULL DEFAULT '',
    isbn TEXT NOT NULL DEFAULT '',
    published_year INTEGER,
    total_copies INTEGER NOT NULL DEFAULT 1 CHECK (total_copies >= 0),
    available_copies INTEGER NOT NULL DEFAULT 1 CHECK (available_copies >= 0),
    is_available INTEGER NOT NULL DEFAULT 1 CHECK (is_available IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS book_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    username TEXT NOT NULL,
    book_title TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
    admin_note TEXT NOT NULL DEFAULT '',
    request_date TEXT NOT NULL DEFAULT (datetime('now')),
    decided_at TEXT
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_pending_request
    ON book_requests(user_id, book_id)
    WHERE status = 'Pending';

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    request_id INTEGER REFERENCES book_requests(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'info' CHECK (type IN ('info', 'approved', 'rejected')),
    is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// Safe incremental column migrations for pre-existing local databases
const userCols = db.prepare('PRAGMA table_info(users)').all() as unknown as { name: string }[];
if (!userCols.some((c) => c.name === 'is_active')) {
  db.exec('ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1');
}

// Ensure default site_settings row exists
db.prepare('INSERT OR IGNORE INTO site_settings (id) VALUES (1)').run();

// Migrate legacy admin_credentials row into admins as super_admin if needed
const adminsCount = (db.prepare('SELECT COUNT(*) as c FROM admins').get() as { c: number }).c;
if (adminsCount === 0) {
  const legacyAdmin = db
    .prepare('SELECT username, password_hash, claimed_at FROM admin_credentials WHERE id = 1')
    .get() as { username: string; password_hash: string; claimed_at: string } | undefined;
  if (legacyAdmin) {
    db.prepare(
      `INSERT INTO admins (username, full_name, password_hash, role, is_active, permissions_json, created_at)
       VALUES (?, 'Main Administrator', ?, 'super_admin', 1, ?, ?)`,
    ).run(
      legacyAdmin.username,
      legacyAdmin.password_hash,
      JSON.stringify(SUPER_ADMIN_PERMISSIONS),
      legacyAdmin.claimed_at,
    );
  }
}

export interface BookRow {
  id: number;
  title: string;
  author: string;
  category: string;
  description: string;
  cover_image: string;
  isbn: string;
  published_year: number | null;
  total_copies: number;
  available_copies: number;
  is_available: number;
  created_at: string;
  updated_at: string;
}

export interface UserRow {
  id: number;
  username: string;
  full_name: string;
  password_hash: string;
  role: 'member';
  is_active: number;
  created_at: string;
}

export interface AdminRow {
  id: number;
  username: string;
  full_name: string;
  password_hash: string;
  role: 'super_admin' | 'admin';
  is_active: number;
  permissions_json: string;
  created_by: number | null;
  created_at: string;
  last_login_at: string | null;
}

export interface SiteSettingsRow {
  id: number;
  site_name: string;
  site_tagline: string;
  welcome_headline: string;
  welcome_message: string;
  site_description: string;
  logo_url: string;
  favicon_url: string;
  hero_banner_url: string;
  page_background_url: string;
  primary_color: string;
  accent_color: string;
  surface_theme: 'light-blue' | 'crisp-white' | 'slate-contrast';
  hero_layout: 'split' | 'centered' | 'compact';
  show_stats_strip: number;
  show_hero_banner: number;
  allow_public_registration: number;
  max_pending_requests_per_user: number;
  updated_at: string;
}

export interface MediaAssetRow {
  id: number;
  filename: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  asset_kind: 'book_cover' | 'logo' | 'favicon' | 'banner' | 'background';
  url: string;
  uploaded_by: string;
  created_at: string;
}

export interface ActivityLogRow {
  id: number;
  actor_username: string;
  actor_role: string;
  action: string;
  target_type: string;
  target_label: string;
  details: string;
  created_at: string;
}

export interface BookRequestRow {
  id: number;
  user_id: number;
  book_id: number;
  username: string;
  book_title: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  admin_note: string;
  request_date: string;
  decided_at: string | null;
}

export interface NotificationRow {
  id: number;
  user_id: number;
  request_id: number | null;
  title: string;
  message: string;
  type: 'info' | 'approved' | 'rejected';
  is_read: number;
  created_at: string;
}

export function parseAdminPermissions(json: string, role: 'super_admin' | 'admin'): AdminPermissions {
  if (role === 'super_admin') return { ...SUPER_ADMIN_PERMISSIONS };
  try {
    const parsed = JSON.parse(json) as Partial<AdminPermissions>;
    return {
      manageBooks: parsed.manageBooks !== false,
      manageRequests: parsed.manageRequests !== false,
      manageMedia: parsed.manageMedia !== false,
      viewUsers: parsed.viewUsers !== false,
      manageBranding: Boolean(parsed.manageBranding),
    };
  } catch {
    return { ...DEFAULT_ADMIN_PERMISSIONS };
  }
}

export function recordActivityLog(entry: {
  actorUsername: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetLabel: string;
  details?: string;
}): void {
  try {
    db.prepare(
      `INSERT INTO activity_logs (actor_username, actor_role, action, target_type, target_label, details)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(
      entry.actorUsername,
      entry.actorRole,
      entry.action,
      entry.targetType,
      entry.targetLabel,
      entry.details ?? '',
    );
  } catch (err) {
    console.error('Failed to write activity log:', err);
  }
}

const seedBooks = () => {
  const countRow = db.prepare('SELECT COUNT(*) as count FROM books').get() as { count: number };
  if (countRow.count > 0) return;

  const initialBooks = [
    {
      title: 'The Architecture of Civic Spaces',
      author: 'Elena Vance',
      category: 'Architecture',
      description: 'An illustrated study of contemporary public libraries, civic reading halls, and daylight-driven structural timber design across Northern Europe.',
      cover_image: '/src/assets/images/book_cover_architecture_1797083786423.jpg',
      isbn: '978-0-415-88214-2',
      published_year: 2023,
      total_copies: 4,
      available_copies: 4,
      is_available: 1,
    },
    {
      title: 'Principles of Celestial Mechanics',
      author: 'Dr. Marcus Halley',
      category: 'Science',
      description: 'A rigorous introduction to orbital dynamics, perturbation theory, and gravitational resonance for advanced physics and astronomy scholars.',
      cover_image: '/src/assets/images/book_cover_science_1797083788813.jpg',
      isbn: '978-0-521-90431-8',
      published_year: 2022,
      total_copies: 3,
      available_copies: 3,
      is_available: 1,
    },
    {
      title: 'Essays on Classical Poetics',
      author: 'Clara Beaumont',
      category: 'Literature',
      description: 'Annotated critical essays examining narrative structure, translation craft, and classical rhetoric from antiquity to modern European prose.',
      cover_image: '/src/assets/images/book_cover_literature_1797083786776.jpg',
      isbn: '978-0-199-54112-6',
      published_year: 2021,
      total_copies: 5,
      available_copies: 5,
      is_available: 1,
    },
    {
      title: 'Foundations of Distributed Systems',
      author: 'Kenji Takahashi',
      category: 'Computer Science',
      description: 'Comprehensive guide to consensus protocols, replicated state machines, deterministic storage engines, and fault-tolerant network architectures.',
      cover_image: '/src/assets/images/book_cover_computing_1797083787706.jpg',
      isbn: '978-0-262-04519-3',
      published_year: 2024,
      total_copies: 3,
      available_copies: 3,
      is_available: 1,
    },
    {
      title: 'Urban Waterworks & Municipal Design',
      author: 'Henrik Lindqvist',
      category: 'Architecture',
      description: 'Historical and engineering survey of municipal infrastructure, aqueduct preservation, and resilient coastal city planning.',
      cover_image: '/src/assets/images/book_cover_architecture_1797083786423.jpg',
      isbn: '978-1-108-73190-4',
      published_year: 2020,
      total_copies: 2,
      available_copies: 2,
      is_available: 1,
    },
    {
      title: 'Algorithmic Graph Theory',
      author: 'Nadia Al-Mansoor',
      category: 'Computer Science',
      description: 'Modern techniques in shortest-path optimization, network flow decomposition, spectral clustering, and planar graph embeddings.',
      cover_image: '/src/assets/images/book_cover_computing_1797083787706.jpg',
      isbn: '978-0-134-68902-1',
      published_year: 2023,
      total_copies: 2,
      available_copies: 1,
      is_available: 1,
    },
    {
      title: 'Thermodynamics of Living Systems',
      author: 'Prof. Arjun Nair',
      category: 'Science',
      description: 'Bridges statistical mechanics and cellular biophysics, exploring non-equilibrium energy transport in molecular assemblies.',
      cover_image: '/src/assets/images/book_cover_science_1797083788813.jpg',
      isbn: '978-0-691-20844-7',
      published_year: 2022,
      total_copies: 2,
      available_copies: 2,
      is_available: 1,
    },
    {
      title: 'Letters from the Northern Archive',
      author: 'Soren Lindholm',
      category: 'History',
      description: 'Newly translated correspondence and archival manuscripts documenting nineteenth-century scientific expeditions and maritime cartography.',
      cover_image: '/src/assets/images/book_cover_literature_1797083786776.jpg',
      isbn: '978-0-300-24189-5',
      published_year: 2019,
      total_copies: 1,
      available_copies: 0,
      is_available: 0,
    },
  ];

  const insert = db.prepare(`
    INSERT INTO books (
      title, author, category, description, cover_image,
      isbn, published_year, total_copies, available_copies, is_available
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN');
  try {
    for (const book of initialBooks) {
      insert.run(
        book.title,
        book.author,
        book.category,
        book.description,
        book.cover_image,
        book.isbn,
        book.published_year,
        book.total_copies,
        book.available_copies,
        book.is_available,
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
};

seedBooks();
