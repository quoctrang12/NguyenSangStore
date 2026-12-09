-- Chạy toàn bộ file này trong Supabase: SQL Editor > New query > Run

-- 1. Bảng sản phẩm
create table if not exists public.products (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  price       bigint not null default 0,   -- giá tính bằng đồng (VND)
  image_url   text,
  image_path  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 2. Chỉ người đã đăng nhập mới được đọc/ghi
alter table public.products enable row level security;

drop policy if exists "owner full access" on public.products;
create policy "owner full access" on public.products
  for all to authenticated
  using (true) with check (true);

-- 3. Kho chứa ảnh sản phẩm (ảnh xem công khai qua link, chỉ người đăng nhập được tải lên/xoá)
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

-- Cần quyền đọc thì thao tác xoá/ghi đè ảnh qua API mới hoạt động
drop policy if exists "owner read images" on storage.objects;
create policy "owner read images" on storage.objects
  for select to authenticated
  using (bucket_id = 'product-images');

drop policy if exists "owner upload images" on storage.objects;
create policy "owner upload images" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-images');

drop policy if exists "owner update images" on storage.objects;
create policy "owner update images" on storage.objects
  for update to authenticated
  using (bucket_id = 'product-images');

drop policy if exists "owner delete images" on storage.objects;
create policy "owner delete images" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-images');
