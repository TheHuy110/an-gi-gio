import { db, ensureUser, makeMap, getPosition, uploadPhotos, inVietnam, splitDishes } from './common.js';
import { findMapsUrl, isShortLink, parseMapsUrl, addressQueries } from './gmaps.js';
import { guessDistrict, districtAt } from './district.js';
import { HCM, provinceAt } from './provinces.js';
import { DISH_TYPES, DISTRICTS } from './config.js';

const form = document.getElementById('form');
const status = document.getElementById('status');
const fill = (select, values) => select.append(new Option('— Chọn —', ''), ...values.map((v) => new Option(v)));
fill(form.elements.dish_type, DISH_TYPES);
fill(form.elements.district, DISTRICTS);

const map = makeMap('map');
let pin = null;
const auto = { name: '', address: '', district: '' }; // giá trị tự điền, để không ghi đè chữ người dùng gõ
function autofill(field, value) {
  const input = form.elements[field];
  if (input.value && input.value !== auto[field]) return;
  input.value = auto[field] = value;
}
// Ưu tiên vị trí ghim; chưa ghim (hoặc ghim ngoài ranh giới) thì đoán theo địa chỉ.
const fillDistrict = () => {
  const at = pin?.getLatLng();
  // Ngoài TP.HCM cũ thì không có quận.
  const outside = !!at && provinceAt(at.lat, at.lng) !== HCM;
  form.elements.district.disabled = outside;
  if (outside) form.elements.district.value = auto.district = '';
  else autofill('district', (at && districtAt(at.lat, at.lng)) || guessDistrict(form.elements.address.value));
};
form.elements.address.addEventListener('input', fillDistrict);

// Gợi ý tên đường từ OpenStreetMap (Nominatim: tối đa 1 yêu cầu/giây, có lưu tạm).
const streets = new Map();
let lookup = 0;
function suggestAddress() {
  fillDistrict();
  clearTimeout(lookup);
  lookup = setTimeout(async () => {
    if (!pin) return;
    const { lat, lng } = pin.getLatLng();
    const key = `${lat.toFixed(5)},${lng.toFixed(5)}`;
    try {
      if (!streets.has(key)) {
        const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=vi&lat=${lat}&lon=${lng}`);
        if (!res.ok) return;
        const a = (await res.json()).address || {};
        streets.set(key, a.road ? [a.house_number, a.road].filter(Boolean).join(' ') : '');
      }
      if (pin && lookup && !linkAddress) {
        autofill('address', streets.get(key).slice(0, 200));
        fillDistrict();
      }
    } catch { /* không có gợi ý thì người dùng tự nhập */ }
  }, 1200);
}

function setPin(latlng) {
  if (pin) pin.setLatLng(latlng);
  else pin = L.marker(latlng, { draggable: true }).addTo(map).on('dragend', suggestAddress);
  suggestAddress();
}

// Tìm vị trí từ địa chỉ (Nominatim), chờ giữa các lần thử để không quá 1 yêu cầu/giây.
let linkAddress = '';
async function findAddress(address, current) {
  for (const query of addressQueries(address)) {
    await new Promise((done) => setTimeout(done, 1100));
    if (current !== request) return null;
    const params = new URLSearchParams({ format: 'jsonv2', countrycodes: 'vn', limit: '5', 'accept-language': 'vi', q: query });
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`);
    if (!res.ok) return null;
    const hit = (await res.json()).map((r) => [Number(r.lat), Number(r.lon)]).find(([lat, lng]) => inVietnam(lat, lng));
    if (hit) return hit;
  }
  return null;
}

const linkStatus = document.getElementById('link-status');
let request = 0;
async function readLink() {
  const current = ++request;
  const text = form.elements.gmaps.value.trim();
  const say = (msg) => { linkStatus.textContent = msg; };
  if (!text) return say('');
  let url = findMapsUrl(text);
  if (!url) return say('Đây không phải link Google Maps.');
  try {
    if (isShortLink(url)) {
      say('Đang đọc link…');
      const { data, error } = await db.functions.invoke('expand-link', { body: { url } });
      if (error) throw error;
      url = data.url;
    }
  } catch {
    if (current === request) say('Chưa đọc được link rút gọn. Link vẫn được lưu, hãy ghim vị trí trên bản đồ.');
    return;
  }
  if (current !== request) return; // người dùng đã dán link khác
  const found = parseMapsUrl(url);
  linkAddress = found.address || '';
  if (found.name) autofill('name', found.name);
  if (linkAddress) {
    autofill('address', linkAddress);
    fillDistrict();
  }
  if (found.lat === undefined) {
    let hit = null;
    if (linkAddress) {
      say('Đang tìm địa chỉ trên bản đồ…');
      try { hit = await findAddress(linkAddress, current); } catch { /* người dùng tự ghim */ }
      if (current !== request) return;
    }
    if (!hit) return say('Không tìm được vị trí. Hãy ghim trên bản đồ.');
    setPin(hit);
    map.setView(hit, 17);
    return say('⚠️ Đã ghim theo địa chỉ (gần đúng). Hãy kéo ghim cho đúng quán.');
  }
  if (!inVietnam(found.lat, found.lng)) return say('Link này nằm ngoài Việt Nam.');
  setPin([found.lat, found.lng]);
  map.setView([found.lat, found.lng], 17);
  say(found.approx ? '⚠️ Đã ghim gần đúng, hãy kiểm tra và kéo ghim cho đúng quán.' : '✅ Đã ghim từ link. Kiểm tra lại giúp nhé.');
}
form.elements.gmaps.addEventListener('input', readLink);
map.on('click', (e) => setPin(e.latlng));
document.getElementById('locate').addEventListener('click', async () => {
  try {
    const here = await getPosition();
    setPin(here);
    map.setView(here, 17);
  } catch (e) { status.textContent = e.message; }
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const f = form.elements;
  const dishes = splitDishes(f.dishes.value);
  const link = findMapsUrl(f.gmaps.value);
  const files = [...f.photos.files];
  const dishFiles = [...f.dish_photos.files];
  const at = pin?.getLatLng();
  const fail = (msg) => { status.textContent = msg; };
  if (!f.name.value.trim()) return fail('Hãy nhập tên quán.');
  if (f.gmaps.value.trim() && !link) return fail('Link Google Maps không hợp lệ. Sửa lại hoặc để trống.');
  if (dishes.length > 15) return fail('Tối đa 15 món.');
  if (!at) return fail('Hãy ghim vị trí quán trên bản đồ.');
  if (!inVietnam(at.lat, at.lng)) return fail('Hiện chỉ nhận quán ở Việt Nam.');
  if (files.length > 3 || dishFiles.length > 3) return fail('Tối đa 3 ảnh mỗi loại.');
  if (!f.open_time.value !== !f.close_time.value) return fail('Nhập cả giờ mở và giờ đóng, hoặc để trống cả hai.');

  const button = form.querySelector('[type=submit]');
  button.disabled = true;
  status.textContent = 'Đang gửi…';
  try {
    const user = await ensureUser();
    const photos = await uploadPhotos(user.id, files);
    const dishPhotos = await uploadPhotos(user.id, dishFiles);
    const { error } = await db.from('places').insert({
      name: f.name.value.trim(), dishes: dishes.length ? dishes : null,
      dish_type: f.dish_type.value || null, district: f.district.value || null,
      ...(link && { gmaps_url: link }),
      address: f.address.value.trim() || null, lat: at.lat, lng: at.lng,
      open_time: f.open_time.value || null, close_time: f.close_time.value || null, photos, ...(dishPhotos.length && { dish_photos: dishPhotos }),
    });
    if (error) throw error;
    form.reset();
    pin.remove();
    pin = null;
    auto.name = auto.address = auto.district = '';
    linkStatus.textContent = linkAddress = '';
    request++;
    status.textContent = '✅ Đã gửi! Quán sẽ hiện sau khi admin duyệt.';
  } catch (e) {
    status.textContent = `Gửi chưa được: ${e.message}`;
  } finally {
    button.disabled = false;
  }
});
