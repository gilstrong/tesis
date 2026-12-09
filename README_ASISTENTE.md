# Asistente IA de ServiGaco — Guía y Entrenamiento

Este documento resume cómo funciona el asistente interno de ServiGaco, cómo se conecta con la base de datos de precios en Firebase y dónde ajustar sus reglas.

## 1. Conexión con la Base de Datos (Firebase)

El asistente **siempre** consulta los precios reales definidos en Firebase Realtime Database:
- Nodos leídos: `config/precios_app` y `config/precios_booklet`.
- Función encargada: `cargarCatalogoPreciosIA()` en `server.js`.
- Caché en memoria: **10 segundos** (`PRICE_CACHE_MS = 10000`).
- Invalidación automática: cada consulta genera un hash (`priceVersion`) del catálogo; si los precios cambian en Firebase, el caché de respuestas anteriores se invalida automáticamente.
- Refresco manual inmediato: puedes llamar a `POST /chat-ia/refresh-prices` después de guardar cambios desde la configuración para limpiar el caché al instante.

## 2. Archivos principales

- `server.js`:
  - Contiene el prompt del sistema (`SYSTEM`), la ruta `POST /chat-ia` y `POST /chat-ia/refresh-prices`.
  - Envía a Gemini: el catálogo JSON actual, la referencia de campos de ambas calculadoras, el estado actual del formulario y los últimos **16 mensajes** de la conversación.
- `public/assistant-config.js`:
  - Define los campos válidos de cada calculadora (`tesis` y `general`), valida combinaciones (`validateActionDetailed`) y parsea de forma segura las respuestas JSON de Gemini (`parseAssistantResponse`).
- `public/components.js`:
  - Implementa `<servigaco-ai-chat>`, mantiene el contexto del último PDF analizado durante la sesión y renderiza las tarjetas para cargar datos en la calculadora.

## 3. Reglas de negocio clave

- **Cálculos múltiples**: si el operador pide calcular dos o más servicios a la vez, el asistente calcula cada uno por separado, muestra su subtotal y suma el total general al final, dejando `formAction` en `null`.
- **Correcciones temporales**: si el operador corrige un precio en el chat, el asistente lo usa como precio temporal para esa conversación sin modificar el catálogo guardado.
- **Tesis**:
  - `Tabloide` usa el campo `paginas` y solo permite papel `satinado` y empastado `vinil`.
  - `Carta` y `Legal` usan `bn` y `color`.
- **Empastado general**: `tapa_blanda` solo está disponible en tamaño `carta`.
- **Booklet**: convierte páginas a hojas físicas con `techo(paginas / 2)`.
- **Ploteo personalizado**: calcula pies cuadrados con `(ancho × alto) / 144`.

## 4. Cómo entrenar o ajustar el asistente

1. Para cambiar **precios o servicios**: edita la configuración en Firebase; el servidor los tomará automáticamente en máximo 10 segundos (o al instante con `POST /chat-ia/refresh-prices`).
2. Para cambiar **reglas de cálculo o tono**: edita la constante `SYSTEM` en `server.js`.
3. Para agregar o modificar **campos de formulario**: actualiza `CALCULATORS` y `validateActionDetailed` en `public/assistant-config.js`.
