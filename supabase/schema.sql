-- Chạy toàn bộ file này trong Supabase: SQL Editor > New query > Run
-- Chạy lại nhiều lần vẫn an toàn (không mất dữ liệu).

------------------------------------------------------------
-- 1. SẢN PHẨM
------------------------------------------------------------
create table if not exists public.products (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  price       bigint not null default 0,   -- giá bán (đồng) cho 1 đơn vị cơ bản
  image_url   text,
  image_path  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
alter table public.products add column if not exists barcode   text;
alter table public.products add column if not exists category  text;
alter table public.products add column if not exists cost      bigint;          -- giá nhập / 1 đơn vị cơ bản
alter table public.products add column if not exists stock     integer;         -- null = không theo dõi tồn kho
alter table public.products add column if not exists low_stock integer;         -- báo sắp hết khi tồn <= số này
alter table public.products add column if not exists unit      text;            -- tên đơn vị cơ bản: gói, chai…
alter table public.products add column if not exists units     jsonb not null default '[]'::jsonb; -- [{name, qty, price}]
create index if not exists products_barcode_idx on public.products (barcode);

------------------------------------------------------------
-- 2. ĐƠN HÀNG
------------------------------------------------------------
create table if not exists public.orders (
  id            uuid primary key,             -- do app tạo, để gửi lại không bị trùng
  created_at    timestamptz not null default now(),
  items         jsonb not null default '[]'::jsonb,  -- [{productId,name,unitName,unitQty,price,cost,qty}]
  subtotal      bigint not null default 0,
  discount      bigint not null default 0,
  total         bigint not null default 0,
  cost_total    bigint,
  payment       text not null default 'cash',  -- cash | transfer | debt
  customer_id   uuid,
  customer_name text,
  paid          bigint,
  note          text
);
create index if not exists orders_created_idx on public.orders (created_at desc);

------------------------------------------------------------
-- 3. KHÁCH HÀNG & SỔ NỢ
------------------------------------------------------------
create table if not exists public.customers (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  phone      text,
  note       text,
  created_at timestamptz not null default now()
);

create table if not exists public.debts (
  id          uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  amount      bigint not null,               -- dương = ghi nợ, âm = khách trả
  note        text,
  order_id    uuid,
  created_at  timestamptz not null default now()
);
create index if not exists debts_customer_idx on public.debts (customer_id);

------------------------------------------------------------
-- 4. CÀI ĐẶT CỬA HÀNG (tên tiệm, tài khoản ngân hàng…)
------------------------------------------------------------
create table if not exists public.settings (
  id         text primary key,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

------------------------------------------------------------
-- 5. PHÂN QUYỀN: chỉ người đã đăng nhập mới đọc/ghi
------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['products','orders','customers','debts','settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "owner full access" on public.%I', t);
    execute format('create policy "owner full access" on public.%I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

------------------------------------------------------------
-- 6. HÀM: ghi đơn (lưu đơn + trừ kho + ghi nợ) trong 1 giao dịch.
--    Gửi lại cùng 1 đơn nhiều lần (khi mạng chập chờn) cũng chỉ tính 1 lần.
------------------------------------------------------------
create or replace function public.record_order(o jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  n  integer;
  it jsonb;
  oid uuid := (o->>'id')::uuid;
  ts  timestamptz := coalesce((o->>'createdAt')::timestamptz, now());
begin
  insert into orders (id, created_at, items, subtotal, discount, total, cost_total, payment, customer_id, customer_name, paid, note)
  values (
    oid, ts, coalesce(o->'items', '[]'::jsonb),
    coalesce((o->>'subtotal')::bigint, 0), coalesce((o->>'discount')::bigint, 0), coalesce((o->>'total')::bigint, 0),
    (o->>'costTotal')::bigint, coalesce(o->>'payment', 'cash'),
    (o->>'customerId')::uuid, o->>'customerName', (o->>'paid')::bigint, o->>'note'
  )
  on conflict (id) do nothing;
  get diagnostics n = row_count;
  if n = 0 then return; end if;

  for it in select * from jsonb_array_elements(coalesce(o->'items', '[]'::jsonb)) loop
    update products
       set stock = stock - ((it->>'qty')::numeric * coalesce((it->>'unitQty')::numeric, 1))::integer,
           updated_at = now()
     where id = (it->>'productId')::uuid and stock is not null;
  end loop;

  if o->>'payment' = 'debt' and o->>'customerId' is not null then
    insert into debts (id, customer_id, amount, note, order_id, created_at)
    values (oid, (o->>'customerId')::uuid, coalesce((o->>'total')::bigint, 0), 'Mua hàng', oid, ts)
    on conflict (id) do nothing;
  end if;
end $$;

-- Xoá đơn: cộng lại hàng vào kho (nếu chọn) và xoá khoản nợ của đơn đó
create or replace function public.delete_order(p_id uuid, p_restock boolean default true)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  its jsonb;
  it  jsonb;
begin
  select items into its from orders where id = p_id;
  if not found then return; end if;
  if p_restock then
    for it in select * from jsonb_array_elements(its) loop
      update products
         set stock = stock + ((it->>'qty')::numeric * coalesce((it->>'unitQty')::numeric, 1))::integer,
             updated_at = now()
       where id = (it->>'productId')::uuid and stock is not null;
    end loop;
  end if;
  delete from debts where order_id = p_id;
  delete from orders where id = p_id;
end $$;

-- Số lượng bán theo sản phẩm (dùng để sắp xếp "bán chạy")
create or replace function public.product_sales(p_from timestamptz)
returns table (product_id text, qty numeric)
language sql
stable
security invoker
set search_path = public
as $$
  select it->>'productId', sum((it->>'qty')::numeric * coalesce((it->>'unitQty')::numeric, 1))
  from orders o, jsonb_array_elements(o.items) it
  where o.created_at >= p_from
  group by 1
$$;

revoke execute on function public.record_order(jsonb) from anon;
revoke execute on function public.delete_order(uuid, boolean) from anon;
revoke execute on function public.product_sales(timestamptz) from anon;

------------------------------------------------------------
-- 7. KHO ẢNH SẢN PHẨM (xem công khai qua link, chỉ người đăng nhập được tải lên/xoá)
------------------------------------------------------------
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

------------------------------------------------------------
-- 8. ĐĂNG NHẬP BẰNG SỐ ĐIỆN THOẠI
--    Danh sách số được phép vào (sửa trong Cài đặt của app).
--    Hàm /api/phone-login (Vercel) đọc bảng này bằng khoá bí mật.
------------------------------------------------------------
create table if not exists public.login_phones (
  id         uuid primary key default gen_random_uuid(),
  phone      text not null unique,
  name       text,
  created_at timestamptz not null default now()
);
alter table public.login_phones enable row level security;
drop policy if exists "owner full access" on public.login_phones;
create policy "owner full access" on public.login_phones
  for all to authenticated using (true) with check (true);

-- Nhật ký đăng nhập: chống dò số (khoá tạm khi nhập sai nhiều lần) + xem ai đã vào
create table if not exists public.login_attempts (
  id         bigserial primary key,
  ip         text,
  phone      text,
  name       text,
  ok         boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists login_attempts_time_idx on public.login_attempts (created_at desc);
alter table public.login_attempts enable row level security;
drop policy if exists "owner read" on public.login_attempts;
create policy "owner read" on public.login_attempts
  for select to authenticated using (true);
