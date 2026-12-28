// Hộp thoại cảnh báo ghim chưa chắc đúng, kèm cách lấy Plus Code.
import { el } from './common.js';

export const mapsSearchUrl = (name, address) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([name, address].filter(Boolean).join(', '))}`;

// onSubmit(text, say) trả về true thì đóng hộp thoại.
export function pinHelp({ mapsUrl, onSubmit }) {
  const input = el('input', { maxLength: 200, placeholder: 'QM7Q+56 Cau Ong Lanh, Ho Chi Minh', ariaLabel: 'Plus Code' });
  const status = el('p', { className: 'warn', role: 'status' });
  const say = (msg) => { status.textContent = msg; };
  const button = el('button', { type: 'submit', textContent: 'Lưu vị trí' });
  const dialog = el('dialog', { className: 'pin-help' });
  const form = el('form', {}, input, el('div', { className: 'row' }, button,
    el('button', { type: 'button', textContent: 'Để sau', onclick: () => dialog.close() })), status);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!input.value.trim()) return say('Hãy dán Plus Code.');
    button.disabled = true;
    say('Đang tìm vị trí…');
    try {
      if (await onSubmit(input.value.trim(), say)) dialog.close();
    } catch (e) {
      say(`Chưa được: ${e.message}`);
    } finally {
      button.disabled = false;
    }
  });
  dialog.append(
    el('h3', { textContent: '⚠️ Ghim này có thể chưa đúng' }),
    el('ol', {}, ...[
      'Bấm "Mở Google Maps".',
      'Kéo xuống mục About, bấm mũi tên cạnh địa chỉ.',
      'Chép dòng mã kiểu "QM7Q+56 Cau Ong Lanh, Ho Chi Minh".',
      'Quay lại đây, dán vào ô bên dưới.',
    ].map((textContent) => el('li', { textContent }))),
    el('img', { src: 'img/guide/plus-code.webp', alt: 'Plus Code nằm dưới địa chỉ, trong mục About của Google Maps', width: 600, height: 488 }),
    el('p', {}, el('a', { className: 'btn', href: mapsUrl, target: '_blank', rel: 'noopener', textContent: 'Mở Google Maps' })),
    form);
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}
