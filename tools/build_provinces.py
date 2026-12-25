"""Tạo js/province-shapes.js từ geoBoundaries VNM ADM1 (63 tỉnh thành cũ, CC BY).
Chạy: python tools/build_provinces.py <đường dẫn geoBoundaries-VNM-ADM1_simplified.geojson>"""
import json, re, sys, unicodedata
from pathlib import Path

root = Path(__file__).resolve().parent.parent
source = (root / 'js/provinces.js').read_text(encoding='utf-8')
table = source.split('export const MERGED = {')[1].split('};')[0]
names = [n for group in re.findall(r"\[([^\]]*)\]", table) for n in re.findall(r"'([^']+)'", group)]


def key(text):
    text = unicodedata.normalize('NFD', text.lower().replace('đ', 'd'))
    text = re.sub(r'[^a-z0-9]', '', text)
    return re.sub(r'^(tinh|thanhpho|tp)|(city|province)$', '', text)


wanted = {key(n): n for n in names}
wanted |= {'condao': 'Bà Rịa - Vũng Tàu', 'thuathienhue': 'Huế', 'hochiminh': 'Hồ Chí Minh', 'bariavungtau': 'Bà Rịa - Vũng Tàu'}

merged = {}
for f in json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))['features']:
    name = wanted[key(f['properties']['shapeName'])]
    geo = f['geometry']
    polygons = geo['coordinates'] if geo['type'] == 'MultiPolygon' else [geo['coordinates']]
    merged.setdefault(name, []).extend([[[round(x, 4), round(y, 4)] for x, y in ring] for ring in p] for p in polygons)
shapes = [[name, polygons] for name, polygons in merged.items()]

found = [s[0] for s in shapes]
assert len(found) == 63 and set(found) == set(names), set(names) ^ set(found)
(root / 'js/province-shapes.js').write_text(
    '// Tạo bởi tools/build_provinces.py từ geoBoundaries.org (CC BY). Không sửa tay.\n'
    f"export const SHAPES = {json.dumps(shapes, ensure_ascii=False, separators=(',', ':'))};\n", encoding='utf-8')
print(len(shapes), 'shapes')
