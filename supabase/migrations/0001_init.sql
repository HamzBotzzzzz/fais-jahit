-- ============================================================================
-- FAIS JAHIT — skema database awal (Supabase / PostgreSQL)
-- Jalankan sekali di Supabase Dashboard -> SQL Editor (lihat README.md).
--
-- Keamanan:
-- * Guest (anon) TIDAK bisa membaca tabel orders. Submit & tracking guest
--   hanya lewat RPC SECURITY DEFINER di bawah (submit_order, track_order,
--   customer_respond_price, customer_request_cancel) yang memvalidasi
--   token hash + input di server.
-- * Admin = user Supabase Auth dengan profiles.role = 'admin' (RLS is_admin()).
-- * Foto order di bucket privat 'order-images': anon hanya INSERT,
--   hanya admin yang bisa SELECT (signed URL).
-- * Service-role key tidak pernah dipakai di client.
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- tabel ----
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'customer' check (role in ('admin', 'customer')),
  full_name text not null default '',
  created_at timestamptz not null default now()
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  whatsapp text not null unique check (whatsapp ~ '^628[0-9]{7,12}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  price_from integer check (price_from is null or price_from >= 0),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create sequence public.order_number_seq start with 1;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique
    default ('FJ-' || lpad(nextval('public.order_number_seq')::text, 5, '0')),
  idempotency_key uuid not null unique,
  token_hash text not null check (token_hash ~ '^[0-9a-f]{64}$'),
  customer_id uuid not null references public.customers (id) on delete restrict,
  pickup_method text not null check (pickup_method in ('jemput', 'antar')),
  pickup_address text not null default '',
  pickup_village text not null default '',
  pickup_notes text not null default '',
  maps_link text not null default '',
  status text not null default 'PENDING' check (status in (
    'PENDING','ACCEPTED','REJECTED','WAITING_FOR_PICKUP','WAITING_FOR_DROPOFF',
    'ITEM_RECEIVED','IN_PROGRESS','READY','SHIPPING','COMPLETED','CANCELLED')),
  price integer check (price is null or price > 0),
  pickup_fee integer check (pickup_fee is null or pickup_fee >= 0),
  estimated_completion date,
  price_approved boolean,
  cancellation_requested boolean not null default false,
  rejection_reason text not null default '',
  cancel_reason text not null default '',
  admin_note_visible text not null default '',
  paid boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (pickup_method <> 'antar' or pickup_fee is null or pickup_fee = 0),
  check (pickup_method <> 'jemput' or pickup_fee is null
         or (pickup_fee >= 1000 and pickup_fee <= 3000))
);
create index orders_status_idx on public.orders (status);
create index orders_created_idx on public.orders (created_at desc);
create index orders_customer_idx on public.orders (customer_id);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  clothing_type text not null,
  alteration_type text not null,
  quantity integer not null default 1 check (quantity between 1 and 50),
  description text not null default '',
  created_at timestamptz not null default now()
);
create index order_items_order_idx on public.order_items (order_id);

create table public.order_images (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  storage_path text not null unique,
  file_name text not null default '',
  created_at timestamptz not null default now()
);
create index order_images_order_idx on public.order_images (order_id);

create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  from_status text,
  to_status text not null,
  note text not null default '',
  actor text not null default 'system' check (actor in ('customer', 'admin', 'system')),
  created_at timestamptz not null default now()
);
create index order_history_order_idx on public.order_status_history (order_id, created_at);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  amount integer not null check (amount > 0),
  method text not null default 'Tunai',
  created_at timestamptz not null default now()
);
create index payments_order_idx on public.payments (order_id);

create table public.portfolio (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  image_url text,
  is_illustration boolean not null default true,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  rating integer not null check (rating between 1 and 5),
  body text not null,
  approved boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.business_settings (
  id integer primary key check (id = 1),
  business_name text not null default 'FAIS JAHIT',
  tagline text not null default 'Jahitan yang lebih pas.',
  whatsapp text not null default '6288214989352',
  address text not null default '7GW6+PC7 Weru Lor, Kabupaten Cirebon, Jawa Barat, Indonesia',
  opening_hours text not null default 'Setiap hari — konfirmasi via WhatsApp',
  announcement text not null default '',
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------- updated_at ----
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger trg_customers_touch before update on public.customers
  for each row execute function public.touch_updated_at();
create trigger trg_services_touch before update on public.services
  for each row execute function public.touch_updated_at();
create trigger trg_orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();
create trigger trg_portfolio_touch before update on public.portfolio
  for each row execute function public.touch_updated_at();
create trigger trg_settings_touch before update on public.business_settings
  for each row execute function public.touch_updated_at();

-- ------------------------------------------------------------------ admin ----
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- -------------------------------------------------------------------- RLS ----
alter table public.profiles enable row level security;
alter table public.customers enable row level security;
alter table public.services enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_images enable row level security;
alter table public.order_status_history enable row level security;
alter table public.payments enable row level security;
alter table public.portfolio enable row level security;
alter table public.reviews enable row level security;
alter table public.business_settings enable row level security;

-- profiles: lihat profil sendiri; admin kelola semua.
create policy profiles_select on public.profiles
  for select using (id = auth.uid() or public.is_admin());
create policy profiles_admin_write on public.profiles
  for all using (public.is_admin()) with check (public.is_admin());

-- Katalog publik: hanya yang aktif (admin melihat semua).
create policy services_public_read on public.services
  for select using (active or public.is_admin());
create policy services_admin_write on public.services
  for all using (public.is_admin()) with check (public.is_admin());

create policy portfolio_public_read on public.portfolio
  for select using (active or public.is_admin());
create policy portfolio_admin_write on public.portfolio
  for all using (public.is_admin()) with check (public.is_admin());

create policy settings_public_read on public.business_settings
  for select using (true);
create policy settings_admin_write on public.business_settings
  for all using (public.is_admin()) with check (public.is_admin());

-- Ulasan: publik hanya yang disetujui admin.
create policy reviews_public_read on public.reviews
  for select using (approved or public.is_admin());
create policy reviews_admin_write on public.reviews
  for all using (public.is_admin()) with check (public.is_admin());

-- Data order/customer/pembayaran: admin saja. Guest lewat RPC di bawah.
create policy customers_admin on public.customers
  for all using (public.is_admin()) with check (public.is_admin());
create policy orders_admin on public.orders
  for all using (public.is_admin()) with check (public.is_admin());
create policy order_items_admin on public.order_items
  for all using (public.is_admin()) with check (public.is_admin());
create policy order_images_admin on public.order_images
  for all using (public.is_admin()) with check (public.is_admin());
create policy order_history_admin on public.order_status_history
  for all using (public.is_admin()) with check (public.is_admin());
create policy payments_admin on public.payments
  for all using (public.is_admin()) with check (public.is_admin());

grant select on public.services, public.portfolio, public.business_settings, public.reviews
  to anon, authenticated;
grant select, insert, update, delete on
  public.profiles, public.customers, public.services, public.orders,
  public.order_items, public.order_images, public.order_status_history,
  public.payments, public.portfolio, public.reviews, public.business_settings
  to authenticated;

-- ------------------------------------------------------------ RPC helpers ----
-- Bentuk JSON order yang dikembalikan ke client (tanpa token_hash!).
create or replace function public.order_json(o public.orders)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select (to_jsonb(o) - 'token_hash' - 'customer_id')
    || jsonb_build_object(
      'customers', (select jsonb_build_object('full_name', c.full_name, 'whatsapp', c.whatsapp)
                    from public.customers c where c.id = o.customer_id),
      'order_items', coalesce((select jsonb_agg(to_jsonb(i)) from public.order_items i
                               where i.order_id = o.id), '[]'::jsonb),
      'order_images', coalesce((select jsonb_agg(to_jsonb(im)) from public.order_images im
                                where im.order_id = o.id), '[]'::jsonb),
      'order_status_history', coalesce(
        (select jsonb_agg(to_jsonb(h) order by h.created_at)
         from public.order_status_history h where h.order_id = o.id), '[]'::jsonb)
    );
$$;
revoke all on function public.order_json(public.orders) from public, anon, authenticated;

create or replace function public.valid_transition(p_from text, p_to text)
returns boolean language sql immutable as $$
  select case p_from
    when 'PENDING' then p_to in ('ACCEPTED','REJECTED','CANCELLED')
    when 'ACCEPTED' then p_to in ('WAITING_FOR_PICKUP','WAITING_FOR_DROPOFF','ITEM_RECEIVED','CANCELLED')
    when 'WAITING_FOR_PICKUP' then p_to in ('ITEM_RECEIVED','CANCELLED')
    when 'WAITING_FOR_DROPOFF' then p_to in ('ITEM_RECEIVED','CANCELLED')
    when 'ITEM_RECEIVED' then p_to in ('IN_PROGRESS','CANCELLED')
    when 'IN_PROGRESS' then p_to in ('READY','CANCELLED')
    when 'READY' then p_to in ('SHIPPING','COMPLETED')
    when 'SHIPPING' then p_to in ('COMPLETED')
    else false
  end;
$$;

-- ------------------------------------------------- RPC: submit order guest ----
create or replace function public.submit_order(p jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_idem uuid;
  v_existing public.orders;
  v_customer_id uuid;
  v_order public.orders;
  v_img jsonb;
  v_path text;
begin
  v_idem := (p->>'idempotency_key')::uuid;

  -- Idempotency: submit dobel mengembalikan order yang sama.
  select * into v_existing from public.orders where idempotency_key = v_idem;
  if found then
    return public.order_json(v_existing) || jsonb_build_object('duplicate', true);
  end if;

  if coalesce(length(trim(p->>'customer_name')), 0) < 2 then
    raise exception 'Nama wajib diisi.';
  end if;
  if coalesce(p->>'whatsapp', '') !~ '^628[0-9]{7,12}$' then
    raise exception 'Nomor WhatsApp tidak valid.';
  end if;
  if (p->>'token_hash') is null or (p->>'token_hash') !~ '^[0-9a-f]{64}$' then
    raise exception 'Token pelacakan tidak valid.';
  end if;
  if coalesce(p->>'pickup_method', '') not in ('jemput', 'antar') then
    raise exception 'Metode penyerahan tidak valid.';
  end if;
  if (p->>'pickup_method') = 'jemput'
     and coalesce(length(trim(p->>'pickup_address')), 0) < 8 then
    raise exception 'Alamat penjemputan wajib lengkap.';
  end if;
  if coalesce((p->>'quantity')::int, 0) not between 1 and 50 then
    raise exception 'Jumlah pakaian tidak valid.';
  end if;
  if jsonb_typeof(coalesce(p->'image_paths', '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p->'image_paths', '[]'::jsonb)) > 5 then
    raise exception 'Foto maksimal 5 per order.';
  end if;
  for v_img in select * from jsonb_array_elements(coalesce(p->'image_paths', '[]'::jsonb))
  loop
    v_path := v_img->>'path';
    -- Path foto wajib di folder idempotency_key order ini + ekstensi gambar.
    if v_path is null
       or v_path !~ ('^' || v_idem::text || '/[0-9a-f-]{36}\.(jpg|png|webp)$') then
      raise exception 'Path foto tidak valid.';
    end if;
  end loop;

  insert into public.customers (full_name, whatsapp)
  values (trim(p->>'customer_name'), p->>'whatsapp')
  on conflict (whatsapp) do update set full_name = excluded.full_name
  returning id into v_customer_id;

  insert into public.orders (
    idempotency_key, token_hash, customer_id, pickup_method,
    pickup_address, pickup_village, pickup_notes, maps_link, pickup_fee)
  values (
    v_idem, p->>'token_hash', v_customer_id, p->>'pickup_method',
    coalesce(p->>'pickup_address', ''), coalesce(p->>'pickup_village', ''),
    coalesce(p->>'pickup_notes', ''), coalesce(p->>'maps_link', ''),
    case when (p->>'pickup_method') = 'antar' then 0 else null end)
  returning * into v_order;

  insert into public.order_items (order_id, clothing_type, alteration_type, quantity, description)
  values (v_order.id, coalesce(p->>'clothing_type', 'Lainnya'),
          coalesce(p->>'alteration_type', 'Lainnya'),
          (p->>'quantity')::int, coalesce(p->>'description', ''));

  for v_img in select * from jsonb_array_elements(coalesce(p->'image_paths', '[]'::jsonb))
  loop
    insert into public.order_images (order_id, storage_path, file_name)
    values (v_order.id, v_img->>'path', coalesce(v_img->>'name', ''))
    on conflict (storage_path) do nothing;
  end loop;

  insert into public.order_status_history (order_id, from_status, to_status, note, actor)
  values (v_order.id, null, 'PENDING', 'Order diterima, menunggu konfirmasi admin.', 'customer');

  select * into v_order from public.orders where id = v_order.id;
  return public.order_json(v_order) || jsonb_build_object('duplicate', false);
end;
$$;

-- ------------------------------------------------ RPC: tracking guest ----
create or replace function public.track_order(p_order_number text, p_token_hash text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare v_order public.orders;
begin
  select * into v_order from public.orders
  where order_number = upper(trim(p_order_number)) and token_hash = p_token_hash;
  if not found then return null; end if;
  return public.order_json(v_order);
end;
$$;

create or replace function public.customer_respond_price(
  p_order_number text, p_token_hash text, p_approve boolean)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare v_order public.orders;
begin
  select * into v_order from public.orders
  where order_number = upper(trim(p_order_number)) and token_hash = p_token_hash
  for update;
  if not found then raise exception 'Order tidak ditemukan.'; end if;
  if v_order.price is null then raise exception 'Harga belum ditentukan admin.'; end if;
  if v_order.status not in ('ACCEPTED','WAITING_FOR_PICKUP','WAITING_FOR_DROPOFF') then
    raise exception 'Persetujuan harga tidak berlaku pada status saat ini.';
  end if;
  if p_approve then
    update public.orders set price_approved = true where id = v_order.id;
    insert into public.order_status_history (order_id, from_status, to_status, note, actor)
    values (v_order.id, v_order.status, v_order.status, 'Customer menyetujui harga.', 'customer');
  else
    update public.orders set price_approved = false, cancellation_requested = true
    where id = v_order.id;
    insert into public.order_status_history (order_id, from_status, to_status, note, actor)
    values (v_order.id, v_order.status, v_order.status,
            'Customer tidak menyetujui harga dan meminta pembatalan.', 'customer');
  end if;
  select * into v_order from public.orders where id = v_order.id;
  return public.order_json(v_order);
end;
$$;

create or replace function public.customer_request_cancel(
  p_order_number text, p_token_hash text, p_reason text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare v_order public.orders;
begin
  select * into v_order from public.orders
  where order_number = upper(trim(p_order_number)) and token_hash = p_token_hash
  for update;
  if not found then raise exception 'Order tidak ditemukan.'; end if;
  if v_order.status = 'PENDING' then
    update public.orders
    set status = 'CANCELLED',
        cancel_reason = coalesce(nullif(trim(p_reason), ''),
                                 'Dibatalkan customer sebelum diterima admin.')
    where id = v_order.id;
    insert into public.order_status_history (order_id, from_status, to_status, note, actor)
    values (v_order.id, 'PENDING', 'CANCELLED',
            coalesce(nullif(trim(p_reason), ''), 'Dibatalkan customer.'), 'customer');
  elsif v_order.status in ('ACCEPTED','WAITING_FOR_PICKUP','WAITING_FOR_DROPOFF',
                           'ITEM_RECEIVED','IN_PROGRESS') then
    update public.orders set cancellation_requested = true where id = v_order.id;
    insert into public.order_status_history (order_id, from_status, to_status, note, actor)
    values (v_order.id, v_order.status, v_order.status,
            'Customer meminta pembatalan: ' || coalesce(nullif(trim(p_reason), ''), '-'),
            'customer');
  else
    raise exception 'Order pada status ini tidak dapat dibatalkan.';
  end if;
  select * into v_order from public.orders where id = v_order.id;
  return public.order_json(v_order);
end;
$$;

grant execute on function public.submit_order(jsonb) to anon, authenticated;
grant execute on function public.track_order(text, text) to anon, authenticated;
grant execute on function public.customer_respond_price(text, text, boolean) to anon, authenticated;
grant execute on function public.customer_request_cancel(text, text, text) to anon, authenticated;

-- ------------------------------------------------------- RPC: admin ----
create or replace function public.admin_transition_order(
  p_order_id uuid, p_to text, p_reason text,
  p_price integer, p_pickup_fee integer,
  p_estimated_completion date, p_admin_note text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_order public.orders;
  v_from text;
begin
  if not public.is_admin() then raise exception 'Hanya admin.'; end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order tidak ditemukan.'; end if;
  v_from := v_order.status;
  if not public.valid_transition(v_from, p_to) then
    raise exception 'Transisi % -> % tidak valid.', v_from, p_to;
  end if;

  -- Terapkan patch harga/ongkos/estimasi/catatan bila dikirim.
  v_order.price := coalesce(p_price, v_order.price);
  v_order.pickup_fee := coalesce(p_pickup_fee, v_order.pickup_fee);
  v_order.estimated_completion := coalesce(p_estimated_completion, v_order.estimated_completion);
  v_order.admin_note_visible := coalesce(p_admin_note, v_order.admin_note_visible);

  if p_to = 'ACCEPTED' then
    if v_order.price is null or v_order.price <= 0 then
      raise exception 'Harga final wajib diisi dan lebih dari Rp0.';
    end if;
    if v_order.pickup_fee is null then
      raise exception 'Ongkos jemput wajib ditentukan admin.';
    end if;
    if v_order.pickup_method = 'jemput'
       and (v_order.pickup_fee < 1000 or v_order.pickup_fee > 3000) then
      raise exception 'Ongkos jemput harus antara Rp1.000-Rp3.000.';
    end if;
    if v_order.pickup_method = 'antar' and v_order.pickup_fee <> 0 then
      raise exception 'Antar sendiri ke workshop: ongkos jemput harus Rp0.';
    end if;
    if v_order.estimated_completion is null then
      raise exception 'Estimasi tanggal selesai wajib diisi.';
    end if;
  end if;
  if p_to in ('ITEM_RECEIVED', 'IN_PROGRESS')
     and coalesce(v_order.price_approved, false) is not true then
    raise exception 'Customer belum menyetujui harga. Pekerjaan belum boleh dimulai.';
  end if;
  if p_to = 'WAITING_FOR_PICKUP' and v_order.pickup_method <> 'jemput' then
    raise exception 'Order ini antar sendiri, bukan penjemputan.';
  end if;
  if p_to = 'WAITING_FOR_DROPOFF' and v_order.pickup_method <> 'antar' then
    raise exception 'Order ini dijemput, bukan antar sendiri.';
  end if;
  if p_to in ('REJECTED', 'CANCELLED') and coalesce(length(trim(p_reason)), 0) = 0 then
    raise exception 'Alasan wajib diisi.';
  end if;

  update public.orders set
    status = p_to,
    price = v_order.price,
    pickup_fee = v_order.pickup_fee,
    estimated_completion = v_order.estimated_completion,
    admin_note_visible = v_order.admin_note_visible,
    rejection_reason = case when p_to = 'REJECTED' then trim(p_reason) else rejection_reason end,
    cancel_reason = case when p_to = 'CANCELLED' then trim(p_reason) else cancel_reason end,
    cancellation_requested = case when p_to = 'CANCELLED' then false else cancellation_requested end
  where id = v_order.id;

  insert into public.order_status_history (order_id, from_status, to_status, note, actor)
  values (v_order.id, v_from, p_to, coalesce(trim(p_reason), ''), 'admin');

  select * into v_order from public.orders where id = v_order.id;
  return public.order_json(v_order);
end;
$$;

create or replace function public.admin_update_order(
  p_order_id uuid, p_price integer, p_pickup_fee integer,
  p_estimated_completion date, p_admin_note text, p_paid boolean)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare v_order public.orders;
begin
  if not public.is_admin() then raise exception 'Hanya admin.'; end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order tidak ditemukan.'; end if;
  if p_price is not null and p_price <= 0 then
    raise exception 'Harga harus lebih dari Rp0.';
  end if;
  update public.orders set
    price = coalesce(p_price, price),
    -- Harga berubah setelah disetujui -> customer harus menyetujui ulang.
    price_approved = case
      when p_price is not null and p_price is distinct from price
           and price_approved is true then null
      else price_approved end,
    pickup_fee = coalesce(p_pickup_fee, pickup_fee),
    estimated_completion = coalesce(p_estimated_completion, estimated_completion),
    admin_note_visible = coalesce(p_admin_note, admin_note_visible),
    paid = coalesce(p_paid, paid)
  where id = v_order.id;
  select * into v_order from public.orders where id = v_order.id;
  return public.order_json(v_order);
end;
$$;

create or replace function public.admin_dismiss_cancel(p_order_id uuid)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare v_order public.orders;
begin
  if not public.is_admin() then raise exception 'Hanya admin.'; end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order tidak ditemukan.'; end if;
  update public.orders set cancellation_requested = false where id = v_order.id;
  insert into public.order_status_history (order_id, from_status, to_status, note, actor)
  values (v_order.id, v_order.status, v_order.status,
          'Admin menolak permintaan pembatalan, order dilanjutkan.', 'admin');
  select * into v_order from public.orders where id = v_order.id;
  return public.order_json(v_order);
end;
$$;

revoke all on function public.admin_transition_order(uuid, text, text, integer, integer, date, text) from public, anon;
revoke all on function public.admin_update_order(uuid, integer, integer, date, text, boolean) from public, anon;
revoke all on function public.admin_dismiss_cancel(uuid) from public, anon;
grant execute on function public.admin_transition_order(uuid, text, text, integer, integer, date, text) to authenticated;
grant execute on function public.admin_update_order(uuid, integer, integer, date, text, boolean) to authenticated;
grant execute on function public.admin_dismiss_cancel(uuid) to authenticated;

-- ------------------------------------------------------------- storage ----
-- Bucket privat untuk foto order. Anon hanya boleh INSERT ke path
-- {uuid}/{uuid}.(jpg|png|webp); membaca hanya admin (signed URL).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('order-images', 'order-images', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy order_images_guest_insert on storage.objects
  for insert to anon, authenticated
  with check (
    bucket_id = 'order-images'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f-]{36}\.(jpg|png|webp)$'
  );
create policy order_images_admin_read on storage.objects
  for select to authenticated
  using (bucket_id = 'order-images' and public.is_admin());
create policy order_images_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'order-images' and public.is_admin());

-- ---------------------------------------------------------------- seed ----
insert into public.business_settings (id) values (1) on conflict (id) do nothing;

insert into public.services (name, description, price_from, active, sort_order) values
  ('Potong panjang/pendek', 'Potong celana, rok, atau lengan baju agar panjangnya pas — tidak kepanjangan, tidak menggantung.', null, true, 1),
  ('Permak ukuran', 'Kecilkan atau sesuaikan ukuran pinggang, badan, dan lengan supaya pakaian kembali nyaman dipakai.', null, true, 2),
  ('Ganti kancing', 'Kancing lepas atau hilang diganti dan dijahit kuat, disesuaikan dengan kancing aslinya.', null, true, 3),
  ('Ganti resleting', 'Resleting macet atau rusak diganti baru untuk celana, rok, jaket, dan pakaian lainnya.', null, true, 4),
  ('Perbaikan jahitan', 'Jahitan lepas, sobek kecil, dan bagian yang mulai terbuka dijahit ulang dengan rapi.', null, true, 5),
  ('Perbaikan lainnya', 'Perbaikan pakaian lain di luar daftar — ceritakan kebutuhanmu, admin akan konfirmasi bisa atau tidaknya.', null, true, 6)
on conflict do nothing;

insert into public.portfolio (title, description, image_url, is_illustration, active, sort_order) values
  ('Potong celana agar tidak menyapu lantai', 'Contoh jenis pekerjaan: pemotongan panjang celana dengan penyelesaian kelim yang rapi.', null, true, true, 1),
  ('Mengecilkan pinggang celana', 'Contoh jenis pekerjaan: penyesuaian ukuran pinggang supaya pas tanpa sabuk tambahan.', null, true, true, 2),
  ('Ganti resleting jaket', 'Contoh jenis pekerjaan: penggantian resleting yang macet dengan yang baru dan lancar.', null, true, true, 3)
on conflict do nothing;
