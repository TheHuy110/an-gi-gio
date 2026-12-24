import { db, el, placeCard, directionsUrl } from './common.js';

const $ = (id) => document.getElementById(id);

async function act(request) {
  const { error } = await request;
  if (error) alert(error.message);
  await show();
}

async function remove(p) {
  if (!confirm(`Xóa "${p.name}"?`)) return;
  const { error } = await db.from('places').delete().eq('id', p.id);
  if (!error && p.photos.length) {
    const res = await db.storage.from('photos').remove(p.photos);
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
