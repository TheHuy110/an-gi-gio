-- Đổi email bên dưới thành email admin của bạn rồi chạy (sau schema.sql).
insert into public.admins (user_id)
select id from auth.users where email = 'EMAIL_CUA_BAN@example.com'
on conflict do nothing;

-- Phải ra 1 dòng. Nếu 0 dòng: email chưa đúng.
select u.email from public.admins a join auth.users u on u.id = a.user_id;
