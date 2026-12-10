# Generador de Bauches y Recibos Digitales

Aplicación web de una sola página para crear recibos (bauches) con tu negocio, enviarlos por WhatsApp, descargarlos como PNG y guardarlos en Supabase.

## Archivos

- `index.html` – interfaz y estilos.
- `app.js` – lógica: artículos, vista previa, WhatsApp, descarga PNG y guardado en Supabase.
- `config.js` – URL y clave publicable de Supabase.
- `supabase/schema.sql` – tabla `recibos` con seguridad por filas (RLS).

## Puesta en marcha

### 1. Base de datos (Supabase)

1. Abre tu proyecto en Supabase → **SQL Editor**.
2. Pega el contenido de `supabase/schema.sql` y ejecútalo.

### 2. Configuración

1. En Supabase → **Project Settings → API**, copia la **Project URL** y la clave **publishable / anon**.
2. Pégalas en `config.js`.
3. Nunca pongas la clave `service_role` en el código del sitio.

### 3. Publicar en GitHub Pages

1. Sube estos archivos al repositorio.
2. En GitHub → **Settings → Pages** → Source: `Deploy from a branch`, rama `main`, carpeta `/ (root)`.
3. La app quedará en `https://marte665-lab.github.io/Recib-De-/`.

## Uso

- Edita el nombre, subtítulo y color del negocio.
- Agrega artículos con descripción, cantidad y precio.
- **Enviar por WhatsApp**: en celulares con soporte, comparte la imagen directamente; si no, abre WhatsApp con el texto y descarga la imagen para adjuntarla.
- **Descargar PNG**: guarda el recibo como imagen.
- **Guardar en la nube**: registra el recibo en la tabla `recibos`.

## Notas de seguridad

Con la política actual, cualquiera que tenga la página puede **insertar** recibos en la base de datos, pero no puede leerlos. Si necesitas ver el historial, agrega una pantalla protegida con inicio de sesión de Supabase Auth y una política `select` solo para usuarios autenticados.

## Instalar y compartir

- **Compartir:** abre `compartir.html` (por ejemplo, https://marte665-lab.github.io/Recib-De-/compartir.html). Ahí aparece el código QR y el enlace para compartir.
- **Instalar en Android:** abre el enlace en Chrome o Samsung Internet, toca el menú ⋮ y elige **Instalar aplicación**.
- **Instalar en iPhone:** abre el enlace en Safari, toca **Compartir** y elige **Agregar a pantalla de inicio**.

Archivos de instalación: `manifest.json` (nombre e íconos), `sw.js` (permite usar la app sin conexión) e `icon-192.png` / `icon-512.png`.
