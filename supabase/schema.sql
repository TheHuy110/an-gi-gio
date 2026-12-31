-- Ăn Gì Giờ: chạy toàn bộ file này trong Supabase > SQL Editor (chạy lại nhiều lần được).

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table if not exists public.places (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  dishes text[] not null check (cardinality(dishes) between 1 and 15 and char_length(array_to_string(dishes, ',')) <= 600),
  dish_type text not null check (char_length(dish_type) <= 40),
  district text not null check (char_length(district) <= 40),
  address text check (char_length(address) <= 200),
  lat double precision not null check (lat between 8 and 23.5),
  lng double precision not null check (lng between 102 and 117.5),
  open_time time,
  close_time time,
  photos text[] not null default '{}' check (cardinality(photos) <= 3 and array_to_string(photos, ',') ~ '^[0-9a-z,./-]*$'),
  status text not null default 'pending' check (status in ('pending', 'approved')),
  submitted_by uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.ratings (
  place_id uuid not null references public.places(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  stars smallint not null check (stars between 1 and 5),
  primary key (place_id, user_id)
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;

-- Chống spam: mỗi người tối đa 20 quán đang chờ duyệt.
create or replace function public.pending_count() returns bigint
language sql stable security definer set search_path = '' as
$$ select count(*) from public.places where submitted_by = auth.uid() and status in ('pending', 'rejected') $$;

-- Chỉ bắt buộc tên và vị trí; phần còn lại cộng đồng bổ sung dần.
alter table public.places alter column dishes drop not null;
alter table public.places alter column dish_type drop not null;
alter table public.places alter column district drop not null;
alter table public.places add column if not exists gmaps_url text;
alter table public.places drop constraint if exists places_gmaps_url_check;
alter table public.places add constraint places_gmaps_url_check check (char_length(gmaps_url) <= 2000
  and gmaps_url ~ '^https://(maps\.app\.goo\.gl/|goo\.gl/maps/|(www\.)?google\.com(\.vn)?/maps|maps\.google\.com(\.vn)?[/?])');

-- Ảnh món ăn thật, tách khỏi ảnh menu (cột photos).
alter table public.places add column if not exists dish_photos text[] not null default '{}';
alter table public.places drop constraint if exists places_dish_photos_check;
alter table public.places add constraint places_dish_photos_check
  check (cardinality(dish_photos) <= 3 and array_to_string(dish_photos, ',') ~ '^[0-9a-z,./-]*$');

-- Tag cố định (js/config.js).
alter table public.places add column if not exists tags text[] not null default '{}';

-- Đợt mở cửa thứ 2 (quán nghỉ trưa).
alter table public.places add column if not exists open_time2 time;
alter table public.places add column if not exists close_time2 time;
alter table public.places drop constraint if exists places_hours2;
alter table public.places add constraint places_hours2 check (
  (open_time2 is null) = (close_time2 is null) and (open_time2 is null or open_time is not null));

-- Thông tin người dùng sửa / bổ sung, chờ admin duyệt. Cột null = không đổi.
create table if not exists public.suggestions (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places(id) on delete cascade,
  dishes text[] check (cardinality(dishes) between 1 and 15 and char_length(array_to_string(dishes, ',')) <= 600),
  dish_type text check (char_length(dish_type) <= 40),
  district text check (char_length(district) <= 40),
  address text check (char_length(address) <= 200),
  open_time time,
  close_time time,
  gmaps_url text check (char_length(gmaps_url) <= 2000
    and gmaps_url ~ '^https://(maps\.app\.goo\.gl/|goo\.gl/maps/|(www\.)?google\.com(\.vn)?/maps|maps\.google\.com(\.vn)?[/?])'),
  photos text[] not null default '{}' check (cardinality(photos) <= 3 and array_to_string(photos, ',') ~ '^[0-9a-z,./-]*$'),
  submitted_by uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);

alter table public.suggestions add column if not exists name text check (char_length(name) between 1 and 120);
alter table public.suggestions add column if not exists lat double precision check (lat between 8 and 23.5);
alter table public.suggestions add column if not exists lng double precision check (lng between 102 and 117.5);
alter table public.suggestions add column if not exists dish_photos text[] not null default '{}'
  check (cardinality(dish_photos) <= 3 and array_to_string(dish_photos, ',') ~ '^[0-9a-z,./-]*$');
-- Ảnh đề nghị gỡ (ảnh menu hoặc ảnh món).
alter table public.suggestions add column if not exists remove_photos text[] not null default '{}'
  check (cardinality(remove_photos) <= 6);
alter table public.suggestions add column if not exists tags text[];
alter table public.suggestions drop constraint if exists suggestions_check; -- ràng buộc cũ
alter table public.suggestions drop constraint if exists suggestions_check1; -- ràng buộc "không rỗng" cũ
alter table public.suggestions drop constraint if exists suggestions_not_empty;
alter table public.suggestions drop constraint if exists suggestions_hours;
alter table public.suggestions add constraint suggestions_hours check ((open_time is null) = (close_time is null));
alter table public.suggestions add column if not exists open_time2 time;
alter table public.suggestions add column if not exists close_time2 time;
alter table public.suggestions drop constraint if exists suggestions_hours2;
alter table public.suggestions add constraint suggestions_hours2 check (
  (open_time2 is null) = (close_time2 is null) and (open_time2 is null or open_time is not null));

-- Chuyển loại cũ sang loại mới + tag. Chạy lại không đổi gì thêm.
create or replace function pg_temp.new_type(t text) returns text language sql immutable as
$$ select case
  when t in ('Bún / Phở / Mì', 'Món nước') then 'Món nước'
  when t in ('Cơm', 'Bánh mì / Bánh', 'Món Nhật', 'Món Hàn', 'Món Âu', 'Món khô / Cơm / Bún trộn') then 'Món khô / Cơm / Bún trộn'
  when t in ('Lẩu', 'Món lẩu') then 'Món lẩu'
  when t in ('Chay', 'Món chay') then 'Món chay'
  when t in ('Ăn vặt', 'Chè / Tráng miệng', 'Món ăn vặt / Chè') then 'Món ăn vặt / Chè'
  when t in ('Quán nhậu', 'Nướng', 'Hải sản / Ốc', 'Món nhậu / Tụ tập') then 'Món nhậu / Tụ tập'
  when t in ('Cà phê / Trà sữa', 'Đồ uống') then 'Đồ uống'
  when t = 'Chơi' then 'Chơi'
end $$;
create or replace function pg_temp.type_tag(t text) returns text language sql immutable as
$$ select case t when 'Món Nhật' then 'Nhật' when 'Món Hàn' then 'Hàn' when 'Món Âu' then 'Âu'
  when 'Nướng' then 'Nướng/Rán' when 'Hải sản / Ốc' then 'Hải sản' end $$;
-- Gỡ ràng buộc tag trước khi đổi dữ liệu (thêm lại ở dưới).
alter table public.places drop constraint if exists places_tags_list;
alter table public.suggestions drop constraint if exists suggestions_tags_list;
update public.places set tags = array_replace(tags, 'Nướng', 'Nướng/Rán') where 'Nướng' = any(tags);
update public.suggestions set tags = array_replace(tags, 'Nướng', 'Nướng/Rán') where 'Nướng' = any(tags);
update public.places set tags = array_append(tags, pg_temp.type_tag(dish_type))
  where pg_temp.type_tag(dish_type) is not null and not tags @> array[pg_temp.type_tag(dish_type)];
update public.places set dish_type = pg_temp.new_type(dish_type) where dish_type is distinct from pg_temp.new_type(dish_type);
update public.suggestions set tags = array[pg_temp.type_tag(dish_type)] where tags is null and pg_temp.type_tag(dish_type) is not null;
update public.suggestions set dish_type = pg_temp.new_type(dish_type) where dish_type is distinct from pg_temp.new_type(dish_type);
delete from public.suggestions where num_nonnulls(name, dishes, dish_type, district, address, open_time, gmaps_url, lat, tags) = 0
  and cardinality(photos) + cardinality(dish_photos) + cardinality(remove_photos) = 0;

alter table public.suggestions add constraint suggestions_not_empty check (
  num_nonnulls(name, dishes, dish_type, district, address, open_time, gmaps_url, lat, tags) > 0
  or cardinality(photos) + cardinality(dish_photos) + cardinality(remove_photos) > 0);
alter table public.suggestions drop constraint if exists suggestions_pin;
alter table public.suggestions add constraint suggestions_pin check ((lat is null) = (lng is null));

-- Loại và tag chỉ nhận trong danh sách cố định.
alter table public.places drop constraint if exists places_type_list;
alter table public.places add constraint places_type_list check (dish_type in ('Món nước', 'Món khô / Cơm / Bún trộn', 'Món lẩu', 'Món chay', 'Món ăn vặt / Chè', 'Món nhậu / Tụ tập', 'Đồ uống', 'Chơi'));
alter table public.places add constraint places_tags_list check (tags <@ array['Bò', 'Heo', 'Gà / Vịt', 'Hải sản', 'Chay', 'Bắc', 'Trung', 'Nam', 'Hoa', 'Thái', 'Nhật', 'Hàn', 'Âu', 'Cuốn / Chấm', 'Nướng/Rán', 'Buffet', 'Gia đình']);
alter table public.suggestions drop constraint if exists suggestions_type_list;
alter table public.suggestions add constraint suggestions_type_list check (dish_type in ('Món nước', 'Món khô / Cơm / Bún trộn', 'Món lẩu', 'Món chay', 'Món ăn vặt / Chè', 'Món nhậu / Tụ tập', 'Đồ uống', 'Chơi'));
alter table public.suggestions add constraint suggestions_tags_list check (tags <@ array['Bò', 'Heo', 'Gà / Vịt', 'Hải sản', 'Chay', 'Bắc', 'Trung', 'Nam', 'Hoa', 'Thái', 'Nhật', 'Hàn', 'Âu', 'Cuốn / Chấm', 'Nướng/Rán', 'Buffet', 'Gia đình']);

-- Nới giới hạn tọa độ từ TP.HCM ra cả Việt Nam (cho bảng đã tạo trước đó).
alter table public.places drop constraint if exists places_lat_check;
alter table public.places add constraint places_lat_check check (lat between 8 and 23.5);
alter table public.places drop constraint if exists places_lng_check;
alter table public.places add constraint places_lng_check check (lng between 102 and 117.5);
alter table public.suggestions drop constraint if exists suggestions_lat_check;
alter table public.suggestions add constraint suggestions_lat_check check (lat between 8 and 23.5);
alter table public.suggestions drop constraint if exists suggestions_lng_check;
alter table public.suggestions add constraint suggestions_lng_check check (lng between 102 and 117.5);

-- Chống trùng quán. 'rejected' = tự động từ chối, admin xem lại được.
create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

alter table public.places drop constraint if exists places_status_check;
alter table public.places add constraint places_status_check check (status in ('pending', 'approved', 'rejected'));
alter table public.places add column if not exists gmaps_id text check (gmaps_id ~ '^0x[0-9a-f]+:0x[0-9a-f]+$');
alter table public.places add column if not exists duplicate_of uuid references public.places(id) on delete set null;

-- Tên để so sánh: chữ thường, bỏ dấu câu và chữ "quán/tiệm/nhà hàng" ở đầu. Vẫn giữ dấu tiếng Việt.
create or replace function public.name_key(name text) returns text
language sql immutable set search_path = '' as
$$ select regexp_replace(trim(regexp_replace(lower(normalize(name, NFC)), '[[:space:][:punct:]]+', ' ', 'g')), '^(quán|tiệm|nhà hàng) ', '') $$;

-- certain = gần như chắc chắn trùng (được phép tự từ chối). Còn lại chỉ để hỏi người gửi / báo admin.
create or replace function public.duplicate_matches(p_name text, p_lat double precision, p_lng double precision, p_gmaps_id text, p_skip uuid)
returns table (id uuid, name text, address text, lat double precision, lng double precision, status text, meters int, certain boolean)
language sql stable security definer set search_path = '' as
$$
  select m.id, m.name, m.address, m.lat, m.lng, m.status, round(m.d)::int,
    coalesce((m.same_link and m.sim >= 0.6) or (m.same_name and m.d <= 30), false)
  from (
    select p.*,
      12742000 * asin(sqrt(power(sin(radians(p.lat - p_lat) / 2), 2)
        + cos(radians(p_lat)) * cos(radians(p.lat)) * power(sin(radians(p.lng - p_lng) / 2), 2))) as d,
      public.name_key(p.name) = public.name_key(p_name) as same_name,
      p.gmaps_id = p_gmaps_id as same_link,
      extensions.similarity(extensions.unaccent(public.name_key(p.name)), extensions.unaccent(public.name_key(p_name))) as sim
    from public.places p
    where p.status <> 'rejected' and p.id is distinct from p_skip
  ) m
  where m.same_link or m.d <= 30 or (m.d <= 200 and (m.same_name or m.sim >= 0.4))
  order by 8 desc, m.d
  limit 5
$$;

-- Người thường chỉ thấy quán đã duyệt (không lộ quán đang chờ); admin thấy cả quán chờ.
create or replace function public.find_duplicates(p_name text, p_lat double precision, p_lng double precision, p_gmaps_id text default null, p_skip uuid default null)
returns table (id uuid, name text, address text, lat double precision, lng double precision, status text, meters int, certain boolean)
language sql stable security definer set search_path = '' as
$$ select * from public.duplicate_matches(p_name, p_lat, p_lng, p_gmaps_id, p_skip) m where m.status = 'approved' or public.is_admin() $$;

-- Quán mới của người thường: chắc chắn trùng thì lặng lẽ chuyển sang 'rejected'.
create or replace function public.screen_new_place() returns trigger
language plpgsql security definer set search_path = '' as
$$
begin
  if public.is_admin() then return new; end if;
  new.status := 'pending';
  new.duplicate_of := (select m.id from public.duplicate_matches(new.name, new.lat, new.lng, new.gmaps_id, new.id) m where m.certain limit 1);
  if new.duplicate_of is not null then new.status := 'rejected'; end if;
  return new;
end
$$;
drop trigger if exists places_screen on public.places;
create trigger places_screen before insert on public.places for each row execute function public.screen_new_place();

-- Đổi link mà không kèm mã địa điểm mới thì mã cũ không còn đúng.
create or replace function public.clear_gmaps_id() returns trigger
language plpgsql set search_path = '' as
$$
begin
  if new.gmaps_url is distinct from old.gmaps_url and new.gmaps_id is not distinct from old.gmaps_id then new.gmaps_id := null; end if;
  return new;
end
$$;
drop trigger if exists places_gmaps_id on public.places;
create trigger places_gmaps_id before update on public.places for each row execute function public.clear_gmaps_id();

revoke execute on function public.duplicate_matches(text, double precision, double precision, text, uuid) from public, anon, authenticated;
grant execute on function public.find_duplicates(text, double precision, double precision, text, uuid) to anon, authenticated;

-- Chấm điểm 3 tiêu chí (mỗi mức là một câu ví dụ trong js/config.js). Cột stars cũ giữ lại, không tính nữa.
alter table public.ratings alter column stars drop not null;
alter table public.ratings add column if not exists taste smallint;
alter table public.ratings add column if not exists price smallint;
alter table public.ratings add column if not exists space smallint;
alter table public.ratings drop constraint if exists ratings_scores_check;
alter table public.ratings add constraint ratings_scores_check check (
  num_nulls(taste, price, space) in (0, 3)
  and taste between 1 and 10 and price between 1 and 10 and space between 1 and 10);

-- Ghim đã xác nhận (Plus Code, tọa độ, link chính xác hoặc admin). false = trang web cảnh báo.
-- Quán cũ chỉ tính là đúng nếu link đã lưu có vị trí của quán; chỉ điền một lần lúc thêm cột.
do $$ begin
  if not exists (select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'places' and column_name = 'pin_exact') then
    alter table public.places add column pin_exact boolean not null default false;
    update public.places set pin_exact = true where gmaps_url ~ '!3d-?[0-9.]+!4d-?[0-9.]+';
  end if;
end $$;
alter table public.suggestions add column if not exists pin_exact boolean;

-- Xóa view trước vì thêm cột vào places làm đổi thứ tự cột.
drop view if exists public.places_with_rating;
create view public.places_with_rating with (security_invoker = true) as
with setting as (select 5 as min_ratings), -- đủ số lượt này thì điểm mới đáng tin
scores as (
  select r.place_id, count(*)::int as n,
         -- Đủ lượt thì bỏ 1 điểm cao nhất và 1 điểm thấp nhất của từng tiêu chí.
         case when count(*) >= s.min_ratings then (sum(taste) - max(taste) - min(taste))::numeric / (count(*) - 2) else avg(taste) end as taste,
         case when count(*) >= s.min_ratings then (sum(price) - max(price) - min(price))::numeric / (count(*) - 2) else avg(price) end as price,
         case when count(*) >= s.min_ratings then (sum(space) - max(space) - min(space))::numeric / (count(*) - 2) else avg(space) end as space
  from public.ratings r cross join setting s
  where r.taste is not null
  group by r.place_id, s.min_ratings
)
select p.*,
       coalesce(round((c.taste + c.price + c.space) / 3, 1), 0)::float as rating,
       coalesce(c.n, 0) as rating_count,
       coalesce(round(c.taste, 1), 0)::float as taste,
       coalesce(round(c.price, 1), 0)::float as price,
       coalesce(round(c.space, 1), 0)::float as space,
       s.min_ratings,
       -- Đủ lượt mà điểm dưới 5 thì ẩn khỏi trang chính (không xóa).
       coalesce(c.n >= s.min_ratings and round((c.taste + c.price + c.space) / 3, 1) < 5, false) as hidden
from public.places p
cross join setting s
left join scores c on c.place_id = p.id;

alter table public.admins enable row level security;
alter table public.places enable row level security;
alter table public.ratings enable row level security;

revoke all on public.admins, public.places, public.ratings, public.places_with_rating from anon, authenticated;
grant select on public.places, public.ratings, public.places_with_rating to anon, authenticated;
grant insert, update, delete on public.places, public.ratings to authenticated;
grant execute on function public.is_admin(), public.pending_count() to anon, authenticated;

drop policy if exists places_read on public.places;
create policy places_read on public.places for select
  using (status = 'approved' or submitted_by = auth.uid() or public.is_admin());

drop policy if exists places_add on public.places;
create policy places_add on public.places for insert to authenticated
  with check (submitted_by = auth.uid()
    and (public.is_admin() or (status in ('pending', 'rejected') and public.pending_count() < 20)));

drop policy if exists places_admin_update on public.places;
create policy places_admin_update on public.places for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists places_admin_delete on public.places;
create policy places_admin_delete on public.places for delete to authenticated
  using (public.is_admin());

drop policy if exists ratings_read on public.ratings;
create policy ratings_read on public.ratings for select using (true);

drop policy if exists ratings_add on public.ratings;
create policy ratings_add on public.ratings for insert to authenticated
  with check (user_id = auth.uid() and taste is not null
    and exists (select 1 from public.places p where p.id = place_id and p.status = 'approved'));

drop policy if exists ratings_change on public.ratings;
create policy ratings_change on public.ratings for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and taste is not null
    and exists (select 1 from public.places p where p.id = place_id and p.status = 'approved'));

drop policy if exists ratings_remove on public.ratings;
create policy ratings_remove on public.ratings for delete to authenticated using (user_id = auth.uid());

-- Kho ảnh: công khai để xem, chỉ JPEG dưới 1 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 1048576, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg'];

drop policy if exists photos_add on storage.objects;
create policy photos_add on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists photos_admin_read on storage.objects;
create policy photos_admin_read on storage.objects for select to authenticated
  using (bucket_id = 'photos' and public.is_admin());

drop policy if exists photos_admin_delete on storage.objects;
create policy photos_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and public.is_admin());

-- Bổ sung thông tin.
create or replace function public.pending_suggestions() returns bigint
language sql stable security definer set search_path = '' as
$$ select count(*) from public.suggestions where submitted_by = auth.uid() $$;

-- Duyệt: ô nào có giá trị thì ghi đè, ảnh thì gỡ rồi thêm (tối đa 3 mỗi loại).
create or replace function public.approve_suggestion(suggestion_id uuid) returns void
language plpgsql security definer set search_path = '' as
$$
declare
  s public.suggestions;
  p public.places;
  path text;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  select * into s from public.suggestions where id = suggestion_id;
  if not found then return; end if;
  select * into p from public.places where id = s.place_id for update;
  foreach path in array s.remove_photos loop
    p.photos := array_remove(p.photos, path);
    p.dish_photos := array_remove(p.dish_photos, path);
  end loop;
  p.photos := p.photos || s.photos;
  p.dish_photos := p.dish_photos || s.dish_photos;
  if cardinality(p.photos) > 3 or cardinality(p.dish_photos) > 3 then
    raise exception 'Quán đã đủ 3 ảnh, hãy gỡ bớt ảnh trước khi duyệt';
  end if;
  update public.places set
    name = coalesce(s.name, p.name),
    dishes = coalesce(s.dishes, p.dishes),
    dish_type = coalesce(s.dish_type, p.dish_type),
    tags = coalesce(s.tags, p.tags),
    district = coalesce(s.district, p.district),
    address = coalesce(s.address, p.address),
    open_time = coalesce(s.open_time, p.open_time),
    close_time = coalesce(s.close_time, p.close_time),
    -- Giờ đi theo bộ: gửi giờ mới thì thay cả đợt 2 (kể cả bỏ đợt 2).
    open_time2 = case when s.open_time is null then p.open_time2 else s.open_time2 end,
    close_time2 = case when s.open_time is null then p.close_time2 else s.close_time2 end,
    gmaps_url = coalesce(s.gmaps_url, p.gmaps_url),
    lat = coalesce(s.lat, p.lat),
    lng = coalesce(s.lng, p.lng),
    -- Đã xác nhận thì giữ: admin vừa duyệt vị trí mới.
    pin_exact = p.pin_exact or coalesce(s.pin_exact, false),
    photos = p.photos,
    dish_photos = p.dish_photos
  where id = p.id;
  delete from public.suggestions where id = suggestion_id;
end
$$;

alter table public.suggestions enable row level security;
revoke all on public.suggestions from anon, authenticated;
grant select, insert, delete on public.suggestions to authenticated;
revoke execute on function public.approve_suggestion(uuid) from public, anon;
grant execute on function public.approve_suggestion(uuid), public.pending_suggestions() to authenticated;

drop policy if exists suggestions_read on public.suggestions;
create policy suggestions_read on public.suggestions for select to authenticated
  using (submitted_by = auth.uid() or public.is_admin());

drop policy if exists suggestions_add on public.suggestions;
create policy suggestions_add on public.suggestions for insert to authenticated
  with check (submitted_by = auth.uid() and public.pending_suggestions() < 20
    and exists (select 1 from public.places p where p.id = place_id and p.status = 'approved'));

drop policy if exists suggestions_admin_delete on public.suggestions;
create policy suggestions_admin_delete on public.suggestions for delete to authenticated
  using (public.is_admin());
