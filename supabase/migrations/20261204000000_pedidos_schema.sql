-- ═════════════════════════════════════════════════════════════════════
--  Pedidos SHEIN · Migración 1 de 3 — esquema, reglas de negocio y seguridad
--
--  Orden de ejecución (una sola vez, en un proyecto nuevo de Supabase):
--    1. 20261204000000_pedidos_schema.sql           ← este archivo
--    2. 20261204000100_product_images_storage.sql   (fotos privadas)
--    3. 20261204000200_realtime.sql                 (sincronización)
--  Después, para comprobar: supabase/checks/verify_installation.sql
--
--  Cómo ejecutarlo:
--    • Panel web: SQL Editor → New query → pega el archivo COMPLETO → Run.
--    • o Supabase CLI: supabase link --project-ref <ref> && supabase db push
--  El archivo se ejecuta como una sola transacción: si algo falla, no se
--  guarda nada. Si dice "already exists", ya estaba aplicado.
--
--  Contenido:
--    1. Tablas de negocio con llaves foráneas, validaciones e índices
--    2. Triggers de integridad
--    3. Reparto automático y atómico de pagos (payment_allocations)
--    4. Entregas atómicas (save_delivery / set_delivery_delivered)
--    5. Row Level Security: cada usuario solo ve y modifica sus propios datos
--
--  Montos: numeric(12,2) — aritmética decimal exacta, sin errores de redondeo.
--  Los límites de longitud coinciden con src/lib/limits.ts.
-- ═════════════════════════════════════════════════════════════════════

-- Funciones internas (no expuestas por la API de Supabase).
create schema if not exists private;
revoke all on schema private from public;


-- ─────────────────────────────────────────────────────────────────────
-- 1. Tablas
-- ─────────────────────────────────────────────────────────────────────
-- Cada tabla lleva owner_id (dueño = usuario autenticado). Las llaves
-- foráneas son compuestas (owner_id, id) para que un registro nunca pueda
-- apuntar a datos de otro usuario.

create table public.customers (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name          text not null check (char_length(btrim(name)) between 1 and 120),
  phone         text check (char_length(phone) <= 30),
  whatsapp      text check (char_length(whatsapp) <= 30),
  address       text check (char_length(address) <= 300),
  meeting_point text check (char_length(meeting_point) <= 300),
  notes         text check (char_length(notes) <= 1000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint customers_owner_id_id_key unique (owner_id, id)
);

create table public.orders (
  id                     uuid primary key default gen_random_uuid(),
  owner_id               uuid not null default auth.uid() references auth.users (id) on delete cascade,
  order_number           text not null check (char_length(btrim(order_number)) between 1 and 30),
  shein_reference        text check (char_length(shein_reference) <= 60),
  purchase_date          date not null default current_date,
  estimated_arrival_date date,
  shipping_cost          numeric(12,2) not null default 0 check (shipping_cost between 0 and 1000000),
  notes                  text check (char_length(notes) <= 1000),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint orders_owner_id_id_key unique (owner_id, id),
  constraint orders_arrival_after_purchase check (estimated_arrival_date is null or estimated_arrival_date >= purchase_date)
);

-- Número de pedido único por usuario (sin distinguir mayúsculas ni espacios).
create unique index orders_owner_order_number_key on public.orders (owner_id, lower(btrim(order_number)));

create table public.products (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- null = todavía no se compra en SHEIN ("Pendiente de compra")
  order_id    uuid,
  customer_id uuid not null,
  name        text not null check (char_length(btrim(name)) between 1 and 120),
  -- Ruta privada en Storage: <owner_id>/<archivo>.jpg
  image_path  text check (char_length(image_path) <= 300 and split_part(image_path, '/', 1) = owner_id::text),
  shein_url   text check (char_length(shein_url) <= 2048 and shein_url ~* '^https?://'),
  category    text check (char_length(category) <= 60),
  size        text check (char_length(size) <= 40),
  color       text check (char_length(color) <= 40),
  quantity    integer not null default 1 check (quantity between 1 and 9999),
  unit_cost   numeric(12,2) not null default 0 check (unit_cost between 0 and 1000000),
  unit_price  numeric(12,2) not null default 0 check (unit_price between 0 and 1000000),
  order_date  date not null default current_date,
  status      text not null default 'pending_purchase'
              check (status in ('pending_purchase', 'ordered', 'in_transit', 'received', 'ready', 'delivered')),
  notes       text check (char_length(notes) <= 1000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint products_owner_id_id_key unique (owner_id, id),
  constraint products_order_fk foreign key (owner_id, order_id)
    references public.orders (owner_id, id) on delete cascade,
  constraint products_customer_fk foreign key (owner_id, customer_id)
    references public.customers (owner_id, id) on delete cascade
);

create table public.payments (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  customer_id  uuid not null,
  -- Opcional: producto al que se dirige el pago. null = saldo general del cliente.
  product_id   uuid,
  amount       numeric(12,2) not null check (amount > 0 and amount <= 1000000),
  payment_date date not null default current_date,
  method       text not null default 'cash' check (method in ('cash', 'transfer', 'deposit', 'card', 'other')),
  notes        text check (char_length(notes) <= 1000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint payments_owner_id_id_key unique (owner_id, id),
  constraint payments_customer_fk foreign key (owner_id, customer_id)
    references public.customers (owner_id, id) on delete cascade,
  -- Si se borra el producto, el pago se conserva y pasa al saldo general.
  constraint payments_product_fk foreign key (owner_id, product_id)
    references public.products (owner_id, id) on delete set null (product_id)
);

-- Cómo se aplicó cada pago a cada producto. La mantiene la base de datos
-- automáticamente (triggers) en la misma transacción que el pago: nunca
-- queda un pago registrado sin su reparto. Solo lectura para los usuarios.
create table public.payment_allocations (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references auth.users (id) on delete cascade,
  payment_id uuid not null,
  product_id uuid not null,
  amount     numeric(12,2) not null check (amount > 0),
  created_at timestamptz not null default now(),
  constraint payment_allocations_payment_product_key unique (payment_id, product_id),
  constraint payment_allocations_payment_fk foreign key (owner_id, payment_id)
    references public.payments (owner_id, id) on delete cascade,
  constraint payment_allocations_product_fk foreign key (owner_id, product_id)
    references public.products (owner_id, id) on delete cascade
);

create table public.deliveries (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  customer_id    uuid not null,
  location       text check (char_length(location) <= 300),
  scheduled_date date,
  scheduled_time time,
  -- Fecha real de entrega (null = pendiente)
  delivered_date date,
  notes          text check (char_length(notes) <= 1000),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint deliveries_owner_id_id_key unique (owner_id, id),
  constraint deliveries_time_needs_date check (scheduled_time is null or scheduled_date is not null),
  constraint deliveries_customer_fk foreign key (owner_id, customer_id)
    references public.customers (owner_id, id) on delete cascade
);

-- Productos incluidos en cada entrega.
create table public.delivery_items (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  delivery_id uuid not null,
  product_id  uuid not null,
  created_at  timestamptz not null default now(),
  -- Un producto solo puede estar en una entrega (el índice también sirve a la llave foránea).
  constraint delivery_items_product_id_key unique (owner_id, product_id),
  constraint delivery_items_delivery_fk foreign key (owner_id, delivery_id)
    references public.deliveries (owner_id, id) on delete cascade,
  constraint delivery_items_product_fk foreign key (owner_id, product_id)
    references public.products (owner_id, id) on delete cascade
);

-- Índices para consultas por usuario y para las llaves foráneas.
create index customers_owner_created_idx           on public.customers (owner_id, created_at);
create index orders_owner_created_idx              on public.orders (owner_id, created_at);
create index products_owner_created_idx            on public.products (owner_id, created_at);
create index products_owner_order_idx              on public.products (owner_id, order_id);
create index products_owner_customer_idx           on public.products (owner_id, customer_id);
create index payments_owner_customer_idx           on public.payments (owner_id, customer_id);
create index payments_owner_product_idx            on public.payments (owner_id, product_id);
create index payment_allocations_owner_payment_idx on public.payment_allocations (owner_id, payment_id);
create index payment_allocations_owner_product_idx on public.payment_allocations (owner_id, product_id);
create index deliveries_owner_customer_idx         on public.deliveries (owner_id, customer_id);
create index delivery_items_owner_delivery_idx     on public.delivery_items (owner_id, delivery_id);


-- ─────────────────────────────────────────────────────────────────────
-- 2. Triggers de integridad
-- ─────────────────────────────────────────────────────────────────────

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger customers_set_updated_at  before update on public.customers  for each row execute function private.set_updated_at();
create trigger orders_set_updated_at     before update on public.orders     for each row execute function private.set_updated_at();
create trigger products_set_updated_at   before update on public.products   for each row execute function private.set_updated_at();
create trigger payments_set_updated_at   before update on public.payments   for each row execute function private.set_updated_at();
create trigger deliveries_set_updated_at before update on public.deliveries for each row execute function private.set_updated_at();

-- Un pago dirigido a un producto debe ser del mismo cliente que el producto.
create function private.check_payment_target()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.product_id is not null and not exists (
    select 1
      from public.products p
     where p.id = new.product_id
       and p.owner_id = new.owner_id
       and p.customer_id = new.customer_id
  ) then
    raise exception 'El producto elegido no pertenece a ese cliente.';
  end if;
  return new;
end;
$$;

create trigger payments_check_target
  before insert or update of product_id, customer_id on public.payments
  for each row execute function private.check_payment_target();

-- Una entrega solo puede incluir productos de su mismo cliente.
create function private.check_delivery_item()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1
      from public.products p
      join public.deliveries d on d.owner_id = p.owner_id and d.customer_id = p.customer_id
     where p.id = new.product_id
       and d.id = new.delivery_id
       and p.owner_id = new.owner_id
  ) then
    raise exception 'Solo puedes agregar productos del mismo cliente a una entrega.';
  end if;
  return new;
end;
$$;

create trigger delivery_items_check
  before insert or update on public.delivery_items
  for each row execute function private.check_delivery_item();

-- Si un producto cambia de cliente: sale de la entrega del cliente anterior
-- y los pagos que lo tenían como destino pasan al saldo general.
create function private.on_product_customer_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.delivery_items di
   using public.deliveries d
   where di.product_id = new.id
     and d.id = di.delivery_id
     and d.customer_id <> new.customer_id;

  update public.payments
     set product_id = null
   where product_id = new.id
     and customer_id <> new.customer_id;

  return null;
end;
$$;

create trigger products_customer_changed
  after update of customer_id on public.products
  for each row when (old.customer_id is distinct from new.customer_id)
  execute function private.on_product_customer_change();

-- Si una entrega cambia de cliente, se quitan los productos de otro cliente.
create function private.on_delivery_customer_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.delivery_items di
   using public.products p
   where di.delivery_id = new.id
     and p.id = di.product_id
     and p.customer_id <> new.customer_id;
  return null;
end;
$$;

create trigger deliveries_customer_changed
  after update of customer_id on public.deliveries
  for each row when (old.customer_id is distinct from new.customer_id)
  execute function private.on_delivery_customer_change();


-- ─────────────────────────────────────────────────────────────────────
-- 3. Reparto de pagos (misma lógica que src/lib/calc.ts → allocatePayments)
-- ─────────────────────────────────────────────────────────────────────
--   1. Los pagos se procesan por fecha de pago (y fecha de registro).
--   2. Un pago dirigido a un producto se aplica primero a ese producto, hasta
--      cubrir su saldo; el excedente pasa al saldo general.
--   3. El saldo general se aplica del producto más antiguo al más reciente
--      (fecha de pedido, fecha de registro).
--   4. Lo que sobra queda como saldo a favor del cliente (no se asigna).
-- Se recalcula para el cliente afectado en la misma transacción que el cambio.

create function private.recompute_payment_allocations(p_owner uuid, p_customer uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids       uuid[];
  v_due       numeric[];
  v_paid      numeric[];
  v_n         integer;
  v_pay       record;
  v_idx       integer;
  v_rest      numeric;
  v_applied   numeric;
  v_chunk_pay uuid[] := '{}';
  v_chunk_amt numeric[] := '{}';
  v_i         integer := 1;
  v_c         integer;
begin
  if p_owner is null or p_customer is null then
    return;
  end if;

  delete from public.payment_allocations a
   where a.owner_id = p_owner
     and (
       a.payment_id in (select p.id from public.payments p where p.owner_id = p_owner and p.customer_id = p_customer)
       or a.product_id in (select p.id from public.products p where p.owner_id = p_owner and p.customer_id = p_customer)
     );

  -- El cliente se está eliminando (borrado en cascada): no hay nada que repartir.
  if not exists (select 1 from public.customers c where c.id = p_customer and c.owner_id = p_owner) then
    return;
  end if;

  select coalesce(array_agg(p.id order by p.order_date, p.created_at, p.id), '{}'),
         coalesce(array_agg(p.quantity * p.unit_price order by p.order_date, p.created_at, p.id), '{}')
    into v_ids, v_due
    from public.products p
   where p.owner_id = p_owner
     and p.customer_id = p_customer;

  v_n := coalesce(array_length(v_ids, 1), 0);
  v_paid := array_fill(0::numeric, array[v_n]);

  -- Pagos dirigidos primero a su producto; el resto forma el saldo general.
  for v_pay in
    select p.id, p.product_id, p.amount
      from public.payments p
     where p.owner_id = p_owner
       and p.customer_id = p_customer
     order by p.payment_date, p.created_at, p.id
  loop
    v_rest := v_pay.amount;
    v_idx := case when v_pay.product_id is null then null else array_position(v_ids, v_pay.product_id) end;
    if v_idx is not null then
      v_applied := least(greatest(v_due[v_idx] - v_paid[v_idx], 0), v_rest);
      if v_applied > 0 then
        v_paid[v_idx] := v_paid[v_idx] + v_applied;
        v_rest := v_rest - v_applied;
        insert into public.payment_allocations (owner_id, payment_id, product_id, amount)
        values (p_owner, v_pay.id, v_pay.product_id, v_applied);
      end if;
    end if;
    if v_rest > 0 then
      v_chunk_pay := v_chunk_pay || v_pay.id;
      v_chunk_amt := v_chunk_amt || v_rest;
    end if;
  end loop;

  -- Saldo general: del producto más antiguo al más reciente.
  for v_c in 1 .. coalesce(array_length(v_chunk_pay, 1), 0) loop
    v_rest := v_chunk_amt[v_c];
    while v_rest > 0 and v_i <= v_n loop
      v_applied := least(greatest(v_due[v_i] - v_paid[v_i], 0), v_rest);
      if v_applied > 0 then
        v_paid[v_i] := v_paid[v_i] + v_applied;
        v_rest := v_rest - v_applied;
        insert into public.payment_allocations (owner_id, payment_id, product_id, amount)
        values (p_owner, v_chunk_pay[v_c], v_ids[v_i], v_applied)
        on conflict (payment_id, product_id)
        do update set amount = public.payment_allocations.amount + excluded.amount;
      end if;
      if v_paid[v_i] >= v_due[v_i] then
        v_i := v_i + 1;
      end if;
    end loop;
  end loop;
end;
$$;

create function private.payments_reallocate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform private.recompute_payment_allocations(old.owner_id, old.customer_id);
  end if;
  if tg_op = 'INSERT' or (tg_op = 'UPDATE' and new.customer_id is distinct from old.customer_id) then
    perform private.recompute_payment_allocations(new.owner_id, new.customer_id);
  end if;
  return null;
end;
$$;

create trigger payments_reallocate
  after insert or delete or update of amount, product_id, customer_id, payment_date on public.payments
  for each row execute function private.payments_reallocate();

create function private.products_reallocate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform private.recompute_payment_allocations(old.owner_id, old.customer_id);
  end if;
  if tg_op = 'INSERT' or (tg_op = 'UPDATE' and new.customer_id is distinct from old.customer_id) then
    perform private.recompute_payment_allocations(new.owner_id, new.customer_id);
  end if;
  return null;
end;
$$;

create trigger products_reallocate
  after insert or delete or update of quantity, unit_price, customer_id, order_date on public.products
  for each row execute function private.products_reallocate();


-- ─────────────────────────────────────────────────────────────────────
-- 4. Entregas atómicas (se llaman desde la app con supabase.rpc)
-- ─────────────────────────────────────────────────────────────────────
-- Se ejecutan con los permisos del usuario (RLS aplica) y en una sola
-- transacción: si algo falla, no se guarda nada.

create function public.save_delivery(
  p_delivery_id    uuid,
  p_customer_id    uuid,
  p_location       text,
  p_scheduled_date date,
  p_scheduled_time time,
  p_delivered_date date,
  p_notes          text,
  p_product_ids    uuid[]
)
returns public.deliveries
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_delivery           public.deliveries;
  v_previous_delivered date;
  v_ids                uuid[];
  v_to_add             uuid[];
begin
  if auth.uid() is null then
    raise exception 'Tu sesión expiró. Vuelve a iniciar sesión.' using errcode = '42501';
  end if;

  select coalesce(array_agg(distinct t.x), '{}')
    into v_ids
    from unnest(coalesce(p_product_ids, '{}'::uuid[])) as t(x)
   where t.x is not null;

  if cardinality(v_ids) = 0 then
    raise exception 'Elige al menos un producto para entregar.';
  end if;

  if p_delivery_id is null then
    insert into public.deliveries (customer_id, location, scheduled_date, scheduled_time, delivered_date, notes)
    values (p_customer_id, p_location, p_scheduled_date, p_scheduled_time, p_delivered_date, p_notes)
    returning * into v_delivery;
  else
    select d.delivered_date
      into v_previous_delivered
      from public.deliveries d
     where d.id = p_delivery_id
       for update;
    if not found then
      raise exception 'La entrega ya no existe.' using errcode = 'P0002';
    end if;
    update public.deliveries
       set customer_id    = p_customer_id,
           location       = p_location,
           scheduled_date = p_scheduled_date,
           scheduled_time = p_scheduled_time,
           delivered_date = p_delivered_date,
           notes          = p_notes
     where id = p_delivery_id
    returning * into v_delivery;
  end if;

  if exists (
    select 1
      from unnest(v_ids) as t(x)
      left join public.products p on p.id = t.x
     where p.id is null or p.customer_id <> v_delivery.customer_id
  ) then
    raise exception 'Algunos productos ya no existen o no pertenecen a este cliente.';
  end if;

  if exists (
    select 1
      from public.delivery_items di
     where di.product_id = any (v_ids)
       and di.delivery_id <> v_delivery.id
  ) then
    raise exception 'Uno de los productos ya está en otra entrega.';
  end if;

  delete from public.delivery_items di
   where di.delivery_id = v_delivery.id
     and not (di.product_id = any (v_ids));

  select coalesce(array_agg(t.x), '{}')
    into v_to_add
    from unnest(v_ids) as t(x)
   where not exists (
     select 1 from public.delivery_items di where di.delivery_id = v_delivery.id and di.product_id = t.x
   );

  insert into public.delivery_items (delivery_id, product_id)
  select v_delivery.id, t.x from unnest(v_to_add) as t(x);

  if v_delivery.delivered_date is not null then
    update public.products set status = 'delivered' where id = any (v_ids) and status <> 'delivered';
  else
    -- Al programar la entrega, lo recibido pasa a "Listo para entrega".
    update public.products set status = 'ready' where id = any (v_to_add) and status = 'received';
    -- Si se quitó la fecha real de entrega, sus productos vuelven a "Listo".
    if v_previous_delivered is not null then
      update public.products set status = 'ready' where id = any (v_ids) and status = 'delivered';
    end if;
  end if;

  return v_delivery;
end;
$$;

-- Marca una entrega como realizada (fecha) o la deshace (null).
create function public.set_delivery_delivered(p_delivery_id uuid, p_delivered_date date)
returns public.deliveries
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_delivery public.deliveries;
begin
  update public.deliveries
     set delivered_date = p_delivered_date
   where id = p_delivery_id
  returning * into v_delivery;
  if not found then
    raise exception 'La entrega ya no existe.' using errcode = 'P0002';
  end if;

  if p_delivered_date is not null then
    update public.products p
       set status = 'delivered'
      from public.delivery_items di
     where di.delivery_id = p_delivery_id
       and p.id = di.product_id
       and p.status <> 'delivered';
  else
    update public.products p
       set status = 'ready'
      from public.delivery_items di
     where di.delivery_id = p_delivery_id
       and p.id = di.product_id
       and p.status = 'delivered';
  end if;

  return v_delivery;
end;
$$;


-- ─────────────────────────────────────────────────────────────────────
-- 5. Seguridad: privilegios y Row Level Security
-- ─────────────────────────────────────────────────────────────────────
-- Usuarios anónimos: sin acceso. Usuarios autenticados: solo sus filas.

revoke all on table
  public.customers, public.orders, public.products, public.payments,
  public.payment_allocations, public.deliveries, public.delivery_items
  from anon, authenticated;

grant select, insert, update, delete on table
  public.customers, public.orders, public.products, public.payments,
  public.deliveries, public.delivery_items
  to authenticated;

-- El reparto de pagos lo escribe solo la base de datos.
grant select on table public.payment_allocations to authenticated;

-- Las funciones internas solo las ejecuta la base de datos (triggers).
revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function public.save_delivery(uuid, uuid, text, date, time, date, text, uuid[]) from public, anon;
revoke all on function public.set_delivery_delivered(uuid, date) from public, anon;
grant execute on function public.save_delivery(uuid, uuid, text, date, time, date, text, uuid[]) to authenticated;
grant execute on function public.set_delivery_delivered(uuid, date) to authenticated;

alter table public.customers           enable row level security;
alter table public.orders              enable row level security;
alter table public.products            enable row level security;
alter table public.payments            enable row level security;
alter table public.payment_allocations enable row level security;
alter table public.deliveries          enable row level security;
alter table public.delivery_items      enable row level security;

create policy "customers: select own" on public.customers for select to authenticated using (owner_id = (select auth.uid()));
create policy "customers: insert own" on public.customers for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "customers: update own" on public.customers for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "customers: delete own" on public.customers for delete to authenticated using (owner_id = (select auth.uid()));

create policy "orders: select own" on public.orders for select to authenticated using (owner_id = (select auth.uid()));
create policy "orders: insert own" on public.orders for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "orders: update own" on public.orders for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "orders: delete own" on public.orders for delete to authenticated using (owner_id = (select auth.uid()));

create policy "products: select own" on public.products for select to authenticated using (owner_id = (select auth.uid()));
create policy "products: insert own" on public.products for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "products: update own" on public.products for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "products: delete own" on public.products for delete to authenticated using (owner_id = (select auth.uid()));

create policy "payments: select own" on public.payments for select to authenticated using (owner_id = (select auth.uid()));
create policy "payments: insert own" on public.payments for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "payments: update own" on public.payments for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "payments: delete own" on public.payments for delete to authenticated using (owner_id = (select auth.uid()));

create policy "payment_allocations: select own" on public.payment_allocations for select to authenticated using (owner_id = (select auth.uid()));

create policy "deliveries: select own" on public.deliveries for select to authenticated using (owner_id = (select auth.uid()));
create policy "deliveries: insert own" on public.deliveries for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "deliveries: update own" on public.deliveries for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "deliveries: delete own" on public.deliveries for delete to authenticated using (owner_id = (select auth.uid()));

create policy "delivery_items: select own" on public.delivery_items for select to authenticated using (owner_id = (select auth.uid()));
create policy "delivery_items: insert own" on public.delivery_items for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "delivery_items: update own" on public.delivery_items for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "delivery_items: delete own" on public.delivery_items for delete to authenticated using (owner_id = (select auth.uid()));
