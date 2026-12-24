// Đọc tọa độ và tên quán từ chính địa chỉ link Google Maps (không tải trang).
const ALLOWED = /^https:\/\/(maps\.app\.goo\.gl\/|goo\.gl\/maps\/|(www\.)?google\.com(\.vn)?\/maps|maps\.google\.com(\.vn)?[/?])/;
const SHORT = /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)\//;
const PAIR = /^\s*(-?\d{1,2}\.\d+)\s*,[\s+]*(-?\d{1,3}\.\d+)\s*$/;

// Lấy link Google Maps trong đoạn văn bản được dán; trả về null nếu không có.
export function findMapsUrl(text) {
  const found = text.match(/https?:\/\/[^\s"'<>]+/g) || [];
  return found.map((u) => u.replace(/^http:/, 'https:')).find((u) => u.length <= 2000 && ALLOWED.test(u)) || null;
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

  const place = url.pathname.match(/\/place\/([^/@]+)/);
  const name = place ? decode(place[1]) : param && !PAIR.test(param) ? param.split(',')[0] : '';
  if (name.trim() && !PAIR.test(name) && !name.includes('°')) result.name = name.trim().slice(0, 120);
  return result;
}
