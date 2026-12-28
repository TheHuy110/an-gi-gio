import { db, el, placeCard, directionsUrl, hoursText, photoStrip, distanceKm, isAdmin, dropUnusedPhotos } from './common.js';
import { editBox } from './edit.js';

const $ = (id) => document.getElementById(id);

async function act(request) {
  const { error } = await request;
  if (error) alert(error.message);
  await show();
}

async function remove(p) {
  if (!confirm(`Xóa "${p.name}"?`)) return;
  const pending = await db.from('suggestions').select('photos, dish_photos').eq('place_id', p.id);
  const photos = [p, ...(pending.data || [])].flatMap((x) => [...x.photos, ...x.dish_photos]);
  const { error } = await db.from('places').delete().eq('id', p.id);
  if (error) alert(error.message);
  else await dropUnusedPhotos(photos);
  await show();
}

// Quán nghi trùng với quán chờ duyệt / bị từ chối.
function matchList(matches) {
  return matches.length ? el('div', {}, el('p', { className: 'warn', textContent: '⚠️ Nghi trùng với:' }),
    ...matches.map((m) => el('p', {}, `${m.name} · cách ${m.meters} m${m.address ? ` · ${m.address}` : ''} · `,
      el('a', { href: directionsUrl(m), target: '_blank', rel: 'noopener', textContent: 'Xem vị trí' })))) : null;
}

let hidden = new Set(); // quán bị ẩn vì điểm thấp
const card = (p, matches = []) => placeCard(p, [
  hidden.has(p.id) ? el('p', { className: 'warn', textContent: '🙈 Đang ẩn: điểm dưới 5.' }) : null,
  p.pin_exact === false ? el('p', { className: 'warn', textContent: '📍 Ghim chưa xác nhận.' }) : null,
  matchList(matches),
  el('a', { href: directionsUrl(p), target: '_blank', rel: 'noopener', textContent: 'Xem vị trí' }),
  el('div', { className: 'row' },
    p.status !== 'approved' ? el('button', { type: 'button', textContent: 'Duyệt', onclick: () => act(db.from('places').update({ status: 'approved' }).eq('id', p.id)) }) : null,
    p.pin_exact === false ? el('button', { type: 'button', textContent: '📍 Ghim đúng', onclick: () => act(db.from('places').update({ pin_exact: true }).eq('id', p.id)) }) : null,
    el('button', { type: 'button', className: 'danger', textContent: 'Xóa', onclick: () => remove(p) })),
  editBox(p, { admin: true, onSaved: show }),
]);

const LABELS = { name: 'Tên', dishes: 'Món', dish_type: 'Loại', tags: 'Tag', district: 'Quận', address: 'Địa chỉ' };

// Ảnh bị gỡ hoặc bị từ chối sẽ được xóa khỏi kho nếu không còn nơi nào dùng.
async function decide(s, approve) {
  const { error } = approve
    ? await db.rpc('approve_suggestion', { suggestion_id: s.id })
    : await db.from('suggestions').delete().eq('id', s.id);
  if (error) alert(error.message);
  else await dropUnusedPhotos(approve ? s.remove_photos : [...s.photos, ...s.dish_photos]);
  await show();
}

function suggestionCard(s, place) {
  const line = (label, before, after) => el('p', { textContent: `${label}: ${before || '(trống)'} → ${after}` });
  const link = (href, textContent) => el('a', { href, target: '_blank', rel: 'noopener', textContent });
  const photos = (title, paths) => (paths?.length ? el('div', {}, el('p', { textContent: title }), photoStrip(paths, title)) : null);
  const text = (v) => (Array.isArray(v) ? v.join(', ') : v);
  return el('article', { className: 'card' },
    el('h3', { textContent: place.name }),
    ...Object.entries(LABELS).filter(([key]) => s[key]).map(([key, label]) => line(label, text(place[key]), text(s[key]))),
    s.open_time ? line('Giờ', place.open_time && hoursText(place), hoursText(s)) : null,
    s.gmaps_url ? el('p', {}, link(s.gmaps_url, 'Link Google Maps mới')) : null,
    s.lat != null ? el('p', {}, `Dời ghim ${Math.round(distanceKm([place.lat, place.lng], [s.lat, s.lng]) * 1000)} m: `,
      link(directionsUrl(place), 'vị trí cũ'), ' → ', link(directionsUrl(s), 'vị trí mới'),
      s.pin_exact ? ' · từ Plus Code / link chính xác' : null) : null,
    photos('Thêm ảnh món:', s.dish_photos),
    photos('Thêm ảnh menu:', s.photos),
    photos('Gỡ ảnh:', s.remove_photos),
    el('div', { className: 'row' },
      el('button', { type: 'button', textContent: 'Duyệt', onclick: () => decide(s, true) }),
      el('button', { type: 'button', className: 'danger', textContent: 'Bỏ', onclick: () => decide(s, false) })),
  );
}

async function show() {
  const { data: auth } = await db.auth.getSession();
  const user = auth.session?.user;
  const admin = await isAdmin();
  $('login').hidden = admin;
  $('panel').hidden = !admin;
  if (!admin) {
    $('status').textContent = user && !user.is_anonymous ? 'Tài khoản này không phải admin.' : '';
    return;
  }
  const { data, error } = await db.from('places').select('*').order('created_at', { ascending: false });
  if (error) { $('status').textContent = error.message; return; }
  const low = await db.from('places_with_rating').select('id').eq('hidden', true);
  hidden = new Set((low.data || []).map((p) => p.id));
  // Quán bị từ chối: hiện đúng quán gốc. Quán chờ duyệt: tìm quán gần giống.
  const matchesOf = async (p) => {
    if (p.status === 'approved') return [];
    const res = await db.rpc('find_duplicates', { p_name: p.name, p_lat: p.lat, p_lng: p.lng, p_gmaps_id: p.gmaps_id ?? null, p_skip: p.id });
    const found = res.data || [];
    const original = data.find((x) => x.id === p.duplicate_of);
    if (!original || found.some((m) => m.id === original.id)) return found;
    return [{ ...original, meters: Math.round(distanceKm([p.lat, p.lng], [original.lat, original.lng]) * 1000) }, ...found];
  };
  for (const status of ['pending', 'rejected', 'approved']) {
    const items = await Promise.all(data.filter((p) => p.status === status).map(async (p) => card(p, await matchesOf(p))));
    $(status).replaceChildren(...(items.length ? items : [el('p', { textContent: 'Trống.' })]));
  }
  const res = await db.from('suggestions').select('*').order('created_at');
  if (res.error) { $('status').textContent = res.error.message; return; }
  const items = res.data.map((s) => [s, data.find((p) => p.id === s.place_id)]).filter(([, p]) => p);
  $('suggestions').replaceChildren(...(items.length ? items.map(([s, p]) => suggestionCard(s, p)) : [el('p', { textContent: 'Trống.' })]));
  $('status').textContent = '';
}

$('login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target.elements;
  const { error } = await db.auth.signInWithPassword({ email: f.email.value, password: f.password.value });
  if (error) { $('status').textContent = 'Sai email hoặc mật khẩu.'; return; }
  f.password.value = '';
  await show();
});
$('logout').addEventListener('click', async () => { await db.auth.signOut(); await show(); });

show();
