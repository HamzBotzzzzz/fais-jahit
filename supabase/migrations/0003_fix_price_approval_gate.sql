-- ============================================================
-- FAIS JAHIT — 0003: PERBAIKAN GERBANG PERSETUJUAN HARGA
-- Cara pakai: buka Supabase > SQL Editor > New query,
-- tempel SELURUH isi file ini, lalu klik Run. Selesai.
-- Aman dijalankan ulang (idempotent). Tidak menghapus data.
--
-- Masalah yang diperbaiki: admin bisa melanjutkan order ke
-- tahap jemput/antar SEBELUM customer menyetujui harga,
-- lalu order macet (tidak bisa lanjut, tombol setujui hilang).
-- Setelah file ini dijalankan:
--  1. Order TIDAK BISA lanjut sebelum customer setuju harga.
--  2. Customer tetap bisa menyetujui harga walau order sudah
--     terlanjur di tahap jemput/antar (jalur penyelamat).
--  3. Admin bisa mengembalikan order ke tahap Diterima.
-- ============================================================

create or replace function public.valid_transition(p_from text, p_to text)
returns boolean language sql immutable as $$
  select case p_from
    when 'PENDING' then p_to in ('ACCEPTED','REJECTED','CANCELLED')
    when 'ACCEPTED' then p_to in ('WAITING_FOR_PICKUP','WAITING_FOR_DROPOFF','ITEM_RECEIVED','CANCELLED')
    when 'WAITING_FOR_PICKUP' then p_to in ('ITEM_RECEIVED','ACCEPTED','CANCELLED')
    when 'WAITING_FOR_DROPOFF' then p_to in ('ITEM_RECEIVED','ACCEPTED','CANCELLED')
    when 'ITEM_RECEIVED' then p_to in ('IN_PROGRESS','CANCELLED')
    when 'IN_PROGRESS' then p_to in ('READY','CANCELLED')
    when 'READY' then p_to in ('SHIPPING','COMPLETED')
    when 'SHIPPING' then p_to in ('COMPLETED')
    else false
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
  if v_order.price_approved is not null then
    raise exception 'Harga sudah diputuskan customer sebelumnya.';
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
  v_old_price integer;
begin
  if not public.is_admin() then raise exception 'Hanya admin.'; end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order tidak ditemukan.'; end if;
  v_from := v_order.status;
  v_old_price := v_order.price;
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
  -- GERBANG PERSETUJUAN HARGA (perbaikan deadlock):
  -- order tidak boleh lanjut ke jemput/antar/diterima/dikerjakan sebelum
  -- customer menyetujui harga. Harga yang diubah pada transisi ini juga
  -- dianggap belum disetujui.
  if p_to in ('WAITING_FOR_PICKUP', 'WAITING_FOR_DROPOFF', 'ITEM_RECEIVED', 'IN_PROGRESS')
     and (coalesce(v_order.price_approved, false) is not true
          or (p_price is not null and p_price is distinct from v_old_price)) then
    raise exception 'Customer belum menyetujui harga. Order belum bisa lanjut. Minta customer menyetujui harga dulu di menu Lacak.';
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

grant execute on function public.customer_respond_price(text, text, boolean) to anon, authenticated;
revoke all on function public.admin_transition_order(uuid, text, text, integer, integer, date, text) from public, anon;
grant execute on function public.admin_transition_order(uuid, text, text, integer, integer, date, text) to authenticated;
