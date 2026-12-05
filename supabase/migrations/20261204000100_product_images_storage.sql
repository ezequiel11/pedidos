-- ═════════════════════════════════════════════════════════════════════
--  Pedidos SHEIN · Migración 2 de 3 — fotos de productos en un bucket PRIVADO
--
--  Ejecútalo después de 20261204000000_pedidos_schema.sql
--  (SQL Editor → New query → pega el archivo completo → Run).
--  Se puede volver a ejecutar sin problema.
--
--  • Bucket "product-images": privado, máximo 5 MB, solo JPG, PNG o WebP.
--  • Cada usuario solo puede ver, subir, cambiar y borrar archivos dentro de
--    su propia carpeta <id del usuario>/ (la app guarda ahí cada foto).
--  • La app muestra las fotos con URLs firmadas que caducan en 1 hora.
-- ═════════════════════════════════════════════════════════════════════

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "product-images: select own folder" on storage.objects;
drop policy if exists "product-images: insert own folder" on storage.objects;
drop policy if exists "product-images: update own folder" on storage.objects;
drop policy if exists "product-images: delete own folder" on storage.objects;

create policy "product-images: select own folder" on storage.objects for select to authenticated
  using (bucket_id = 'product-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "product-images: insert own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "product-images: update own folder" on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'product-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "product-images: delete own folder" on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
