// Cài như ứng dụng và tự cập nhật.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});

// --- Tự cập nhật khi mở lại ứng dụng đang chạy nền ---
const stamp = async (url) => {
  try {
    const res = await fetch(url, { method: 'HEAD', cache: 'no-store' });
    return res.ok ? res.headers.get('etag') || res.headers.get('last-modified') : null;
  } catch { return null; }
};
// Trang hiện tại và mọi file JS/CSS của nó, không cần liệt kê tay.
const files = () => [...new Set([location.pathname, ...performance.getEntriesByType('resource')
  .map((r) => new URL(r.name))
  .filter((u) => u.origin === location.origin && /\.(js|css)$/.test(u.pathname))
  .map((u) => u.pathname)])];

let loaded;
const snapshot = async () => new Map(await Promise.all(files().map(async (f) => [f, await stamp(f)])));
addEventListener('load', async () => { loaded = await snapshot(); });

// Đang nhập form hoặc đang xem chi tiết quán thì không tự tải lại, chỉ mời.
const busy = () => [...document.querySelectorAll('form, dialog[open]')].some((e) => e.getClientRects().length);

function offerReload() {
  if (document.getElementById('update')) return;
  const button = Object.assign(document.createElement('button'), { id: 'update', type: 'button', className: 'update', textContent: '🔄 Có bản mới — bấm để cập nhật' });
  button.onclick = () => location.reload();
  document.body.append(button);
}

document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !loaded) return;
  const changed = await Promise.all([...loaded].map(async ([file, old]) => {
    const now = await stamp(file);
    return Boolean(old && now && now !== old);
  }));
  if (!changed.includes(true)) return;
  if (busy()) offerReload();
  else location.reload();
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
