-- FAIS JAHIT 0002 completion — BAGIAN 6 dari 10. Jalankan berurutan 1..10 di SQL Editor.
-- Tempelan 0001_init.sql di HP terpotong setelah tabel order_images,
-- jadi sisa skema belum terpasang. Idempotent: aman di-run ulang.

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

