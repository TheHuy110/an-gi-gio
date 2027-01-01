// Điểm quán: tóm tắt, chi tiết từng tiêu chí và form chấm bằng câu ví dụ.
import { el } from './common.js';
import { CRITERIA } from './config.js';

export const score = (p) => {
  if (!p.rating_count) return 'Chưa có đánh giá';
  const few = p.rating_count < p.min_ratings;
  return `★ ${p.rating.toFixed(1)}/10 (${few ? `${p.rating_count}/${p.min_ratings} lượt` : p.rating_count})`;
};

function summary(p) {
  return el('div', {},
    el('p', {}, el('strong', { textContent: score(p) })),
    p.rating_count ? el('ul', { className: 'scores' }, ...Object.entries(CRITERIA).map(([key, [title, examples]]) =>
      el('li', {}, el('span', { textContent: `${title}: ${examples[Math.floor(p[key]) - 1]}` }), el('strong', { textContent: p[key].toFixed(1) })))) : null,
    p.rating_count < p.min_ratings ? el('p', { className: 'warn', textContent: `Chưa đủ đánh giá để chính xác (${p.rating_count}/${p.min_ratings}). Ăn thử rồi chấm điểm nhé!` }) : null,
    p.hidden ? el('p', { className: 'warn', textContent: 'Quán đang ẩn khỏi trang chính vì điểm dưới 5.' }) : null);
}

// mine: điểm trình duyệt này đã chấm (nếu có). onSave nhận { taste, price, space }.
export function ratingBox(p, mine, onSave) {
  // Thanh chưa chạm vào thì chưa tính, để không ai vô tình gửi điểm ở giữa.
  const touched = new Set();
  const fields = Object.entries(CRITERIA).map(([key, [title, examples]]) => {
    const input = el('input', { type: 'range', name: key, min: 1, max: 10, step: 1, ariaLabel: title });
    input.value = mine?.[key] ?? 5;
    const text = el('output', {});
    const show = () => {
      text.textContent = touched.has(key) ? `${examples[input.value - 1]} (${input.value})` : 'Kéo để chấm';
      input.setAttribute('aria-valuetext', text.textContent);
    };
    const touch = () => { touched.add(key); error.textContent = ''; show(); };
    input.addEventListener('input', touch);
    input.addEventListener('click', touch); // chạm đúng nấc đang đứng vẫn tính
    if (mine?.[key]) touched.add(key);
    show();
    return el('fieldset', {}, el('legend', { textContent: title }), input, text);
  });
  const error = el('p', { className: 'warn' });
  const button = el('button', { type: 'submit', textContent: mine ? 'Cập nhật đánh giá' : 'Gửi đánh giá' });
  const form = el('form', { className: 'rate' }, ...fields, error, button);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (touched.size < fields.length) {
      error.textContent = 'Kéo đủ cả 3 thanh rồi gửi nhé.';
      return;
    }
    button.disabled = true;
    await onSave(Object.fromEntries(Object.keys(CRITERIA).map((key) => [key, Number(form.elements[key].value)])));
    button.disabled = false;
  });
  return el('div', {}, summary(p),
    el('details', {}, el('summary', { textContent: mine ? '✏️ Sửa đánh giá của bạn' : '⭐ Chấm điểm quán này' }), form));
}

// Ô còn trống, để mời người vừa chấm điểm bổ sung.
export const missingInfo = (p) => [
  [p.dishes?.length, 'món'], [p.dish_type, 'loại'], [p.address, 'địa chỉ'], [p.open_time && p.close_time, 'giờ mở cửa'],
  [p.dish_photos?.length, 'ảnh món'], [p.photos?.length, 'ảnh menu'],
].filter(([has]) => !has).map(([, name]) => name);
