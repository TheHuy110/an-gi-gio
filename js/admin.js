import { db, el, placeCard, directionsUrl, photoUrl, hoursText } from './common.js';

const $ = (id) => document.getElementById(id);

async function act(request) {
  const { error } = await request;
  if (error) alert(error.message);
  await show();
}

async function remove(p) {
  if (!confirm(`Xóa "${p.name}"?`)) return;
  const pending = await db.from('suggestions').select('photos').eq('place_id', p.id);
  const photos = [...p.photos, ...(pending.data || []).flatMap((s) => s.photos)];
  const { error } = await db.from('places').delete().eq('id', p.id);
  if (!error && photos.length) {
    const res = await db.storage.from('photos').remove(photos);
    if (res.error) alert(`Đã xóa quán nhưng chưa xóa được ảnh: ${res.error.message}`);
  }
  if (error) alert(error.message);
  await show();
}

const card = (p) => placeCard(p, [
  el('a', { href: directionsUrl(p), target: '_blank', rel: 'noopener', textContent: 'Xem vị trí' }),
  el('div', { className: 'row' },
    p.status === 'pending' ? el('button', { type: 'button', textContent: 'Duyệt', onclick: () => act(db.from('places').update({ status: 'approved' }).eq('id', p.id)) }) : null,
    el('button', { type: 'button', className: 'danger', textContent: 'Xóa', onclick: () => remove(p) })),
]);

const LABELS = { dishes: 'Món', dish_type: 'Loại món', district: 'Quận', address: 'Địa chỉ', gmaps_url: 'Google Maps' };

// Duyệt chỉ điền ô còn trống; ảnh thừa được xóa khỏi kho.
async function decide(s, place, approve) {
  const { error } = approve
    ? await db.rpc('approve_suggestion', { suggestion_id: s.id })
    : await db.from('suggestions').delete().eq('id', s.id);
  if (error) alert(error.message);
  else if (s.photos.length && (!approve || place.photos.length)) await db.storage.from('photos').remove(s.photos);
  await show();
}

function suggestionCard(s, place) {
  const line = (label, value, taken) => el('p', { textContent: `${label}: ${value}${taken ? ' (đã có, sẽ bỏ qua)' : ''}` });
  return el('article', { className: 'card' },
    el('h3', { textContent: place.name }),
    ...Object.entries(LABELS).filter(([key]) => s[key]).map(([key, label]) =>
      key === 'gmaps_url'
        ? el('p', {}, el('a', { href: s[key], target: '_blank', rel: 'noopener', textContent: `${label}${place[key] ? ' (đã có, sẽ bỏ qua)' : ''}` }))
        : line(label, key === 'dishes' ? s[key].join(', ') : s[key], place[key])),
    s.open_time ? line('Giờ', hoursText(s), place.open_time) : null,
    s.photos.length ? el('div', { className: 'photos' }, ...s.photos.map((path) =>
      el('a', { href: photoUrl(path), target: '_blank', rel: 'noopener' }, el('img', { src: photoUrl(path), alt: 'Ảnh bổ sung' })))) : null,
    el('div', { className: 'row' },
      el('button', { type: 'button', textContent: 'Duyệt', onclick: () => decide(s, place, true) }),
      el('button', { type: 'button', className: 'danger', textContent: 'Bỏ', onclick: () => decide(s, place, false) })),
  );
}

async function show() {
  const { data: auth } = await db.auth.getSession();
  const user = auth.session?.user;
  let admin = false;
  if (user && !user.is_anonymous) admin = (await db.rpc('is_admin')).data === true;
  $('login').hidden = admin;
  $('panel').hidden = !admin;
  if (!admin) {
    $('status').textContent = user && !user.is_anonymous ? 'Tài khoản này không phải admin.' : '';
    return;
  }
  const { data, error } = await db.from('places').select('*').order('created_at', { ascending: false });
  if (error) { $('status').textContent = error.message; return; }
  for (const status of ['pending', 'approved']) {
    const items = data.filter((p) => p.status === status);
    $(status).replaceChildren(...(items.length ? items.map(card) : [el('p', { textContent: 'Trống.' })]));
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
