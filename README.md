# Ăn Gì Giờ
Lưu và gợi ý quán ăn ngon ở Việt Nam.

Ranh giới tỉnh thành: [geoBoundaries](https://www.geoboundaries.org) (CC BY).

Ranh giới quận: [geoBoundaries.org](https://www.geoboundaries.org) (CC BY 3.0 IGO).

## Cài đặt (một lần)
1. Supabase > SQL Editor: chạy `supabase/schema.sql`.
2. Authentication > Sign In / Providers: bật **Allow anonymous sign-ins**.
3. Authentication > Users: tạo tài khoản admin, rồi chạy `supabase/make_admin.sql` (nhớ đổi email).
4. Edge Functions > Deploy a new function (Via Editor): tên `expand-link`, dán `supabase/functions/expand-link/index.ts`, rồi **tắt Verify JWT**.
5. GitHub > Settings > Pages: Deploy from a branch, `main`, `/ (root)`.

Trang web: https://thehuy110.github.io/an-gi-gio/
