// Nền bản đồ: vector OpenFreeMap (ẩn icon). Mạng yếu, máy yếu hoặc tải lỗi/chậm thì dùng ảnh OpenStreetMap.
// Mở trang với ?map=osm để ép dùng bản thường khi cần kiểm tra.
const STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const HIDDEN = ['poi', 'housenumber', 'mountain_peak', 'aerodrome_label'];
const LIBS = [
  'https://cdn.jsdelivr.net/npm/maplibre-gl@5/dist/maplibre-gl.js',
  'https://cdn.jsdelivr.net/npm/@maplibre/maplibre-gl-leaflet@0.1.4/leaflet-maplibre-gl.js',
];
const TIMEOUT = 4500;

const forceOsm = new URLSearchParams(location.search).get('map') === 'osm';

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

export async function addBasemap(map) {
  if (forceOsm || weakDevice()) return void osmLayer().addTo(map);

  let layer = null;
  let gaveUp = false; // đã bỏ bản vector thì không gắn nó vào nữa
  let timer;
  try {
    await Promise.race([
      vectorLayer(map, () => gaveUp, (added) => { layer = added; }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT); }),
    ]);
  } catch {
    gaveUp = true;
    if (layer) map.removeLayer(layer);
    osmLayer().addTo(map);
  } finally {
    clearTimeout(timer);
  }
}
