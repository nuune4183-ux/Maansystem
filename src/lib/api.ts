import type {
  ActivityLog,
  AdminAccount,
  AdminPermissions,
  AdminSentNotification,
  AuthUser,
  Book,
  BookRequest,
  LibraryNotification,
  LibraryStats,
  MediaAsset,
  MediaAssetKind,
  RegisteredMember,
  SiteSettings,
} from '../types';

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Unable to read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

export const api = {
  getSiteSettings: () => request<{ settings: SiteSettings }>('/api/site-settings'),

  getStats: () => request<LibraryStats>('/api/stats'),

  getBooks: (params?: { search?: string; category?: string; availability?: string }) => {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.category && params.category !== 'All') query.set('category', params.category);
    if (params?.availability && params.availability !== 'all') query.set('availability', params.availability);
    const qs = query.toString();
    return request<{ books: Book[]; categories: string[] }>(`/api/books${qs ? `?${qs}` : ''}`);
  },

  register: (payload: { username: string; fullName: string; password: string }) =>
    request<{ token: string; user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { username: string; password: string }) =>
    request<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAdminStatus: () => request<{ configured: boolean; requiresSetup: boolean }>('/api/auth/admin/status'),

  setupAdmin: (payload: { username: string; password: string }) =>
    request<{ token: string; user: AuthUser }>('/api/auth/admin/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminLogin: (payload: { username: string; password: string }) =>
    request<{ token: string; user: AuthUser }>('/api/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMe: () => request<{ user: AuthUser }>('/api/auth/me'),

  createRequest: (bookId: number) =>
    request<{ request: BookRequest }>('/api/requests', {
      method: 'POST',
      body: JSON.stringify({ bookId }),
    }),

  getMyRequests: () => request<{ requests: BookRequest[] }>('/api/my/requests'),

  getMyNotifications: () =>
    request<{ notifications: LibraryNotification[]; unreadCount: number }>('/api/my/notifications'),

  markNotificationRead: (id: number) =>
    request<{ ok: boolean }>(`/api/my/notifications/${id}/read`, {
      method: 'PATCH',
    }),

  markAllNotificationsRead: () =>
    request<{ ok: boolean }>('/api/my/notifications/read-all', {
      method: 'POST',
    }),

  // Admin Media
  adminGetMedia: () => request<{ assets: MediaAsset[] }>('/api/admin/media'),

  adminUploadMedia: async (file: File, assetKind: MediaAssetKind) => {
    const dataBase64 = await fileToBase64(file);
    return request<{ asset: MediaAsset }>('/api/admin/media/upload', {
      method: 'POST',
      body: JSON.stringify({
        filename: file.name,
        mimeType: file.type,
        dataBase64,
        assetKind,
      }),
    });
  },

  adminDeleteMedia: (id: number) =>
    request<{ ok: boolean }>(`/api/admin/media/${id}`, {
      method: 'DELETE',
    }),

  // Admin Books
  adminCreateBook: (payload: {
    title: string;
    author: string;
    category: string;
    description: string;
    coverImage?: string;
    isbn?: string;
    publishedYear?: number | null;
    totalCopies: number;
    isAvailable: boolean;
  }) =>
    request<{ book: Book }>('/api/admin/books', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminUpdateBook: (
    id: number,
    payload: Partial<{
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
    }>,
  ) =>
    request<{ book: Book }>(`/api/admin/books/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adminToggleAvailability: (id: number, isAvailable: boolean) =>
    request<{ book: Book }>(`/api/admin/books/${id}/availability`, {
      method: 'PATCH',
      body: JSON.stringify({ isAvailable }),
    }),

  adminDeleteBook: (id: number) =>
    request<{ ok: boolean; deletedTitle: string }>(`/api/admin/books/${id}`, {
      method: 'DELETE',
    }),

  // Admin Requests
  adminGetRequests: () => request<{ requests: BookRequest[] }>('/api/admin/requests'),

  adminDecideRequest: (id: number, decision: 'Approved' | 'Rejected', adminNote = '') =>
    request<{ request: BookRequest }>(`/api/admin/requests/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ decision, adminNote }),
    }),

  // Admin Users
  adminGetUsers: () => request<{ users: RegisteredMember[] }>('/api/admin/users'),

  adminSetUserStatus: (id: number, isActive: boolean) =>
    request<{ ok: boolean }>(`/api/admin/users/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    }),

  // Admin Notifications Broadcast
  adminGetNotifications: () => request<{ notifications: AdminSentNotification[] }>('/api/admin/notifications'),

  adminBroadcastNotification: (payload: { targetUserId: 'all' | number; title: string; message: string }) =>
    request<{ sentCount: number }>('/api/admin/notifications/broadcast', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Admin Branding & System Settings
  adminUpdateSiteSettings: (payload: Partial<SiteSettings>) =>
    request<{ settings: SiteSettings }>('/api/admin/site-settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adminUpdateSystemSettings: (payload: { allowPublicRegistration: boolean; maxPendingRequestsPerUser: number }) =>
    request<{ settings: SiteSettings }>('/api/admin/system-settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Super Admin: Multi-Admin Accounts
  adminGetAdmins: () => request<{ admins: AdminAccount[] }>('/api/admin/admins'),

  adminCreateAdmin: (payload: {
    username: string;
    fullName: string;
    password: string;
    permissions: AdminPermissions;
  }) =>
    request<{ admin: AdminAccount }>('/api/admin/admins', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminUpdateAdmin: (
    id: number,
    payload: Partial<{
      fullName: string;
      isActive: boolean;
      permissions: AdminPermissions;
      password: string;
    }>,
  ) =>
    request<{ admin: AdminAccount }>(`/api/admin/admins/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  adminDeleteAdmin: (id: number) =>
    request<{ ok: boolean }>(`/api/admin/admins/${id}`, {
      method: 'DELETE',
    }),

  adminChangeOwnPassword: (payload: { currentPassword: string; newPassword: string }) =>
    request<{ ok: boolean }>('/api/admin/me/password', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  adminGetActivityLogs: (limit = 120) =>
    request<{ logs: ActivityLog[] }>(`/api/admin/activity-logs?limit=${limit}`),
};
