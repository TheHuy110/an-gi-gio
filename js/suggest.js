// Ô "Bổ sung thông tin": chỉ hỏi những mục quán còn thiếu, admin duyệt rồi mới hiện.
import { db, ensureUser, el, uploadPhotos, splitDishes } from './common.js';
import { findMapsUrl, parseMapsUrl } from './gmaps.js';
import { guessDistrict } from './district.js';
import { DISH_TYPES, DISTRICTS } from './config.js';

const label = (text, input) => el('label', {}, text, input);
const input = (name, props) => el('input', { name, ...props });
const select = (name, values) => {
  const node = el('select', { name });
  node.append(new Option('— Chọn —', ''), ...values.map((v) => new Option(v)));
  return node;
};

export function suggestBox(p) {
  const fields = [
    !p.dishes?.length && p.dish_type !== 'Chơi' && label('Món (cách nhau bằng dấu phẩy)', input('dishes', { maxLength: 500 })),
    !p.dish_type && label('Loại', select('dish_type', DISH_TYPES)),
    !p.district && label('Quận', select('district', DISTRICTS)),
    !p.address && label('Địa chỉ', input('address', { maxLength: 200 })),
    !p.open_time && label('Mở cửa', input('open_time', { type: 'time' })),
    !p.open_time && label('Đóng cửa (24 giờ: giống giờ mở)', input('close_time', { type: 'time' })),
    !p.gmaps_url && label('Link Google Maps', input('gmaps', { maxLength: 2500 })),
    !p.photos.length && label('Ảnh (tối đa 3)', input('photos', { type: 'file', accept: 'image/*', multiple: true })),
  ].filter(Boolean);
  if (!fields.length) return null;

  const status = el('p', { role: 'status' });
  const button = el('button', { type: 'submit', textContent: 'Gửi bổ sung' });
  const form = el('form', {}, ...fields, button, status);
  // Gõ địa chỉ hoặc dán link đầy đủ thì tự chọn quận (không ghi đè quận người dùng chọn).
  form.addEventListener('input', (event) => {
    const { name, value } = event.target;
    const district = form.elements.district;
    if (!district || (district.value && district.value !== district.dataset.auto) || (name !== 'address' && name !== 'gmaps')) return;
    const link = name === 'gmaps' && findMapsUrl(value);
    district.value = district.dataset.auto = guessDistrict(name === 'address' ? value : (link && parseMapsUrl(link).address) || '');
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const value = (name) => form.elements[name]?.value.trim() || '';
    const say = (msg) => { status.textContent = msg; };
    const row = {};
    const dishes = splitDishes(value('dishes'));
    if (dishes.length > 15) return say('Tối đa 15 món.');
    if (dishes.length) row.dishes = dishes;
    for (const key of ['dish_type', 'district', 'address']) if (value(key)) row[key] = value(key);
    if (!value('open_time') !== !value('close_time')) return say('Nhập cả giờ mở và giờ đóng.');
    if (value('open_time')) Object.assign(row, { open_time: value('open_time'), close_time: value('close_time') });
    if (value('gmaps')) {
      row.gmaps_url = findMapsUrl(value('gmaps'));
      if (!row.gmaps_url) return say('Link Google Maps không hợp lệ.');
    }
    const files = [...(form.elements.photos?.files || [])];
    if (files.length > 3) return say('Tối đa 3 ảnh.');
    if (!files.length && !Object.keys(row).length) return say('Hãy điền ít nhất một mục.');

    button.disabled = true;
    say('Đang gửi…');
    try {
      const user = await ensureUser();
      if (files.length) row.photos = await uploadPhotos(user.id, files);
      const { error } = await db.from('suggestions').insert({ place_id: p.id, ...row });
      if (error) throw error;
      form.reset();
      say('✅ Đã gửi! Sẽ hiện sau khi admin duyệt.');
    } catch (e) {
      say(`Gửi chưa được: ${e.message}`);
    } finally {
      button.disabled = false;
    }
  });
  return el('details', {}, el('summary', { textContent: 'Bổ sung thông tin còn thiếu' }), form);
}
