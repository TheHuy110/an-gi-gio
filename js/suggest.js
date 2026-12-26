// Đoán loại và tag từ tên quán + món bằng từ khóa. Chỉ là gợi ý, người dùng sửa được.
import { TAGS } from './config.js';

const words = (s) => ` ${s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
const bare = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
// Chữ gõ không dấu thì so không dấu; có dấu thì so đúng dấu (bò khác bơ, cá khác cà).
const matcher = (text) => {
  const hay = words(text);
  const noMarks = hay === bare(hay);
  return (list) => list.split(',').some((k) => hay.includes(` ${noMarks ? bare(k) : k} `));
};

// Xét từ trên xuống, khớp dòng đầu tiên. Cụm cụ thể đứng trước từ chung.
const TYPE_RULES = [
  ['chay', 'Món chay'],
  ['lẩu', 'Món lẩu'],
  ['nhậu,quán ốc,ốc,bia,beer', 'Món nhậu / Tụ tập'],
  ['bún trộn,bún chả,bún đậu,bún thịt nướng,mì trộn,mì khô,mì quảng,phở trộn,phở cuốn,hủ tiếu khô,bánh mì,bánh mỳ,cơm,xôi,gỏi cuốn,bánh xèo,bánh cuốn,sushi,pizza,pasta,spaghetti,bít tết,kimbap', 'Món khô / Cơm / Bún trộn'],
  ['cà phê,cafe,café,coffee,trà sữa,trà,sinh tố,nước ép', 'Đồ uống'],
  ['chè,kem,ăn vặt,tráng miệng,bánh tráng,cá viên,xiên,bánh flan,tokbokki,tteokbokki', 'Món ăn vặt / Chè'],
  ['phở,bún,hủ tiếu,hủ tíu,mì,miến,cháo,bánh canh,bánh đa,súp,ramen,udon', 'Món nước'],
  ['nướng,bbq,hải sản', 'Món nhậu / Tụ tập'],
  ['bánh', 'Món khô / Cơm / Bún trộn'],
  ['karaoke,bowling,billiards,bida,khu vui chơi', 'Chơi'],
];
const TAG_RULES = {
  'Bò': 'bò,beefsteak,bít tết',
  'Heo': 'heo,lợn,cơm tấm,ba rọi',
  'Gà / Vịt': 'gà,vịt',
  'Hải sản': 'hải sản,ốc,tôm,cua,ghẹ,mực,cá',
  'Bắc': 'hà nội,miền bắc',
  'Trung': 'huế,miền trung,mì quảng',
  'Nam': 'nam bộ,miền nam,miền tây',
  'Hoa': 'người hoa,dimsum,dim sum,há cảo,sủi cảo',
  'Thái': 'thái lan,lẩu thái,kiểu thái,tom yum,tomyum',
  'Nhật': 'nhật,sushi,sashimi,ramen,udon',
  'Hàn': 'hàn quốc,tokbokki,tteokbokki,kimbap,gimbap,kimchi,kim chi',
  'Âu': 'pizza,pasta,spaghetti,steak,beefsteak,bít tết',
  'Cuốn / Chấm': 'cuốn',
  'Nướng': 'nướng,bbq',
  'Gia đình': 'gia đình,cơm nhà,cơm niêu',
};

export function suggest(name, dishes = []) {
  // Tên quán được ưu tiên, rồi mới đến từng món.
  let type = '';
  for (const text of [name, ...dishes]) {
    const has = matcher(text);
    type = TYPE_RULES.find(([list]) => has(list))?.[1] || '';
    if (type) break;
  }
  const checks = [name, ...dishes].map(matcher);
  const tags = Object.values(TAGS).flat().filter((tag) => checks.some((has) => has(TAG_RULES[tag])));
  return { type, tags };
}
