// Đoán quận (tên cũ) từ địa chỉ: ưu tiên tên quận ghi sẵn, rồi tới tên phường. Không đoán được thì trả về ''.
import { DISTRICTS } from './config.js';
import { WARDS } from './wards.js';
import { SHAPES } from './boundaries.js';

const key = (s) => s.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[^a-z0-9]/g, '');
const districts = new Map(DISTRICTS.map((d) => [key(d), d]));
const STREET = /^(\d|số\s|đ\.|đường\s|hẻm\s|ngõ\s)/i;
const CITY = /[\s-]*((thành phố|tp\.?)\s*)?(hồ chí minh|hcm)(\s+\d+)?$/i;

// Quận chứa tọa độ (ray casting; lỗ trong đa giác tự được loại trừ). Ngoài mọi quận thì trả về ''.
export function districtAt(lat, lng) {
  const crosses = (ring) => ring.reduce((inside, [x1, y1], i) => {
    const [x2, y2] = ring.at(i - 1);
    return (y1 > lat) !== (y2 > lat) && lng < x1 + ((lat - y1) * (x2 - x1)) / (y2 - y1) ? !inside : inside;
  }, false);
  const hit = SHAPES.find(([, polygons]) => polygons.some((rings) => rings.reduce((inside, r) => inside !== crosses(r), false)));
  return hit ? hit[0] : '';
}

export function guessDistrict(address) {
  const parts = address.normalize('NFC').split(',').map((s) => s.trim().replace(CITY, '')).filter(Boolean);
  // Bỏ phần số nhà / tên đường, tránh nhầm "Đường Tân Quý" với phường Tân Quý.
  const areas = parts.filter((p, i) => !STREET.test(p) && (i > 0 || /^(p\.|phường|q\.|quận|q\d)/i.test(p)));
  for (const part of areas) {
    const number = part.match(/^(?:quận|q\.?)\s*(\d+)$/i);
    if (number) return districts.get(`quan${number[1]}`) || '';
    const found = districts.get(key(part.replace(/^(quận|q\.|huyện|h\.|thành phố|tp\.?)\s*/i, '')));
    if (found) return found;
  }
  for (const part of areas) {
    const ward = key(part.replace(/^(phường|p\.|xã|x\.|thị trấn|tt\.|đặc khu)\s*/i, ''));
    if (Object.hasOwn(WARDS, ward)) return WARDS[ward];
  }
  return '';
}
