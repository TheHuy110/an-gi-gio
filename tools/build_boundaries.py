"""Tạo js/boundaries.js từ geoBoundaries VNM ADM2 (ranh giới quận 2020, CC BY 3.0 IGO).
Chạy: python tools/build_boundaries.py <đường dẫn geoBoundaries-VNM-ADM2.geojson>"""
import json, re, sys, unicodedata
from pathlib import Path

root = Path(__file__).resolve().parent.parent
config = (root / 'js/config.js').read_text(encoding='utf-8')
names = re.findall(r"'([^']+)'", config.split('DISTRICTS = [')[1].split(']')[0])

def key(text):
    text = unicodedata.normalize('NFD', text.lower().replace('đ', 'd'))
    return re.sub(r'[^a-z0-9]', '', text)

districts = {key(n): n for n in names}

shapes = []
for f in json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))['features']:
    name = districts.get(key(f['properties']['shapeName']))
    geo = f['geometry']
    polygons = geo['coordinates'] if geo['type'] == 'MultiPolygon' else [geo['coordinates']]
    lng, lat = polygons[0][0][0]
    # Tỉnh khác cũng có quận/huyện trùng tên (Tân Phú, Bình Tân…): chỉ lấy vùng quanh TP.HCM.
    if name and 106.3 < lng < 107.1 and 10.3 < lat < 11.2:
        shapes.append([name, [[[[round(x, 5), round(y, 5)] for x, y in ring] for ring in p] for p in polygons]])

assert {s[0] for s in shapes} == set(names), set(names) ^ {s[0] for s in shapes}
(root / 'js/boundaries.js').write_text(
    '// Tạo bởi tools/build_boundaries.py từ geoBoundaries.org (CC BY 3.0 IGO). Không sửa tay.\n'
    f"export const SHAPES = {json.dumps(shapes, ensure_ascii=False, separators=(',', ':'))};\n", encoding='utf-8')
print(len(shapes), 'shapes')
