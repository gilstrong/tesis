'use strict';

const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

let browser = null;
let browserLaunchingPromise = null;
let logoBase64Cache = null;
let firmaBase64Cache = null;
let selloBase64Cache = null;

// Configuración de argumentos para entornos serverless y contenedores (Render/Linux/Windows)
const puppeteerArgs = [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--disable-accelerated-2d-canvas',
    '--no-first-run',
    '--font-render-hinting=none',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-default-apps',
    '--disable-sync',
    '--mute-audio',
    '--disable-web-security',
    '--disable-features=VizDisplayCompositor'
];

/**
 * Inicializa la instancia global de Chromium con bloqueo contra carreras concurrentes.
 */
const initBrowser = async () => {
    if (browser && browser.isConnected()) return browser;
    if (browserLaunchingPromise) return browserLaunchingPromise;

    browserLaunchingPromise = (async () => {
        try {
            console.log('🚀 Iniciando navegador Puppeteer...');
            browser = await puppeteer.launch({
                headless: true,
                args: puppeteerArgs
            });

            browser.on('disconnected', () => {
                console.error('⚠️ [Puppeteer] Chromium desconectado. Se reanudará en la siguiente petición.');
                browser = null;
            });

            console.log('✅ Navegador Puppeteer listo.');
            return browser;
        } catch (e) {
            console.error('❌ Error iniciando navegador Puppeteer:', e.message);
            browser = null;
            throw e;
        } finally {
            browserLaunchingPromise = null;
        }
    })();

    return browserLaunchingPromise;
};

/**
 * Cierre limpio de Puppeteer para Graceful Shutdown.
 */
const closeBrowser = async () => {
    if (browser) {
        try {
            await browser.close();
            console.log('🛑 Proceso de Chromium cerrado exitosamente.');
        } catch (err) {
            console.warn('⚠️ Error al cerrar Chromium:', err.message);
        } finally {
            browser = null;
        }
    }
};

// Cargar Logo, Firma y Sello en memoria una sola vez al inicio del módulo
function loadPublicAssetBase64(filename, mimeType) {
    try {
        const assetPath = path.resolve(__dirname, '../public', filename);
        if (fs.existsSync(assetPath)) {
            const bitmap = fs.readFileSync(assetPath);
            return `data:${mimeType};base64,${bitmap.toString('base64')}`;
        }
    } catch (e) {
        console.warn(`⚠️ Advertencia: No se pudo precargar ${filename} en base64:`, e.message);
    }
    return null;
}

logoBase64Cache = loadPublicAssetBase64('logo.webp', 'image/webp');
firmaBase64Cache = loadPublicAssetBase64('firma.png', 'image/png');
selloBase64Cache = loadPublicAssetBase64('sello.png', 'image/png');

const PUBLIC_DIR = path.resolve(__dirname, '../public');
const PUBLIC_MIME_MAP = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml'
};
const KNOWN_PUBLIC_IMAGES = (() => {
    try {
        return new Set(
            fs.readdirSync(PUBLIC_DIR).filter(name => PUBLIC_MIME_MAP[path.extname(name).toLowerCase()])
        );
    } catch (_) {
        return new Set();
    }
})();
const inlineAssetCache = new Map();
let cachedIconsStyleTag = null;

function getPublicAssetDataUri(fileName) {
    const cleanName = path.basename(String(fileName || '').split('?')[0].split('#')[0]);
    if (!KNOWN_PUBLIC_IMAGES.has(cleanName)) return null;
    if (inlineAssetCache.has(cleanName)) return inlineAssetCache.get(cleanName);

    const ext = path.extname(cleanName).toLowerCase();
    const mime = PUBLIC_MIME_MAP[ext];
    const fullPath = path.join(PUBLIC_DIR, cleanName);
    try {
        const uri = `data:${mime};base64,${fs.readFileSync(fullPath).toString('base64')}`;
        inlineAssetCache.set(cleanName, uri);
        return uri;
    } catch (_) {
        inlineAssetCache.set(cleanName, null);
        return null;
    }
}

function getIconsInlineStyleTag() {
    if (cachedIconsStyleTag !== null) return cachedIconsStyleTag;
    try {
        const cssPath = path.join(PUBLIC_DIR, 'icons.css');
        if (!fs.existsSync(cssPath)) {
            cachedIconsStyleTag = '';
            return cachedIconsStyleTag;
        }
        let cssText = fs.readFileSync(cssPath, 'utf8');
        const fontPath = path.join(PUBLIC_DIR, 'fonts', 'tabler-icons.core.woff2');
        if (fs.existsSync(fontPath)) {
            const fontUri = `data:font/woff2;base64,${fs.readFileSync(fontPath).toString('base64')}`;
            cssText = cssText.replace(/url\(["']?\/?fonts\/tabler-icons\.core\.woff2["']?\)/g, `url("${fontUri}")`);
        }
        cachedIconsStyleTag = `<style>${cssText}</style>`;
    } catch (_) {
        cachedIconsStyleTag = '';
    }
    return cachedIconsStyleTag;
}

function inlineLocalPublicAssets(html) {
    if (typeof html !== 'string' || !html) return html;
    let out = html.replace(/<link\b[^>]*href=["'](?:https?:\/\/[^/"']+\/?|\/)?icons\.css(?:\?[^"']*)?["'][^>]*>/gi, () => {
        return getIconsInlineStyleTag() || '';
    });
    out = out.replace(/(\bsrc\s*=\s*)(["'])(?!data:|blob:)([^"']+)\2/gi, (match, attr, quote, rawUrl) => {
        const cleanUrl = rawUrl.split('?')[0].split('#')[0];
        const assetName = cleanUrl.split('/').pop();
        if (!KNOWN_PUBLIC_IMAGES.has(assetName)) return match;
        const dataUri = getPublicAssetDataUri(assetName);
        return dataUri ? `${attr}${quote}${dataUri}${quote}` : match;
    });
    return out;
}

/**
 * Analiza un archivo PDF en memoria y devuelve estadísticas de color y blanco/negro.
 */
const analizarPDF = async (req, res) => {
    if (!req.file || !req.file.buffer) {
        return res.status(400).json({ error: 'No se ha subido ningún archivo PDF válido.' });
    }

    let page = null;
    try {
        const activeBrowser = await initBrowser();
        page = await activeBrowser.newPage();

        const analyzerHtml = `
            <!DOCTYPE html>
            <html><head>
                <script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
                <script>
                    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
                </script>
            </head><body></body></html>
        `;

        await page.setContent(analyzerHtml, { waitUntil: 'networkidle0', timeout: 30000 });

        const isLibraryReady = await page.evaluate(() => !!window.pdfjsLib);
        if (!isLibraryReady) {
            throw new Error('La librería PDF.js no pudo cargarse en Puppeteer.');
        }

        const isLargePDF = req.file.size > 50 * 1024 * 1024;
        const pdfBase64 = req.file.buffer.toString('base64');

        const results = await page.evaluate(async (base64Data, isLarge) => {
            const raw = atob(base64Data);
            const rawLength = raw.length;
            const uint8Array = new Uint8Array(rawLength);
            for (let i = 0; i < rawLength; i++) {
                uint8Array[i] = raw.charCodeAt(i);
            }

            const pdfDoc = await window.pdfjsLib.getDocument({ data: uint8Array }).promise;
            const total = pdfDoc.numPages;

            let pagesToAnalyze = [];
            if (isLarge && total > 30) {
                for (let i = 1; i <= 10; i++) pagesToAnalyze.push(i);
                const mid = Math.floor(total / 2);
                for (let i = mid - 5; i <= mid + 4; i++) pagesToAnalyze.push(i);
                for (let i = total - 9; i <= total; i++) pagesToAnalyze.push(i);
                pagesToAnalyze = [...new Set(pagesToAnalyze)].sort((a, b) => a - b);
            } else {
                for (let i = 1; i <= total; i++) pagesToAnalyze.push(i);
            }

            let paginasColor = 0;
            let paginasBN = 0;

            for (const i of pagesToAnalyze) {
                const p = await pdfDoc.getPage(i);
                const ops = await p.getOperatorList();
                const colorOps = [
                    window.pdfjsLib.OPS.setFillRGB,
                    window.pdfjsLib.OPS.setStrokeRGB,
                    window.pdfjsLib.OPS.paintJpegXObject
                ];
                const isColor = ops.fnArray.some(op => colorOps.includes(op));

                if (isColor) paginasColor++;
                else paginasBN++;

                p.cleanup();
            }

            // Si es muestreo, estimar proporcionalmente los valores numéricos
            let finalColor = paginasColor;
            let finalBN = paginasBN;
            if (isLarge && pagesToAnalyze.length > 0 && pagesToAnalyze.length < total) {
                const ratioColor = paginasColor / pagesToAnalyze.length;
                finalColor = Math.round(total * ratioColor);
                finalBN = total - finalColor;
            }

            return {
                total,
                color: finalColor,
                bw: finalBN,
                isSampled: isLarge,
                sampleNote: isLarge ? `Muestra estimada en base a ${pagesToAnalyze.length} páginas` : null
            };
        }, pdfBase64, isLargePDF);

        res.json(results);
    } catch (error) {
        console.error('❌ [PDF Controller] Error en análisis:', error);
        res.status(500).json({ error: 'Error analizando PDF', message: error.message });
    } finally {
        if (page) {
            try {
                if (!page.isClosed()) await page.close();
            } catch (closeErr) {
                console.warn('Advertencia cerrando página de Puppeteer:', closeErr.message);
            }
        }
    }
};

function escapeHtmlPdf(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[ch]);
}

function toNumericPdf(value, fallback = 0) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
    if (typeof value === 'string') {
        const cleaned = value.replace(/RD\$/gi, '').replace(/,/g, '').trim();
        if (!cleaned) return fallback;
        const parsed = Number(cleaned);
        return Number.isFinite(parsed) ? parsed : fallback;
    }
    return fallback;
}

function round2Pdf(value) {
    return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

function normalizarDatosFacturaPDF(data = {}) {
    const fuentes = [data.items, data.productos, data.servicios, data.detalles];
    let rawItems = [];
    for (const fuente of fuentes) {
        if (Array.isArray(fuente) && fuente.length > 0) {
            rawItems = fuente;
            break;
        }
        if (fuente && typeof fuente === 'object' && !Array.isArray(fuente)) {
            const valores = Object.values(fuente).filter(Boolean);
            if (valores.length > 0) {
                rawItems = valores;
                break;
            }
        }
    }

    const listaItems = rawItems.map(raw => {
        const item = raw && typeof raw === 'object' ? raw : {};
        const cantidadRaw = toNumericPdf(item.cantidad ?? item.qty ?? item.unidades, 1);
        const cantidad = cantidadRaw > 0 ? cantidadRaw : 1;
        const impRaw = item.precio ?? item.importe ?? item.subtotal ?? item.total;
        const unitRaw = item.precioUnitario ?? item.precio_unitario ?? item.valorUnitario ?? item.precioUnit ?? item.valor;

        let precioUnitario = unitRaw !== undefined && unitRaw !== null && unitRaw !== '' ? toNumericPdf(unitRaw, 0) : 0;
        let precio = impRaw !== undefined && impRaw !== null && impRaw !== '' ? toNumericPdf(impRaw, 0) : 0;
        if (precio === 0 && precioUnitario !== 0) precio = round2Pdf(precioUnitario * cantidad);
        if (precioUnitario === 0 && precio !== 0) precioUnitario = round2Pdf(precio / cantidad);

        return {
            nombre: String(item.nombre || item.servicio || item.producto || item.concepto || item.titulo || 'Item').trim(),
            descripcion: String(item.descripcion || item.detalle || item.detalle_tecnico || '').trim(),
            cantidad,
            precioUnitario: round2Pdf(precioUnitario),
            precio: round2Pdf(precio),
            exento: Boolean(item.exento)
        };
    });

    if (listaItems.length === 0 && (data.descripcion || data.detalle_tecnico || data.total !== undefined)) {
        const fallbackTotal = Math.abs(toNumericPdf(data.total, 0));
        const fallbackCant = Math.max(1, toNumericPdf(data.cantidad, 1));
        listaItems.push({
            nombre: data.tipo === 'Tesis' ? 'Trabajo de Tesis' : String(data.concepto || 'Servicio Facturado'),
            descripcion: String(data.detalle_tecnico || data.descripcion || '').trim(),
            cantidad: fallbackCant,
            precioUnitario: round2Pdf(fallbackTotal / fallbackCant),
            precio: round2Pdf(fallbackTotal),
            exento: Boolean(data.exento)
        });
    }

    const sumaItems = round2Pdf(listaItems.reduce((sum, it) => sum + it.precio, 0));
    const descuentoRaw = Math.max(0, toNumericPdf(data.descuento ?? data.descuento_total, 0));
    const hasTotal = data.total !== undefined && data.total !== null && data.total !== '';
    const totalGuardado = hasTotal ? round2Pdf(Math.abs(toNumericPdf(data.total, 0))) : null;

    let impuestos = Array.isArray(data.impuestos)
        ? data.impuestos.map(imp => ({ nombre: String(imp?.nombre || 'ITBIS (18%)'), monto: round2Pdf(toNumericPdf(imp?.monto, 0)) }))
        : null;

    let subtotal = data.subtotal !== undefined && data.subtotal !== null && data.subtotal !== ''
        ? round2Pdf(toNumericPdf(data.subtotal, sumaItems))
        : null;
    let descuento = round2Pdf(descuentoRaw);
    let total = totalGuardado;

    if (!impuestos) {
        const taxVal = data.itbis ?? data.itbis_total ?? data.impuesto;
        if (taxVal !== undefined && taxVal !== null && taxVal !== '') {
            const montoTax = round2Pdf(Math.abs(toNumericPdf(taxVal, 0)));
            impuestos = [{ nombre: data.nombreImpuesto || 'ITBIS (18%)', monto: montoTax }];
            if (subtotal === null) subtotal = sumaItems;
            if (total === null) total = round2Pdf(Math.max(0, subtotal - descuento + montoTax));
        } else {
            const ncfPrefix = data.ncf ? String(data.ncf).substring(0, 3).toUpperCase() : '';
            const todosExentos = listaItems.length > 0 && listaItems.every(it => it.exento);
            const esExento = ncfPrefix === 'B14' || data.exento === true || todosExentos;
            const tasa = esExento ? 0 : (ncfPrefix === 'B15' ? 0.10 : 0.18);
            const nombreImp = esExento ? 'Exento' : (ncfPrefix === 'B15' ? 'ISR (10%)' : 'ITBIS (18%)');

            if (esExento || tasa === 0) {
                if (subtotal === null) subtotal = sumaItems;
                impuestos = [{ nombre: nombreImp, monto: 0 }];
                if (total === null) total = round2Pdf(Math.max(0, subtotal - descuento));
            } else if (total !== null && total > Math.max(0, sumaItems - descuento) + 0.05) {
                if (subtotal === null) subtotal = sumaItems;
                const montoTax = round2Pdf(Math.max(0, total - Math.max(0, subtotal - descuento)));
                impuestos = [{ nombre: nombreImp, monto: montoTax }];
            } else if (total !== null && tasa === 0.18 && ['B01', 'B02', ''].includes(ncfPrefix)) {
                const sumaGravada = listaItems.filter(i => !i.exento).reduce((s, i) => s + i.precio, 0);
                const propGravada = sumaItems > 0 ? Math.min(1, Math.max(0, sumaGravada / sumaItems)) : 1;
                const porcionGravada = total * propGravada;
                const porcionExenta = sumaItems > 0 ? (total - porcionGravada) : 0;
                const baseTotal = round2Pdf((porcionGravada / 1.18) + porcionExenta);
                descuento = descuentoRaw > 0 ? round2Pdf(descuentoRaw / (1 + (0.18 * propGravada))) : 0;
                if (subtotal === null) subtotal = round2Pdf(baseTotal + descuento);
                const montoTax = round2Pdf(Math.max(0, total - Math.max(0, subtotal - descuento)));
                impuestos = [{ nombre: nombreImp, monto: montoTax }];
            } else {
                if (subtotal === null) subtotal = sumaItems;
                const base = Math.max(0, subtotal - descuento);
                const montoTax = total !== null ? round2Pdf(Math.max(0, total - base)) : round2Pdf(base * tasa);
                impuestos = [{ nombre: nombreImp, monto: montoTax }];
                if (total === null) total = round2Pdf(base + montoTax);
            }
        }
    }

    if (subtotal === null) subtotal = sumaItems;
    const totalImpuestos = round2Pdf(impuestos.reduce((s, i) => s + toNumericPdf(i.monto, 0), 0));
    if (total === null) total = round2Pdf(Math.max(0, subtotal - descuento + totalImpuestos));

    let fechaStr = data.fecha;
    if (!fechaStr && data.fecha_facturacion) {
        const d = new Date(data.fecha_facturacion);
        fechaStr = Number.isNaN(d.getTime()) ? String(data.fecha_facturacion) : d.toLocaleDateString('es-DO');
    }
    if (!fechaStr) fechaStr = new Date().toLocaleDateString('es-DO');

    const cliente = data.cliente && typeof data.cliente === 'object' ? data.cliente : {};
    const datosCliente = {
        nombre: cliente.nombre || (typeof data.cliente === 'string' ? data.cliente : '') || data.razon_social || data.nombre || 'Cliente General',
        rnc: cliente.rnc || data.rnc_cliente || data.rnc || 'N/A',
        telefono: cliente.telefono || data.telefono_cliente || data.telefono || 'N/A'
    };

    const ncfPrefix = data.ncf ? String(data.ncf).substring(0, 3).toUpperCase() : '';
    let tituloDocumento = data.tituloDocumento;
    if (!tituloDocumento) {
        if (ncfPrefix === 'B01') tituloDocumento = 'FACTURA DE CRÉDITO FISCAL';
        else if (ncfPrefix === 'B02') tituloDocumento = 'FACTURA DE CONSUMO';
        else if (ncfPrefix === 'B14') tituloDocumento = 'REGÍMENES ESPECIALES';
        else if (ncfPrefix === 'B15') tituloDocumento = 'GUBERNAMENTAL';
        else if (ncfPrefix === 'B04') tituloDocumento = 'NOTA DE CRÉDITO';
        else tituloDocumento = 'FACTURA';
    }

    return {
        ncf: data.ncf || 'N/A',
        fecha: String(fechaStr),
        condicion: data.condicion || 'Contado',
        operador: String(data.operador || data.atendido_por || data.usuario || '').trim(),
        tituloDocumento,
        datosCliente,
        listaItems,
        subtotal,
        descuento,
        impuestos,
        total
    };
}

/**
 * Genera un PDF a partir de una plantilla HTML directa o de datos JSON de cotización/factura.
 */
const generarPDF = async (req, res) => {
    let page = null;
    try {
        const data = req.body || {};
        const activeBrowser = await initBrowser();

        // MODO 1: HTML DIRECTO
        if (data.html) {
            page = await activeBrowser.newPage();
            const preparedHtml = inlineLocalPublicAssets(data.html);
            await page.setContent(preparedHtml, { waitUntil: 'domcontentloaded', timeout: 15000 });
            await page.evaluate(() => Promise.race([
                Promise.all(
                    Array.from(document.images || []).map(img =>
                        img.complete ? Promise.resolve() : new Promise(resolve => {
                            img.addEventListener('load', resolve, { once: true });
                            img.addEventListener('error', resolve, { once: true });
                        })
                    )
                ),
                new Promise(resolve => setTimeout(resolve, 2000))
            ]));

            const pdfBuffer = await page.pdf({
                printBackground: true,
                preferCSSPageSize: true,
                margin: { top: '15mm', right: '15mm', bottom: '15mm', left: '15mm' }
            });

            const filename = data.filename || 'documento.pdf';
            res.set({
                'Content-Type': 'application/pdf',
                'Content-Length': String(pdfBuffer.length),
                'Content-Disposition': `attachment; filename="${filename}"`
            });
            return res.end(pdfBuffer);
        }

        // MODO 2: DATOS JSON
        const logoSrc = logoBase64Cache;
        const firmaSrc = firmaBase64Cache;
        const selloSrc = selloBase64Cache;
        const {
            ncf,
            fecha,
            condicion,
            operador,
            tituloDocumento,
            datosCliente,
            listaItems,
            subtotal,
            descuento,
            impuestos,
            total
        } = normalizarDatosFacturaPDF(data);

        const formatMoneyPdf = (val) =>
            round2Pdf(val).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

        const rows = listaItems.map((item, i) => `
            <tr class="${i % 2 === 0 ? 'bg-gray' : ''}">
                <td><div class="item-name">${escapeHtmlPdf(item.nombre || 'Item')}</div></td>
                <td><div class="item-desc">${escapeHtmlPdf(item.descripcion || '')}</div></td>
                <td class="col-center">${item.cantidad || 0}</td>
                <td class="col-right">RD$${formatMoneyPdf(item.precioUnitario || 0)}</td>
                <td class="col-right font-bold">RD$${formatMoneyPdf(item.precio || 0)}</td>
            </tr>
        `).join('');

        const descuentoHTML = descuento > 0 ? `
            <div class="totals-row">
                <span>Descuento:</span>
                <span>-RD$${formatMoneyPdf(descuento)}</span>
            </div>
        ` : '';

        const impuestosHTML = impuestos.map(imp => `
            <div class="totals-row">
                <span>${escapeHtmlPdf(imp.nombre)}:</span>
                <span>RD$${formatMoneyPdf(imp.monto || 0)}</span>
            </div>
        `).join('');

        const htmlContent = `
        <!DOCTYPE html>
        <html lang="es">
        <head>
            <meta charset="UTF-8">
            <style>
                @page { margin: 0; size: A4; }
                body {
                    font-family: Arial, 'Segoe UI', Tahoma, sans-serif;
                    color: #333;
                    font-size: 13px;
                    line-height: 1.45;
                    margin: 0;
                    padding: 40px;
                    background: #fff;
                }
                .header {
                    display: flex;
                    justify-content: space-between;
                    align-items: flex-start;
                    margin-bottom: 32px;
                    border-bottom: 2px solid #2563eb;
                    padding-bottom: 18px;
                    gap: 20px;
                }
                .company-brand { display: flex; align-items: center; gap: 14px; }
                .logo-img { height: 58px; width: auto; object-fit: contain; }
                .company-info h1 { color: #1e3a8a; margin: 0 0 4px 0; font-size: 24px; }
                .company-info p { margin: 2px 0; font-size: 12px; color: #64748b; }
                .invoice-info { text-align: right; }
                .invoice-info h2 { color: #ea580c; margin: 0 0 8px 0; font-size: 17px; text-transform: uppercase; }
                .invoice-info p { margin: 3px 0; font-size: 13px; font-weight: bold; color: #1e293b; }
                .invoice-valid { color: #64748b !important; font-size: 11px !important; font-weight: 600 !important; margin-top: 5px !important; }
                .client-box {
                    background: #f8fafc;
                    padding: 14px 16px;
                    border-radius: 8px;
                    border: 1px solid #e2e8f0;
                    margin-bottom: 24px;
                }
                .client-box h3 { margin: 0 0 8px 0; font-size: 12px; color: #64748b; text-transform: uppercase; }
                .client-box p { margin: 4px 0; font-weight: bold; font-size: 14px; color: #0f172a; }
                table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
                th { background: #1e3a8a; color: #fff; padding: 10px 12px; text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.4px; }
                td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-size: 12.5px; vertical-align: top; }
                .bg-gray { background-color: #f8fafc; }
                .col-center { text-align: center; }
                .col-right { text-align: right; white-space: nowrap; }
                .item-name { font-weight: 700; color: #0f172a; }
                .item-desc { color: #475569; font-size: 12px; }
                .font-bold { font-weight: 700; }
                .totals-wrap { display: flex; justify-content: flex-end; margin-bottom: 24px; }
                .totals { width: 310px; }
                .totals-row { display: flex; justify-content: space-between; padding: 7px 0; border-bottom: 1px dashed #cbd5e1; font-size: 13px; }
                .totals-row.final { border-bottom: none; border-top: 2px solid #1e3a8a; margin-top: 8px; padding-top: 10px; font-size: 17px; color: #1e3a8a; }
                .firma-sello {
                    display: flex;
                    justify-content: space-between;
                    align-items: flex-end;
                    margin-top: 46px;
                    padding-top: 20px;
                    border-top: 1px solid #e2e8f0;
                    gap: 40px;
                    page-break-inside: avoid;
                }
                .firma-sello .bloque { text-align: center; flex: 1; }
                .firma-sello img { max-height: 90px; max-width: 210px; object-fit: contain; display: block; margin: 0 auto 6px auto; }
                .firma-sello img.sello-img { max-height: 155px; max-width: 185px; }
                .firma-sello .linea { border-top: 1px solid #64748b; margin-top: 4px; padding-top: 4px; font-size: 11px; color: #64748b; }
                .footer { margin-top: 32px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 14px; }
            </style>
        </head>
        <body>
            <div class="header">
                <div class="company-brand">
                    ${logoSrc ? `<img src="${logoSrc}" class="logo-img" alt="Logo ServiGaco"/>` : ''}
                    <div class="company-info">
                        <h1>ServiGaco</h1>
                        <p><strong>CENTRO DE COPIADO S &amp; C, SRL</strong></p>
                        <p>RNC: 131-27958-9 &bull; Tel: (809) 682-1075</p>
                        <p>Av. Correa y Cidron, Zona Universitaria, Santo Domingo</p>
                    </div>
                </div>
                <div class="invoice-info">
                    <h2>${escapeHtmlPdf(tituloDocumento || 'FACTURA')}</h2>
                    <p>NCF: <span style="color: #2563eb;">${escapeHtmlPdf(ncf || 'N/A')}</span></p>
                    <p>Fecha: ${escapeHtmlPdf(fecha)}</p>
                    <p style="font-size: 12px; font-weight: 600; color: #475569;">Condición: <span style="text-transform: capitalize;">${escapeHtmlPdf(condicion || 'Contado')}</span></p>
                    ${operador ? `<p style="font-size: 12px; font-weight: 600; color: #475569;">Atendido por: ${escapeHtmlPdf(operador)}</p>` : ''}
                    <p class="invoice-valid">Válida hasta: 31/12/2026</p>
                </div>
            </div>

            <div class="client-box">
                <h3>Datos del Cliente</h3>
                <p>Razón Social: <span style="color: #1e3a8a;">${escapeHtmlPdf(datosCliente.nombre || 'Cliente General')}</span></p>
                <p style="font-size: 13px; color: #334155;">RNC / Cédula: ${escapeHtmlPdf(datosCliente.rnc || 'N/A')} &bull; Tel: ${escapeHtmlPdf(datosCliente.telefono || 'N/A')}</p>
            </div>

            <table>
                <thead>
                    <tr>
                        <th>Servicio</th>
                        <th>Descripción</th>
                        <th class="col-center">Cant.</th>
                        <th class="col-right">Precio Unit.</th>
                        <th class="col-right">Total</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>

            <div class="totals-wrap">
                <div class="totals">
                    <div class="totals-row"><span>Subtotal:</span><span>RD$${formatMoneyPdf(subtotal)}</span></div>
                    ${descuentoHTML}
                    ${impuestosHTML}
                    <div class="totals-row final"><strong>TOTAL:</strong><strong>RD$${formatMoneyPdf(total)}</strong></div>
                </div>
            </div>

            <div class="firma-sello">
                <div class="bloque">
                    ${firmaSrc ? `<img src="${firmaSrc}" alt="Firma autorizada"/>` : ''}
                    <div class="linea">Firma Autorizada</div>
                </div>
                <div class="bloque">
                    ${selloSrc ? `<img class="sello-img" src="${selloSrc}" alt="Sello de la empresa"/>` : ''}
                    <div class="linea">Sello de la Empresa</div>
                </div>
            </div>

            <div class="footer">Gracias por preferirnos. Factura generada electrónicamente por ServiGaco.</div>
        </body>
        </html>
        `;

        page = await activeBrowser.newPage();
        await page.setContent(htmlContent, { waitUntil: 'domcontentloaded', timeout: 60000 });

        const pdfBuffer = await page.pdf({
            format: 'A4',
            printBackground: true,
            margin: { top: '1cm', right: '1cm', bottom: '1cm', left: '1cm' }
        });

        if (!pdfBuffer || pdfBuffer.length === 0) {
            throw new Error('El PDF se generó vacío (0 bytes).');
        }

        const ncfLimpio = (ncf || 'Generada').replace(/[^a-zA-Z0-9\-_]/g, '');
        const downloadName = `Factura_${ncfLimpio}.pdf`;

        res.set({
            'Content-Type': 'application/pdf',
            'Content-Length': String(pdfBuffer.length),
            'Content-Disposition': `attachment; filename="${downloadName}"`
        });
        res.end(pdfBuffer);
    } catch (error) {
        console.error('❌ [PDF Controller] Error generando PDF:', error);
        if (!res.headersSent) {
            res.status(500).json({ error: 'Error al generar el PDF', details: error.message });
        }
    } finally {
        if (page) {
            try {
                if (!page.isClosed()) await page.close();
            } catch (closeErr) {
                console.warn('Advertencia cerrando página:', closeErr.message);
            }
        }
    }
};

module.exports = {
    generarPDF,
    analizarPDF,
    initBrowser,
    closeBrowser,
    normalizarDatosFacturaPDF
};

exports.initBrowser = initBrowser;
