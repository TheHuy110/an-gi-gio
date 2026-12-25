"""Tạo js/wards.js từ vietnamadminunits (MIT, https://github.com/tranngocminhhieu/vietnamadminunits).
Chạy: python tools/build_wards.py <đường dẫn converter_2025.json>"""
import json, re, sys, unicodedata
from collections import Counter
from pathlib import Path

root = Path(__file__).resolve().parent.parent
config = (root / 'js/config.js').read_text(encoding='utf-8')
names = re.findall(r"'([^']+)'", config.split('DISTRICTS = [')[1].split(']')[0])

def key(text):
    text = unicodedata.normalize('NFD', text.lower().replace('đ', 'd'))
    return re.sub(r'[^a-z0-9]', '', text)

districts = {key(n): n for n in names}
HCM = 'thanhphohochiminh'

def district_of(old):  # "thanhphohochiminh_quantanphu_phuongtanquy"
    province, district, ward = old.split('_')
    if province != HCM:
        return None, None
    name = districts.get(district) or districts.get(re.sub(r'^(quan|huyen|thanhpho)', '', district))
    return name, re.sub(r'^(phuong|xa|thitran)', '', ward)

data = json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))
votes = {}
def add(ward, district):
    if ward and district and not ward.isdigit():  # "Phường 1" có ở nhiều quận
        votes.setdefault(ward, Counter())[district] += 1

pairs = [(new, old) for new, olds in data['DICT_PROVINCE_WARD_NO_DIVIDED'][HCM].items() for old in olds]
pairs += [(t['newWardKey'], old) for old, targets in data['DICT_PROVINCE_WARD_DIVIDED'][HCM].items() for t in targets]
for new, old in pairs:
    district, old_ward = district_of(old)
    new_ward = re.sub(r'^(phuong|xa|dackhu)', '', new)
    add(new_ward, district)
    if old_ward != new_ward:
        add(old_ward, district)

# Trùng nhiều quận: lấy quận xuất hiện nhiều nhất, người dùng có thể sửa lại.
wards = {w: c.most_common(1)[0][0] for w, c in sorted(votes.items())}
(root / 'js/wards.js').write_text(
    '// Tạo bởi tools/build_wards.py từ vietnamadminunits (MIT, © tranngocminhhieu). Không sửa tay.\n'
    f'export const WARDS = {json.dumps(wards, ensure_ascii=False, separators=(",", ":"))};\n', encoding='utf-8')
print(len(wards), 'wards;', sum(len(c) > 1 for c in votes.values()), 'multi-district')
