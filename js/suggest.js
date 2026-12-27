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
  ['lẩu,hotpot,hot pot', 'Món lẩu'],
  ['nhậu,quán ốc,ốc,bia,beer,pub,lai rai', 'Món nhậu / Tụ tập'],
  ['bún trộn,bún chả,bún đậu,bún thịt nướng,bún thịt xào,mì trộn,mì khô,mì xào,mỳ trộn,mỳ xào,mì quảng,mì ý,nui xào,phở trộn,phở cuốn,phở xào,hủ tiếu khô,hủ tiếu trộn,hủ tiếu xào,cao lầu,bánh mì,bánh mỳ,cơm,xôi,gỏi cuốn,nem cuốn,bánh xèo,bánh cuốn,bánh ướt,bánh hỏi,bánh bèo,bánh bột lọc,bánh nậm,bánh khọt,bánh căn,nem nướng,bò né,gà rán,kfc,lotteria,jollibee,burger,hamburger,sandwich,sushi,pizza,pasta,spaghetti,bít tết,beefsteak,kimbap,gimbap,bibimbap,dimsum,dim sum,há cảo', 'Món khô / Cơm / Bún trộn'],
  ['cà phê,cafe,café,coffee,trà sữa,milktea,milk tea,trà,tea,sinh tố,nước ép,nước mía,nước dừa,rau má,sữa đậu nành,matcha,juice,highlands,phúc long,starbucks,katinat', 'Đồ uống'],
  ['chè,kem,ăn vặt,tráng miệng,tàu hũ,tào phớ,sữa chua,yaourt,rau câu,bingsu,bánh flan,bánh ngọt,bánh su,bakery,donut,bánh tráng,cá viên,xiên,xúc xích,khoai tây chiên,hột vịt lộn,trứng vịt lộn,phá lấu,bột chiên,tokbokki,tteokbokki,takoyaki', 'Món ăn vặt / Chè'],
  ['phở,bún,hủ tiếu,hủ tíu,mì,mỳ,miến,cháo,bánh canh,bánh đa,súp,canh,hoành thánh,sủi cảo,bò kho,cà ri,nui,ramen,udon', 'Món nước'],
  ['nướng,bbq,yakiniku,hải sản,seafood', 'Món nhậu / Tụ tập'],
  ['bánh', 'Món khô / Cơm / Bún trộn'],
  ['karaoke,bowling,billiards,billiard,bida,khu vui chơi,game,escape room,công viên,rạp phim,cinema,pickleball,cầu lông,hồ bơi', 'Chơi'],
];
const TAG_RULES = {
  'Chay': 'chay,vegan,vegetarian',
  'Bò': 'bò,beefsteak,bít tết',
  'Heo': 'heo,lợn,cơm tấm,ba rọi,xá xíu,chả lụa',
  'Gà / Vịt': 'gà,vịt,chicken,kfc',
  'Hải sản': 'hải sản,seafood,ốc,tôm,cua,ghẹ,mực,cá,nghêu,hàu,bạch tuộc,lươn',
  'Bắc': 'hà nội,miền bắc,bún chả,bún đậu',
  'Trung': 'huế,đà nẵng,hội an,miền trung,mì quảng,cao lầu,bánh bèo,bánh bột lọc,bánh nậm',
  'Nam': 'nam bộ,miền nam,miền tây,cơm tấm,bánh khọt',
  'Hoa': 'người hoa,dimsum,dim sum,há cảo,sủi cảo,hoành thánh,xá xíu,vịt tiềm',
  'Thái': 'thái lan,lẩu thái,kiểu thái,tom yum,tomyum,pad thai,somtum',
  'Nhật': 'nhật,tokyo,sushi,sashimi,ramen,udon,takoyaki,yakiniku',
  'Hàn': 'hàn quốc,korea,korean,seoul,tokbokki,tteokbokki,kimbap,gimbap,bibimbap,kimchi,kim chi,mì cay',
  'Âu': 'pizza,pasta,spaghetti,mì ý,steak,beefsteak,bít tết,burger,hamburger',
  'Cuốn / Chấm': 'cuốn,chấm',
  'Nướng/Rán': 'nướng,rán,chiên,bbq,yakiniku',
  'Buffet': 'buffet,búp phê',
  'Gia đình': 'gia đình,cơm nhà,cơm niêu,cơm quê,bếp nhà',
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
