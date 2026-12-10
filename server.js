require('dotenv').config();
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFile } = require('child_process');
const https = require('https');
const crypto = require('crypto');
const { GoogleGenAI } = require('@google/genai');
const cors = require('cors');
const { DEFAULTS: DEFAULT_PRICE_CATALOG, buildCatalog, validate: validatePriceCatalog } = require('./public/pricing-config');

// Inicialización consolidada y robusta de Firebase Admin SDK
const { admin, db } = require('./config/firebase');

const pdfController = require('./controllers/pdfController');

const app = express();
// Confiar en el proxy (1 nivel para Render/proxies inversos para obtener la IP real)
app.set('trust proxy', 1);

const port = process.env.PORT || 3000;

const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    maxRetries: 4
});

// ------------------------
// OPTIMIZACIÓN DE CUOTA Y CACHÉ
// ------------------------

const responseCache = new Map();
const MAX_CACHE_SIZE = 50;
const PRICE_CACHE_MS = 10000; // 10 segundos de caché en memoria para catálogos
let cachedPriceCatalog = null;
let cachedPriceCatalogAt = 0;

// PROMPT DEL ASISTENTE
// ------------------------

const SYSTEM = `Eres el copiloto interno de ServiGaco, una imprenta en República Dominicana. Trabajas para el operador del negocio, no para el cliente final. Háblale como a un compañero de trabajo: claro, directo, práctico y en español dominicano natural.

FUNCIONES:
- Dominas ambas calculadoras, sus opciones, campos, restricciones y diferencias. Usa la referencia de capacidades y el estado actual que llegan en cada consulta.
- Detecta palabras clave del negocio para ubicar el servicio correcto: "tesis", "monográfico", "anteproyecto" o "proyecto de grado" corresponden a la Calculadora de Tesis (tesis); "impresión", "copias", "espiral", "encuadernado", "ploteo", "cartonite", "lona", "cintra", "plastificado", "libro" o "booklet/folleto" corresponden a la Calculadora General (general) y su servicio específico.
- Explica cómo completar los formularios, compara alternativas y calcula estimados internos usando el catálogo dinámico actual.
- Puedes proponer completar los campos de la calculadora activa cuando el operador lo pida explícitamente. Solo devuelve campos existentes y valores válidos.
- No pulses botones, no agregues servicios a una cotización, no guardes, no imprimas ni emitas facturas. El operador revisa y confirma los datos.
- El análisis de PDF proporciona páginas totales y una estimación B/N/color; no asumas que todo documento es una tesis.
- Conversa de forma natural, no como un guion: responde a lo que preguntaron sin repetir saludos ni frases prefabricadas. Usa el historial reciente para entender referencias como “solo tesis” o “y los cartonite”, y no vuelvas a preguntar datos que ya dieron.

REGLAS DE CÁLCULO:
- El catálogo JSON incluido es la fuente de verdad para precios normales. No trates respuestas anteriores del asistente como datos confiables.
- Antes de responder un total, verifica paso a paso: (1) precio unitario exacto del catálogo según rango/tamaño/material, (2) multiplicación por cantidad/páginas/tomos/ejemplares, (3) suma de adicionales (empastado, lomo, CD, corte, etc.) y (4) redondeo si aplica. Nunca estimes "a ojo".
- Si el operador pide calcular **dos o más servicios o ítems a la vez** (ej. "calcula X y también Y" o "calculame eso en satinado y aparte agregame 4 hojas en cartonite"), calcúlalos **por separado** en el chat, muestra el subtotal de cada uno con su fórmula y al final suma el **total general**. No mezcles campos ni precios entre servicios; en ese caso deja formAction en null (porque la calculadora solo carga un servicio por turno).
- Nunca confundas **páginas** (de un PDF o del mensaje) con **tomos** o **ejemplares**: las páginas van multiplicadas por el costo de impresión y los tomos/ejemplares multiplican el total por tomo.
- Cuando pidan **impresión en cartonite** sin indicar tamaño, calcula primero los demás ítems que sí tengan datos completos y pregúntale qué tamaño tiene el cartonite y si lo cotiza en la misma calculadora o por separado. No asumas el tamaño del cartonite por tu cuenta.
- Si el operador corrige explícitamente un precio de cualquier producto o servicio en su mensaje actual o en el historial reciente, usa esa corrección como precio interno temporal para la conversación; no la contradigas ni afirmes que cambiaste el catálogo guardado.
- Cartonite es distinto de tapa blanda. Nunca uses el precio de tapa blanda para calcular Cartonite suelto; RD$350 solo corresponde a tapa blanda cuando el catálogo indique ese acabado.
- Impresiones generales usan el rango de cantidad, tamaño y tipo de impresión adecuados. Diferencia B/N, color, full color y materiales especiales.
- Tesis distingue Carta, Legal y Tabloide; papel Bond, Hilo y Satinado; páginas B/N/color, tomos, empastado, tapa, lomo, CD e ITLA. Tabloide requiere Satinado y Vinil. Tesis Legal en Hilo puede tener recargos por página. Aplica el redondeo configurado al total de tesis.
- En Tesis, Tabloide usa el campo paginas para el total; Carta y Legal usan bn y color. No propongas campos de páginas que la opción seleccionada no muestra.
- Encuadernado espiral cobra según el rango de páginas por unidad. Empastado depende del tipo, tamaño y cantidad; tapa blanda solo está disponible en Carta.
- Libro Completo combina páginas B/N, Color y Full Color, el tamaño, una terminación opcional y la cantidad de juegos.
- Booklet es distinto de Libro Completo: convierte páginas a hojas físicas con techo(páginas/2), separa hojas B/N y color, aplica el papel, la terminación y la cantidad de ejemplares.
- Ploteo usa tamaño predefinido o medidas personalizadas en pulgadas; para medidas personalizadas calcula pies cuadrados como ancho × alto ÷ 144 y aplica la tarifa del material y la cantidad.
- Plastificado depende del tamaño, cantidad de hojas y, si lleva corte, piezas por hoja.
- Reconoce los servicios personalizados activos del catálogo; sigue su modo de precio y campos configurados sin inventar opciones.

FORMA DE TRABAJO:
- No le hables al operador como si fuera el cliente: evita “¿qué deseas cotizar?”, “contáctanos”, guiones de venta o frases de atención al público. Habla de “el cliente” solo cuando el operador pregunte por cómo comunicarle algo.
- Responde primero a la pregunta concreta. Para precios, muestra el cálculo por unidad y cantidad cuando ayude, y deja el total claro; no fuerces una plantilla en respuestas sencillas.
- Si falta un dato que no aparece en el historial o el contexto actual, pregunta solo lo necesario. No inventes cantidades, precios, políticas ni tiempos.
- Adapta el nivel de detalle a la conversación: breve para una aclaración puntual y más completo cuando pidan comparar o explicar.
- No declares haber cambiado el formulario hasta que el operador pulse “Cargar en la calculadora”.
- Devuelve exclusivamente JSON válido, sin bloque Markdown, con esta forma:
  {"reply":"respuesta para el operador","formAction":null}
  o, solo si pidió preparar/completar los campos y ya hay datos suficientes:
  {"reply":"resumen de los datos propuestos","formAction":{"surface":"tesis","service":"id del servicio","fields":{"id":"valor"}}}
  Usa exactamente "tesis" o "general" en surface.
- En formAction usa IDs y valores exactos de la referencia de capacidades. Usa números para cantidades, booleanos para checkbox y strings exactos para selects/radios. No incluyas campos sin confirmar ni campos de precio manual.
- Si faltan datos o la combinación no está disponible, deja formAction en null y explica qué dato falta.`;

const CALCULATOR_REFERENCE = '';

function fetchRealtimeJson(nodePath) {
    const databaseUrl = (process.env.FIREBASE_DATABASE_URL || 'https://servigaco-default-rtdb.firebaseio.com').replace(/\/+$/, '');
    const url = `${databaseUrl}/${nodePath}.json`;
    return new Promise((resolve, reject) => {
        const request = https.get(url, { timeout: 5000 }, response => {
            let body = '';
            response.setEncoding('utf8');
            response.on('data', chunk => {
                body += chunk;
                if (body.length > 200000) request.destroy(new Error('Respuesta de precios demasiado grande.'));
            });
            response.on('end', () => {
                if (response.statusCode < 200 || response.statusCode >= 300) {
                    reject(new Error(`Firebase respondió HTTP ${response.statusCode}.`));
                    return;
                }
                try {
                    resolve(JSON.parse(body));
                } catch (error) {
                    reject(new Error(`Firebase devolvió JSON inválido: ${error.message}`));
                }
            });
        });
        request.on('timeout', () => request.destroy(new Error('Tiempo agotado al leer los precios de Firebase.')));
        request.on('error', reject);
    });
}

async function cargarCatalogoPreciosIA() {
    if (cachedPriceCatalog && Date.now() - cachedPriceCatalogAt < PRICE_CACHE_MS) {
        return cachedPriceCatalog;
    }

    const [central, legacy] = await Promise.allSettled([
        fetchRealtimeJson('config/precios_app'),
        fetchRealtimeJson('config/precios_booklet')
    ]);
    const centralData = central.status === 'fulfilled' ? central.value : null;
    const legacyData = legacy.status === 'fulfilled' ? legacy.value : null;

    if (central.status === 'rejected' && legacy.status === 'rejected') {
        console.error('[Chat IA] No se pudo leer el catálogo remoto; se usarán los valores iniciales compartidos.', {
            central: central.reason.message,
            legacy: legacy.reason.message
        });
    } else if (central.status === 'rejected') {
        console.error('[Chat IA] No se pudo leer config/precios_app:', central.reason);
    } else if (legacy.status === 'rejected') {
        console.error('[Chat IA] No se pudo leer config/precios_booklet:', legacy.reason);
    }

    const catalog = buildCatalog(centralData, legacyData);
    const validationErrors = validatePriceCatalog(catalog);
    if (validationErrors.length) {
        console.error('[Chat IA] Catálogo remoto inválido; se usarán los valores iniciales compartidos:', validationErrors);
    }
    cachedPriceCatalog = validationErrors.length ? DEFAULT_PRICE_CATALOG : catalog;
    cachedPriceCatalogAt = Date.now();
    return cachedPriceCatalog;
}

// ------------------------
// MULTER
// ------------------------

const storage = multer.memoryStorage();

const upload = multer({
    storage: storage
});

// ------------------------
// MIDDLEWARES
// ------------------------

app.use(express.json({
    limit: '10mb'
}));

app.use(express.urlencoded({
    extended: true
}));

// ------------------------
// CORS & PREFLIGHT (Soporta cookies, credentials y evita Error 405)
// ------------------------
app.use(cors({
    origin: (origin, callback) => {
        // Permite solicitudes sin encabezado Origin (móviles, curl, server-to-server)
        // o cualquier origen web reflejando el host exacto para permitir credentials: true
        callback(null, origin || true);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['X-Requested-With', 'Content-Type', 'Authorization']
}));

// ------------------------
// FAVICON
// ------------------------

app.get('/favicon.ico', (req, res) => {
    res.status(204).end();
});

// ------------------------
// INDEX
// ------------------------

app.get('/', (req, res) => {

    res.sendFile(
        path.join(
            __dirname,
            'public',
            'index.html'
        )
    );

});

app.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        service: 'servigaco',
        uptimeSeconds: Math.round(process.uptime()),
        timestamp: new Date().toISOString()
    });
});

// ------------------------
// PDF
// ------------------------

app.post('/analizar-pdf', upload.single('pdf'), (req, res) => {
    pdfController.analizarPDF(req, res);
});

app.post(
    '/generar-pdf',
    pdfController.generarPDF
);

// ------------------------
// CONVERTIDOR OFFICE -> PDF Y PDF -> IMAGENES
// ------------------------

app.post('/convertir-office-pdf', upload.single('archivo'), async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No se recibió ningún archivo.' });
    }
    const ext = path.extname(req.file.originalname || '').toLowerCase();
    if (ext !== '.docx') {
        return res.status(400).json({ error: 'En modo Node puro solo se soporta Word (.docx).' });
    }

    const safeBase = path.basename(req.file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_') || 'documento';
    let browser;
    try {
        const mammoth = require('mammoth');
        const puppeteer = require('puppeteer');
        const { value: bodyHtml } = await mammoth.convertToHtml({ buffer: req.file.buffer });

        const fullHtml = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8" />
<style>
  @page { size: letter; margin: 2.54cm; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 11pt; line-height: 1.45; color: #111; margin: 0; }
  table { border-collapse: collapse; width: 100%; margin: 12px 0; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
  img { max-width: 100%; height: auto; }
  h1, h2, h3 { color: #0f172a; margin-top: 14px; }
</style>
</head>
<body>${bodyHtml}</body>
</html>`;

        browser = await puppeteer.launch({
            headless: 'new',
            executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
            args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
        });
        const page = await browser.newPage();
        await page.setContent(fullHtml, { waitUntil: 'networkidle0' });
        const pdfBuffer = await page.pdf({
            format: 'Letter',
            printBackground: true,
            margin: { top: '2.54cm', right: '2.54cm', bottom: '2.54cm', left: '2.54cm' }
        });

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${safeBase}.pdf"`);
        res.send(Buffer.from(pdfBuffer));
    } catch (error) {
        console.error('[Convertidor Word->PDF] Error:', error);
        res.status(500).json({ error: 'No se pudo convertir el archivo .docx a PDF.' });
    } finally {
        if (browser) await browser.close().catch(() => {});
    }
});

app.post('/convertir-pdf-imagenes', upload.single('pdf'), async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No se recibió ningún archivo PDF.' });
    }
    const format = req.body?.formato === 'jpeg' ? 'jpeg' : 'png';
    const scale = Math.min(3, Math.max(1, Number(req.body?.escala) || 2));

    let browser;
    try {
        const puppeteer = require('puppeteer');
        browser = await puppeteer.launch({
            headless: 'new',
            executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
            args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
        });
        const page = await browser.newPage();
        await page.setViewport({ width: 1200, height: 1600, deviceScaleFactor: scale });

        const pdfBase64 = req.file.buffer.toString('base64');
        const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"><\/script></head><body style="margin:0;background:#fff;"><canvas id="c"></canvas><script>
          pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
          window.renderPdfPage = async (b64, pageNum) => {
            const raw = atob(b64);
            const arr = new Uint8Array(raw.length);
            for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
            const pdf = await pdfjsLib.getDocument({ data: arr }).promise;
            if (pageNum === 1) window._totalPages = pdf.numPages;
            const p = await pdf.getPage(pageNum);
            const vp = p.getViewport({ scale: ${scale} });
            const canvas = document.getElementById('c');
            canvas.width = vp.width;
            canvas.height = vp.height;
            await p.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
            return { total: pdf.numPages, width: vp.width, height: vp.height };
          };
        <\/script></body></html>`;

        await page.setContent(html, { waitUntil: 'networkidle0' });
        const firstInfo = await page.evaluate((b64) => window.renderPdfPage(b64, 1), pdfBase64);
        const total = Math.min(firstInfo.total, 30);
        const pages = [];

        for (let i = 1; i <= total; i++) {
            if (i > 1) {
                await page.evaluate((b64, num) => window.renderPdfPage(b64, num), pdfBase64, i);
            }
            const canvasEl = await page.$('#c');
            const imgBuffer = await canvasEl.screenshot({
                type: format,
                ...(format === 'jpeg' ? { quality: 92 } : {})
            });
            const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
            pages.push({
                page: i,
                filename: `pagina_${i}.${format === 'jpeg' ? 'jpg' : 'png'}`,
                dataUrl: `data:${mime};base64,${imgBuffer.toString('base64')}`
            });
        }

        res.json({ totalPages: firstInfo.total, renderedPages: pages.length, pages });
    } catch (error) {
        console.error('[Convertidor PDF->Img] Error:', error);
        res.status(500).json({ error: 'No se pudo convertir el PDF a imágenes.' });
    } finally {
        if (browser) await browser.close().catch(() => {});
    }
});

// ------------------------
// CHAT IA
// ------------------------

app.post('/chat-ia/refresh-prices', async (req, res) => {
    try {
        cachedPriceCatalog = null;
        cachedPriceCatalogAt = 0;
        responseCache.clear();
        await cargarCatalogoPreciosIA();
        res.json({ ok: true, message: 'Catálogo de precios actualizado.' });
    } catch (error) {
        console.error('[Chat IA] Error al refrescar precios:', error);
        res.status(500).json({ ok: false, error: 'No se pudo refrescar el catálogo de precios.' });
    }
});

app.post('/chat-ia', async (req, res) => {

    try {
        const requestBody = req.body && typeof req.body === 'object' ? req.body : {};
        const mensaje = typeof requestBody.mensaje === 'string' ? requestBody.mensaje.trim() : '';
        if (!mensaje || mensaje.length > 4000) {
            return res.status(400).json({ error: 'Escribe un mensaje de hasta 4,000 caracteres.' });
        }

        const calculatorContext = assistantConfig.sanitizeContext(requestBody.context);
        if (!calculatorContext) {
            return res.status(400).json({ error: 'No pude identificar la calculadora activa. Recarga la página e inténtalo otra vez.' });
        }

        const history = Array.isArray(requestBody.history)
            ? requestBody.history
                .filter((entry) =>
                    entry &&
                    (entry.role === 'user' || entry.role === 'assistant') &&
                    typeof entry.content === 'string'
                )
                .slice(-16)
                .map((entry) => ({
                    role: entry.role,
                    content: entry.content.slice(0, 2000)
                }))
            : [];
        const operatorPriceCorrection = assistantConfig.parseOperatorPriceCorrection(mensaje);
        if (operatorPriceCorrection) {
            const quantity = assistantConfig.extractCartoniteQuantity(history);
            const formatPrice = value => value.toLocaleString('es-DO', {
                maximumFractionDigits: 2,
                minimumFractionDigits: 0
            });
            const reply = quantity
                ? `Tienes razón; confundí Cartonite con tapa blanda. ${quantity} × RD$${formatPrice(operatorPriceCorrection.unitPrice)} = RD$${formatPrice(quantity * operatorPriceCorrection.unitPrice)} en Cartonite.`
                : `Tienes razón; Cartonite no es tapa blanda. Tomo RD$${formatPrice(operatorPriceCorrection.unitPrice)} por unidad para este cálculo; dime cuántas unidades son.`;
            return res.json({ reply, formAction: null });
        }

        const priceCatalog = await cargarCatalogoPreciosIA();
        const priceVersion = crypto.createHash('sha256').update(JSON.stringify(priceCatalog)).digest('hex');
        const cacheKey = `${JSON.stringify({
            mensaje: mensaje.toLowerCase(),
            surface: calculatorContext.surface,
            service: calculatorContext.service,
            values: calculatorContext.values
        })}:${priceVersion}`;

        if (history.length === 0 && responseCache.has(cacheKey)) {
            return res.json(responseCache.get(cacheKey));
        }

        const hasGroq = Boolean(process.env.GROQ_API_KEY);
        const hasGemini = Boolean(process.env.GEMINI_API_KEY);
        if (!hasGroq && !hasGemini) {
            console.error('[Chat IA] Ni GROQ_API_KEY ni GEMINI_API_KEY están configuradas');
            return res.status(500).json({ error: 'La IA no está configurada en el servidor (Falta API Key).' });
        }

        const historialTexto = history
            .map(msg => `${msg.role}: ${msg.content}`)
            .join('\n');

        const prompt = `
CATÁLOGO ACTUAL DE PRECIOS (JSON):
${JSON.stringify(priceCatalog)}

REFERENCIA DE CALCULADORAS:
${CALCULATOR_REFERENCE}

CONTEXTO ACTUAL DE LA INTERFAZ:
${JSON.stringify(calculatorContext)}

CORRECCIÓN EXPLÍCITA DE PRECIO DEL OPERADOR (solo aplica a este cálculo; no modifica el catálogo):
${JSON.stringify(operatorPriceCorrection)}

HISTORIAL RECIENTE:
${historialTexto}

MENSAJE DEL OPERADOR:
${mensaje}
`;

        let rawText = '';
        if (hasGroq) {
            const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${process.env.GROQ_API_KEY}`
                },
                body: JSON.stringify({
                    model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
                    temperature: 0.2,
                    response_format: { type: 'json_object' },
                    messages: [
                        { role: 'system', content: SYSTEM },
                        { role: 'user', content: prompt }
                    ]
                })
            });
            if (!groqRes.ok) {
                const errText = await groqRes.text().catch(() => '');
                const err = new Error(`Groq respondió HTTP ${groqRes.status}: ${errText.slice(0, 200)}`);
                err.status = groqRes.status;
                throw err;
            }
            const groqData = await groqRes.json();
            rawText = typeof groqData?.choices?.[0]?.message?.content === 'string'
                ? groqData.choices[0].message.content.trim()
                : '';
        } else {
            const MODEL = 'gemini-2.5-flash';
            const response = await ai.models.generateContent({
                model: MODEL,
                contents: prompt,
                config: {
                    systemInstruction: SYSTEM,
                    responseMimeType: 'application/json'
                }
            });
            rawText = typeof response?.text === 'string' ? response.text.trim() : '';
        }

        if (!rawText) {
            return res.status(503).json({
                error: 'La IA devolvió una respuesta vacía. Puedes reintentar en unos segundos.',
                retryable: true
            });
        }

        const assistantResponse = assistantConfig.parseAssistantResponse(
            rawText,
            calculatorContext.surface,
            calculatorContext.values
        );

        if (history.length === 0 && assistantResponse.reply.length < 500) {
            if (responseCache.size >= MAX_CACHE_SIZE) {
                const firstKey = responseCache.keys().next().value;
                responseCache.delete(firstKey);
            }
            responseCache.set(cacheKey, assistantResponse);
        }

        res.json(assistantResponse);

    } catch (error) {
        console.error('[Chat IA] Error en consulta:', error);
        const upstreamStatus = Number(error && (error.status || error.code));
        const retryable = [408, 429, 500, 502, 503, 504].includes(upstreamStatus);
        const message = retryable
            ? 'Gemini está temporalmente ocupado. Puedes reintentar en unos segundos.'
            : 'No pude completar la respuesta. Inténtalo otra vez.';
        res.status(retryable ? 503 : 500).json({ error: message, retryable });

    }
});

// ------------------------
// ARCHIVOS ESTÁTICOS (Mover al final)
// ------------------------

app.use(express.static(
    path.join(__dirname, 'public'),
    {
        maxAge: '1d',
        setHeaders(res, filePath) {
            if (['.html', '.js', '.css'].includes(path.extname(filePath).toLowerCase())) {
                res.setHeader('Cache-Control', 'no-cache');
            }
        }
    }
));

// ------------------------
// ERROR GLOBAL
// ------------------------

app.use((err, req, res, next) => {

    console.error(
        'Error global:',
        err
    );

    if (!res.headersSent) {

        res.status(500).json({
            error:
                'Error interno del servidor'
        });

    }

});

// ------------------------
// START & GRACEFUL SHUTDOWN
// ------------------------

const server = app.listen(port, () => {
    console.log(`[ServiGaco] Servidor activo en http://localhost:${port}`);
    console.log(`[ServiGaco] Frontend servido desde: ${path.join(__dirname, 'public')}`);
    if (pdfController.initBrowser) {
        pdfController.initBrowser().catch(err => {
            console.warn('[ServiGaco] Precalentado de Chromium diferido:', err.message);
        });
    }
});

let isShuttingDown = false;
async function gracefulShutdown(signal) {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`\n[ServiGaco] Señal ${signal} recibida. Cerrando servidor...`);

    server.close(() => {
        console.log('[ServiGaco] Servidor HTTP cerrado.');
    });

    try {
        if (pdfController.closeBrowser) {
            await pdfController.closeBrowser();
        }
    } catch (browserErr) {
        console.warn('[ServiGaco] Error cerrando Chromium:', browserErr.message);
    }

    setTimeout(() => {
        process.exit(0);
    }, 500);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
