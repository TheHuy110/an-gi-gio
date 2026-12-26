// Ô "Loại": loại có sẵn + loại người dùng đề xuất. Loại mới được dùng chung khi quán chứa nó đã được duyệt.
import { db, el } from './common.js';
import { DISH_TYPES } from './config.js';

const NEW = '__new';

export async function approvedTypes() {
  const { data } = await db.from('places').select('dish_type').eq('status', 'approved').not('dish_type', 'is', null);
  return [...new Set([...DISH_TYPES, ...(data || []).map((p) => p.dish_type)])];
}

// Gắn vào một <select> trống; trả về hàm đọc giá trị đã chọn hoặc đã gõ.
export function typeField(select, current = '') {
  const input = el('input', { maxLength: 40, hidden: true, placeholder: 'Tên loại mới', ariaLabel: 'Tên loại mới' });
  let types = [];
  const fill = (values) => {
    const chosen = select.options.length ? select.value : current || '';
    types = [...new Set([...values, ...(current ? [current] : [])])]; // giữ loại đang chờ duyệt của quán này
    select.replaceChildren(new Option('— Chọn —', ''), ...types.map((v) => new Option(v)), new Option('➕ Đề xuất loại mới…', NEW));
    select.value = chosen;
  };
  fill(DISH_TYPES);
  approvedTypes().then(fill);
  select.after(input);
  select.addEventListener('change', () => { input.hidden = select.value !== NEW; if (!input.hidden) input.focus(); });
  select.form?.addEventListener('reset', () => { input.hidden = true; input.value = ''; });
  return () => {
    if (select.value !== NEW) return select.value;
    const typed = input.value.trim().replace(/\s+/g, ' ').normalize('NFC');
    // Gõ trùng loại đã có (khác hoa thường) thì dùng loại đó.
    return types.find((t) => t.toLocaleLowerCase('vi') === typed.toLocaleLowerCase('vi')) || typed;
  };
}
