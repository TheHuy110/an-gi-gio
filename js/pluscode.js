// Plus Code chép từ Google Maps, dạng "QMP9+Q2 Nhiêu Lộc, Hồ Chí Minh, Việt Nam" hoặc mã đầy đủ "7P28QMP9+Q2".
import { OpenLocationCode } from './openlocationcode.js';
import { PROVINCES, provinceBounds } from './provinces.js';

const olc = new OpenLocationCode();
const CODE = /(?<![0-9A-Z])(?:[23456789CFGHJMPQRVWX]{4}){1,2}\+[23456789CFGHJMPQRVWX]{2,3}(?![0-9A-Z])/i;

// Trả về { code, area, full } (area là tên khu vực đi kèm) hoặc null.
export function parsePlusCode(text) {
  const clean = text.normalize('NFC');
  const code = clean.match(CODE)?.[0].toUpperCase();
  if (!code || !olc.isValid(code)) return null;
  const area = clean.replace(CODE, '').split(',').map((s) => s.trim())
    .filter((s) => s && !/^(\d{5,6}|việt nam|vietnam)$/i.test(s)).join(', ');
  return { code, area, full: olc.isFull(code) };
}

// Giữa tỉnh ghi trong khu vực, dùng khi không tra được phường/xã. Không thấy tên tỉnh thì null.
export function provinceCenter(area) {
  const names = area.split(',').map((s) => s.trim().replace(/^(thành phố|tp\.?|tỉnh)\s*/i, '').replace(/\s+\d{5,6}$/, ''));
  const name = names.reverse().find((n) => PROVINCES.old.includes(n));
  if (!name) return null;
  const [[s, w], [n, e]] = provinceBounds(name, 'old');
  return [(s + n) / 2, (w + e) / 2];
}

// Mã đầy đủ của tọa độ đã lưu, để ô Plus Code hiện lại.
export const encodePlusCode = (lat, lng) => olc.encode(lat, lng, 11);

// Mã ngắn cần một điểm tham chiếu gần đó (trong khoảng 50 km).
export function decodePlusCode(code, ref) {
  const full = olc.isFull(code) ? code : olc.recoverNearest(code, ref[0], ref[1]);
  const { latitudeCenter, longitudeCenter } = olc.decode(full);
  return [Number(latitudeCenter.toFixed(6)), Number(longitudeCenter.toFixed(6))];
}
