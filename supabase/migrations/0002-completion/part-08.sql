-- FAIS JAHIT 0002 completion — BAGIAN 8 dari 10. Jalankan berurutan 1..10 di SQL Editor.
-- Tempelan 0001_init.sql di HP terpotong setelah tabel order_images,
-- jadi sisa skema belum terpasang. Idempotent: aman di-run ulang.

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

