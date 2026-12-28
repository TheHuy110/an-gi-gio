// Ô "Sửa thông tin": người dùng gửi phần thay đổi chờ duyệt, admin lưu thẳng.
import { db, ensureUser, el, uploadPhotos, splitDishes, photoUrl, makeMap, inVietnam, readMapsLink, dropUnusedPhotos, findAddress, addressAt, readPosition } from './common.js';
import { findMapsUrl } from './gmaps.js';
import { districtAt } from './district.js';
import { HCM, provinceAt } from './provinces.js';
import { DISTRICTS, DISH_TYPES } from './config.js';
import { tagField } from './tags.js';
import { encodePlusCode } from './pluscode.js';

const SETS = [['dish_photos', 'Ảnh món'], ['photos', 'Ảnh menu / quán']];
const label = (text, input) => el('label', {}, text, input);
const input = (name, value, props) => el('input', { name, ...props, value: value || '' });
const select = (name, values, current) => {
  const node = el('select', { name });
  node.append(new Option('— Chọn —', ''), ...values.map((v) => new Option(v)));
  node.value = current || '';
  return node;
};
const time = (t) => (t ? t.slice(0, 5) : '');

export function editBox(p, { admin = false, onSaved } = {}) {
  // Ảnh đang có: giữ, gỡ (để thay), hoặc admin chuyển qua loại kia.
  const current = [];
  const photoFields = SETS.map(([key, title], i) => {
    const items = (p[key] || []).map((path) => {
      const action = el('select', { ariaLabel: `${title}: xử lý ảnh` }, new Option('Giữ', 'keep'), new Option('Gỡ', 'remove'));
      if (admin) action.append(new Option(`Sang ${SETS[1 - i][1].toLowerCase()}`, 'move'));
      current.push({ path, key, action });
      return el('div', { className: 'edit-photo' }, el('img', { src: photoUrl(path), alt: title }), action);
    });
    return el('div', {},
      items.length ? el('div', { className: 'photos' }, ...items) : null,
      label(`${title} (tối đa 3)`, el('input', { name: key, type: 'file', accept: 'image/*', multiple: true })));
  });

  const tagBox = el('div');
  const tags = tagField(tagBox, p.tags || []);
  const mapBox = el('div', { className: 'map small' });
  const status = el('p', { role: 'status' });
  const button = el('button', { type: 'submit', textContent: admin ? 'Lưu' : 'Gửi chỉnh sửa' });
  // Chỉ lưu tọa độ, nên mã được tính lại từ ghim đã xác nhận. defaultValue để form.reset() không xóa.
  const code = p.pin_exact ? encodePlusCode(p.lat, p.lng) : '';
  const form = el('form', {},
    label('Tên quán', input('name', p.name, { maxLength: 120 })),
    label('Món (cách nhau bằng dấu phẩy)', input('dishes', p.dishes?.join(', '), { maxLength: 600 })),
    label('Loại', select('dish_type', DISH_TYPES, p.dish_type)),
    tagBox,
    label('Quận', select('district', DISTRICTS, p.district)),
    label('Địa chỉ', input('address', p.address, { maxLength: 200 })),
    label('Mở cửa', input('open_time', time(p.open_time), { type: 'time' })),
    label('Đóng cửa (24 giờ: giống giờ mở)', input('close_time', time(p.close_time), { type: 'time' })),
    label('Link Google Maps', input('gmaps', p.gmaps_url, { maxLength: 2500 })),
    label('Plus Code', input('coords', '', { defaultValue: code, maxLength: 200, placeholder: 'QMP9+Q2 Nhiêu Lộc, Hồ Chí Minh' })),
    code ? el('p', { className: 'meta', textContent: '✅ Vị trí đã xác nhận.' }) : null,
    el('p', { className: 'meta', textContent: 'Vị trí: dán tọa độ, kéo ghim hoặc bấm lên bản đồ.' }),
    mapBox, ...photoFields, button, status);
  const say = (msg) => { status.textContent = msg; };
  form.elements.district.disabled = provinceAt(p.lat, p.lng) !== HCM;

  let map = null;
  let pin = null;
  let moved = false;
  let exact = false; // ghim mới lấy từ Plus Code, tọa độ, link chính xác hoặc admin đặt tay
  let lookup = null; // lần đọc Plus Code đang chạy
  let badCode = false; // mã vừa nhập chưa dời được ghim
  const setPin = (latlng, isExact = admin) => {
    badCode = false;
    pin.setLatLng(latlng);
    moved = true;
    exact = isExact;
    const { lat, lng } = pin.getLatLng();
    const district = districtAt(lat, lng);
    const inCity = provinceAt(lat, lng) === HCM;
    form.elements.district.disabled = !inCity;
    if (!inCity) form.elements.district.value = '';
    else if (district) form.elements.district.value = district;
  };
  const box = el('details', { className: 'edit' }, el('summary', { textContent: 'Sửa thông tin' }), form);
  box.addEventListener('toggle', () => {
    if (!box.open || map) return;
    map = makeMap(mapBox).setView([p.lat, p.lng], 17);
    pin = L.marker([p.lat, p.lng], { draggable: true }).addTo(map).on('dragend', () => setPin(pin.getLatLng()));
    map.on('click', (e) => setPin(e.latlng));
  });

  let request = 0;
  async function readCoords(text) {
    badCode = false;
    if (!map || !text) return;
    const mine = ++request; // thay cho lần đọc link đang chạy
    say('Đang tìm vị trí…');
    const found = await readPosition(text, () => mine !== request);
    if (mine !== request) return;
    const error = !found ? 'Chưa đúng dạng Plus Code.'
      : found.error || (!inVietnam(...found.at) && 'Tọa độ nằm ngoài Việt Nam.');
    if (error) {
      badCode = true;
      return say(error);
    }
    setPin(found.at, !found.approx);
    map.setView(found.at, 17);
    say(found.approx ? '⚠️ Không tìm được phường/xã, hãy kiểm tra ghim.' : 'Đã dời ghim theo tọa độ.');
  }
  form.elements.coords.addEventListener('input', (event) => { lookup = readCoords(event.target.value.trim()); });
  form.elements.gmaps.addEventListener('input', async (event) => {
    const mine = ++request;
    const url = findMapsUrl(event.target.value);
    if (!url || !map) return;
    try {
      const found = await readMapsLink(url);
      if (mine !== request) return;
      if (found.address && !form.elements.address.value) form.elements.address.value = found.address;
      let at = found.lat === undefined ? null : [found.lat, found.lng];
      let isExact = Boolean(at) && !found.approx;
      if (!at && found.address) {
        say('Đang tìm địa chỉ trên bản đồ…');
        const hit = await findAddress(found.address, () => mine !== request);
        if (mine !== request) return;
        // Quán đã có ghim nên bỏ qua kết quả chỉ ở mức khu vực.
        if (hit && !hit.area) {
          at = hit.at;
          isExact = hit.exact;
        }
      }
      if (!at || !inVietnam(...at)) return say('Không lấy được vị trí từ link, hãy kéo ghim.');
      setPin(at, isExact);
      map.setView(at, 17);
      say('Đã dời ghim theo link, hãy kiểm tra lại.');
      if (form.elements.address.value) return;
      const address = await addressAt(...at, () => mine !== request);
      if (address && mine === request && !form.elements.address.value) form.elements.address.value = address;
    } catch {
      if (mine === request) say('Chưa đọc được link, hãy kéo ghim.');
    }
  });

  // Chỉ lấy phần khác với hiện tại. Người dùng để trống = không đổi; admin để trống = xóa.
  function changes() {
    const value = (name) => form.elements[name].value.trim();
    const row = {};
    const set = (key, next, before) => {
      if (next !== before && (next || admin)) row[key] = next || null;
    };
    if (value('name') && value('name') !== p.name) row.name = value('name');
    const dishes = splitDishes(value('dishes'));
    if (dishes.length > 15) throw new Error('Tối đa 15 món.');
    if (dishes.join() !== (p.dishes || []).join() && (dishes.length || admin)) row.dishes = dishes.length ? dishes : null;
    set('dish_type', value('dish_type'), p.dish_type || '');
    const chosen = tags.get();
    if (chosen.join() !== (p.tags || []).join() && (chosen.length || admin)) row.tags = chosen;
    for (const key of ['district', 'address']) set(key, value(key), p[key] || '');
    const open = value('open_time');
    const close = value('close_time');
    if (!open !== !close) throw new Error('Nhập cả giờ mở và giờ đóng.');
    if ((open !== time(p.open_time) || close !== time(p.close_time)) && (open || admin)) {
      Object.assign(row, { open_time: open || null, close_time: close || null });
    }
    const link = findMapsUrl(value('gmaps'));
    if (value('gmaps') && !link) throw new Error('Link Google Maps không hợp lệ.');
    set('gmaps_url', link || '', p.gmaps_url || '');
    if (moved) {
      const { lat, lng } = pin.getLatLng();
      if (!inVietnam(lat, lng)) throw new Error('Ghim phải nằm trong Việt Nam.');
      Object.assign(row, { lat, lng });
      // Database chưa chạy schema.sql mới thì không gửi cột này.
      if ('pin_exact' in p) row.pin_exact = exact;
    }
    return row;
  }

  // Ảnh sau khi gỡ / chuyển; kiểm tra giới hạn trước khi tải lên.
  function plan() {
    const removed = current.filter((c) => c.action.value !== 'keep');
    const result = SETS.map(([key, title], i) => {
      const other = SETS[1 - i][0];
      const paths = [
        ...current.filter((c) => c.key === key && c.action.value === 'keep'),
        ...current.filter((c) => c.key === other && c.action.value === 'move'),
      ].map((c) => c.path);
      const files = [...form.elements[key].files];
      if (paths.length + files.length > 3) throw new Error(`${title}: tối đa 3, hãy chọn "Gỡ" ảnh muốn thay.`);
      return { key, paths, files };
    });
    return { removed: removed.map((c) => c.path), result };
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    button.disabled = true;
    try {
      await lookup;
      if (badCode) throw new Error('Plus Code chưa dùng được, hãy sửa lại hoặc kéo ghim.');
      const row = changes();
      const { removed, result } = plan();
      if (!Object.keys(row).length && !removed.length && !result.some((r) => r.files.length)) {
        return say('Chưa có gì thay đổi.');
      }
      say('Đang gửi…');
      const user = await ensureUser();
      for (const { key, paths, files } of result) {
        const uploaded = await uploadPhotos(user.id, files);
        if (admin) {
          const next = [...paths, ...uploaded];
          if (next.join() !== (p[key] || []).join()) row[key] = next;
        }
        else if (uploaded.length) row[key] = uploaded;
      }
      if (admin) {
        // RLS chặn thì không báo lỗi mà trả về 0 dòng.
        const { data, error } = await db.from('places').update(row).eq('id', p.id).select('id');
        if (error) throw error;
        if (!data.length) throw new Error('Không có quyền sửa, hãy đăng nhập lại.');
        await dropUnusedPhotos(removed);
        say('✅ Đã lưu.');
        await onSaved?.(p.id);
        dispatchEvent(new CustomEvent('app:submitted', { detail: '✅ Đã lưu.' }));
      } else {
        if (removed.length) row.remove_photos = removed;
        const { error } = await db.from('suggestions').insert({ place_id: p.id, ...row });
        if (error) throw error;
        form.reset();
        if (moved) pin.setLatLng([p.lat, p.lng]);
        moved = false;
        say('✅ Đã gửi! Sẽ hiện sau khi admin duyệt.');
        dispatchEvent(new CustomEvent('app:submitted', { detail: '✅ Đã gửi! Sẽ hiện sau khi admin duyệt.' }));
      }
    } catch (e) {
      say(`Chưa được: ${e.message}`);
    } finally {
      button.disabled = false;
    }
  });
  return box;
}
