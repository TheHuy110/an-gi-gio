// Khóa "publishable" được phép công khai; dữ liệu được bảo vệ bằng RLS trong supabase/schema.sql.
export const SUPABASE_URL = 'https://rceumtuawvdvsmgxzgvo.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_18oQU_3WlvuxJZBnIwEqDg_ofPGXh59';

// Loại quán: [emoji ghim, tên file ảnh trong img/types/, nhóm lớn]
export const TYPES = {
  'Cơm': ['🍚', 'com', 'an'],
  'Bún / Phở / Mì': ['🍜', 'bun-pho-mi', 'an'],
  'Bánh mì / Bánh': ['🥖', 'banh', 'an'],
  'Lẩu': ['🍲', 'lau', 'an'],
  'Nướng': ['🍖', 'nuong', 'an'],
  'Hải sản / Ốc': ['🦐', 'hai-san', 'an'],
  'Quán nhậu': ['🍻', 'nhau', 'uong'],
  'Chay': ['🥗', 'chay', 'an'],
  'Ăn vặt': ['🍢', 'an-vat', 'an'],
  'Chè / Tráng miệng': ['🍧', 'che', 'an'],
  'Cà phê / Trà sữa': ['🧋', 'ca-phe', 'uong'],
  'Món Nhật': ['🍣', 'nhat', 'an'],
  'Món Hàn': ['🥘', 'han', 'an'],
  'Món Âu': ['🍝', 'au', 'an'],
  'Chơi': ['🎡', 'choi', 'choi'],
  'Khác': ['🍽️', 'khac', 'an'],
};
export const DISH_TYPES = Object.keys(TYPES);
export const GROUPS = { an: '🍜 Ăn', uong: '🥤 Uống', choi: '🎡 Chơi' };
// Quán chưa rõ loại: không thuộc nhóm nào, chỉ hiện ở "Tất cả".
// Loại do người dùng đề xuất chưa được xếp nhóm.
export const typeInfo = (type) => TYPES[type] || [type ? '🍽️' : '📍', 'khac', null];

export const DISTRICTS = ['Quận 1', 'Quận 2', 'Quận 3', 'Quận 4', 'Quận 5', 'Quận 6', 'Quận 7', 'Quận 8', 'Quận 9',
  'Quận 10', 'Quận 11', 'Quận 12', 'Bình Tân', 'Bình Thạnh', 'Gò Vấp', 'Phú Nhuận', 'Tân Bình', 'Tân Phú',
  'Thủ Đức', 'Bình Chánh', 'Cần Giờ', 'Củ Chi', 'Hóc Môn', 'Nhà Bè'];

export const CENTER = [10.7769, 106.7009];
