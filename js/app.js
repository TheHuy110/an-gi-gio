import { db, ensureUser, el, placeCard, makeMap, getPosition, distanceKm, isOpenNow, directionsUrl } from './common.js';
import { suggestBox } from './suggest.js';
import { DISH_TYPES, DISTRICTS } from './config.js';

const $ = (id) => document.getElementById(id);
const fill = (select, all, values) => select.append(new Option(all, ''), ...values.map((v) => new Option(v)));
fill($('type'), 'Tất cả loại món', DISH_TYPES);
fill($('district'), 'Tất cả quận', DISTRICTS);

const map = makeMap('map');
const markers = L.layerGroup().addTo(map);
let places = [];
let mine = new Map(); // đánh giá của trình duyệt này
let here = null;
let shown = [];
const cards = new Map();

// Bỏ dấu để gõ "pho" vẫn tìm ra "Phở".
const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase();

async function load() {
  const { data, error } = await db.from('places_with_rating').select('*').eq('status', 'approved');
  if (error) throw error;
  places = data;
  const { data: auth } = await db.auth.getSession();
  if (auth.session) {
    const res = await db.from('ratings').select('place_id, stars').eq('user_id', auth.session.user.id);
    mine = new Map((res.data || []).map((r) => [r.place_id, r.stars]));
  }
}

async function rate(place, stars) {
  try {
    const user = await ensureUser();
    const { error } = await db.from('ratings').upsert({ place_id: place.id, user_id: user.id, stars });
    if (error) throw error;
    await load();
    render(false);
  } catch (e) {
    alert(`Chưa lưu được đánh giá: ${e.message}`);
  }
}

function card(p) {
  const my = mine.get(p.id) || 0;
  const stars = el('div', { className: 'stars' }, ...[1, 2, 3, 4, 5].map((n) => el('button', {
    type: 'button', textContent: n <= my ? '★' : '☆', ariaLabel: `${n} sao`, onclick: () => rate(p, n),
  })));
  const score = p.rating_count ? `★ ${p.rating.toFixed(1)} (${p.rating_count} lượt)` : 'Chưa có đánh giá';
  const dist = here ? ` · cách ${distanceKm(here, [p.lat, p.lng]).toFixed(1)} km` : '';
  return placeCard(p, [
    el('p', {}, el('strong', { textContent: score }), dist, isOpenNow(p) ? el('span', { className: 'open', textContent: ' · Đang mở' }) : null),
    el('div', { className: 'row' }, el('span', { textContent: 'Bạn chấm:' }), stars),
    el('a', { className: 'btn', href: directionsUrl(p), target: '_blank', rel: 'noopener', textContent: 'Chỉ đường' }),
    suggestBox(p),
  ]);
}

function render(fit = true) {
  const q = plain($('q').value.trim());
  const type = $('type').value;
  const district = $('district').value;
  shown = places.filter((p) =>
    (!type || p.dish_type === type) &&
    (!district || p.district === district) &&
    (!$('open').checked || isOpenNow(p)) &&
    (!q || plain(`${p.name} ${(p.dishes || []).join(' ')}`).includes(q)));

  const sort = $('sort').value;
  if (sort === 'rating') shown.sort((a, b) => b.rating - a.rating || b.rating_count - a.rating_count);
  else if (sort === 'near' && here) shown.sort((a, b) => distanceKm(here, [a.lat, a.lng]) - distanceKm(here, [b.lat, b.lng]));
  else shown.sort((a, b) => b.created_at.localeCompare(a.created_at));

  cards.clear();
  $('list').replaceChildren(...shown.map((p) => { const c = card(p); cards.set(p.id, c); return c; }));
  markers.clearLayers();
  for (const p of shown) {
    L.marker([p.lat, p.lng]).addTo(markers)
      .bindPopup(el('div', {}, el('strong', { textContent: p.name }), el('br'),
        el('a', { href: directionsUrl(p), target: '_blank', rel: 'noopener', textContent: 'Chỉ đường' })))
      .on('click', () => cards.get(p.id).scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  }
  if (here) L.circleMarker(here, { radius: 8 }).addTo(markers).bindPopup('Bạn đang ở đây');
  if (fit && shown.length) map.fitBounds(shown.map((p) => [p.lat, p.lng]), { padding: [30, 30], maxZoom: 15 });
  $('status').textContent = shown.length ? `${shown.length} quán` : 'Chưa có quán nào phù hợp.';
}

for (const id of ['q', 'type', 'district', 'open']) $(id).addEventListener('input', () => render());
$('sort').addEventListener('change', async () => {
  if ($('sort').value === 'near' && !here) {
    try { here = await getPosition(); } catch (e) { alert(e.message); $('sort').value = 'new'; }
  }
  render();
});
$('surprise').addEventListener('click', () => {
  if (!shown.length) return;
  const p = shown[Math.floor(Math.random() * shown.length)];
  const c = cards.get(p.id);
  document.querySelector('.card.picked')?.classList.remove('picked');
  c.classList.add('picked');
  c.scrollIntoView({ behavior: 'smooth', block: 'center' });
});

load().then(() => render()).catch((e) => { $('status').textContent = `Không tải được dữ liệu: ${e.message}`; });
