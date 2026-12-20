-- A sale can be given a discount. It is entered once for the whole sale and shared
-- across its lines by value, so each line keeps what it was actually sold for:
--   amount = quantity * unit_price + delivery - discount
alter table public.transactions
  add column discount numeric(12, 2) not null default 0 check (discount >= 0);

grant select (discount) on public.transactions to authenticated, service_role;

create or replace function public.record_sale(p_lines jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_line jsonb;
  v_toy_id uuid;
  v_quality text;
  v_quantity integer;
  v_unit_price numeric(12, 2);
  v_discount numeric(12, 2);
  v_name text;
  v_stock integer;
begin
  if not private.has_permission('transactions.create') then
    raise exception 'Your role can''t record transactions.';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'A sale needs at least one toy.';
  end if;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    v_toy_id := (v_line ->> 'toy_id')::uuid;
    v_quality := v_line ->> 'quality';
    v_quantity := (v_line ->> 'quantity')::integer;
    v_unit_price := (v_line ->> 'unit_price')::numeric;
    v_discount := coalesce((v_line ->> 'discount')::numeric, 0);

    select name into v_name from public.toys where id = v_toy_id;
    if not found then
      raise exception 'That toy no longer exists.';
    end if;
    if v_quantity is null or v_quantity <= 0 then
      raise exception 'Quantity must be a whole number above zero.';
    end if;
    if v_unit_price is null or v_unit_price < 0 then
      raise exception 'Unit price can''t be negative.';
    end if;
    if v_discount < 0 or v_discount > round(v_quantity * v_unit_price, 2) then
      raise exception 'The discount on "%" must be between zero and its price.', v_name;
    end if;

    select stock into v_stock
      from public.toy_qualities
     where toy_id = v_toy_id and quality = v_quality
       for update;
    if not found then
      raise exception '"%" doesn''t come in %.', v_name, v_quality;
    end if;
    if v_quantity > v_stock then
      raise exception 'Only % of "%" (%) in stock.', v_stock, v_name, v_quality;
    end if;

    update public.toy_qualities set stock = stock - v_quantity
     where toy_id = v_toy_id and quality = v_quality;

    insert into public.transactions
      (id, date, type, toy_id, toy_name, quality, quantity, unit_price, discount, amount, payment, note, batch_id)
    values (
      coalesce((v_line ->> 'id')::uuid, gen_random_uuid()),
      coalesce((v_line ->> 'date')::date, current_date),
      'sale',
      v_toy_id,
      v_name,
      v_quality,
      v_quantity,
      v_unit_price,
      v_discount,
      round(v_quantity * v_unit_price, 2) - v_discount,
      v_line ->> 'payment',
      coalesce(v_line ->> 'note', ''),
      (v_line ->> 'batch_id')::uuid
    );
  end loop;
end;
$$;

-- Restoring a backup keeps the discount; an older backup without one gets zero.
create or replace function public.admin_replace_data(p_data jsonb, p_label text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Only an admin can replace the shop''s data.';
  end if;
  perform set_config('sidequest.bulk', 'on', true);

  delete from public.transactions where true;
  delete from public.toy_qualities where true;
  delete from public.toys where true;
  delete from public.expenses where true;

  insert into public.toys (id, user_id, name, sku, manufacturer, series, for_sale, availability, category, images, reorder_level, notes, created_at)
  select x.id,
         case when exists (select 1 from auth.users u where u.id = x.user_id) then x.user_id end,
         x.name, coalesce(x.sku, ''), coalesce(x.manufacturer, ''),
         coalesce(x.series, ''), coalesce(x.for_sale, true), coalesce(x.availability, 'on-hand'),
         x.category, coalesce(x.images, '{}'),
         coalesce(x.reorder_level, 5), coalesce(x.notes, ''), coalesce(x.created_at, now())
    from jsonb_to_recordset(coalesce(p_data -> 'toys', '[]')) as x (
      id uuid, user_id uuid, name text, sku text, manufacturer text, series text, for_sale boolean,
      availability text, category text, images text[], reorder_level integer, notes text, created_at timestamptz);

  insert into public.toy_qualities (toy_id, quality, price, cost, stock, position)
  select x.toy_id, x.quality, x.price, x.cost, coalesce(x.stock, 0), coalesce(x.position, 0)
    from jsonb_to_recordset(coalesce(p_data -> 'toy_qualities', '[]')) as x (
      toy_id uuid, quality text, price numeric, cost numeric, stock integer, position smallint);

  insert into public.transactions
    (id, user_id, recorded_by, date, type, toy_id, toy_name, quality, quantity, unit_price, delivery, discount, amount, payment, note, batch_id, created_at)
  select x.id,
         case when exists (select 1 from auth.users u where u.id = x.user_id) then x.user_id end,
         coalesce(x.recorded_by, ''),
         x.date, x.type,
         case when exists (select 1 from public.toys t where t.id = x.toy_id) then x.toy_id end,
         x.toy_name, x.quality, x.quantity, x.unit_price, coalesce(x.delivery, 0), coalesce(x.discount, 0), x.amount, x.payment,
         coalesce(x.note, ''), x.batch_id, coalesce(x.created_at, now())
    from jsonb_to_recordset(coalesce(p_data -> 'transactions', '[]')) as x (
      id uuid, user_id uuid, recorded_by text, date date, type text, toy_id uuid, toy_name text, quality text,
      quantity integer, unit_price numeric, delivery numeric, discount numeric, amount numeric, payment text, note text,
      batch_id uuid, created_at timestamptz);

  insert into public.expenses (id, user_id, date, category, vendor, description, amount, created_at)
  select x.id,
         case when exists (select 1 from auth.users u where u.id = x.user_id) then x.user_id end,
         x.date, x.category, coalesce(x.vendor, ''), coalesce(x.description, ''), x.amount,
         coalesce(x.created_at, now())
    from jsonb_to_recordset(coalesce(p_data -> 'expenses', '[]')) as x (
      id uuid, user_id uuid, date date, category text, vendor text, description text, amount numeric,
      created_at timestamptz);

  perform private.log('data.replace', coalesce(nullif(btrim(p_label), ''), 'Replaced the shop''s data'));
end;
$$;
