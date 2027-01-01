import { db, ensureUser, el, placeCard, makeMap, getPosition, distanceKm, isOpenNow, shareLink, hasHours, hoursWarning, directionsUrl, photoUrl, photoStrip, isAdmin } from './common.js';
import { qrcode } from './qrcode.js';
import { editBox } from './edit.js';
import { pinWarning, askPin } from './pinconfirm.js';
import { score, ratingBox, missingInfo } from './rating.js';
import { HCM, PROVINCES, newProvince, provinceAt, provinceBounds } from './provinces.js';
import { districtAt, districtBounds } from './district.js';
import { DISH_TYPES, DISTRICTS, GROUPS, TAGS, typeInfo, inGroup } from './config.js';
import { tagField } from './tags.js';

const $ = (id) => document.getElementById(id);
const fill = (select, all, values) => select.append(new Option(all, ''), ...values.map((v) => new Option(v)));
fill($('district'), 'Tất cả quận', DISTRICTS);
// Đổi hệ 34/63 thì nạp lại danh sách tỉnh.
function fillProvinces() {
  $('province').replaceChildren();
  fill($('province'), 'Tất cả tỉnh thành', PROVINCES[$('system').value]);
  $('start-province').replaceChildren();
  fill($('start-province'), 'Chọn tỉnh thành…', PROVINCES[$('system').value]);
}
fillProvinces();
const tagFilter = tagField($('tag-filter'));

const map = makeMap('map');
const markers = L.layerGroup().addTo(map);
const pins = new Map();
let places = [];
let mine = new Map(); // đánh giá của trình duyệt này
let here = null;
let shown = [];
const cards = new Map();
let group = '';
let selected = null; // id quán đang mở trên bản đồ
let inDialog = null; // { id, menu } đang mở trong hộp thoại
let needFit = false;
let admin = false;

// Bỏ dấu để gõ "pho" vẫn tìm ra "Phở".
const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase();

async function load() {
  const { data, error } = await db.from('places_with_rating').select('*').eq('status', 'approved');
  if (error) throw error;
  places = data.map((p) => ({ ...p, province: provinceAt(p.lat, p.lng) }));
  admin = await isAdmin();
  const { data: auth } = await db.auth.getSession();
  if (auth.session) {
    const res = await db.from('ratings').select('place_id, taste, price, space').eq('user_id', auth.session.user.id).not('taste', 'is', null);
    mine = new Map((res.data || []).map((r) => [r.place_id, r]));
  }
}

async function rate(place, scores) {
  try {
    const user = await ensureUser();
    const { error } = await db.from('ratings').upsert({ place_id: place.id, user_id: user.id, ...scores });
    if (error) throw error;
    await load();
    render();
    if (!inDialog) return;
    const p = places.find((x) => x.id === place.id);
    openDialog(p, inDialog.menu);
    thank(p);
  } catch (e) {
    alert(`Chưa lưu được đánh giá: ${e.message}`);
  }
}

// Chấm xong thì mời bổ sung ô còn trống (không bắt buộc).
function thank(p) {
  const missing = missingInfo(p);
  const note = el('p', { className: 'warn', role: 'status', textContent: missing.length
    ? `✅ Cảm ơn bạn! Quán còn thiếu: ${missing.join(', ')}. Nếu biết, bạn bổ sung giúp ở "Sửa thông tin" nhé.`
    : '✅ Cảm ơn bạn đã đánh giá!' });
  const box = $('dialog-body').querySelector('.edit');
  box.before(note);
  if (missing.length) box.open = true;
  note.scrollIntoView({ block: 'nearest' });
}

// Ảnh đại diện: ảnh món thật; chưa có mới dùng ảnh theo loại; thiếu cả file thì chỉ hiện emoji.
function thumb(p) {
  const [emoji, slug, g] = typeInfo(p.dish_type);
  const src = p.dish_photos?.length ? photoUrl(p.dish_photos[0]) : `img/types/${slug}.webp`;
  return el('div', { className: `thumb ${g || ''}` }, el('span', { textContent: emoji }),
    el('img', { src, alt: '', loading: 'lazy', onerror: (e) => e.target.remove() }));
}

const directions = (p) => el('a', { className: 'btn', href: directionsUrl(p), target: '_blank', rel: 'noopener', textContent: 'Chỉ đường' });
const siteUrl = () => new URL('./', location.href).href;
// ?quan=id mở quán để xem; ?place=id (cảnh báo trùng) mở thẳng phần sửa.
const shareButton = (p, text, back) => el('button', { type: 'button', textContent: text, ariaLabel: `Chia sẻ ${p.name}`, onclick: () => openShare(`Chia sẻ ${p.name}`, `${siteUrl()}?quan=${p.id}`, p.name, back) });

// Mã QR tạo ngay trên máy từ link; nền trắng, chừa viền 4 ô để máy nào cũng quét được.
function openShare(heading, url, title, back) {
  inDialog = null;
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  $('dialog-body').replaceChildren(el('h3', { textContent: heading }),
    el('img', { className: 'qr', src: qr.createDataURL(8, 32), alt: `Mã QR: ${title}` }),
    el('p', { className: 'meta', textContent: url }),
    el('div', { className: 'row' },
      el('button', { type: 'button', className: 'btn', textContent: '🔗 Gửi link', onclick: () => shareLink(url, title) }),
      back ? el('button', { type: 'button', textContent: '← Quay lại quán', onclick: back }) : null));
  if (!$('dialog').open) $('dialog').showModal();
}

// Thẻ gọn: ảnh, tên, điểm, trạng thái. Thông tin còn lại nằm trong "Chi tiết" / "Menu".
function card(p) {
  const dist = here ? ` · ${distanceKm(here, [p.lat, p.lng]).toFixed(1)} km` : '';
  return el('article', { className: 'card' },
    thumb(p),
    el('div', { className: 'body' },
      el('h3', { textContent: p.name }),
      el('p', { className: 'meta' }, el('strong', { textContent: score(p) }), dist,
        hasHours(p) ? el('span', isOpenNow(p) ? { className: 'open', textContent: ' · Đang mở' } : { className: 'closed', textContent: ' · Đang đóng cửa' }) : null),
      hoursWarning(p),
      el('div', { className: 'row' },
        el('button', { type: 'button', textContent: 'Chi tiết', onclick: () => openDialog(p) }),
        el('button', { type: 'button', textContent: 'Menu', onclick: () => openDialog(p, true) }),
        directions(p),
        shareButton(p, '🔗'))));
}

function openDialog(p, menu = false, ask = !menu) {
  inDialog = { id: p.id, menu };
  let content;
  if (menu) {
    content = el('div', {}, el('h3', { textContent: p.name }),
      p.dishes?.length ? el('p', { textContent: p.dishes.join(', ') }) : null,
      ...p.photos.map((path) => el('a', { href: photoUrl(path), target: '_blank', rel: 'noopener' },
        el('img', { className: 'menu-photo', src: photoUrl(path), alt: `Ảnh ${p.name}` }))),
      p.photos.length ? null : el('p', { className: 'meta', textContent: 'Chưa có ảnh menu. Bạn có thể thêm trong "Chi tiết".' }));
  } else {
    content = placeCard(p, [
      pinWarning(p, { admin, onSaved: saved }),
      photoStrip(p.dish_photos, `Món ở ${p.name}`),
      ratingBox(p, mine.get(p.id), (scores) => rate(p, scores)),
      el('div', { className: 'row' }, directions(p), shareButton(p, '🔗 Chia sẻ quán', () => openDialog(p, false, false))),
      editBox(p, { admin, onSaved: saved }),
    ], { photos: false });
  }
  $('dialog-body').replaceChildren(content);
  if (!$('dialog').open) $('dialog').showModal();
  if (ask) askPin(p, { admin, onSaved: saved });
}

// Admin sửa trực tiếp xong thì tải lại và mở lại hộp thoại.
async function saved(id) {
  await load();
  render();
  const p = places.find((x) => x.id === id);
  if (p && inDialog) openDialog(p);
}

function select(p) {
  selected = p?.id ?? null;
  $('sheet').hidden = !p;
  for (const [id, marker] of pins) marker.getElement()?.classList.toggle('active', id === selected);
  if (!p) return;
  $('sheet').replaceChildren(card(p),
    el('button', { type: 'button', className: 'close', textContent: '✕', ariaLabel: 'Đóng', onclick: () => select(null) }));
  map.panInside([p.lat, p.lng], { paddingTopLeft: [30, 30], paddingBottomRight: [30, $('sheet').offsetHeight + 40] });
}

function pinIcon(p) {
  const [emoji, , g] = typeInfo(p.dish_type);
  return L.divIcon({ className: 'pin-wrap', html: el('div', { className: `pin ${g || ''}`, textContent: emoji }), iconSize: [38, 38], iconAnchor: [19, 19] });
}

// Ưu tiên khung các quán đang hiện; chưa có quán thì khung quận / tỉnh đang chọn.
function fitMap() {
  needFit = $('map-view').hidden;
  if (needFit) return;
  const district = $('district').value;
  const province = $('province').value;
  const area = district ? districtBounds(district) : province && provinceBounds(province, $('system').value);
  const bounds = shown.length ? shown.map((p) => [p.lat, p.lng]) : area;
  if (bounds) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
}

// Bản đồ chỉ tự khung lại khi đổi tỉnh / quận (fit = true); còn lại giữ nguyên chỗ đang xem.
function render(fit = false) {
  const q = plain($('q').value.trim());
  const type = $('type').value;
  const system = $('system').value;
  const province = $('province').value;
  $('district').hidden = province !== HCM;
  if ($('district').hidden) $('district').value = '';
  const district = $('district').value;
  const tags = tagFilter.get();
  $('clear-tags').disabled = !tags.length;
  // Cùng nhóm tag: khớp một là được. Khác nhóm: phải khớp cả.
  const wanted = Object.values(TAGS).map((list) => list.filter((t) => tags.includes(t))).filter((list) => list.length);
  const matched = places.filter((p) =>
    !p.hidden &&
    wanted.every((list) => list.some((t) => p.tags?.includes(t) || (t === 'Chay' && p.dish_type === 'Món chay'))) &&
    (!group || inGroup(p, group)) &&
    (!type || p.dish_type === type) &&
    (!province || (system === 'new' ? newProvince(p.province) : p.province) === province) &&
    (!district || (p.district === district && p.province === HCM)) &&
    (!q || plain(`${p.name} ${(p.dishes || []).join(' ')}`).includes(q)));

  shown = $('open').checked ? matched.filter((p) => isOpenNow(p)) : matched;
  const closed = matched.length - shown.length;

  // Xếp theo đánh giá chỉ áp dụng ở danh sách; còn lại: gần trước nếu biết vị trí, không thì mới trước.
  if ($('best').checked && !$('list').hidden) shown.sort((a, b) => (b.rating_count >= b.min_ratings) - (a.rating_count >= a.min_ratings) || b.rating - a.rating || b.rating_count - a.rating_count);
  else if (here) shown.sort((a, b) => distanceKm(here, [a.lat, a.lng]) - distanceKm(here, [b.lat, b.lng]));
  else shown.sort((a, b) => b.created_at.localeCompare(a.created_at));

  cards.clear();
  $('list').replaceChildren(...shown.map((p) => { const c = card(p); cards.set(p.id, c); return c; }));
  markers.clearLayers();
  pins.clear();
  for (const p of shown) {
    pins.set(p.id, L.marker([p.lat, p.lng], { icon: pinIcon(p), title: p.name }).addTo(markers).on('click', () => select(p)));
  }
  if (here) L.circleMarker(here, { radius: 8 }).addTo(markers).bindPopup('Bạn đang ở đây');
  if (fit) fitMap();
  select(shown.find((p) => p.id === selected) || null);
  const count = shown.length ? `${shown.length} quán` : closed ? 'Chưa có quán nào đang mở' : 'Chưa có quán nào phù hợp.';
  $('status').textContent = closed ? `${count} · ẩn ${closed} quán đang đóng cửa` : count;
}

// Chọn nhóm lớn thì ô "Loại" chỉ còn các loại trong nhóm đó.
function setGroup(value) {
  group = value;
  $('group').value = value;
  const types = DISH_TYPES.filter((t) => !group || typeInfo(t)[2] === group);
  $('type').replaceChildren();
  fill($('type'), 'Tất cả loại', types);
  $('type').hidden = types.length < 2;
  for (const button of $('groups').children) button.ariaPressed = String(button.value === group);
}
// Hàng nút trên cùng và ô chọn trong Bộ lọc dùng chung hàm này nên luôn khớp nhau.
function chooseGroup(value) {
  setGroup(value);
  tagFilter.set([]);
  render();
}
$('group').addEventListener('change', () => chooseGroup($('group').value));
$('groups').append(...Object.entries({ '': '🔥 Tất cả', ...GROUPS }).map(([value, text]) => el('button', {
  type: 'button', value, textContent: text, className: value, onclick: () => chooseGroup(value),
})));
setGroup('');

function setView(list) {
  $('list').hidden = !list;
  $('best-label').hidden = !list;
  if ($('best').checked) render(); // thứ tự khác nhau giữa bản đồ và danh sách
  $('map-view').hidden = list;
  $('view-list').ariaPressed = String(list);
  $('view-map').ariaPressed = String(!list);
  if (list) return;
  map.invalidateSize();
  if (needFit) fitMap();
}
$('view-map').addEventListener('click', () => setView(false));
$('view-list').addEventListener('click', () => setView(true));
map.on('click', () => select(null));
$('close').addEventListener('click', () => $('dialog').close());
$('dialog').addEventListener('click', (e) => { if (e.target === $('dialog')) $('dialog').close(); });
$('dialog').addEventListener('close', () => { inDialog = null; });

$('tag-filter').addEventListener('change', () => render());
$('clear-tags').addEventListener('click', () => { tagFilter.set([]); render(); });
$('system').addEventListener('input', () => { fillProvinces(); render(); });
for (const id of ['q', 'type']) $(id).addEventListener('input', () => render());
for (const id of ['province', 'district']) $(id).addEventListener('input', () => render(true));
$('open').addEventListener('input', () => render());
for (const id of ['province', 'district']) $(id).addEventListener('input', remember);
$('best').addEventListener('change', () => render());
// Chọn tỉnh (và quận, nếu ở TP.HCM cũ) theo vị trí, xếp quán gần trước và đưa bản đồ về chỗ đang đứng.
async function locate(button) {
  button.disabled = true;
  try {
    const position = await getPosition();
    const old = provinceAt(...position);
    if (!old) throw new Error('Vị trí của bạn nằm ngoài Việt Nam.');
    here = position;
    await ready; // cần danh sách quán để biết quận có quán nào không
    $('province').value = $('system').value === 'new' ? newProvince(old) : old;
    // Quận chưa có quán nào thì để "Tất cả quận" cho khỏi trống trơn.
    const district = old === HCM ? districtAt(...position) : '';
    $('district').value = places.some((p) => p.province === HCM && p.district === district) ? district : '';
    remember();
    render();
    needFit = false;
    setView(false);
    map.setView(here, 14);
    return true;
  } catch (e) {
    alert(e.message);
    return false;
  } finally {
    button.disabled = false;
  }
}
$('locate').addEventListener('click', () => locate($('locate')));

// Vừa mở trang thì hỏi tỉnh. Nhớ câu trả lời trong tab này để qua trang khác rồi quay lại không bị hỏi lại.
function remember() {
  try { sessionStorage.setItem('province', $('province').value); } catch { /* trình duyệt chặn lưu */ }
}
function start() {
  let saved = null;
  try { saved = sessionStorage.getItem('province'); } catch { /* hỏi lại */ }
  if (saved === null) return $('start').showModal();
  $('province').value = saved;
}
$('start-province').addEventListener('change', () => {
  $('province').value = $('start-province').value;
  $('start').close();
  render(true);
});
$('start-locate').addEventListener('click', async () => {
  if (await locate($('start-locate'))) $('start').close();
});
$('start-close').addEventListener('click', () => $('start').close());
// Đóng kiểu nào (kể cả phím Esc) cũng coi là đã trả lời.
$('start').addEventListener('close', remember);
// Quay hết mọi quán đang lọc rồi mới lặp lại; nhớ trên máy này.
let picked = [];
try { picked = JSON.parse(localStorage.getItem('picked')) || []; } catch { /* trình duyệt chặn lưu */ }
function pickRandom() {
  let left = shown.filter((p) => !picked.includes(p.id));
  if (!left.length) {
    const last = picked.at(-1);
    picked = picked.filter((id) => !shown.some((p) => p.id === id));
    left = shown.length > 1 ? shown.filter((p) => p.id !== last) : shown;
  }
  const p = left[Math.floor(Math.random() * left.length)];
  picked.push(p.id);
  try { localStorage.setItem('picked', JSON.stringify(picked)); } catch { /* chỉ nhớ đến khi đóng trang */ }
  return p;
}
$('surprise').addEventListener('click', () => {
  if (!shown.length) return;
  const p = pickRandom();
  if ($('list').hidden) {
    map.setView([p.lat, p.lng], 16, { animate: false });
    select(p);
    return;
  }
  const c = cards.get(p.id);
  document.querySelector('.card.picked')?.classList.remove('picked');
  c.classList.add('picked');
  c.scrollIntoView({ behavior: 'smooth', block: 'center' });
});

$('share-site').addEventListener('click', () => openShare('Chia sẻ Ăn Gì Giờ', siteUrl(), 'Ăn Gì Giờ'));

// Đến từ link chia sẻ quán: mở quán đó, đóng lại thì thấy nó trên bản đồ.
const sharedId = new URLSearchParams(location.search).get('quan');
function openShared() {
  const p = places.find((x) => x.id === sharedId);
  if (!p) return;
  history.replaceState(null, '', location.pathname);
  map.setView([p.lat, p.lng], 16, { animate: false });
  select(p);
  openDialog(p);
}

// Đến từ cảnh báo quán trùng (?place=id): mở thẳng quán đó ở phần sửa thông tin.
const target = new URLSearchParams(location.search).get('place');
function openTarget() {
  const p = places.find((x) => x.id === target);
  if (!p) return;
  history.replaceState(null, '', location.pathname);
  openDialog(p, false, false);
  const box = $('dialog-body').querySelector('.edit');
  box.open = true;
  box.scrollIntoView();
}
if (!target && !sharedId) start();
const ready = load();
// Nhớ chỗ đang xem và bộ lọc trong tab này: tải lại (cập nhật) hay sang trang khác rồi quay về vẫn y nguyên.
const FILTERS = ['province', 'district', 'type', 'q'];
let restored = false; // chưa khôi phục xong thì không ghi đè
function keepView() {
  if (!restored) return;
  const { lat, lng } = map.getCenter();
  try {
    sessionStorage.setItem('view', JSON.stringify({
      center: [lat, lng], zoom: map.getZoom(), group, tags: tagFilter.get(), selected, list: !$('list').hidden,
      open: $('open').checked, best: $('best').checked, ...Object.fromEntries(FILTERS.map((id) => [id, $(id).value])),
    }));
  } catch { /* trình duyệt chặn lưu */ }
}
addEventListener('pagehide', keepView);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') keepView(); });

function showData() {
  let view = null;
  try { view = JSON.parse(sessionStorage.getItem('view')); } catch { /* bỏ qua */ }
  restored = true;
  if (!view) {
    setGroup(group);
    render(true);
    return;
  }
  setGroup(view.group);
  for (const id of FILTERS) $(id).value = view[id];
  tagFilter.set(view.tags);
  $('open').checked = view.open;
  $('best').checked = view.best;
  map.setView(view.center, view.zoom, { animate: false });
  selected = view.selected;
  setView(view.list);
  render();
}
ready.then(() => { showData(); openTarget(); openShared(); }).catch((e) => { $('status').textContent = `Không tải được dữ liệu: ${e.message}`; });
