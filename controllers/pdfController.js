'use strict';

const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

let browser = null;
let browserLaunchingPromise = null;
let logoBase64Cache = null;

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

// Cargar Logo en memoria una sola vez al inicio del módulo
(() => {
    try {
        const logoPath = path.resolve(__dirname, '../public/logo.webp');
        if (fs.existsSync(logoPath)) {
            const bitmap = fs.readFileSync(logoPath);
            logoBase64Cache = `data:image/webp;base64,${bitmap.toString('base64')}`;
        }
    } catch (e) {
        console.warn('⚠️ Advertencia: No se pudo precargar el logo en base64:', e.message);
    }
})();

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
            await page.setContent(data.html, { waitUntil: 'networkidle0', timeout: 60000 });

            const pdfBuffer = await page.pdf({
                printBackground: true,
                preferCSSPageSize: true,
                margin: { top: '15mm', right: '15mm', bottom: '15mm', left: '15mm' }
            });

            const filename = data.filename || 'documento.pdf';
            res.set({
                'Content-Type': 'application/pdf',
                'Content-Disposition': `attachment; filename="${filename}"`
            });
            return res.end(pdfBuffer);
        }

        // MODO 2: DATOS JSON
        const logoSrc = logoBase64Cache;
        const {
            ncf,
            fecha,
            condicion,
            tituloDocumento,
            datosCliente,
            listaItems,
            subtotal,
            descuento,
            impuestos,
            total
        } = normalizarDatosFacturaPDF(data);

        const rows = listaItems.map((item, i) => `
            <tr class="${i % 2 === 0 ? 'bg-gray' : ''}">
                <td class="col-desc">
                    <div class="item-name">${escapeHtmlPdf(item.nombre || 'Item')}</div>
                    <div class="item-desc">${escapeHtmlPdf(item.descripcion || '')}</div>
                </td>
                <td class="col-center">${item.cantidad || 0}</td>
                <td class="col-right">RD$ ${parseFloat(item.precioUnitario || 0).toLocaleString('es-DO', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                <td class="col-right font-bold">RD$ ${parseFloat(item.precio || 0).toLocaleString('es-DO', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
            </tr>
        `).join('');

        const descuentoHTML = descuento > 0 ? `
            <tr class="tax-row">
                <td class="label">Descuento:</td>
                <td class="value">-RD$ ${parseFloat(descuento).toLocaleString('es-DO', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
            </tr>
        ` : '';

        const impuestosHTML = impuestos.map(imp => `
            <tr class="tax-row">
                <td class="label">${escapeHtmlPdf(imp.nombre)}:</td>
                <td class="value">RD$ ${parseFloat(imp.monto || 0).toLocaleString('es-DO', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
            </tr>
        `).join('');

        const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <style>
                @page { margin: 0; size: A4; }
                body { 
                    font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; 
                    color: #333; 
                    font-size: 14px; 
                    line-height: 1.4; 
                    margin: 0;
                    padding: 40px; 
                    background: #fff;
                }
                .header-container { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 30px; border-bottom: 2px solid #2563eb; padding-bottom: 20px; }
                .company-info h1 { margin: 0; font-size: 22px; color: #2563eb; text-transform: uppercase; letter-spacing: 1px; }
                .company-info p { margin: 5px 0 0; font-size: 12px; color: #666; }
                .logo-img { height: 70px; width: auto; object-fit: contain; }
                .invoice-details { text-align: right; }
                .invoice-title { font-size: 32px; font-weight: 900; color: #1e293b; margin: 0 0 5px 0; letter-spacing: -1px; }
                .meta-item { margin-bottom: 3px; }
                .meta-label { font-weight: bold; color: #64748b; font-size: 11px; text-transform: uppercase; margin-right: 5px; }
                .meta-value { font-weight: bold; color: #333; font-size: 13px; }
                .client-box { background-color: #f8fafc; border-radius: 6px; padding: 15px; margin-bottom: 30px; border: 1px solid #e2e8f0; }
                .client-label { font-size: 10px; font-weight: bold; text-transform: uppercase; color: #64748b; margin-bottom: 4px; }
                .client-name { font-size: 16px; font-weight: bold; color: #0f172a; margin-bottom: 2px; }
                .client-meta { font-size: 12px; color: #475569; }
                table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
                th { background-color: #1e293b; color: #fff; text-align: left; padding: 10px 12px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; }
                td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-size: 12px; vertical-align: top; }
                .bg-gray { background-color: #f8fafc; }
                .col-desc { width: 50%; }
                .col-center { text-align: center; }
                .col-right { text-align: right; }
                .item-name { font-weight: 600; color: #333; }
                .item-desc { font-size: 11px; color: #666; margin-top: 2px; }
                .font-bold { font-weight: 700; }
                .totals-container { display: flex; justify-content: flex-end; }
                .totals-table { width: 280px; border-collapse: collapse; }
                .totals-table td { padding: 6px 0; border: none; }
                .totals-table .label { text-align: left; font-weight: 600; color: #64748b; }
                .totals-table .value { text-align: right; font-weight: 600; color: #333; }
                .totals-table .total-row td { border-top: 2px solid #1e293b; padding-top: 12px; padding-bottom: 0; }
                .total-final-label { font-size: 14px; font-weight: 900; color: #1e293b; }
                .total-final-value { font-size: 18px; font-weight: 900; color: #2563eb; }
                .footer { position: fixed; bottom: 40px; left: 40px; right: 40px; text-align: center; font-size: 10px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 15px; }
            </style>
        </head>
        <body>
            <div class="header-container">
                <div class="company-info">
                    ${logoSrc ? `<img src="${logoSrc}" class="logo-img"/>` : '<h1>SERVICIOS</h1>'}
                    <p>
                        <strong>CENTRO DE COPIADO S & C, SRL</strong><br>
                        RNC: 131-27958-9<br>
                        Av. Independencia esq. Héroes de Luperón
                    </p>
                </div>
                <div class="invoice-details">
                    <h1 class="invoice-title">${escapeHtmlPdf(tituloDocumento || 'FACTURA')}</h1>
                    <div class="meta-item"><span class="meta-label">NCF:</span><span class="meta-value" style="color: #2563eb;">${escapeHtmlPdf(ncf || 'N/A')}</span></div>
                    <div class="meta-item"><span class="meta-label">Fecha:</span><span class="meta-value">${escapeHtmlPdf(fecha)}</span></div>
                    <div class="meta-item"><span class="meta-label">Condición:</span><span class="meta-value" style="text-transform: capitalize;">${escapeHtmlPdf(condicion || 'Contado')}</span></div>
                </div>
            </div>

            <div class="client-box">
                <div class="client-label">Facturado a:</div>
                <div class="client-name">${escapeHtmlPdf(datosCliente.nombre || 'Cliente General')}</div>
                <div class="client-meta">RNC/Cédula: ${escapeHtmlPdf(datosCliente.rnc || 'N/A')} • Tel: ${escapeHtmlPdf(datosCliente.telefono || 'N/A')}</div>
            </div>

            <table>
                <thead>
                    <tr>
                        <th class="col-desc">Descripción</th>
                        <th class="col-center">Cant.</th>
                        <th class="col-right">Precio</th>
                        <th class="col-right">Total</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>

            <div class="totals-container">
                <table class="totals-table">
                    <tr>
                        <td class="label">Subtotal:</td>
                        <td class="value">RD$ ${round2Pdf(subtotal).toLocaleString('es-DO', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                    </tr>
                    ${descuentoHTML}
                    ${impuestosHTML}
                    <tr class="total-row">
                        <td class="total-final-label">TOTAL:</td>
                        <td class="total-final-value">RD$ ${round2Pdf(total).toLocaleString('es-DO', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                    </tr>
                </table>
            </div>

            <div class="footer">Documento generado electrónicamente por ServiGaco System.</div>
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
    closeBrowser
};
