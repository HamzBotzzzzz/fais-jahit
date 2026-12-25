-- FAIS JAHIT 0002 completion — BAGIAN 5 dari 10. Jalankan berurutan 1..10 di SQL Editor.
-- Tempelan 0001_init.sql di HP terpotong setelah tabel order_images,
-- jadi sisa skema belum terpasang. Idempotent: aman di-run ulang.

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
