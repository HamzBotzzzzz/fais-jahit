-- FAIS JAHIT 0002 completion — BAGIAN 9 dari 10. Jalankan berurutan 1..10 di SQL Editor.
-- Tempelan 0001_init.sql di HP terpotong setelah tabel order_images,
-- jadi sisa skema belum terpasang. Idempotent: aman di-run ulang.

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
