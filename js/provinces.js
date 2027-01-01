// Tỉnh thành suy ra từ ghim, không lưu trong database.
import { boundsOf, shapeAt } from './geo.js';
import { SHAPES } from './province-shapes.js';

// Tỉnh thành mới (34, từ 1/7/2025) → các tỉnh thành cũ (63) hợp thành.
export const MERGED = {
  'An Giang': ['An Giang', 'Kiên Giang'],
  'Bắc Ninh': ['Bắc Ninh', 'Bắc Giang'],
  'Cà Mau': ['Cà Mau', 'Bạc Liêu'],
  'Cao Bằng': ['Cao Bằng'],
  'Cần Thơ': ['Cần Thơ', 'Sóc Trăng', 'Hậu Giang'],
  'Đà Nẵng': ['Đà Nẵng', 'Quảng Nam'],
  'Đắk Lắk': ['Đắk Lắk', 'Phú Yên'],
  'Điện Biên': ['Điện Biên'],
  'Đồng Nai': ['Đồng Nai', 'Bình Phước'],
  'Đồng Tháp': ['Đồng Tháp', 'Tiền Giang'],
  'Gia Lai': ['Gia Lai', 'Bình Định'],
  'Hà Nội': ['Hà Nội'],
  'Hà Tĩnh': ['Hà Tĩnh'],
  'Hải Phòng': ['Hải Phòng', 'Hải Dương'],
  'Hồ Chí Minh': ['Hồ Chí Minh', 'Bình Dương', 'Bà Rịa - Vũng Tàu'],
  'Huế': ['Huế'],
  'Hưng Yên': ['Hưng Yên', 'Thái Bình'],
  'Khánh Hòa': ['Khánh Hòa', 'Ninh Thuận'],
  'Lai Châu': ['Lai Châu'],
  'Lâm Đồng': ['Lâm Đồng', 'Đắk Nông', 'Bình Thuận'],
  'Lạng Sơn': ['Lạng Sơn'],
  'Lào Cai': ['Lào Cai', 'Yên Bái'],
  'Nghệ An': ['Nghệ An'],
  'Ninh Bình': ['Ninh Bình', 'Hà Nam', 'Nam Định'],
  'Phú Thọ': ['Phú Thọ', 'Vĩnh Phúc', 'Hòa Bình'],
  'Quảng Ngãi': ['Quảng Ngãi', 'Kon Tum'],
  'Quảng Ninh': ['Quảng Ninh'],
  'Quảng Trị': ['Quảng Trị', 'Quảng Bình'],
  'Sơn La': ['Sơn La'],
  'Tây Ninh': ['Tây Ninh', 'Long An'],
  'Thái Nguyên': ['Thái Nguyên', 'Bắc Kạn'],
  'Thanh Hóa': ['Thanh Hóa'],
  'Tuyên Quang': ['Tuyên Quang', 'Hà Giang'],
  'Vĩnh Long': ['Vĩnh Long', 'Bến Tre', 'Trà Vinh'],
};

export const HCM = 'Hồ Chí Minh'; // bản cũ của TP.HCM là nơi duy nhất có lọc quận
const sorted = (names) => [...names].sort((a, b) => a.localeCompare(b, 'vi'));
// Hai thành phố đông người dùng nhất đứng đầu, còn lại theo ABC.
const TOP = [HCM, 'Hà Nội'];
const ordered = (names) => [...TOP, ...sorted(names).filter((n) => !TOP.includes(n))];
export const PROVINCES = { new: ordered(Object.keys(MERGED)), old: ordered(Object.values(MERGED).flat()) };

const toNew = Object.fromEntries(Object.entries(MERGED).flatMap(([name, olds]) => olds.map((o) => [o, name])));
export const newProvince = (old) => toNew[old] || '';

// Điện thoại để tiếng Anh chép tên không dấu, vd "Ho Chi Minh City", "Hanoi": so bỏ dấu và bỏ chữ chỉ cấp.
const key = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase()
  .replace(/^\s*(thanh pho|tp\.?|tinh)\s+/, '').replace(/\s+(city|province)\b/, '').replace(/\d{5,6}\s*$/, '').replace(/[^a-z]/g, '');
const byKey = new Map([...PROVINCES.new, ...PROVINCES.old].map((n) => [key(n), n]));
export const matchProvince = (text) => byKey.get(key(text)) || '';

// Khung bản đồ [[nam, tây], [bắc, đông]] của một tỉnh. Bỏ các đảo nhỏ ở xa (Hoàng Sa, Trường Sa…) để không bị thu quá nhỏ.
export function provinceBounds(name, system) {
  const olds = system === 'new' ? MERGED[name] : [name];
  const boxes = SHAPES.filter(([n]) => olds.includes(n)).flatMap(([, polygons]) => polygons.map(([ring]) => boundsOf(ring)));
  const size = ([[s, w], [n, e]]) => (n - s) * (e - w);
  const largest = Math.max(...boxes.map(size));
  return boundsOf(boxes.filter((b) => size(b) >= largest * 0.05).flat().map(([lat, lng]) => [lng, lat]));
}

// Tên tỉnh cũ chứa tọa độ. Ranh giới đã giản lược nên quán sát biển có thể lọt ra ngoài: thử lệch khoảng 2 km.
export function provinceAt(lat, lng) {
  for (const d of [0, 0.02]) {
    for (const [y, x] of [[0, 0], [d, 0], [-d, 0], [0, d], [0, -d]]) {
      const name = shapeAt(SHAPES, lat + y, lng + x);
      if (name) return name;
    }
  }
  return '';
}
