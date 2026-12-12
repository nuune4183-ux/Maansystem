export type UserRole = 'member' | 'admin' | 'super_admin';

export interface AdminPermissions {
  manageBooks: boolean;
  manageRequests: boolean;
  manageMedia: boolean;
  viewUsers: boolean;
  manageBranding: boolean;
}

export interface AuthUser {
  id: number | null;
  username: string;
  fullName: string;
  role: UserRole;
  permissions?: AdminPermissions;
}

export interface LibraryStats {
  totalBooks: number;
  availableBooks: number;
  registeredUsers: number;
  pendingRequests: number;
}

export interface Book {
  id: number;
  title: string;
  author: string;
  category: string;
  description: string;
  coverImage: string;
  isbn: string;
  publishedYear: number | null;
  totalCopies: number;
  availableCopies: number;
  isAvailable: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BookRequest {
  id: number;
  userId: number;
  bookId: number;
  username: string;
  bookTitle: string;
  bookAuthor: string;
  bookCategory: string;
  bookCurrentlyAvailable?: boolean;
  status: 'Pending' | 'Approved' | 'Rejected';
  adminNote: string;
  requestDate: string;
  decidedAt: string | null;
}

export interface LibraryNotification {
  id: number;
  userId: number;
  requestId: number | null;
  title: string;
  message: string;
  type: 'info' | 'approved' | 'rejected';
  isRead: boolean;
  createdAt: string;
}

export interface AdminSentNotification extends LibraryNotification {
  recipientUsername: string;
}

export interface RegisteredMember {
  id: number;
  username: string;
  fullName: string;
  isActive: boolean;
  createdAt: string;
  totalRequests: number;
  pendingRequests: number;
}

export interface AdminAccount {
  id: number;
  username: string;
  fullName: string;
  role: 'super_admin' | 'admin';
  isActive: boolean;
  permissions: AdminPermissions;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface SiteSettings {
  siteName: string;
  siteTagline: string;
  welcomeHeadline: string;
  welcomeMessage: string;
  siteDescription: string;
  logoUrl: string;
  faviconUrl: string;
  heroBannerUrl: string;
  pageBackgroundUrl: string;
  primaryColor: string;
  accentColor: string;
  surfaceTheme: 'light-blue' | 'crisp-white' | 'slate-contrast';
  heroLayout: 'split' | 'centered' | 'compact';
  showStatsStrip: boolean;
  showHeroBanner: boolean;
  allowPublicRegistration: boolean;
  maxPendingRequestsPerUser: number;
  updatedAt: string;
}

export type MediaAssetKind = 'book_cover' | 'logo' | 'favicon' | 'banner' | 'background';

export interface MediaAsset {
  id: number;
  filename: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  assetKind: MediaAssetKind;
  url: string;
  uploadedBy: string;
  createdAt: string;
}

export interface ActivityLog {
  id: number;
  actorUsername: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetLabel: string;
  details: string;
  createdAt: string;
}

export type AppRoute = 'home' | 'register' | 'login' | 'admin-login' | 'dashboard' | 'admin-dashboard';
