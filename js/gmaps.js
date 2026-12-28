import { HCM, PROVINCES } from './provinces.js';
// Đọc tọa độ, tên quán và địa chỉ từ chính địa chỉ link Google Maps (không tải trang).
const ALLOWED = /^https:\/\/(maps\.app\.goo\.gl\/|goo\.gl\/maps\/|(www\.)?google\.com(\.vn)?\/maps|maps\.google\.com(\.vn)?[/?])/;
const SHORT = /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)\//;
const PAIR = /^\s*(-?\d{1,2}\.\d+)\s*,[\s+]*(-?\d{1,3}\.\d+)\s*$/;

// Lấy link Google Maps trong đoạn văn bản được dán; trả về null nếu không có.
export function findMapsUrl(text) {
  const found = text.match(/https?:\/\/[^\s"'<>]+/g) || [];
  return found.map((u) => u.replace(/^http:/, 'https:')).find((u) => u.length <= 2000 && ALLOWED.test(u)) || null;
}

// Tọa độ chép từ Google Maps, dạng "10.29, 105.76". Trả về [lat, lng] hoặc null.
export function parseCoords(text) {
  const m = text.trim().replace(/^\(|\)$/g, '').match(PAIR);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

export const isShortLink = (url) => SHORT.test(url);

const decode = (s) => {
  try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch { return s; }
};

export function parseMapsUrl(link) {
  let url;
  try {
    url = new URL(link);
    if (url.hostname === 'consent.google.com') url = new URL(url.searchParams.get('continue'));
  } catch { return {}; }
  if (!/(^|\.)google\.com(\.vn)?$/.test(url.hostname)) return {};

  const result = {};
  const path = decode(url.pathname);
  const at = (lat, lng) => Object.assign(result, { lat: Number(lat), lng: Number(lng) });
  const param = ['q', 'query', 'destination', 'll'].map((k) => url.searchParams.get(k)).find(Boolean);

  // Ưu tiên vị trí của chính quán (!3d!4d), rồi tới tọa độ trong link, cuối cùng là tâm màn hình (@).
  const marker = [...url.href.matchAll(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/g)].pop();
  const exact = marker || param?.match(PAIR) || path.match(/\/(?:search|place|dir\/)\/?(-?\d+\.\d+),\s*(-?\d+\.\d+)/);
  const center = path.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (exact) at(exact[1], exact[2]);
  else if (center) {
    at(center[1], center[2]);
    result.approx = true;
  }

  // Mã địa điểm của Google (dùng để phát hiện quán trùng).
  const id = url.searchParams.get('ftid') || path.match(/!1s(0x[0-9a-f]+:0x[0-9a-f]+)/i)?.[1];
  if (/^0x[0-9a-f]+:0x[0-9a-f]+$/i.test(id || '')) result.id = id.toLowerCase();

  const place = url.pathname.match(/\/place\/([^/@]+)/);
  const name = place ? decode(place[1]) : param && !PAIR.test(param) ? param : '';
  // Link chia sẻ từ điện thoại ghép "Tên quán, địa chỉ" vào cùng một đoạn.
  const [title, ...rest] = name.split(',').map((s) => s.trim());
  if (title && !PAIR.test(name) && !title.includes('°')) {
    result.name = title.slice(0, 120);
    const address = rest.filter(Boolean).join(', ');
    if (address) result.address = address.slice(0, 200);
  }
  return result;
}

// Ghép địa chỉ từ kết quả tra ngược của OpenStreetMap: bỏ tên địa điểm, mã bưu điện và "Việt Nam".
export function formatOsmAddress(data) {
  const parts = (data?.display_name || '').split(',').map((s) => s.trim())
    .filter((s) => s && !/^(\d{5,6}|việt nam|vietnam)$/i.test(s));
  if (data?.name && data.name !== data.address?.road && parts[0] === data.name) parts.shift();
  const house = data?.address?.house_number;
  if (house && parts[0] === house && parts.length > 1) parts.splice(0, 2, `${house} ${parts[1]}`);
  return parts.join(', ').slice(0, 200);
}

// Kết quả OpenStreetMap có đúng số nhà và tên đường của địa chỉ không (không chỉ đúng đường).
export function sameHouse(address, found) {
  const plain = (s) => (s || '').normalize('NFC').toLowerCase().replace(/(đường|đ\.)\s*/g, '').trim();
  const [, number, street] = address.trim().match(/^(?:số\s+)?(\d[\w/-]*)\s+([^,]+)/i) || [];
  if (!number || !found?.house_number || !found.road) return false;
  return plain(found.house_number) === plain(number) && plain(street) === plain(found.road);
}

// Các câu tìm địa chỉ cho OpenStreetMap, từ cụ thể đến rộng. Câu nào cũng giữ tên thị xã/quận.
// area = chỉ tìm được khu vực (không có đường), ghim đó chỉ để đưa bản đồ tới gần.
export function addressQueries(address) {
  const parts = address.split(',')
    .map((s) => s.trim().replace(/(^|\s)\d{5,6}$/, '').replace(/(^|\s)Đ\.\s*/, '$1Đường ').trim())
    .filter((s) => s && !/^(việt nam|vietnam)$/i.test(s));
  if (!parts.length) return [];
  // Địa chỉ đã ghi tỉnh thành thì tìm theo đó, không thì mặc định TP.HCM.
  const names = [...PROVINCES.new, ...PROVINCES.old];
  const named = parts.slice(1).map((p) => p.replace(/^(thành phố|tp\.?|tỉnh)\s*/i, '').replace(/\s+\d+$/, ''));
  const city = named.find((p) => names.includes(p)) || HCM;
  const full = parts.some((p) => p.includes(city)) ? parts : [...parts, city];
  const [street, ...areas] = full;
  const road = street.replace(/^(số\s+)?\d[\w/-]*\s+/i, '');
  const near = areas.slice(-2); // bỏ phường/xã: tên cũ có thể không còn trên bản đồ
  const queries = [full, [road, ...areas], [road, ...near]].map((q) => ({ q: q.join(', '), area: false }));
  if (areas.length > 1) queries.push({ q: near.join(', '), area: true });
  return queries.filter((a, i) => queries.findIndex((b) => b.q === a.q) === i);
}
