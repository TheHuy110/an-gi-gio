# Ăn Gì Giờ
Static site (no build step) on GitHub Pages + Supabase. UI in Vietnamese. All of Vietnam; districts only for old HCMC.

# Learned Rules
- Render user content with `el()`/textContent only, never innerHTML.
- Anonymous sign-ins count as `authenticated`: admin rights come only from the `admins` table (`is_admin()`).
- Any schema change goes in `supabase/schema.sql` (re-runnable) with RLS and explicit grants.
- Never scrape data: take only what the pasted link's URL or an allowed API gives; the rest is typed by hand.
- No Google Places API (terms: no non-Google maps, coords cached 30 days max). 
- `pin_exact` (places, suggestions) marks a confirmed pin: pasted full/resolved Plus Code or coords, exact link position, OSM house-number + road match (`sameHouse`), or admin. Manual user drags don't count; once true it stays true. Street-only OSM hits still ask; on add, ask only after the OSM search. Unconfirmed pins open `pinHelp` (js/pinhelp.js, how-to with screenshot) on add and on place details, once.
- The position field is labelled Plus Code (coordinates still accepted) (`readPosition`): short codes are resolved against the pasted area text via Nominatim, else province center (marked approximate). Plus Code is not shown on place details (rejected). js/openlocationcode.js is vendored Google code.
- Duplicates: `certain` in `duplicate_matches` is the only auto-reject (silent, status `rejected`, admin audits); keep it strict. Non-admins never see pending matches. Admin inserts publish directly.
- New places and all user edits (`suggestions`; null = unchanged) stay hidden until admin approves; admin edits save directly (js/edit.js).
- `dish_photos` = real food (card thumbnail, type image only as fallback); `photos` = menu/shop. Delete storage files only via `dropUnusedPhotos`.
- A place needs only name + pin; every other field must tolerate null. District comes from the pin (`districtAt`), else from the address ward (desktop Maps links carry no address); stays editable.
- Categories (`TYPES`, one per place, group derived) and `TAGS` (multi, optional) are fixed lists in js/config.js, mirrored by check constraints in schema.sql. `Nướng/Rán`-tagged places also count as Ăn (`inGroup`); the `Chay` tag filter also matches `Món chay` places. js/suggest.js pre-fills both on add without overriding user choices. Map is the default view; cards stay compact, details and menu photos open on click.
- Province is derived from the pin (`provinceAt`, 63 old names; `newProvince` maps to 34), never stored. District shows and filters only inside old HCMC.
- "Open now" is off by default; the card shows "Đang mở" / "Đang đóng cửa" (no status styling on pins: rejected). Unknown hours pass the filter but show `hoursWarning`; `provinceBounds` skips far islands so the map doesn't zoom out to sea.
- Address searches keep the town and drop the postcode (`addressQueries`); address comes from the link; if it has none (desktop links), fill an editable guess from OSM reverse geocoding (`addressAt`), never over typed text. Area-only pins must be dragged before submit.
- The 34-province system is hidden for now (`#system` hidden, default old 63). Visitors are asked for a province on open (once per tab). "Open now" re-filters with `render(false)` so the map stays put.
- PWA: `sw.js` is network-first (no version bumps, no precache list); never cache Supabase, tiles or Nominatim. New pages need the manifest/icon links and `js/pwa.js`, which compares file contents (not ETags) and hard-refreshes only on resume, after a submit (`app:submitted`, message kept) or on the quiet 🔄 button; never while a form or dialog is in use (no nagging prompt: rejected).
- The map re-fits only on province or district change (`render(true)`); other filters keep the view. View + filters persist per tab (`keepView`).
- Big category has two synced controls (`#groups` buttons, `#group` select, via `chooseGroup`). No sort dropdown: nearest if location known, else newest; rating sort (`#best`) shows and applies in list view only.
- Ratings: `taste`/`price`/`space` 1..10 on sliders, one sentence per step (`CRITERIA`); untouched slider can't submit. Threshold, per-criterion high/low trim and `hidden` (<5.0, never deleted) live only in the `places_with_rating` view; legacy `stars` is unused. Details show each criterion's sentence (picked by floor of its average) plus the 1-decimal number; only the sentence is floored.
- Share links use `?quan=<id>` (view a place); `?place=<id>` is the duplicate warning's edit link. Share buttons (site and place) open `openShare`: QR generated from the link (js/qrcode.js, vendored), never a static QR image.
- Basemap (js/basemap.js): OpenFreeMap vector without POI icons by default, no switch button (rejected); OSM raster on weak network/device, error or 4.5s timeout (`?map=osm` forces it).
- Plus Code is not stored: the edit form re-encodes it from a `pin_exact` pin (`encodePlusCode`). Submit must await the pending code lookup and block on a bad code.
- Opening hours: two periods max (`open_time2`/`close_time2`), all logic and the hour:minute input in js/hours.js (no native `type=time`: rejected). A suggestion with `open_time` replaces both periods.
- Short Plus Codes decode against the place's existing pin when its province matches (`readPosition` `near`), so a failed Nominatim lookup doesn't block. Match province names with `matchProvince` (unaccented/English phone text), never exact strings.
- Bulk add (js/bulk.js, add.html): everyone, 10 links per batch; skips any duplicate match; failed lines stay in the box.
- "Random" cycles through all filtered places before repeating (`pickRandom`, localStorage).
