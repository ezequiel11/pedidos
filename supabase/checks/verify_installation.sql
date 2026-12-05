-- ═════════════════════════════════════════════════════════════════════
--  Pedidos SHEIN · Verificación de la instalación (SOLO LECTURA)
--
--  Ejecútalo en SQL Editor → New query → Run, después de las 3 migraciones.
--  No modifica nada. Resultado esperado: TODAS las filas con ok = true.
--  Si alguna sale en false, la columna "como_corregir" dice qué hacer.
-- ═════════════════════════════════════════════════════════════════════

with
tablas (orden, nombre, politicas) as (
  values (1, 'customers', 4), (2, 'orders', 4), (3, 'products', 4), (4, 'payments', 4),
         (5, 'payment_allocations', 1), (6, 'deliveries', 4), (7, 'delivery_items', 4)
),
t as (
  select tablas.*, to_regclass('public.' || nombre) as oid from tablas
),
funciones (orden, nombre, firma) as (
  values (1, 'save_delivery', 'public.save_delivery(uuid, uuid, text, date, time without time zone, date, text, uuid[])'),
         (2, 'set_delivery_delivered', 'public.set_delivery_delivered(uuid, date)')
),
f as (
  select funciones.*, to_regprocedure(firma) as oid from funciones
),
revisiones (grupo, orden, revision, ok, como_corregir) as (
  select 1, orden, 'Tabla ' || nombre || ' creada',
         oid is not null,
         'Ejecuta la migración 1 (20261204000000_pedidos_schema.sql)'
    from t
  union all
  select 2, orden, 'RLS activado en ' || nombre,
         coalesce((select c.relrowsecurity from pg_class c where c.oid = t.oid), false),
         'Ejecuta la migración 1'
    from t
  union all
  select 3, orden, nombre || ': ' || politicas || ' política(s) de acceso por usuario',
         (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = t.nombre) = politicas,
         'Ejecuta la migración 1'
    from t
  union all
  select 4, orden, nombre || ': sin acceso para usuarios sin sesión (anon)',
         coalesce(not has_table_privilege('anon', oid, 'select, insert, update, delete'), false),
         'Ejecuta la migración 1'
    from t
  union all
  select 5, 1, 'payment_allocations: los usuarios solo pueden leer el reparto',
         coalesce(
           has_table_privilege('authenticated', to_regclass('public.payment_allocations'), 'select')
           and not has_table_privilege('authenticated', to_regclass('public.payment_allocations'), 'insert, update, delete'),
           false),
         'Ejecuta la migración 1'
  union all
  select 6, orden, 'Función ' || nombre || ': solo usuarios con sesión',
         coalesce(has_function_privilege('authenticated', oid, 'execute')
                  and not has_function_privilege('anon', oid, 'execute'), false),
         'Ejecuta la migración 1'
    from f
  union all
  select 6, 3, 'Reparto de pagos interno: no se puede llamar desde la API',
         coalesce(not has_function_privilege('authenticated', to_regprocedure('private.recompute_payment_allocations(uuid, uuid)'), 'execute'), false),
         'Ejecuta la migración 1'
  union all
  select 7, 1, 'Reparto automático de pagos al registrar o editar pagos (trigger)',
         exists (select 1 from pg_trigger where tgname = 'payments_reallocate' and tgrelid = to_regclass('public.payments')),
         'Ejecuta la migración 1'
  union all
  select 7, 2, 'Reparto automático al editar productos (trigger)',
         exists (select 1 from pg_trigger where tgname = 'products_reallocate' and tgrelid = to_regclass('public.products')),
         'Ejecuta la migración 1'
  union all
  select 8, 1, 'Bucket product-images creado y PRIVADO',
         exists (select 1 from storage.buckets b where b.id = 'product-images' and not b.public),
         'Ejecuta la migración 2 (20261204000100_product_images_storage.sql)'
  union all
  select 8, 2, 'Fotos: 4 políticas (cada usuario solo su carpeta)',
         (select count(*) from pg_policies p
           where p.schemaname = 'storage' and p.tablename = 'objects' and p.policyname like 'product-images:%') = 4,
         'Ejecuta la migración 2'
  union all
  select 9, 1, 'Tiempo real activado en 6 tablas',
         coalesce((select puballtables from pg_publication where pubname = 'supabase_realtime'), false)
         or (select count(*) from pg_publication_tables pt
              where pt.pubname = 'supabase_realtime' and pt.schemaname = 'public'
                and pt.tablename in ('customers', 'orders', 'products', 'payments', 'deliveries', 'delivery_items')) = 6,
         'Ejecuta la migración 3 (20261204000200_realtime.sql)'
  union all
  select 10, 1, 'Hay al menos un usuario para iniciar sesión',
         exists (select 1 from auth.users),
         'Authentication → Users → Add user → Create new user (marca Auto Confirm User)'
)
select revision,
       ok,
       case when ok then '' else como_corregir end as como_corregir
  from revisiones
 order by grupo, orden;
