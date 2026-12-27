// Nền bản đồ. Mặc định là ảnh OpenStreetMap. Bản vector (OpenFreeMap, ẩn icon) đang thử nghiệm:
// mở trang với ?map=vector để bật, ?map=osm để tắt. Mạng yếu, máy yếu hoặc tải lỗi thì quay về OSM.
const STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const HIDDEN = ['poi', 'housenumber', 'mountain_peak', 'aerodrome_label'];
const LIBS = [
  'https://cdn.jsdelivr.net/npm/maplibre-gl@5/dist/maplibre-gl.js',
  'https://cdn.jsdelivr.net/npm/@maplibre/maplibre-gl-leaflet@0.1.4/leaflet-maplibre-gl.js',
];
const TIMEOUT = 4500;

const param = new URLSearchParams(location.search).get('map');
if (param === 'vector' || param === 'osm') localStorage.setItem('map-test', param);
const testing = param === 'vector' || localStorage.getItem('map-test') !== null;

const osmLayer = () => L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
});

function weakDevice() {
  const net = navigator.connection; // Safari/iPhone không có, khi đó chỉ dựa vào thời gian tải
  if (net?.saveData || /2g|3g/.test(net?.effectiveType || '')) return true;
  if (navigator.deviceMemory <= 2) return true;
  return !document.createElement('canvas').getContext('webgl2');
}

const loaded = {};
const loadScript = (src) => (loaded[src] ||= new Promise((resolve, reject) => {
  const script = Object.assign(document.createElement('script'), { src, onload: resolve });
  script.onerror = () => { delete loaded[src]; script.remove(); reject(new Error(src)); };
  document.head.append(script);
}));

// onAdd nhận lớp ngay khi gắn vào bản đồ để còn gỡ được nếu tải dở.
async function vectorLayer(map, isStale, onAdd) {
  if (!document.querySelector('link[data-maplibre]')) {
    const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: LIBS[0].replace(/js$/, 'css') });
    css.dataset.maplibre = '';
    document.head.append(css);
  }
  const [style] = await Promise.all([
    fetch(STYLE).then((res) => (res.ok ? res.json() : Promise.reject(new Error(res.status)))),
    loadScript(LIBS[0]).then(() => loadScript(LIBS[1])),
  ]);
  style.layers = style.layers.filter((layer) => !HIDDEN.includes(layer['source-layer']));
  if (isStale()) return;
  const layer = L.maplibreGL({
    style,
    attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  onAdd(layer);
  await new Promise((resolve) => layer.getMaplibreMap().once('load', resolve));
}

export function addBasemap(map) {
  if (!testing) return void osmLayer().addTo(map);

  let current = null;
  let turn = 0; // bỏ qua kết quả của lần chọn cũ
  let button;

  const drop = () => { if (current) map.removeLayer(current); current = null; };
  const useOsm = (note = '') => {
    turn += 1;
    drop();
    current = osmLayer().addTo(map);
    button.textContent = `Bản đồ: thường${note}`;
  };
  const useVector = async () => {
    const mine = ++turn;
    drop();
    button.textContent = 'Đang tải bản đồ mới…';
    const started = performance.now();
    let timer;
    try {
      await Promise.race([
        vectorLayer(map, () => mine !== turn, (layer) => { current = layer; }),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT); }),
      ]);
      if (mine === turn) button.textContent = `Bản đồ: mới (${((performance.now() - started) / 1000).toFixed(1)}s)`;
    } catch {
      if (mine === turn) useOsm(' (bản mới tải chậm/lỗi)');
    } finally {
      clearTimeout(timer);
    }
  };

  const control = L.control({ position: 'topright' });
  control.onAdd = () => {
    button = L.DomUtil.create('button', 'leaflet-bar');
    button.type = 'button';
    button.style.cssText = 'padding:6px 10px;background:#fff;color:#222;font:13px sans-serif;cursor:pointer';
    L.DomEvent.disableClickPropagation(button);
    button.onclick = () => {
      const next = current?.getMaplibreMap || button.textContent.startsWith('Đang tải') ? 'osm' : 'vector';
      localStorage.setItem('map-test', next);
      if (next === 'osm') useOsm(); else useVector();
    };
    return button;
  };
  control.addTo(map);

  if (localStorage.getItem('map-test') === 'osm') useOsm();
  else if (weakDevice()) useOsm(' (mạng/máy yếu)');
  else useVector();
}
