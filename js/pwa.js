// Cài như ứng dụng và tự cập nhật.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});

// --- Tự cập nhật khi mở lại ứng dụng đang chạy nền ---
// So nội dung file, không so giờ sửa trên máy chủ (mỗi lần đăng có thể đổi giờ dù file y nguyên).
const read = async (url) => {
  try {
    const res = await fetch(url, { cache: 'no-store' });
    return res.ok ? await res.text() : null;
  } catch { return null; }
};
// Trang hiện tại và mọi file JS/CSS của nó, không cần liệt kê tay.
const files = () => [...new Set([location.pathname, ...performance.getEntriesByType('resource')
  .map((r) => new URL(r.name))
  .filter((u) => u.origin === location.origin && /\.(js|css)$/.test(u.pathname))
  .map((u) => u.pathname)])];

let loaded;
let stale = false;
const snapshot = async () => new Map(await Promise.all(files().map(async (f) => [f, await read(f)])));
addEventListener('load', async () => { loaded = await snapshot(); });

// Đang nhập form hoặc đang mở hộp thoại thì để yên.
const busy = () => [...document.querySelectorAll('form, dialog[open]')].some((e) => e.getClientRects().length);

const button = Object.assign(document.createElement('button'), { type: 'button', className: 'toast', textContent: '🔄 Cập nhật', hidden: true });
document.body.append(button);
const showButton = () => { button.hidden = !stale || busy(); };
document.addEventListener('close', showButton, true); // đóng hộp thoại
document.addEventListener('click', () => setTimeout(showButton));

async function check() {
  if (!stale && loaded) {
    const changed = await Promise.all([...loaded].map(async ([file, old]) => {
      const now = await read(file);
      return Boolean(old && now && now !== old);
    }));
    stale = changed.includes(true);
  }
  showButton();
  return stale;
}

// Tải lại hẳn: lấy mới mọi file (bỏ qua bộ đệm của trình duyệt) rồi mới reload.
async function refresh() {
  await Promise.all([...loaded.keys()].map((f) => fetch(f, { cache: 'reload' }).catch(() => {})));
  location.reload();
}
button.onclick = refresh;

// Kiểm tra định kỳ chỉ hiện nút; tự tải lại khi quay lại ứng dụng hoặc vừa gửi xong.
setInterval(() => { if (document.visibilityState === 'visible') check(); }, 10 * 60 * 1000);
const comeBack = async () => { if (await check() && !busy()) refresh(); };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') comeBack(); });
addEventListener('pageshow', (e) => { if (e.persisted) comeBack(); });

// Gửi xong: có bản mới thì tải lại, rồi báo lại lời nhắn để người dùng biết đã gửi.
addEventListener('app:submitted', async ({ detail }) => {
  let typing = false;
  const touched = () => { typing = true; };
  document.addEventListener('input', touched);
  const update = await check();
  document.removeEventListener('input', touched);
  if (!update || typing) return;
  try { sessionStorage.setItem('flash', detail); } catch { /* vẫn tải lại */ }
  refresh();
});
try {
  const message = sessionStorage.getItem('flash');
  if (message) {
    sessionStorage.removeItem('flash');
    const note = Object.assign(document.createElement('p'), { className: 'toast', role: 'status', textContent: message });
    document.body.append(note);
    setTimeout(() => note.remove(), 6000);
  }
} catch { /* trình duyệt chặn lưu */ }

// --- Nút cài ứng dụng ---
const install = document.getElementById('install');
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
if (install && !installed) {
  let prompt;
  install.hidden = false;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; });
  addEventListener('appinstalled', () => { install.hidden = true; });
  install.onclick = async () => {
    if (prompt) {
      prompt.prompt();
      prompt = null;
      return;
    }
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    alert(ios
      ? 'Mở trang này bằng Safari, bấm nút Chia sẻ (ô vuông có mũi tên), rồi chọn "Thêm vào MH chính".'
      : 'Mở trang này bằng Chrome, bấm menu ⋮, rồi chọn "Cài đặt ứng dụng" hoặc "Thêm vào màn hình chính".');
  };
}
