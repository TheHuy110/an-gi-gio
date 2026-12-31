// Giờ mở cửa: tối đa 2 đợt (quán nghỉ trưa). Không import gì để chạy thử được bằng node.
const KEYS = [['open_time', 'close_time'], ['open_time2', 'close_time2']];
const short = (t) => (t ? t.slice(0, 5) : '');

export const hasHours = (p) => Boolean(p.open_time && p.close_time);
const periods = (p) => KEYS.filter(([a, b]) => p[a] && p[b]).map(([a, b]) => [short(p[a]), short(p[b])]);

export function hoursText(p) {
  if (!hasHours(p)) return 'Chưa rõ giờ';
  if (p.open_time === p.close_time) return 'Mở 24 giờ';
  return periods(p).map(([a, b]) => `${a} – ${b}`).join(', ');
}

// Chưa rõ giờ thì coi như đang mở (kèm cảnh báo hoursWarning).
export function isOpenNow(p, date = new Date()) {
  if (!hasHours(p)) return true;
  const now = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
  return periods(p).some(([open, close]) => {
    if (open === close) return true; // mở 24 giờ
    return open < close ? now >= open && now < close : now >= open || now < close;
  });
}

// "7" + "" → 07:00, "14" + "3" → 14:30, phút 2 số giữ nguyên. Cả hai trống → '', sai → null.
export function parseTime(hour, minute) {
  if (!hour && !minute) return '';
  if (!/^\d{1,2}$/.test(hour) || !/^\d{0,2}$/.test(minute)) return null;
  const h = hour.padStart(2, '0');
  const m = minute.padEnd(2, '0');
  return h < '24' && m < '60' ? `${h}:${m}` : null;
}

const node = (tag, props, ...children) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...children);
  return n;
};

function timeBox(title, value) {
  const [h = '', m = ''] = value ? value.split(':') : [];
  const part = (name, v, placeholder) => node('input', {
    type: 'text', inputMode: 'numeric', maxLength: 2, placeholder, defaultValue: v, ariaLabel: `${title}: ${name}`,
  });
  const hour = part('giờ', h, 'giờ');
  const minute = part('phút', m, '00');
  // Gõ xong giờ (2 số, hoặc 1 số từ 3 đến 9) thì nhảy sang ô phút.
  hour.addEventListener('input', () => { if (/^(\d\d|[3-9])$/.test(hour.value)) minute.focus(); });
  hour.addEventListener('focus', () => hour.select());
  minute.addEventListener('focus', () => minute.select());
  minute.addEventListener('blur', () => { if (/^\d$/.test(minute.value)) minute.value += '0'; });
  return {
    node: node('div', { className: 'time' }, node('span', { textContent: title }), node('div', {}, hour, ':', minute)),
    read: () => parseTime(hour.value.trim(), minute.value.trim()),
    clear: () => { hour.value = minute.value = ''; },
    used: () => Boolean(hour.defaultValue),
  };
}

export function hoursField(container, p = {}) {
  const rows = KEYS.map(([a, b]) => [timeBox('Mở cửa', short(p[a])), timeBox('Đóng cửa', short(p[b]))]);
  const [first, second] = rows.map((boxes) => node('div', { className: 'row' }, ...boxes.map((x) => x.node)));
  const add = node('button', { type: 'button', textContent: '+ Thêm đợt (nghỉ trưa)' });
  const remove = node('button', { type: 'button', textContent: '✕', ariaLabel: 'Bỏ đợt 2' });
  second.append(remove);
  const show = (on) => { second.hidden = !on; add.hidden = on; };
  add.onclick = () => show(true);
  remove.onclick = () => { rows[1].forEach((x) => x.clear()); show(false); };
  show(rows[1][0].used());
  container.append(first, second, add,
    node('p', { className: 'meta', textContent: 'Giờ 24h (2 giờ chiều = 14). Phút để trống là 00, gõ 3 là 30. Mở 24 giờ: giờ mở và đóng giống nhau.' }));
  container.closest('form')?.addEventListener('reset', () => show(rows[1][0].used()));

  return {
    // Trả về đủ 4 cột; trống là null. Nhập sai thì ném lỗi.
    get() {
      const out = {};
      rows.forEach((boxes, i) => {
        const [open, close] = boxes.map((x) => x.read());
        if (open === null || close === null) throw new Error('Giờ chưa đúng: giờ 0–23, phút 00–59.');
        if (!open !== !close) throw new Error('Nhập cả giờ mở và giờ đóng.');
        out[KEYS[i][0]] = open || null;
        out[KEYS[i][1]] = close || null;
      });
      if (out.open_time2 && !out.open_time) throw new Error('Nhập đợt 1 trước đợt 2.');
      return out;
    },
  };
}
