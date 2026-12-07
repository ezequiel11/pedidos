# Pedidos SHEIN

Aplicación web para administrar pedidos de SHEIN: pedidos, productos, clientes, pagos (parciales, totales y saldo general) y entregas. Funciona en celular y computadora, en español de México y con montos en MXN.

- **Frontend:** React + TypeScript + Vite + Tailwind CSS + Lucide.
- **Backend:** Supabase (Postgres con Row Level Security, Auth con correo y contraseña, Storage privado y Realtime).
- **Hospedaje:** Vercel. La app queda disponible en internet sin que tu computadora esté encendida.

---

## Índice

1. [Uso local](#1-uso-local)
2. [Modo demostración](#2-modo-demostración)
3. [Configurar Supabase desde el panel web](#3-configurar-supabase-desde-el-panel-web)
4. [Variables de entorno](#4-variables-de-entorno)
5. [Probar la conexión real](#5-probar-la-conexión-real)
6. [Verificar Row Level Security y la persistencia](#6-verificar-row-level-security-y-la-persistencia)
7. [Publicar en Vercel](#7-publicar-en-vercel)
8. [Pruebas automáticas](#8-pruebas-automáticas)
9. [Seguridad](#9-seguridad)
10. [Limitaciones conocidas](#10-limitaciones-conocidas)

---

## 1. Uso local

Requisitos: Node.js 22 o más reciente.

```bash
npm install          # si tu red bloquea el registro público de npm, usa un registro interno
cp .env.example .env.local   # y llena los valores (sección 4)
npm run dev          # http://localhost:5173 con tus datos reales de Supabase
```

| Comando | Qué hace |
|---|---|
| `npm run dev` | App con **Supabase** (lee `.env.local`) |
| `npm run dev:demo` | App con **datos de ejemplo** (no toca Supabase) |
| `npm run build` | Compila para producción (`dist/`) |
| `npm run verify:supabase` | Revisa tu proyecto real de Supabase (sección 5) |
| `npm test` | Pruebas unitarias, de base de datos y de flujo completo |
| `npm run test:e2e` | Pruebas en Chrome real (celular y computadora) |
| `npm run lint` | Revisión de código |

## 2. Modo demostración

- Se activa **solo a propósito**, con `npm run dev:demo` o con `VITE_DEMO_MODE=true`.
- Los datos de ejemplo se guardan solo en ese navegador (`localStorage`), separados por completo de Supabase. Nunca se suben a la base de datos.
- **Nunca se activa sola.** Si faltan variables o Supabase falla, la app muestra el problema en pantalla en lugar de cambiarse a la demo.

**Para desactivar la demo:** deja `VITE_DEMO_MODE` vacío (o en `false`) en `.env.local` y en Vercel, y usa `npm run dev`, no `npm run dev:demo`. Reinicia `npm run dev` después de cambiar `.env.local`.

## 3. Configurar Supabase desde el panel web

Enlaces directos del panel. Reemplaza `<ref>` por el identificador de tu proyecto: es lo que va antes de `.supabase.co` en tu URL.

| Pantalla | Enlace |
|---|---|
| SQL Editor (consulta nueva) | `https://supabase.com/dashboard/project/<ref>/sql/new` |
| Authentication → Sign In / Providers | `https://supabase.com/dashboard/project/<ref>/auth/providers` |
| Authentication → Users | `https://supabase.com/dashboard/project/<ref>/auth/users` |
| Authentication → URL Configuration | `https://supabase.com/dashboard/project/<ref>/auth/url-configuration` |
| Storage | `https://supabase.com/dashboard/project/<ref>/storage/buckets` |
| Table Editor | `https://supabase.com/dashboard/project/<ref>/editor` |
| Project Settings → API Keys | `https://supabase.com/dashboard/project/<ref>/settings/api-keys` |

### 3.1 Ejecutar las migraciones (SQL Editor), en este orden

En Supabase → **SQL Editor** → **New query**, pega cada archivo **completo** y presiona **Run**. Ejecuta cada uno una sola vez, en orden.

Atajo para copiar un archivo completo en macOS, desde la carpeta del proyecto:

```bash
pbcopy < supabase/migrations/20261204000000_pedidos_schema.sql
```

| # | Archivo | Qué crea |
|---|---|---|
| 1 | `supabase/migrations/20261204000000_pedidos_schema.sql` | Tablas, llaves foráneas, validaciones, índices, reparto atómico de pagos, entregas atómicas y Row Level Security |
| 2 | `supabase/migrations/20261204000100_product_images_storage.sql` | Bucket **privado** `product-images` y sus políticas |
| 3 | `supabase/migrations/20261204000200_realtime.sql` | Sincronización en tiempo real entre dispositivos |
| ✔ | `supabase/checks/verify_installation.sql` | **Solo lectura.** Comprueba todo lo anterior |

- Cada archivo se ejecuta como una sola transacción: si algo falla, no se guarda nada de ese archivo.
- Si el editor muestra una advertencia de "operación destructiva", es por los `delete`, `revoke` y `drop policy` que vienen dentro del script. Confirma con **Run this query**.
- Si el archivo 1 responde `already exists`, ya estaba aplicado.
- Los archivos 2 y 3 se pueden volver a ejecutar sin problema.
- Al final ejecuta `verify_installation.sql`. **Todas las filas deben salir con `ok = true`.** Si alguna sale en `false`, la columna `como_corregir` dice qué hacer.

Con Supabase CLI también funciona: `supabase link --project-ref <ref>` y luego `supabase db push`.

### 3.2 Autenticación: correo y contraseña, sin registro público

1. **Authentication → Sign In / Providers**:
   - **Email**: activado.
   - **Allow new users to sign up**: **desactivado**. Así nadie puede crear cuentas por su cuenta; solo entran los usuarios que tú crees.
   - Opcional: sube la longitud mínima de contraseña a 8 o más.
2. **Authentication → URL Configuration**:
   - **Site URL**: tu URL de Vercel (por ejemplo `https://pedidos.vercel.app`). Mientras no la tengas, usa `http://localhost:5173`.
   - **Redirect URLs**: agrega `http://localhost:5173/**` y `https://TU-APP.vercel.app/**`. Las necesita el enlace de "¿Olvidaste tu contraseña?".

### 3.3 Crear el usuario inicial

1. **Authentication → Users → Add user → Create new user**.
2. Escribe el correo y una contraseña segura, y marca **Auto Confirm User**.
3. Con ese correo y contraseña inicias sesión en la app, en cualquier dispositivo.

Para agregar más personas repite estos pasos. Cada usuario tiene sus propios datos, separados de los demás.

### 3.4 Almacenamiento privado de fotos

La **migración 2** ya configura todo. Para revisarlo: **Storage → product-images** debe verse **sin** la etiqueta "Public".

Si prefieres hacerlo a mano, sin SQL:

1. **Storage → New bucket**:
   - Nombre: `product-images`.
   - **Public bucket: desactivado**.
   - Restrict file size: **5 MB**.
   - Allowed MIME types: `image/jpeg, image/png, image/webp`.
2. **Storage → Policies → product-images → New policy → For full customization**. Crea 4 políticas, una por operación (SELECT, INSERT, UPDATE y DELETE):
   - Target roles: `authenticated`.
   - Definición (USING y/o WITH CHECK):
     ```sql
     bucket_id = 'product-images' and (storage.foldername(name))[1] = (select auth.uid())::text
     ```

La app guarda cada foto en `<id del usuario>/<archivo>.jpg` y la muestra con enlaces firmados que caducan en 1 hora. Nadie más puede verla.

## 4. Variables de entorno

Archivo `.env.local` en la raíz del proyecto (ya está en `.gitignore`, **nunca se sube a Git**):

```dotenv
VITE_SUPABASE_URL=https://TU-PROYECTO.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxxxxxxxxxxxxxx
VITE_DEMO_MODE=
```

| Variable | Dónde se obtiene | Notas |
|---|---|---|
| `VITE_SUPABASE_URL` | Project Settings → Data API → Project URL (o botón **Connect**) | Obligatoria |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Project Settings → API Keys → **Publishable key** (`sb_publishable_…`) | Obligatoria. En proyectos anteriores también sirve la llave `anon` |
| `VITE_DEMO_MODE` | — | Vacío o `false` = Supabase. `true` = demo |

- Los nombres deben empezar con **`VITE_`**. El botón "Connect" de Supabase muestra `NEXT_PUBLIC_…` (para Next.js): esos nombres **no** sirven aquí. Si los usas, la app te avisa en pantalla.
- **Nunca** uses la *secret key* (`sb_secret_…`) ni la `service_role`: la app las rechaza.
- La llave pública sí puede ir en el navegador, porque los datos están protegidos con Row Level Security.

## 5. Probar la conexión real

### 5.1 Desde la terminal

```bash
npm run verify:supabase
```

Revisa, sin iniciar sesión:

- La URL y la llave.
- Que Supabase responda.
- Que el **registro público esté desactivado** y el inicio de sesión con correo, activado.
- Que las 7 tablas existan y estén **cerradas** para personas sin sesión.

Prueba completa con tu usuario (pide correo y contraseña; la contraseña no se muestra):

```bash
npm run verify:supabase -- --login
```

Hace todo esto con datos reales y, al terminar, borra los datos de prueba ("Verificación …"):

1. Crea cliente, pedido y producto.
2. Registra un pago parcial y luego el pago final, y comprueba el reparto automático y exacto.
3. Programa la entrega y la marca como entregada.
4. Lee los datos desde otra sesión (persistencia).
5. Comprueba el tiempo real.
6. Sube una foto, la abre con un enlace firmado y confirma que **no** es pública.

Si tienes la app abierta mientras corre, verás aparecer y desaparecer esos datos de prueba.

- Si tu red usa un proxy (`HTTPS_PROXY`), el script lo detecta y lo usa.
- En macOS también usa los certificados del sistema, por si el proxy de tu empresa inspecciona HTTPS.
- Para no escribir credenciales cada vez, puedes usar las variables `VERIFY_EMAIL` y `VERIFY_PASSWORD`.

### 5.2 Desde la app

1. `npm run dev` y abre http://localhost:5173.
2. Debe aparecer **Iniciar sesión**, sin la franja amarilla "Modo demostración".
3. Entra con el usuario de la sección 3.3 y crea un pedido de prueba.
4. En Supabase → **Table Editor → orders** debe aparecer el pedido.

Si la app dice "Ejecuta las migraciones de Supabase", falta la sección 3.1.

## 6. Verificar Row Level Security y la persistencia

1. **Estructura.** Ejecuta `supabase/checks/verify_installation.sql` en SQL Editor. Revisa:
   - RLS activado en las 7 tablas.
   - 4 políticas por tabla (1 en `payment_allocations`, que es solo lectura).
   - Sin acceso para usuarios anónimos.
   - Bucket privado y tiempo real.

   Todas las filas deben salir con `ok = true`.
2. **Sin sesión.** `npm run verify:supabase` debe marcar ✔ en "Las 7 tablas existen y están cerradas para usuarios sin sesión".
3. **Entre dos usuarios.**
   1. Crea un segundo usuario de prueba (sección 3.3).
   2. Ejecuta `npm run verify:supabase -- --login --second-user`.
   3. Comprueba que el segundo usuario **no puede** ver, modificar ni borrar los clientes, pedidos, productos, pagos, entregas ni fotos del primero, ni ligar datos a ellos.
4. **Manual en SQL Editor.** Simula a otro usuario; debe salir `0` aunque tengas clientes. Pega las 3 líneas juntas y presiona Run; el editor muestra el resultado de la última:
   ```sql
   set local role authenticated;
   select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000000","role":"authenticated"}', true);
   select count(*) as clientes_visibles from public.customers;  -- 0
   ```
   - Con el id de tu usuario (Authentication → Users → columna UID) en lugar de los ceros, verás solo tus clientes.
   - El cambio de rol dura solo esa ejecución.
   - También puedes usar el selector de rol del SQL Editor, junto al botón Run, que dice `postgres`:
     - Con `anon`, `select count(*) from public.customers;` debe dar *permission denied*.
     - Con `authenticated` y un usuario elegido, muestra solo los datos de ese usuario.
5. **Persistencia y sincronización.**
   1. Abre la app en la computadora y en el celular con el mismo usuario.
   2. Registra un pago en uno: el otro se actualiza solo.
   3. Cierra sesión, recarga y vuelve a entrar: los datos siguen ahí.

## 7. Publicar en Vercel

1. **Add New → Project** e importa el repositorio de GitHub. Vercel detecta Vite.
2. Revisa la configuración: `vercel.json` ya define el build, las rutas de la SPA y los encabezados de seguridad.
3. **Settings → Environment Variables**: agrega `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` (Production y Preview). **No** agregues `VITE_DEMO_MODE=true`.
4. **Deploy.** Copia la URL final y agrégala en Supabase → Authentication → URL Configuration (Site URL y Redirect URLs).
5. Si cambias variables, vuelve a desplegar (Deployments → Redeploy). Vite las incluye al compilar.
6. Abre la URL en el celular, inicia sesión y repite la sección 5.2.

Si usas un dominio propio para Supabase (no `*.supabase.co`), agrégalo a `connect-src` e `img-src` del `Content-Security-Policy` en `vercel.json`.

## 8. Pruebas automáticas

```bash
npm test           # Vitest
npm run test:e2e   # Playwright con Google Chrome (o PLAYWRIGHT_CHANNEL=chromium)
```

- **Cálculos**: totales, ganancia, pagos parciales y completos, saldo general y saldo a favor.
- **Base de datos**: las migraciones reales en Postgres (PGlite), con una réplica mínima de Supabase. Cubre:
  - RLS entre usuarios y usuarios anónimos bloqueados.
  - Llaves foráneas, límites y decimales exactos.
  - Reparto de pagos idéntico al de la app, atómico.
  - Entregas atómicas, borrados en cascada y fotos por carpeta.
  - Que el script de verificación funcione.
- **Datos**: persistencia de la demo, cliente de Supabase (paginación, RPC, fotos firmadas, tiempo real).
- **Autenticación**: inicio de sesión, sin registro público, errores claros, recuperación de contraseña y cierre de sesión.
- **Flujo completo en la interfaz**: pedido → producto → cliente → estado → pago parcial → pago total → entrega → entregada → CSV.
- **Celular y computadora (Chrome real)**:
  - Sin desbordes a 360, 390 y 412 px.
  - La navegación cambia según el dispositivo.
  - Los formularios caben en pantalla.
  - Los datos siguen ahí al recargar.

## 9. Seguridad

- Row Level Security en todas las tablas: cada usuario solo ve y modifica sus propios datos. Además, las llaves foráneas incluyen al dueño, así que no se pueden ligar registros de otra persona.
- Los usuarios anónimos no tienen permisos. El reparto de pagos solo lo escribe la base de datos.
- Sin registro público: los usuarios se crean desde el panel de Supabase.
- Las fotos van en un bucket privado y se ven con enlaces firmados temporales.
- Solo la llave pública va en el navegador, y la app rechaza llaves secretas. `.env.local` está en `.gitignore`.
- Encabezados de seguridad en Vercel: CSP, `X-Frame-Options: DENY`, `nosniff`, etc.

## 10. Limitaciones conocidas

- Cada cuenta tiene sus propios datos. No hay cuentas compartidas entre varias personas.
- Se necesita internet. No hay modo sin conexión ni cola de cambios pendientes.
- Algunas redes de empresa bloquean WebSocket. En esas redes la app funciona normal, pero los otros dispositivos no se actualizan solos: hay que recargar la página para ver los cambios.
- Si falla el borrado de una foto en Storage, el archivo puede quedar huérfano. No afecta a los datos.
- El reparto de pagos se calcula en la base de datos y también en la app, para mostrarlo al instante. Una prueba automática verifica que ambos coincidan.
- El correo integrado de Supabase tiene límites de envío y solo entrega a correos del equipo del proyecto. Para recuperar contraseñas de otras personas, configura un SMTP propio (Authentication → Emails → SMTP Settings).
