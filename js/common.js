import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY, CENTER } from './config.js';

export const db = createClient(SUPABASE_URL, SUPABASE_KEY);

// Đăng nhập ẩn danh, chỉ khi cần ghi dữ liệu.
export async function ensureUser() {
  const { data } = await db.auth.getSession();
  if (data.session) return data.session.user;
  const res = await db.auth.signInAnonymously();
  if (res.error) throw res.error;
  return res.data.user;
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

export const inHcmc = (lat, lng) => lat >= 10.3 && lat <= 11.2 && lng >= 106.3 && lng <= 107.1;
export const splitDishes = (text) => text.split(',').map((s) => s.trim()).filter(Boolean);
export const photoUrl = (path) => db.storage.from('photos').getPublicUrl(path).data.publicUrl;
export const directionsUrl = (p) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
export function hoursText(p) {
  if (!p.open_time || !p.close_time) return 'Chưa rõ giờ';
  if (p.open_time === p.close_time) return 'Mở 24 giờ';
  return `${p.open_time.slice(0, 5)} – ${p.close_time.slice(0, 5)}`;
}

export function isOpenNow(p, date = new Date()) {
  if (!p.open_time || !p.close_time) return false;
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
  const map = L.map(id).setView(CENTER, 12);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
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

export function placeCard(p, extra = [], { photos = true } = {}) {
  // Chưa có link thì tạo link tìm trên Google Maps theo tên + địa chỉ.
  const mapsUrl = p.gmaps_url || (p.address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.name}, ${p.address}`)}` : null);
  return el('article', { className: 'card' },
    photos && p.photos.length ? el('div', { className: 'photos' }, ...p.photos.map((path) =>
      el('a', { href: photoUrl(path), target: '_blank', rel: 'noopener' },
        el('img', { src: photoUrl(path), alt: `Ảnh ${p.name}`, loading: 'lazy' })))) : null,
    el('h3', { textContent: p.name }),
    el('p', { className: 'meta', textContent: [p.dish_type, p.district, hoursText(p)].filter(Boolean).join(' · ') }),
    p.dishes?.length ? el('p', { textContent: p.dishes.join(', ') }) : null,
    p.address ? el('p', { className: 'meta', textContent: p.address }) : null,
    mapsUrl ? el('p', {}, el('a', { href: mapsUrl, target: '_blank', rel: 'noopener', textContent: 'Mở trong Google Maps' })) : null,
    ...extra,
  );
}
