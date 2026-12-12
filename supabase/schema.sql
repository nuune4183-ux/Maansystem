-- Athenaeum Library Management System
-- Complete Supabase PostgreSQL Schema, Storage Bucket, RLS Policies & Server-Side Functions

-- 1. Extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. Profiles table (3 roles: 'super_admin', 'admin', 'member')
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('super_admin', 'admin', 'member')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  permissions JSONB NOT NULL DEFAULT '{"manageBooks":true,"manageRequests":true,"manageMedia":true,"viewUsers":true,"manageBranding":false}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Website Branding & Customization Settings
CREATE TABLE IF NOT EXISTS public.site_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  site_name TEXT NOT NULL DEFAULT 'Athenaeum',
  site_tagline TEXT NOT NULL DEFAULT 'Civic & Academic Library System',
  welcome_headline TEXT NOT NULL DEFAULT 'Curated Knowledge, Managed With Precision',
  welcome_message TEXT NOT NULL DEFAULT 'Search the complete library catalog in real time, verify shelf availability across subject collections, and request loans directly from your member account.',
  site_description TEXT NOT NULL DEFAULT 'A professional Library Management System with real-time catalog search, member book requests, notifications, and role-based administrator management.',
  logo_url TEXT NOT NULL DEFAULT '',
  favicon_url TEXT NOT NULL DEFAULT '',
  hero_banner_url TEXT NOT NULL DEFAULT '',
  page_background_url TEXT NOT NULL DEFAULT '',
  primary_color TEXT NOT NULL DEFAULT '#1d4ed8',
  accent_color TEXT NOT NULL DEFAULT '#0f172a',
  surface_theme TEXT NOT NULL DEFAULT 'light-blue' CHECK (surface_theme IN ('light-blue', 'crisp-white', 'slate-contrast')),
  hero_layout TEXT NOT NULL DEFAULT 'split' CHECK (hero_layout IN ('split', 'centered', 'compact')),
  show_stats_strip BOOLEAN NOT NULL DEFAULT TRUE,
  show_hero_banner BOOLEAN NOT NULL DEFAULT TRUE,
  allow_public_registration BOOLEAN NOT NULL DEFAULT TRUE,
  max_pending_requests_per_user INTEGER NOT NULL DEFAULT 5 CHECK (max_pending_requests_per_user BETWEEN 1 AND 50),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.site_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- 4. Books table
CREATE TABLE IF NOT EXISTS public.books (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  cover_image TEXT NOT NULL DEFAULT '',
  isbn TEXT NOT NULL DEFAULT '',
  published_year INTEGER,
  total_copies INTEGER NOT NULL DEFAULT 1 CHECK (total_copies >= 0),
  available_copies INTEGER NOT NULL DEFAULT 1 CHECK (available_copies >= 0 AND available_copies <= total_copies),
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Book Requests table
CREATE TABLE IF NOT EXISTS public.book_requests (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  book_id BIGINT NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  book_title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  admin_note TEXT NOT NULL DEFAULT '',
  request_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_pending_book_request
  ON public.book_requests(user_id, book_id)
  WHERE status = 'Pending';

-- 6. Notifications table
CREATE TABLE IF NOT EXISTS public.notifications (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  request_id BIGINT REFERENCES public.book_requests(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'info' CHECK (type IN ('info', 'approved', 'rejected')),
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Media Assets Metadata table
CREATE TABLE IF NOT EXISTS public.media_assets (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  storage_path TEXT NOT NULL UNIQUE,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  asset_kind TEXT NOT NULL CHECK (asset_kind IN ('book_cover', 'logo', 'favicon', 'banner', 'background')),
  url TEXT NOT NULL,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Admin Activity Audit Logs
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_username TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_label TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Role & Permission Helper Functions
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'super_admin' AND is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('super_admin', 'admin') AND is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.has_admin_permission(p_perm TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND is_active = TRUE
      AND (
        role = 'super_admin'
        OR (role = 'admin' AND COALESCE((permissions ->> p_perm)::boolean, FALSE) = TRUE)
      )
  );
$$;

-- 10. Trigger: auto-create member profile on signup (strictly assigns 'member')
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_username TEXT;
BEGIN
  v_username := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'username'), ''),
    SPLIT_PART(NEW.email, '@', 1)
  );

  INSERT INTO public.profiles (id, username, full_name, role)
  VALUES (
    NEW.id,
    v_username,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', v_username),
    'member'
  );

  INSERT INTO public.notifications (user_id, title, message, type)
  VALUES (
    NEW.id,
    'Welcome to the Library',
    'Your library account is active. Browse available books and submit borrow requests anytime.',
    'info'
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 11. Server-side RPC for atomic admin approval / rejection + audit logging
CREATE OR REPLACE FUNCTION public.decide_book_request(
  p_request_id BIGINT,
  p_decision TEXT,
  p_admin_note TEXT DEFAULT ''
)
RETURNS public.book_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req public.book_requests;
  v_book public.books;
  v_actor public.profiles;
  v_remaining INTEGER;
BEGIN
  IF NOT public.has_admin_permission('manageRequests') THEN
    RAISE EXCEPTION 'Administrator permission (manageRequests) required.';
  END IF;

  SELECT * INTO v_actor FROM public.profiles WHERE id = auth.uid();

  IF p_decision NOT IN ('Approved', 'Rejected') THEN
    RAISE EXCEPTION 'Invalid decision. Must be Approved or Rejected.';
  END IF;

  SELECT * INTO v_req FROM public.book_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Book request not found.';
  END IF;

  IF v_req.status <> 'Pending' THEN
    RAISE EXCEPTION 'Book request has already been decided.';
  END IF;

  IF p_decision = 'Approved' THEN
    SELECT * INTO v_book FROM public.books WHERE id = v_req.book_id FOR UPDATE;
    IF NOT FOUND OR NOT v_book.is_available OR v_book.available_copies <= 0 THEN
      RAISE EXCEPTION 'No copies available to approve this request.';
    END IF;

    v_remaining := v_book.available_copies - 1;
    UPDATE public.books
    SET available_copies = v_remaining,
        is_available = (v_remaining > 0),
        updated_at = NOW()
    WHERE id = v_book.id;
  END IF;

  UPDATE public.book_requests
  SET status = p_decision,
      admin_note = COALESCE(p_admin_note, ''),
      decided_at = NOW()
  WHERE id = p_request_id
  RETURNING * INTO v_req;

  INSERT INTO public.notifications (user_id, request_id, title, message, type)
  VALUES (
    v_req.user_id,
    v_req.id,
    CASE WHEN p_decision = 'Approved'
      THEN 'Book Request Approved: ' || v_req.book_title
      ELSE 'Book Request Rejected: ' || v_req.book_title
    END,
    CASE WHEN p_decision = 'Approved'
      THEN 'Your request for "' || v_req.book_title || '" has been approved.' ||
           CASE WHEN COALESCE(p_admin_note, '') <> '' THEN ' Note: ' || p_admin_note ELSE '' END
      ELSE 'Your request for "' || v_req.book_title || '" was declined.' ||
           CASE WHEN COALESCE(p_admin_note, '') <> '' THEN ' Reason: ' || p_admin_note ELSE '' END
    END,
    CASE WHEN p_decision = 'Approved' THEN 'approved' ELSE 'rejected' END
  );

  INSERT INTO public.activity_logs (actor_id, actor_username, actor_role, action, target_type, target_label, details)
  VALUES (
    auth.uid(),
    v_actor.username,
    v_actor.role,
    CASE WHEN p_decision = 'Approved' THEN 'REQUEST_APPROVED' ELSE 'REQUEST_REJECTED' END,
    'request',
    v_req.username || ' · ' || v_req.book_title,
    COALESCE(p_admin_note, '')
  );

  RETURN v_req;
END;
$$;

-- 12. Enable Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.books ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.book_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- PROFILES POLICIES (prevent privilege escalation; Super Admin protects self)
CREATE POLICY "Users view own profile or admins view users"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id OR public.has_admin_permission('viewUsers') OR public.is_super_admin());

CREATE POLICY "Users update own display name without escalating role"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT role FROM public.profiles WHERE id = auth.uid())
    AND permissions = (SELECT permissions FROM public.profiles WHERE id = auth.uid())
    AND is_active = (SELECT is_active FROM public.profiles WHERE id = auth.uid())
  );

CREATE POLICY "Only Super Admin can manage non-super-admin roles and status"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (public.is_super_admin() AND role <> 'super_admin')
  WITH CHECK (public.is_super_admin() AND role IN ('admin', 'member'));

-- SITE SETTINGS POLICIES
CREATE POLICY "Anyone can view public site branding"
  ON public.site_settings FOR SELECT
  TO anon, authenticated
  USING (TRUE);

CREATE POLICY "Authorized admins can update site branding"
  ON public.site_settings FOR UPDATE
  TO authenticated
  USING (public.has_admin_permission('manageBranding'))
  WITH CHECK (public.has_admin_permission('manageBranding'));

-- BOOKS POLICIES
CREATE POLICY "Public visitors can view books"
  ON public.books FOR SELECT
  TO anon, authenticated
  USING (TRUE);

CREATE POLICY "Admins with manageBooks can insert books"
  ON public.books FOR INSERT
  TO authenticated
  WITH CHECK (public.has_admin_permission('manageBooks'));

CREATE POLICY "Admins with manageBooks can update books"
  ON public.books FOR UPDATE
  TO authenticated
  USING (public.has_admin_permission('manageBooks'))
  WITH CHECK (public.has_admin_permission('manageBooks'));

CREATE POLICY "Admins with manageBooks can delete books"
  ON public.books FOR DELETE
  TO authenticated
  USING (public.has_admin_permission('manageBooks'));

-- BOOK REQUESTS POLICIES
CREATE POLICY "Users view own requests and authorized admins view all"
  ON public.book_requests FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.has_admin_permission('manageRequests'));

CREATE POLICY "Members create pending requests only for themselves"
  ON public.book_requests FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id AND status = 'Pending');

CREATE POLICY "Authorized admins can update requests"
  ON public.book_requests FOR UPDATE
  TO authenticated
  USING (public.has_admin_permission('manageRequests'))
  WITH CHECK (public.has_admin_permission('manageRequests'));

-- NOTIFICATIONS POLICIES
CREATE POLICY "Users view own notifications"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "Users mark own notifications read"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can send notifications"
  ON public.notifications FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

-- MEDIA ASSETS & ACTIVITY LOGS POLICIES
CREATE POLICY "Public can view media metadata"
  ON public.media_assets FOR SELECT
  TO anon, authenticated
  USING (TRUE);

CREATE POLICY "Admins with manageMedia can manage media metadata"
  ON public.media_assets FOR ALL
  TO authenticated
  USING (public.has_admin_permission('manageMedia'))
  WITH CHECK (public.has_admin_permission('manageMedia'));

CREATE POLICY "Admins can view activity logs"
  ON public.activity_logs FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "Admins can insert activity logs"
  ON public.activity_logs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

-- 13. Supabase Storage Bucket for Book Covers, Logos, Favicons & Banners
INSERT INTO storage.buckets (id, name, public)
VALUES ('library-assets', 'library-assets', TRUE)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public read access to library assets"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'library-assets');

CREATE POLICY "Admins with manageMedia can upload library assets"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'library-assets' AND public.has_admin_permission('manageMedia'));

CREATE POLICY "Admins with manageMedia can update library assets"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'library-assets' AND public.has_admin_permission('manageMedia'));

CREATE POLICY "Admins with manageMedia can delete library assets"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'library-assets' AND public.has_admin_permission('manageMedia'));
