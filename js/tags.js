// Nhóm ô chọn tag, dùng cho form thêm / sửa và bộ lọc.
import { el } from './common.js';
import { TAGS, tagText } from './config.js';

export function tagField(container, current = []) {
  container.classList.add('tags');
  container.append(...Object.entries(TAGS).map(([title, tags]) => el('fieldset', {}, el('legend', { textContent: title }),
    ...tags.map((tag) => el('label', {},
      el('input', { type: 'checkbox', value: tag, checked: current.includes(tag), defaultChecked: current.includes(tag) }), tagText(tag))))));
  const boxes = [...container.querySelectorAll('input')];
  return {
    get: () => boxes.filter((b) => b.checked).map((b) => b.value),
    set: (tags) => boxes.forEach((b) => { b.checked = tags.includes(b.value); }),
  };
}
