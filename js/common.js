import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY, CENTER, tagText } from './config.js';
import { isShortLink, parseMapsUrl, parseCoords, addressQueries, formatOsmAddress } from './gmaps.js';
import { parsePlusCode, provinceCenter, decodePlusCode, plusCodeAt } from './pluscode.js';
import { HCM, provinceAt } from './provinces.js';
import { addBasemap } from './basemap.js';

export const db = createClient(SUPABASE_URL, SUPABASE_KEY);

// Đăng nhập ẩn danh, chỉ khi cần ghi dữ liệu.
export async function ensureUser() {
  const { data } = await db.auth.getSession();
  if (data.session) return data.session.user;
  const res = await db.auth.signInAnonymously();
  if (res.error) throw res.error;
  return res.data.user;
}

export async function isAdmin() {
  const { data } = await db.auth.getSession();
  const user = data.session?.user;
  if (!user || user.is_anonymous) return false;
  return (await db.rpc('is_admin')).data === true;
}

// Đọc link Google Maps (link rút gọn thì mở rộng trước).
export async function readMapsLink(url) {
  if (isShortLink(url)) {
    const { data, error } = await db.functions.invoke('expand-link', { body: { url } });
    if (error) throw error;
    url = data.url;
  }
  return parseMapsUrl(url);
}

// Tìm vị trí từ địa chỉ (Nominatim), chờ giữa các lần thử để không quá 1 yêu cầu/giây.
export async function findAddress(address, isStale) {
  for (const { q, area } of addressQueries(address)) {
    await new Promise((done) => setTimeout(done, 1100));
    if (isStale()) return null;
    const params = new URLSearchParams({ format: 'jsonv2', countrycodes: 'vn', limit: '5', 'accept-language': 'vi', q });
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`);
    if (!res.ok) return null;
    const at = (await res.json()).map((r) => [Number(r.lat), Number(r.lon)]).find(([lat, lng]) => inVietnam(lat, lng));
    if (at) return { at, area };
  }
  return null;
}

// Đọc ô Tọa độ: cặp số hoặc Plus Code. null = không đúng dạng; { error } hoặc { at, approx }.
export async function readPosition(text, isStale) {
  const pair = parseCoords(text);
  if (pair) return { at: pair };
  const plus = parsePlusCode(text);
  if (!plus) return null;
  if (plus.full) return { at: decodePlusCode(plus.code) };
  if (!plus.area) return { error: 'Plus Code ngắn cần kèm khu vực, ví dụ: QMP9+Q2 Nhiêu Lộc, Hồ Chí Minh' };
  let hit = null;
  try { hit = await findAddress(plus.area, isStale); } catch { /* dùng giữa tỉnh */ }
  if (hit && !hit.area) return { at: decodePlusCode(plus.code, hit.at) };
  const ref = hit?.at || provinceCenter(plus.area);
  return ref ? { at: decodePlusCode(plus.code, ref), approx: true } : { error: 'Không nhận ra khu vực của Plus Code.' };
}

// Lấy địa chỉ gần đúng từ tọa độ (Nominatim), dùng khi link không kèm địa chỉ.
export async function addressAt(lat, lng, isStale) {
  await new Promise((done) => setTimeout(done, 1100));
  if (isStale()) return '';
  const params = new URLSearchParams({ format: 'jsonv2', zoom: '18', 'accept-language': 'vi', lat, lon: lng });
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?${params}`);
    return res.ok ? formatOsmAddress(await res.json()) : '';
  } catch { return ''; }
}

// Tạo phần tử bằng textContent để nội dung người dùng gửi không chạy được mã.
export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

// Thu nhỏ ảnh trước khi tải lên để tiết kiệm dung lượng.
async function shrink(file) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Không xử lý được ảnh'))), 'image/jpeg', 0.75));
}

// Tải tối đa 3 ảnh vào thư mục của người dùng, trả về danh sách đường dẫn.
export async function uploadPhotos(userId, files) {
  const paths = [];
  for (const file of files) {
    const path = `${userId}/${crypto.randomUUID()}.jpg`;
    const { error } = await db.storage.from('photos').upload(path, await shrink(file), { contentType: 'image/jpeg' });
    if (error) throw error;
    paths.push(path);
  }
  return paths;
}

// Chỉ xóa ảnh không còn quán hay đề nghị nào dùng (chỉ admin gọi).
export async function dropUnusedPhotos(paths) {
  if (!paths.length) return;
  const used = new Set();
  for (const table of ['places', 'suggestions']) {
    const { data, error } = await db.from(table).select('photos, dish_photos');
    if (error) return alert(`Chưa dọn được ảnh: ${error.message}`);
    for (const row of data) [...row.photos, ...row.dish_photos].forEach((path) => used.add(path));
  }
  const unused = paths.filter((path) => !used.has(path));
  if (!unused.length) return;
  const { error } = await db.storage.from('photos').remove(unused);
  if (error) alert(`Chưa xóa được ảnh: ${error.message}`);
}

export const inVietnam = (lat, lng) => provinceAt(lat, lng) !== '';
export const splitDishes = (text) => text.split(',').map((s) => s.trim()).filter(Boolean);
export const photoUrl = (path) => db.storage.from('photos').getPublicUrl(path).data.publicUrl;
export const photoStrip = (paths, alt) => (paths?.length ? el('div', { className: 'photos' }, ...paths.map((path) =>
  el('a', { href: photoUrl(path), target: '_blank', rel: 'noopener' },
    el('img', { src: photoUrl(path), alt, loading: 'lazy' })))) : null);
export const directionsUrl = (p) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
export function hoursText(p) {
  if (!p.open_time || !p.close_time) return 'Chưa rõ giờ';
  if (p.open_time === p.close_time) return 'Mở 24 giờ';
  return `${p.open_time.slice(0, 5)} – ${p.close_time.slice(0, 5)}`;
}

export const hasHours = (p) => Boolean(p.open_time && p.close_time);
export const hoursWarning = (p) => (hasHours(p) ? null
  : el('p', { className: 'warn', textContent: '⚠️ Chưa rõ giờ, hãy kiểm tra trước khi đi' }));

// Chưa rõ giờ thì coi như đang mở (kèm cảnh báo hoursWarning).
export function isOpenNow(p, date = new Date()) {
  if (!hasHours(p)) return true;
  const now = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
  const open = p.open_time.slice(0, 5);
  const close = p.close_time.slice(0, 5);
  if (open === close) return true; // mở 24 giờ
  return open < close ? now >= open && now < close : now >= open || now < close;
}

export function distanceKm(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b[0] - a[0]) / 2) ** 2 +
    Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

export function makeMap(id) {
  const map = L.map(id, { maxZoom: 19 }).setView(CENTER, 12);
  addBasemap(map);
  return map;
}

export const getPosition = () => new Promise((resolve, reject) => {
  if (!navigator.geolocation) return reject(new Error('Trình duyệt không hỗ trợ định vị'));
  navigator.geolocation.getCurrentPosition(
    (pos) => resolve([pos.coords.latitude, pos.coords.longitude]),
    () => reject(new Error('Không lấy được vị trí. Hãy cho phép truy cập vị trí.')),
    { enableHighAccuracy: true, timeout: 10000 },
  );
});

// Quận chỉ có nghĩa trong TP.HCM cũ; tỉnh thành hiện theo tên cũ (63).
function areaText(p) {
  const old = p.lat == null ? '' : provinceAt(p.lat, p.lng);
  return old === HCM || !old ? [p.district, old] : [old];
}

// Plus Code tính từ ghim, bấm để chép rồi dán vào Google Maps.
function plusCodeLine(p) {
  const code = plusCodeAt(p.lat, p.lng);
  const button = el('button', { type: 'button', textContent: 'Chép', ariaLabel: `Chép Plus Code ${code}` });
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(code);
      button.textContent = 'Đã chép';
    } catch { prompt('Chép Plus Code này:', code); }
  };
  return el('p', { className: 'meta' }, `Plus Code: ${code} `, button);
}

export function placeCard(p, extra = [], { photos = true } = {}) {
  // Chưa có link thì tạo link tìm trên Google Maps theo tên + địa chỉ.
  const mapsUrl = p.gmaps_url || (p.address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.name}, ${p.address}`)}` : null);
  return el('article', { className: 'card' },
    photos ? photoStrip(p.dish_photos, `Món ở ${p.name}`) : null,
    photos ? photoStrip(p.photos, `Menu ${p.name}`) : null,
    el('h3', { textContent: p.name }),
    el('p', { className: 'meta', textContent: [p.dish_type, ...areaText(p), hasHours(p) ? hoursText(p) : null].filter(Boolean).join(' · ') }),
    p.tags?.length ? el('p', { className: 'meta', textContent: p.tags.map(tagText).join(' · ') }) : null,
    hoursWarning(p),
    p.dishes?.length ? el('p', { textContent: p.dishes.join(', ') }) : null,
    p.address ? el('p', { className: 'meta', textContent: p.address }) : null,
    p.lat == null ? null : plusCodeLine(p),
    mapsUrl ? el('p', {}, el('a', { href: mapsUrl, target: '_blank', rel: 'noopener', textContent: 'Mở trong Google Maps' })) : null,
    ...extra,
  );
}

// Mở bảng chia sẻ của máy; trình duyệt không có thì chép link.
export async function shareLink(url, title) {
  try {
    if (navigator.share) return await navigator.share({ title, url });
    await navigator.clipboard.writeText(url);
    alert('Đã chép link.');
  } catch (e) {
    if (e.name !== 'AbortError') prompt('Chép link này:', url);
  }
}
