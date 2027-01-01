import { db, ensureUser, makeMap, getPosition, uploadPhotos, inVietnam, splitDishes, findAddress, addressAt, readPosition, isAdmin, el, directionsUrl } from './common.js';
import { findMapsUrl, isShortLink, parseMapsUrl } from './gmaps.js';
import { guessDistrict, districtAt } from './district.js';
import { HCM, provinceAt } from './provinces.js';
import { DISTRICTS, DISH_TYPES } from './config.js';
import { tagField } from './tags.js';
import { suggest } from './suggest.js';
import { hoursField } from './hours.js';
import { pinHelp, mapsSearchUrl } from './pinhelp.js';

const form = document.getElementById('form');
const status = document.getElementById('status');
const fill = (select, values) => select.append(new Option('— Chọn —', ''), ...values.map((v) => new Option(v)));
fill(form.elements.dish_type, DISH_TYPES);
const tags = tagField(document.getElementById('tags'));
fill(form.elements.district, DISTRICTS);
const hours = hoursField(document.getElementById('hours'));

const map = makeMap('map');
let pin = null;
const auto = { name: '', address: '', district: '', dish_type: '' }; // giá trị tự điền, để không ghi đè chữ người dùng gõ
function autofill(field, value) {
  const input = form.elements[field];
  if (input.value && input.value !== auto[field]) return;
  input.value = auto[field] = value;
}
// Gợi ý loại + tag; đã tự chọn thì không đè nữa.
let tagsTouched = false;
function fillSuggestion() {
  const found = suggest(form.elements.name.value, splitDishes(form.elements.dishes.value));
  autofill('dish_type', found.type);
  if (!tagsTouched) tags.set(found.tags);
}
for (const name of ['name', 'dishes']) form.elements[name].addEventListener('input', fillSuggestion);
document.getElementById('tags').addEventListener('change', () => { tagsTouched = true; });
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

// Ghim chưa chắc đúng (hoặc link không có vị trí) thì cảnh báo và hướng dẫn lấy Plus Code.
const pinHint = document.getElementById('pin-hint');
let needsCoords = false;
let lookup = null; // lần đọc Plus Code đang chạy
let badCode = false; // mã vừa nhập chưa dời được ghim
let helped = false; // hộp thoại chỉ tự mở một lần cho mỗi quán
function openHelp() {
  const link = findMapsUrl(form.elements.gmaps.value);
  pinHelp({
    mapsUrl: link || mapsSearchUrl(form.elements.name.value.trim(), form.elements.address.value.trim()),
    onSubmit: async (text, say) => {
      form.elements.coords.value = text;
      lookup = readCoords();
      const exact = await lookup;
      if (!exact) say(coordsStatus.textContent);
      return exact;
    },
  });
}
function updateHint() {
  pinHint.hidden = !(source === 'search' || source === 'area' || (!pin && needsCoords));
  if (pinHint.hidden) return pinHint.replaceChildren();
  pinHint.replaceChildren(
    el('p', { className: 'warn', textContent: pin ? '⚠️ Ghim này có thể chưa đúng.' : '⚠️ Chưa có vị trí.' }),
    el('button', { type: 'button', textContent: '📍 Cách lấy Plus Code', onclick: openHelp }));
  if (helped) return;
  helped = true;
  openHelp();
}

// Ai đặt ghim: 'code' (Plus Code/tọa độ dán vào), 'link' (vị trí chính xác trong link), 'user' (đặt tay),
// 'osm' (OpenStreetMap tìm đúng số nhà), 'search' (gần đúng, vd chỉ đúng đường) hay 'area' (chỉ tới khu vực, phải kéo lại).
let source = '';
function setPin(latlng, from = 'user') {
  badCode = false;
  if (pin) pin.setLatLng(latlng);
  else pin = L.marker(latlng, { draggable: true }).addTo(map).on('dragend', () => { badCode = false; source = 'user'; fillDistrict(); updateHint(); });
  source = from;
  fillDistrict();
  updateHint();
  scheduleCheck();
}

// Cảnh báo quán có vẻ đã có, ngay khi đủ tên + ghim (trước khi chọn ảnh).
const box = document.getElementById('duplicates');
const dismissed = new Set(); // quán người dùng đã xác nhận là khác
let gmapsId = '';
let checkTimer = 0;
let checkRun = 0;
function scheduleCheck() {
  clearTimeout(checkTimer);
  checkTimer = setTimeout(checkDuplicates, 400);
}
// Trả về true nếu đang hiện cảnh báo.
async function checkDuplicates() {
  const current = ++checkRun;
  const name = form.elements.name.value.trim();
  const at = pin?.getLatLng();
  let matches = [];
  if (name && at && source !== 'area') {
    const { data } = await db.rpc('find_duplicates', { p_name: name, p_lat: at.lat, p_lng: at.lng, p_gmaps_id: gmapsId || null });
    if (current !== checkRun) return !box.hidden;
    matches = (data || []).filter((m) => !dismissed.has(m.id));
  }
  box.hidden = !matches.length;
  box.replaceChildren();
  if (box.hidden) return false;
  box.append(
    el('p', { className: 'warn', textContent: '⚠️ Có phải quán này đã có rồi không?' }),
    ...matches.map((m) => el('p', {},
      el('strong', { textContent: m.name }),
      ` · cách ${m.meters} m${m.status === 'pending' ? ' · đang chờ duyệt' : ''}${m.address ? ` · ${m.address}` : ''} · `,
      el('a', { href: directionsUrl(m), target: '_blank', rel: 'noopener', textContent: 'Xem vị trí' }), el('br'),
      // Quán chờ duyệt (chỉ admin thấy) thì sửa ở trang quản trị.
      el('a', { className: 'btn', href: m.status === 'pending' ? 'admin.html' : `./?place=${m.id}`, textContent: 'Đúng quán này, bổ sung thông tin' }))),
    el('div', { className: 'row' },
      el('button', { type: 'button', textContent: 'Không phải, tiếp tục', onclick: () => { matches.forEach((m) => dismissed.add(m.id)); box.hidden = true; } })),
  );
  return true;
}
form.elements.name.addEventListener('input', scheduleCheck);

// Tự tìm địa chỉ trên bản đồ; không đè ghim đặt tay hoặc lấy từ tọa độ trong link.
let search = 0;
const canSearch = () => !pin || ['osm', 'search', 'area'].includes(source);
async function searchPin(address, say) {
  const current = ++search;
  const stale = () => current !== search || !canSearch();
  if (!address || !canSearch()) return;
  say('Đang tìm địa chỉ trên bản đồ…');
  let hit = null;
  try { hit = await findAddress(address, stale); } catch { /* người dùng tự ghim */ }
  if (stale()) return say('');
  if (!hit) {
    if (source === 'osm') source = 'search'; // ghim cũ không còn khớp địa chỉ
    needsCoords = true;
    updateHint();
    return say('Không tìm được địa chỉ. Hãy ghim trên bản đồ.');
  }
  setPin(hit.at, hit.area ? 'area' : hit.exact ? 'osm' : 'search');
  map.setView(hit.at, hit.area ? 14 : 17);
  if (hit.exact) return say('✅ Đã ghim đúng số nhà theo OpenStreetMap.');
  say(hit.area ? '⚠️ Chỉ tìm được khu vực. Hãy kéo ghim đến đúng quán.' : '⚠️ Đã ghim theo địa chỉ (gần đúng). Hãy kéo ghim cho đúng quán.');
}
const addressStatus = document.getElementById('address-status');
form.elements.address.addEventListener('change', () => {
  searchPin(form.elements.address.value.trim(), (msg) => { addressStatus.textContent = msg; });
});

let linkAddress = '';
const linkStatus = document.getElementById('link-status');
let request = 0;
async function readLink() {
  const current = ++request;
  const text = form.elements.gmaps.value.trim();
  const say = (msg) => { linkStatus.textContent = msg; };
  gmapsId = '';
  needsCoords = false;
  updateHint();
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
    if (current === request) {
      say('Chưa đọc được link rút gọn. Link vẫn được lưu, hãy ghim vị trí trên bản đồ.');
      needsCoords = true;
      updateHint();
    }
    return;
  }
  if (current !== request) return; // người dùng đã dán link khác
  const found = parseMapsUrl(url);
  gmapsId = found.id || '';
  linkAddress = found.address || '';
  scheduleCheck(); // tên có thể vừa được tự điền
  if (found.name) { autofill('name', found.name); fillSuggestion(); }
  // Link mới không kèm địa chỉ thì bỏ địa chỉ đã tự điền từ link trước.
  if (linkAddress) autofill('address', linkAddress);
  else if (form.elements.address.value === auto.address) form.elements.address.value = auto.address = '';
  fillDistrict();
  search++; // link mới thay cho lần tìm đang chạy
  if (found.lat === undefined) {
    // Ghim còn lại từ link/địa chỉ trước không phải của quán này.
    if (pin && source !== 'user' && source !== 'code') source = 'search';
    if (linkAddress) return searchPin(linkAddress, say);
    needsCoords = true;
    updateHint();
    return say('Link không có vị trí. Hãy chép địa chỉ từ Google Maps dán vào ô Địa chỉ.');
  }
  if (!inVietnam(found.lat, found.lng)) return say('Link này nằm ngoài Việt Nam.');
  setPin([found.lat, found.lng], found.approx ? 'search' : 'link');
  map.setView([found.lat, found.lng], 17);
  const done = found.approx ? '⚠️ Đã ghim gần đúng, hãy kiểm tra và kéo ghim cho đúng quán.' : '✅ Đã ghim từ link. Kiểm tra lại giúp nhé.';
  say(done);
  if (linkAddress) return;
  // Link trên máy tính không kèm địa chỉ: lấy tạm từ OpenStreetMap.
  const address = await addressAt(found.lat, found.lng, () => current !== request);
  if (!address || current !== request) return;
  autofill('address', address);
  fillDistrict();
  if (source === 'code') return;
  say(`${done} Địa chỉ lấy từ OpenStreetMap, có thể chưa đúng.`);
}
form.elements.gmaps.addEventListener('input', readLink);
function resetForm() {
  form.reset();
  pin?.remove();
  pin = null;
  auto.name = auto.address = auto.district = auto.dish_type = '';
  tagsTouched = false;
  linkStatus.textContent = linkAddress = gmapsId = '';
  request++;
  search++;
  checkRun++;
  clearTimeout(checkTimer);
  dismissed.clear();
  box.hidden = true;
  source = '';
  needsCoords = false;
  helped = false;
  updateHint();
  addressStatus.textContent = '';
  coordsRun++;
  badCode = false;
  coordsStatus.textContent = '';
  fillDistrict();
}
map.on('click', (e) => setPin(e.latlng));
const coordsStatus = document.getElementById('coords-status');
let coordsRun = 0;
// Trả về true nếu đã ghim được vị trí chính xác.
async function readCoords() {
  const current = ++coordsRun;
  const stale = () => current !== coordsRun;
  const text = form.elements.coords.value.trim();
  const say = (msg) => { coordsStatus.textContent = msg; };
  const reject = (msg) => { badCode = true; say(msg); };
  badCode = false;
  if (!text) return say('');
  say('Đang tìm vị trí…');
  const at = pin?.getLatLng();
  const found = await readPosition(text, stale, at && [at.lat, at.lng]);
  if (stale()) return;
  if (!found) return reject('Chưa đúng dạng, ví dụ: QMP9+Q2 Nhiêu Lộc, Hồ Chí Minh');
  if (found.error) return reject(found.error);
  if (!inVietnam(...found.at)) return reject('Tọa độ nằm ngoài Việt Nam.');
  search++; // vị trí dán tay thay cho lần tìm địa chỉ đang chạy
  setPin(found.at, found.approx ? 'search' : 'code');
  map.setView(found.at, 17);
  say(found.approx ? '⚠️ Không tìm được phường/xã, ghim có thể sai. Hãy kiểm tra trên bản đồ.' : '✅ Đã ghim đúng vị trí.');
  // Địa chỉ tạm từ OpenStreetMap là của ghim cũ: lấy lại theo ghim mới.
  if (!found.approx) {
    // Đã ghim đúng: bỏ các dòng nhắc "ghim gần đúng" của link / địa chỉ.
    linkStatus.textContent = addressStatus.textContent = '';
    fillOsmAddress(found.at, stale);
  }
  return !found.approx;
}
async function fillOsmAddress(at, stale) {
  if (linkAddress || form.elements.address.value !== auto.address) return;
  const address = await addressAt(...at, stale);
  if (!address || stale() || form.elements.address.value !== auto.address) return;
  autofill('address', address);
  fillDistrict();
}
form.elements.coords.addEventListener('input', () => { lookup = readCoords(); });
document.getElementById('locate').addEventListener('click', async () => {
  try {
    const here = await getPosition();
    setPin(here);
    map.setView(here, 17);
  } catch (e) { status.textContent = e.message; }
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = form.querySelector('[type=submit]');
  if (button.disabled) return;
  // Chờ tra xong Plus Code rồi mới lấy vị trí ghim.
  button.disabled = true;
  await lookup;
  button.disabled = false;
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
  if (badCode) return fail('Plus Code chưa dùng được, hãy sửa lại hoặc kéo ghim.');
  if (!at) return fail('Hãy ghim vị trí quán trên bản đồ.');
  if (source === 'area') return fail('Ghim mới ở mức khu vực, hãy kéo đến đúng quán.');
  if (!inVietnam(at.lat, at.lng)) return fail('Hiện chỉ nhận quán ở Việt Nam.');
  if (files.length > 3 || dishFiles.length > 3) return fail('Tối đa 3 ảnh mỗi loại.');
  let times;
  try {
    times = hours.get();
  } catch (e) {
    return fail(e.message);
  }

  button.disabled = true;
  status.textContent = 'Đang gửi…';
  try {
    if (await checkDuplicates()) {
      box.scrollIntoView({ block: 'center' });
      return fail('Hãy trả lời câu hỏi về quán trùng ở trên.');
    }
    const admin = await isAdmin();
    const exact = source === 'link' || source === 'code' || source === 'osm' || (source === 'user' && admin);
    const user = await ensureUser();
    const photos = await uploadPhotos(user.id, files);
    const dishPhotos = await uploadPhotos(user.id, dishFiles);
    const row = {
      name: f.name.value.trim(), dishes: dishes.length ? dishes : null,
      dish_type: f.dish_type.value || null, district: f.district.value || null,
      ...(link && { gmaps_url: link }),
      address: f.address.value.trim() || null, lat: at.lat, lng: at.lng, pin_exact: exact,
      open_time: times.open_time, close_time: times.close_time,
      ...(times.open_time2 && { open_time2: times.open_time2, close_time2: times.close_time2 }), photos, ...(dishPhotos.length && { dish_photos: dishPhotos }),
      ...(gmapsId && { gmaps_id: gmapsId }),
      ...(tags.get().length && { tags: tags.get() }),
      ...(admin && { status: 'approved' }),
    };
    let { error } = await db.from('places').insert(row);
    // Database chưa chạy schema.sql mới thì thiếu cột: bỏ pin_exact trước, rồi tới gmaps_id và tags.
    if (error?.code === 'PGRST204') {
      delete row.pin_exact;
      ({ error } = await db.from('places').insert(row));
    }
    if (error?.code === 'PGRST204') {
      delete row.gmaps_id;
      delete row.tags;
      ({ error } = await db.from('places').insert(row));
    }
    if (error) throw error;
    resetForm();
    status.textContent = admin ? '✅ Đã thêm quán, hiện ngay trên danh sách.' : '✅ Đã gửi! Quán sẽ hiện sau khi admin duyệt.';
    dispatchEvent(new CustomEvent('app:submitted', { detail: status.textContent }));
  } catch (e) {
    status.textContent = `Gửi chưa được: ${e.message}`;
  } finally {
    button.disabled = false;
  }
});
