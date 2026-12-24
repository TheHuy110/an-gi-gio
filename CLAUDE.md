# Ăn Gì Giờ
Static site (no build step) on GitHub Pages + Supabase. UI in Vietnamese. HCMC only.

# Learned Rules
- Render user content with `el()`/textContent only, never innerHTML.
- Anonymous sign-ins count as `authenticated`: admin rights come only from the `admins` table (`is_admin()`).
- Any schema change goes in `supabase/schema.sql` (re-runnable) with RLS and explicit grants.
