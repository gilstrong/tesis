# ServiGaco — Plataforma de Cotización y Facturación Fiscal

Sistema web operativo para **ServiGaco (Centro de Copiado S & C, SRL)** orientado a la cotización rápida en mostrador, análisis automático de archivos PDF, estimación física de lomo para empastado, emisión de comprobantes fiscales (NCF) y generación de reportes contables para la DGII.

## Módulos principales

- **Calculadora de Tesis (`public/index.html`, `public/script.js`)**: cálculo por rangos de páginas en B/N, color y satinado, tamaños Carta/Legal/Tabloide, empastado tapa dura o espiral, tarifa especial ITLA, estimador visual de lomo e integración con el analizador de PDF.
- **Servicios Generales (`public/calculadora_general.html`, `public/scriptgeneral.js`)**: impresiones generales, libros/booklets, servicios configurables, carrito de cotización persistente, guardado en Firebase Realtime Database y envío de cotización por WhatsApp.
- **Facturación DGII y Reportes (`public/scriptgeneral.js`)**:
  - Secuencias atómicas de comprobantes `B01` (Crédito Fiscal), `B02` (Consumo), `B14` (Regímenes Especiales), `B15` (Gubernamental) y `B04` (Notas de Crédito).
  - Validación de RNC (9 dígitos) y Cédula (11 dígitos) mediante algoritmo Módulo 10 / 11 de DGII/JCE.
  - Búsqueda de contribuyentes contra catálogo en Firebase con respaldo en caché local offline.
  - Desglose automático de ITBIS (18%) e ISR (10%), historial con búsqueda y cierre diario, impresión térmica/navegador, descarga de PDF y exportación de **Reporte 607**, **IT-1** (Excel/PDF), **Ventas del día** y respaldo JSON.
- **Motor PDF y Análisis (`controllers/pdfController.js`)**:
  - `POST /analizar-pdf`: inspección de cantidad de páginas y detección de páginas a color vs. B/N.
  - `POST /generar-pdf`: renderizado headless con Chromium/Puppeteer para cotizaciones y facturas fiscales con firma y sello embebidos.
- **Asistente de Cotización (`POST /chat-ia`, `public/components.js`)**: respuestas locales para consultas básicas y cálculo asistido conectado al catálogo dinámico de precios (`public/pricing-config.js`).

## Estructura del proyecto

```text
.
├── server.js                    # Servidor Express, rutas API, /health y archivos estáticos
├── config/firebase.js           # Inicialización de Firebase Admin SDK
├── controllers/pdfController.js # Análisis de PDFs y generación de facturas/cotizaciones PDF
├── tesis/pdfController.js       # Re-exportación de compatibilidad
├── public/
│   ├── index.html               # Vista principal: Calculadora de Tesis
│   ├── calculadora_general.html # Vista de Servicios Generales y Facturación
│   ├── pricing-config.js        # Catálogo base compartido cliente/servidor y validaciones
│   ├── components.js            # Web Components (navegación, ajustes, progreso PDF, chat)
│   ├── script.js                # Lógica de cotización de tesis y estimador de lomo
│   └── scriptgeneral.js         # Lógica de servicios generales, facturación NCF y DGII
└── test/smoke.test.js           # Pruebas de humo para catálogo, controladores y normalización
```

## Requisitos e instalación

1. Instalar dependencias (Node.js 18+):

```bash
npm install
```

2. Configurar variables de entorno en `.env` en la raíz del proyecto (no versionar este archivo):

```env
PORT=3000
GEMINI_API_KEY=tu_clave_gemini
FIREBASE_DATABASE_URL=https://servigaco-default-rtdb.firebaseio.com
```

Para Firebase Admin en servidor, colocar `serviceAccountKey.json` en la raíz o definir `FIREBASE_SERVICE_ACCOUNT_JSON`.

## Comandos

```bash
# Iniciar servidor en http://localhost:3000
npm start

# Compilar estilos Tailwind hacia public/tailwind.css
npm run build:css

# Ejecutar pruebas automatizadas
npm test
```

## Endpoints HTTP

- `GET /`: página principal de Calculadora de Tesis.
- `GET /health`: estado operativo del servicio y tiempo de actividad (`status`, `service`, `uptimeSeconds`, `timestamp`).
- `POST /analizar-pdf`: recibe campo multipart `pdf` y devuelve conteo de páginas B/N y color.
- `POST /generar-pdf`: acepta `{ html, filename }` o datos JSON estructurados de factura y devuelve `application/pdf`.
- `POST /chat-ia`: endpoint conversacional respaldado por el catálogo de precios vigente.
