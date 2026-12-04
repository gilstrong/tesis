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

console.log('\n🎉 ¡Todos los tests pasaron exitosamente (4/4 secciones verificadas)!');
process.exit(0);
