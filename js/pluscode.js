// Plus Code chép từ Google Maps, dạng "QMP9+Q2 Nhiêu Lộc, Hồ Chí Minh, Việt Nam" hoặc mã đầy đủ "7P28QMP9+Q2".
import { OpenLocationCode } from './openlocationcode.js';
import { provinceBounds, matchProvince } from './provinces.js';

const olc = new OpenLocationCode();
const CODE = /(?<![0-9A-Z])(?:[23456789CFGHJMPQRVWX]{4}){1,2}\+[23456789CFGHJMPQRVWX]{2,3}(?![0-9A-Z])/i;

// Trả về { code, area, full } (area là tên khu vực đi kèm) hoặc null.
export function parsePlusCode(text) {
  const clean = text.normalize('NFC');
  const code = clean.match(CODE)?.[0].toUpperCase();
  if (!code || !olc.isValid(code)) return null;
  const area = clean.replace(CODE, '').split(',').map((s) => s.trim().replace(/\s+ward$/i, ''))
    .filter((s) => s && !/^(\d{5,6}|việt nam|vietnam)$/i.test(s)).join(', ');
  return { code, area, full: olc.isFull(code) };
}

// Tên tỉnh ghi trong khu vực, đã chuẩn hóa có dấu. Không thấy thì ''.
export const areaProvince = (area) => area.split(',').reverse().map(matchProvince).find(Boolean) || '';

// Giữa tỉnh, dùng khi không tra được phường/xã. Không thấy tên tỉnh thì null.
export function provinceCenter(area) {
  const name = areaProvince(area);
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
