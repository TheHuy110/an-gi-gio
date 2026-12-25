# Ăn Gì Giờ
Static site (no build step) on GitHub Pages + Supabase. UI in Vietnamese. HCMC only.

# Learned Rules
- Render user content with `el()`/textContent only, never innerHTML.
- Anonymous sign-ins count as `authenticated`: admin rights come only from the `admins` table (`is_admin()`).
- Any schema change goes in `supabase/schema.sql` (re-runnable) with RLS and explicit grants.
- Never scrape data: take only what the pasted link's URL or an allowed API gives; the rest is typed by hand.
- New places and user-filled empty fields stay hidden until an admin approves them.
- A place needs only name + pin; every other field must tolerate null. District is guessed from the address (`js/district.js`; match the ward part, not the street) and stays editable; multi-district wards get one of them.
