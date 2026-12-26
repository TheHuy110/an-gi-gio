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
$$ select count(*) from public.places where submitted_by = auth.uid() and status = 'pending' $$;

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
  created_at timestamptz not null default now(),
  check ((open_time is null) = (close_time is null)),
  check (num_nonnulls(dishes, dish_type, district, address, open_time, gmaps_url) > 0 or cardinality(photos) > 0)
);

alter table public.suggestions add column if not exists name text check (char_length(name) between 1 and 120);
alter table public.suggestions add column if not exists lat double precision check (lat between 8 and 23.5);
alter table public.suggestions add column if not exists lng double precision check (lng between 102 and 117.5);
alter table public.suggestions add column if not exists dish_photos text[] not null default '{}'
  check (cardinality(dish_photos) <= 3 and array_to_string(dish_photos, ',') ~ '^[0-9a-z,./-]*$');
-- Ảnh đề nghị gỡ (ảnh menu hoặc ảnh món).
alter table public.suggestions add column if not exists remove_photos text[] not null default '{}'
  check (cardinality(remove_photos) <= 6);
alter table public.suggestions drop constraint if exists suggestions_check1; -- ràng buộc "không rỗng" cũ
alter table public.suggestions drop constraint if exists suggestions_not_empty;
alter table public.suggestions add constraint suggestions_not_empty check (
  num_nonnulls(name, dishes, dish_type, district, address, open_time, gmaps_url, lat) > 0
  or cardinality(photos) + cardinality(dish_photos) + cardinality(remove_photos) > 0);
alter table public.suggestions drop constraint if exists suggestions_pin;
alter table public.suggestions add constraint suggestions_pin check ((lat is null) = (lng is null));

-- Nới giới hạn tọa độ từ TP.HCM ra cả Việt Nam (cho bảng đã tạo trước đó).
alter table public.places drop constraint if exists places_lat_check;
alter table public.places add constraint places_lat_check check (lat between 8 and 23.5);
alter table public.places drop constraint if exists places_lng_check;
alter table public.places add constraint places_lng_check check (lng between 102 and 117.5);
alter table public.suggestions drop constraint if exists suggestions_lat_check;
alter table public.suggestions add constraint suggestions_lat_check check (lat between 8 and 23.5);
alter table public.suggestions drop constraint if exists suggestions_lng_check;
alter table public.suggestions add constraint suggestions_lng_check check (lng between 102 and 117.5);

-- Xóa view trước vì thêm cột vào places làm đổi thứ tự cột.
drop view if exists public.places_with_rating;
create view public.places_with_rating with (security_invoker = true) as
select p.*,
       coalesce(round(avg(r.stars), 1), 0)::float as rating,
       count(r.stars)::int as rating_count
from public.places p
left join public.ratings r on r.place_id = p.id
group by p.id;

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
  with check (submitted_by = auth.uid() and status = 'pending' and public.pending_count() < 20);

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
  with check (user_id = auth.uid() and exists (select 1 from public.places p where p.id = place_id and p.status = 'approved'));

drop policy if exists ratings_change on public.ratings;
create policy ratings_change on public.ratings for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid()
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
    district = coalesce(s.district, p.district),
    address = coalesce(s.address, p.address),
    open_time = coalesce(s.open_time, p.open_time),
    close_time = coalesce(s.close_time, p.close_time),
    gmaps_url = coalesce(s.gmaps_url, p.gmaps_url),
    lat = coalesce(s.lat, p.lat),
    lng = coalesce(s.lng, p.lng),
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
