// Quán đã đăng mà ghim chưa xác nhận: nhắc người biết chỗ dán Plus Code.
import { db, ensureUser, el, readPosition, inVietnam } from './common.js';
import { pinHelp, mapsSearchUrl } from './pinhelp.js';

const asked = new Set(); // đã tự mở hộp thoại
const sent = new Set(); // đã gửi, đang chờ duyệt
// Database chưa chạy schema.sql mới thì pin_exact là undefined: không cảnh báo.
const unsure = (p) => p.pin_exact === false && !sent.has(p.id);

async function save(p, text, say, { admin, onSaved }) {
  const found = await readPosition(text, () => false, [p.lat, p.lng]);
  if (!found) return say('Chưa đúng dạng, ví dụ: QM7Q+56 Cau Ong Lanh, Ho Chi Minh');
  if (found.error) return say(found.error);
  if (found.approx) return say('Không tìm được phường/xã. Hãy chép cả dòng mã kèm khu vực.');
  if (!inVietnam(...found.at)) return say('Vị trí nằm ngoài Việt Nam.');
  const row = { lat: found.at[0], lng: found.at[1], pin_exact: true };
  await ensureUser();
  if (admin) {
    // RLS chặn thì không báo lỗi mà trả về 0 dòng.
    const { data, error } = await db.from('places').update(row).eq('id', p.id).select('id');
    if (error) throw error;
    if (!data.length) throw new Error('Không có quyền sửa, hãy đăng nhập lại.');
    await onSaved(p.id);
    return true;
  }
  const { error } = await db.from('suggestions').insert({ place_id: p.id, ...row });
  if (error) throw error;
  sent.add(p.id);
  document.getElementById(`pin-${p.id}`)?.replaceChildren(el('p', { className: 'warn', textContent: '✅ Đã gửi vị trí, chờ admin duyệt.' }));
  return true;
}

const open = (p, options) => pinHelp({
  mapsUrl: p.gmaps_url || mapsSearchUrl(p.name, p.address),
  onSubmit: (text, say) => save(p, text, say, options),
});

export function pinWarning(p, options) {
  if (!unsure(p)) return null;
  return el('div', { id: `pin-${p.id}` },
    el('p', { className: 'warn', textContent: '⚠️ Ghim này có thể chưa đúng.' }),
    el('button', { type: 'button', textContent: '📍 Bổ sung Plus Code', onclick: () => open(p, options) }));
}

export function askPin(p, options) {
  if (!unsure(p) || asked.has(p.id)) return;
  asked.add(p.id);
  open(p, options);
}
