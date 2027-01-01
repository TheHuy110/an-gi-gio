// Thêm nhiều quán một lượt: mỗi dòng một link Google Maps, đọc như form thêm từng quán.
import { db, ensureUser, readMapsLink, findAddress, addressAt, inVietnam, isAdmin, el } from './common.js';
import { findMapsUrl } from './gmaps.js';
import { districtAt, guessDistrict } from './district.js';
import { HCM, provinceAt } from './provinces.js';
import { suggest } from './suggest.js';

const MAX = 10;
const never = () => false;

// Trả về tên quán đã gửi; không gửi được thì ném lỗi kèm lý do.
async function addOne(line, admin) {
  const url = findMapsUrl(line);
  if (!url) throw new Error('Không phải link Google Maps.');
  const found = await readMapsLink(url).catch(() => { throw new Error('Chưa đọc được link.'); });
  if (!found.name) throw new Error('Link không có tên quán, hãy thêm bằng form ở trên.');
  let at = found.lat === undefined ? null : [found.lat, found.lng];
  let exact = Boolean(at) && !found.approx;
  if (!at && found.address) {
    const hit = await findAddress(found.address, never);
    if (hit && !hit.area) ({ at, exact } = hit);
  }
  if (!at) throw new Error('Không tìm được vị trí, hãy thêm bằng form ở trên.');
  if (!inVietnam(...at)) throw new Error('Vị trí nằm ngoài Việt Nam.');
  const dupes = await db.rpc('find_duplicates', { p_name: found.name, p_lat: at[0], p_lng: at[1], p_gmaps_id: found.id || null });
  if (dupes.data?.length) throw new Error(`Có vẻ đã có: ${dupes.data[0].name}. Nếu khác quán, thêm bằng form ở trên.`);
  const address = found.address || await addressAt(...at, never);
  const district = provinceAt(...at) === HCM ? districtAt(...at) || guessDistrict(address) : '';
  const { type, tags } = suggest(found.name, []);
  const { error } = await db.from('places').insert({
    name: found.name, lat: at[0], lng: at[1], pin_exact: exact, gmaps_url: url,
    address: address || null, district: district || null, dish_type: type || null, photos: [],
    ...(found.id && { gmaps_id: found.id }),
    ...(tags.length && { tags }),
    ...(admin && { status: 'approved' }),
  });
  // 42501 = RLS chặn: đã đủ số quán chờ duyệt.
  if (error) throw new Error(error.code === '42501' ? 'Bạn đang có quá nhiều quán chờ duyệt, thử lại sau.' : error.message);
  return found.name;
}

const form = document.querySelector('#bulk form');
const status = form.querySelector('[role=status]');
const list = form.querySelector('ul');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = form.querySelector('[type=submit]');
  const box = form.elements.links;
  const lines = [...new Set(box.value.split('\n').map((s) => s.trim()).filter(Boolean))];
  if (!lines.length) { status.textContent = 'Hãy dán ít nhất một link.'; return; }
  if (lines.length > MAX) { status.textContent = `Tối đa ${MAX} link mỗi lần, bạn đang dán ${lines.length}.`; return; }
  button.disabled = box.readOnly = true;
  list.replaceChildren();
  const failed = [];
  try {
    const admin = await isAdmin();
    await ensureUser();
    for (const [i, line] of lines.entries()) {
      status.textContent = `Đang thêm ${i + 1}/${lines.length}…`;
      try {
        list.append(el('li', { textContent: `✅ ${await addOne(line, admin)}` }));
      } catch (e) {
        failed.push(line);
        list.append(el('li', { className: 'warn', textContent: `❌ Dòng ${i + 1}: ${e.message}` }));
      }
    }
    // Giữ lại dòng lỗi để sửa hoặc thử lại.
    box.value = failed.join('\n');
    const done = lines.length - failed.length;
    status.textContent = `Đã ${admin ? 'thêm' : 'gửi, chờ admin duyệt'}: ${done}/${lines.length} quán.`;
  } catch (e) {
    status.textContent = `Gửi chưa được: ${e.message}`;
  } finally {
    button.disabled = box.readOnly = false;
  }
});
