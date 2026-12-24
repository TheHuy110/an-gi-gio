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
  lat double precision not null check (lat between 10.3 and 11.2),
  lng double precision not null check (lng between 106.3 and 107.1),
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

create or replace view public.places_with_rating with (security_invoker = true) as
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
