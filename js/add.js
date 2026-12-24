import { db, ensureUser, makeMap, getPosition } from './common.js';
import { DISH_TYPES, DISTRICTS } from './config.js';

const form = document.getElementById('form');
const status = document.getElementById('status');
const fill = (select, values) => select.append(new Option('— Chọn —', ''), ...values.map((v) => new Option(v)));
fill(form.elements.dish_type, DISH_TYPES);
fill(form.elements.district, DISTRICTS);

const map = makeMap('map');
let pin = null;
function setPin(latlng) {
  if (pin) pin.setLatLng(latlng);
  else pin = L.marker(latlng, { draggable: true }).addTo(map);
}
map.on('click', (e) => setPin(e.latlng));
document.getElementById('locate').addEventListener('click', async () => {
  try {
    const here = await getPosition();
    setPin(here);
    map.setView(here, 17);
  } catch (e) { status.textContent = e.message; }
});

// Thu nhỏ ảnh trước khi tải lên để tiết kiệm dung lượng.
async function shrink(file) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Không xử lý được ảnh'))), 'image/jpeg', 0.75));
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const f = form.elements;
  const dishes = f.dishes.value.split(',').map((s) => s.trim()).filter(Boolean);
  const files = [...f.photos.files];
  const at = pin?.getLatLng();
  const fail = (msg) => { status.textContent = msg; };
  if (!f.name.value.trim() || !dishes.length) return fail('Hãy nhập tên quán và ít nhất một món.');
  if (dishes.length > 15) return fail('Tối đa 15 món.');
  if (!at) return fail('Hãy ghim vị trí quán trên bản đồ.');
  if (at.lat < 10.3 || at.lat > 11.2 || at.lng < 106.3 || at.lng > 107.1) return fail('Hiện chỉ nhận quán ở TP. Hồ Chí Minh.');
  if (files.length > 3) return fail('Tối đa 3 ảnh.');
  if (!f.open_time.value !== !f.close_time.value) return fail('Nhập cả giờ mở và giờ đóng, hoặc để trống cả hai.');

  const button = form.querySelector('[type=submit]');
  button.disabled = true;
  status.textContent = 'Đang gửi…';
  try {
    const user = await ensureUser();
    const photos = [];
    for (const file of files) {
      const path = `${user.id}/${crypto.randomUUID()}.jpg`;
      const { error } = await db.storage.from('photos').upload(path, await shrink(file), { contentType: 'image/jpeg' });
      if (error) throw error;
      photos.push(path);
    }
    const { error } = await db.from('places').insert({
      name: f.name.value.trim(), dishes, dish_type: f.dish_type.value, district: f.district.value,
      address: f.address.value.trim() || null, lat: at.lat, lng: at.lng,
      open_time: f.open_time.value || null, close_time: f.close_time.value || null, photos,
    });
    if (error) throw error;
    form.reset();
    pin.remove();
    pin = null;
    status.textContent = '✅ Đã gửi! Quán sẽ hiện sau khi admin duyệt.';
  } catch (e) {
    status.textContent = `Gửi chưa được: ${e.message}`;
  } finally {
    button.disabled = false;
  }
});
