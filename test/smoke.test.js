'use strict';

const assert = require('assert');

console.log('🧪 Iniciando Smoke Tests para la plataforma ServiGaco...\n');

// 1. Verificar carga de configuración de precios
console.log('1. Verificando catálogo de precios compartido (pricing-config)...');
const pricing = require('../public/pricing-config');
assert.ok(pricing.DEFAULTS, 'DEFAULTS debe estar definido');
assert.ok(pricing.DEFAULTS.tesis, 'Debe existir configuración de tesis');
assert.ok(pricing.DEFAULTS.general, 'Debe existir configuración de general');
const catalog = pricing.buildCatalog();
const errors = pricing.validate(catalog);
assert.strictEqual(errors.length, 0, 'El catálogo por defecto no debe tener errores de validación');
console.log('   ✅ pricing-config verificado correctamente.');

// 2. Verificar inicialización de Firebase
console.log('2. Verificando módulo de configuración Firebase...');
const firebase = require('../config/firebase');
assert.ok(firebase.admin, 'Firebase Admin debe exportarse');
console.log('   ✅ config/firebase verificado correctamente.');

// 3. Verificar controladores
console.log('3. Verificando controladores...');
const pdfController = require('../controllers/pdfController');
assert.strictEqual(typeof pdfController.analizarPDF, 'function', 'analizarPDF debe ser una función');
assert.strictEqual(typeof pdfController.generarPDF, 'function', 'generarPDF debe ser una función');
assert.strictEqual(typeof pdfController.closeBrowser, 'function', 'closeBrowser debe ser una función');
console.log('   ✅ Controladores verificados correctamente.');

// 4. Verificar compatibilidad hacia atrás en tesis/
console.log('4. Verificando compatibilidad de rutas legadas en tesis/...');
const legacyPdf = require('../tesis/pdfController');
assert.strictEqual(legacyPdf.analizarPDF, pdfController.analizarPDF, 'tesis/pdfController debe re-exportar controllers/pdfController');
console.log('   ✅ Compatibilidad de tesis/ verificada correctamente.');

// 5. Verificar normalización y cálculos de facturas para PDF
console.log('5. Verificando normalización y cálculos de facturas (normalizarDatosFacturaPDF)...');
const norm = pdfController.normalizarDatosFacturaPDF;
assert.strictEqual(typeof norm, 'function', 'normalizarDatosFacturaPDF debe exportarse');

// 5.1 Un ítem y cantidades/precios como texto o faltantes
const scMulti = norm({
  ncf: 'B0200000003',
  items: [
    { nombre: 'Afiches A3', cantidad: '5', precioUnitario: '120.00' },
    { nombre: 'Volantes', cantidad: 10, precio: 'RD$ 1,500.00' }
  ],
  total: 2478
});
assert.strictEqual(scMulti.subtotal, 2100);
assert.strictEqual(scMulti.impuestos[0].monto, 378);
assert.strictEqual(scMulti.total, 2478);

// 5.2 Descuento + ITBIS
const scDesc = norm({
  ncf: 'B0100000004',
  items: [{ nombre: 'Banner', cantidad: 2, precioUnitario: 1000, precio: 2000 }],
  descuento: 200,
  subtotal: 2000,
  impuesto: 324,
  total: 2124
});
assert.strictEqual(scDesc.descuento, 200);
assert.strictEqual(scDesc.impuestos[0].monto, 324);
assert.strictEqual(scDesc.total, 2124);

// 5.3 B01 proveniente de "Sin comprobante" mixta (gravado 18% + exento) sin modificar total
const scMixta = norm({
  ncf: 'B0200000006',
  items: [
    { nombre: 'Revista', cantidad: 1, precio: 1180, exento: false },
    { nombre: 'Libro Exento', cantidad: 1, precio: 500, exento: true }
  ],
  total: 1680
});
assert.strictEqual(scMixta.subtotal, 1500);
assert.strictEqual(scMixta.impuestos[0].monto, 180);
assert.strictEqual(scMixta.total, 1680);

// 5.4 B14 Exento sin ITBIS
const scExento = norm({
  ncf: 'B1400000007',
  exento: true,
  items: [{ nombre: 'Etiquetas', cantidad: 10, precio: 3000, exento: true }],
  total: 3000
});
assert.strictEqual(scExento.impuestos[0].monto, 0);
assert.strictEqual(scExento.total, 3000);

// 5.5 Factura histórica de Tesis sin items[] y estructura legacy
const scTesis = norm({
  tipo: 'Tesis',
  ncf: 'B0200000009',
  detalle_tecnico: 'Tesis 80 págs B/N',
  total: '2360'
});
assert.strictEqual(scTesis.listaItems.length, 1);
assert.strictEqual(scTesis.subtotal, 2000);
assert.strictEqual(scTesis.impuestos[0].monto, 360);

const scLegacy = norm({
  ncf: 'B0100000010',
  fecha_facturacion: '2025-09-10',
  razon_social: 'Ferreteria Antigua CxA',
  rnc_cliente: '101333444',
  operador: 'cajero_turno1',
  productos: [{ concepto: 'Talonarios', unidades: 5, precio_unitario: 400, importe: 2000 }],
  descuento_total: 100,
  itbis_total: 342,
  total: 2242
});
assert.strictEqual(scLegacy.datosCliente.nombre, 'Ferreteria Antigua CxA');
assert.strictEqual(scLegacy.listaItems[0].precio, 2000);
assert.strictEqual(scLegacy.total, 2242);
assert.strictEqual(scLegacy.operador, 'cajero_turno1');
console.log('   ✅ Normalización y cálculos de facturas verificados (5 escenarios).');

console.log('\n🎉 ¡Todos los tests pasaron exitosamente (5/5 secciones verificadas)!');
process.exit(0);
