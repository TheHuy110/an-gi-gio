// Khóa "publishable" được phép công khai; dữ liệu được bảo vệ bằng RLS trong supabase/schema.sql.
export const SUPABASE_URL = 'https://rceumtuawvdvsmgxzgvo.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_18oQU_3WlvuxJZBnIwEqDg_ofPGXh59';

// Loại quán (cố định, mỗi quán một loại): [emoji ghim, tên file ảnh trong img/types/, nhóm lớn]
export const TYPES = {
  'Món nước': ['🍜', 'bun-pho-mi', 'an'],
  'Món khô / Cơm / Bún trộn': ['🍚', 'com', 'an'],
  'Món lẩu': ['🍲', 'lau', 'an'],
  'Món chay': ['🥗', 'chay', 'an'],
  'Món ăn vặt / Chè': ['🍧', 'an-vat', 'an'],
  'Món nhậu / Tụ tập': ['🍻', 'nhau', 'uong'],
  'Đồ uống': ['🧋', 'ca-phe', 'uong'],
  'Chơi': ['🎡', 'choi', 'choi'],
};
export const DISH_TYPES = Object.keys(TYPES);
// Tag (cố định, chọn nhiều, không bắt buộc). Đổi danh sách thì đổi cả ràng buộc tags trong supabase/schema.sql.
export const TAGS = {
  'Nguyên liệu': ['Bò', 'Heo', 'Gà / Vịt', 'Hải sản', 'Chay'],
  'Ẩm thực': ['Bắc', 'Trung', 'Nam', 'Hoa', 'Thái', 'Nhật', 'Hàn', 'Âu'],
  'Kiểu': ['Cuốn / Chấm', 'Nướng/Rán', 'Buffet', 'Gia đình'],
};
export const TAG_EMOJI = {
  'Bò': '🐮', 'Heo': '🐷', 'Gà / Vịt': '🍗', 'Hải sản': '🦐', 'Chay': '🥦',
  'Bắc': '⛰️', 'Trung': '🏖️', 'Nam': '🌴', 'Hoa': '🥟', 'Thái': '🌶️', 'Nhật': '🍣', 'Hàn': '🥘', 'Âu': '🍝',
  'Cuốn / Chấm': '🌯', 'Nướng/Rán': '🔥', 'Buffet': '🍱', 'Gia đình': '🏠',
};
export const tagText = (tag) => `${TAG_EMOJI[tag] || ''} ${tag}`.trim();
export const GROUPS = { an: '🍜 Ăn', uong: '🥤 Uống', choi: '🎡 Chơi' };
// Quán chưa rõ loại: không thuộc nhóm nào, chỉ hiện ở "Tất cả".
export const typeInfo = (type) => TYPES[type] || ['📍', 'khac', null];
// Quán có tag Nướng/Rán luôn nằm trong "Ăn", kể cả khi loại thuộc nhóm khác (vd quán nhậu).
export const inGroup = (p, group) => typeInfo(p.dish_type)[2] === group || (group === 'an' && !!p.tags?.includes('Nướng/Rán'));

export const DISTRICTS = ['Quận 1', 'Quận 2', 'Quận 3', 'Quận 4', 'Quận 5', 'Quận 6', 'Quận 7', 'Quận 8', 'Quận 9',
  'Quận 10', 'Quận 11', 'Quận 12', 'Bình Tân', 'Bình Thạnh', 'Gò Vấp', 'Phú Nhuận', 'Tân Bình', 'Tân Phú',
  'Thủ Đức', 'Bình Chánh', 'Cần Giờ', 'Củ Chi', 'Hóc Môn', 'Nhà Bè'];

export const CENTER = [10.7769, 106.7009];

// Tiêu chí chấm điểm: kéo thanh trượt 1..10, mỗi nấc một câu ví dụ (câu thứ n = n điểm).
export const CRITERIA = {
  taste: ['😋 Ngon', ['Không nuốt nổi', 'Dở, không ăn hết', 'Hơi dở, ráng ăn cho xong', 'Tạm, không muốn quay lại', 'Bình thường, không có gì đặc biệt',
    'Ổn, tiện thì ghé', 'Khá ngon, có dịp sẽ ghé lại', 'Ngon, sẽ quay lại', 'Rất ngon, muốn ghé thường xuyên', 'Xuất sắc, phải rủ bạn đi ăn']],
  price: ['💰 Rẻ (so với chất lượng và khẩu phần)', ['Quá đắt, không đáng một xu', 'Chặt chém', 'Mắc, phải đắn đo', 'Hơi mắc', 'Nhỉnh hơn giá chung một chút',
    'Đúng giá', 'Thấp hơn mặt bằng chung một chút', 'Rẻ so với khẩu phần', 'Rất rẻ so với chất lượng', 'Rẻ bất ngờ, quá hời']],
  space: ['🪴 Không gian', ['Rất bẩn, không dám ngồi', 'Bẩn, khó chịu', 'Khá bừa, ngồi không thoải mái', 'Hơi bừa, chật hoặc nóng', 'Tạm được, còn hơi bất tiện',
    'Bình thường, ngồi được', 'Gọn gàng, khá dễ chịu', 'Sạch, mát, thoải mái', 'Không gian thoáng đãng, trang trí đẹp, dễ sống ảo', 'Rất sạch và đẹp, muốn ngồi lâu, decor theo mùa']],
};
