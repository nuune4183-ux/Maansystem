# Athenaeum Library Management System — Setup & Deployment Guide

## 1. Live Preview Architecture
The Express backend (`server.ts`) serves both the API and the React frontend on port `3000`:
- Relational persistence in `data/library.db` (`node:sqlite`) for books, members, multi-admin accounts, site branding settings, uploaded media metadata, book requests, notifications, and activity logs.
- Uploaded book covers, logos, favicons, banners, and background images are validated by magic bytes (PNG/JPEG/WEBP/ICO, max 4 MB) and stored safely under `data/uploads/`.

---

## 2. Administrator Roles & Setup Instructions
Three enforced role levels exist on the backend:
1. **Super Admin (`super_admin`)**: Full control over branding, website customization, system policies, books, requests, activity logs, and creating/removing additional Admins. Protected from removal or downgrade.
2. **Admin (`admin`)**: Configurable permissions (`manageBooks`, `manageRequests`, `manageMedia`, `viewUsers`, `manageBranding`). Cannot create, edit, or delete administrator accounts or modify Super Admin privileges.
3. **Member (`member`)**: Browse/search catalog, request books, and view own requests and notifications.

### Initial Super Admin Setup
- **Via Environment Variables**: Set `ADMIN_USERNAME` and `ADMIN_PASSWORD` in AI Studio Secrets or hosting environment variables.
- **Via First-Run Setup Form**: If `ADMIN_PASSWORD` is unset, opening **Admin Portal** presents a one-time setup form to claim the Main Super Admin credentials (for example `Maan` / `maan@1212`). Setup locks permanently once claimed.

---

## 3. Environment Variable Configuration
See `.env.example`:
- `ADMIN_USERNAME`: Main Super Admin username
- `ADMIN_PASSWORD`: Main Super Admin password
- `SESSION_SECRET`: HMAC session signing secret (32+ characters)
- `SUPABASE_URL`: Supabase project URL (for Supabase production deployment)
- `SUPABASE_ANON_KEY`: Supabase public anon key
- `SUPABASE_SERVICE_ROLE_KEY`: Server-only Supabase service role key

---

## 4. Supabase Database, Storage & RLS Setup
1. Open the **SQL Editor** in your Supabase project and run `supabase/schema.sql`.
2. This creates:
   - Tables: `profiles`, `site_settings`, `books`, `book_requests`, `notifications`, `media_assets`, `activity_logs`
   - Storage bucket: `library-assets` with public read and admin-only upload/delete policies
   - Helper functions: `is_super_admin()`, `is_admin()`, `has_admin_permission(p_perm)`
   - Atomic RPC: `decide_book_request(p_request_id, p_decision, p_admin_note)`
3. Promote your main administrator in Supabase SQL Editor:
   ```sql
   UPDATE public.profiles
   SET role = 'super_admin'
   WHERE username = 'Maan';
   ```

---

## 5. Netlify Deployment Instructions
1. Push this repository to GitHub/GitLab.
2. Connect the repository in Netlify (`netlify.toml` sets `npm run build` and publishes `dist/`).
3. Add your environment variables under **Site configuration → Environment variables**.
4. Deploy the site.
