-- ═════════════════════════════════════════════════════════════════════
--  Pedidos SHEIN · Migración 3 de 3 — sincronización en tiempo real
--
--  Ejecútalo después de las migraciones 1 y 2. Se puede volver a ejecutar.
--  Avisa a los demás dispositivos (celular, computadora) cuando algo cambia
--  para que se actualicen solos. Realtime respeta Row Level Security: cada
--  usuario solo recibe los cambios de sus propios datos.
-- ═════════════════════════════════════════════════════════════════════

do $$
declare
  v_table text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise notice 'No existe la publicación supabase_realtime; se omite el tiempo real.';
    return;
  end if;
  if (select puballtables from pg_publication where pubname = 'supabase_realtime') then
    return; -- ya publica todas las tablas
  end if;
  foreach v_table in array array['customers', 'orders', 'products', 'payments', 'deliveries', 'delivery_items'] loop
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end;
$$;
