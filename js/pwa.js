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
const snapshot = async () => new Map(await Promise.all(files().map(async (f) => [f, await read(f)])));
addEventListener('load', async () => { loaded = await snapshot(); });

// Đang nhập form hoặc đang mở hộp thoại thì để yên; lần mở trang sau tự có bản mới.
const busy = () => [...document.querySelectorAll('form, dialog[open]')].some((e) => e.getClientRects().length);

document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !loaded || busy()) return;
  const changed = await Promise.all([...loaded].map(async ([file, old]) => {
    const now = await read(file);
    return Boolean(old && now && now !== old);
  }));
  if (!changed.includes(true)) return;
  if (!busy()) location.reload();
});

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
