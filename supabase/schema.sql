-- Tabla para guardar los recibos generados desde la app.
create table if not exists public.recibos (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  numero      text not null,
  negocio     text,
  subtitulo   text,
  cliente     text,
  telefono    text,
  moneda      text,
  articulos   jsonb not null default '[]'::jsonb,
  total       numeric(12,2) not null default 0,
  nota        text
);

alter table public.recibos enable row level security;

-- La app usa la clave publicable (anon): solo puede INSERTAR recibos.
-- No se permite leer, editar ni borrar desde el navegador.
drop policy if exists "anon puede insertar recibos" on public.recibos;
create policy "anon puede insertar recibos"
  on public.recibos for insert
  to anon
  with check (true);
