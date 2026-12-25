-- FAIS JAHIT 0002 completion — BAGIAN 7 dari 10. Jalankan berurutan 1..10 di SQL Editor.
-- Tempelan 0001_init.sql di HP terpotong setelah tabel order_images,
-- jadi sisa skema belum terpasang. Idempotent: aman di-run ulang.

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
