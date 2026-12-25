-- FAIS JAHIT 0002 completion — BAGIAN 4 dari 10. Jalankan berurutan 1..10 di SQL Editor.
-- Tempelan 0001_init.sql di HP terpotong setelah tabel order_images,
-- jadi sisa skema belum terpasang. Idempotent: aman di-run ulang.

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
