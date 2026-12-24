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

export function placeCard(p, extra = []) {
  return el('article', { className: 'card' },
    p.photos.length ? el('div', { className: 'photos' }, ...p.photos.map((path) =>
      el('a', { href: photoUrl(path), target: '_blank', rel: 'noopener' },
        el('img', { src: photoUrl(path), alt: `Ảnh ${p.name}`, loading: 'lazy' })))) : null,
    el('h3', { textContent: p.name }),
    el('p', { className: 'meta', textContent: `${p.dish_type} · ${p.district} · ${hoursText(p)}` }),
    el('p', { textContent: p.dishes.join(', ') }),
    p.address ? el('p', { className: 'meta', textContent: p.address }) : null,
    ...extra,
  );
}
