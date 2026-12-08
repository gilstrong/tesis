(function (root) {
  'use strict';

  const field = (label, type, options) => ({ label, type, ...(options ? { options } : {}) });
  const quantity = (label, min = 0, max = 10000, step = 1) => ({
    label,
    type: 'number',
    min,
    max,
    step
  });

  const CALCULATORS = Object.freeze({
    tesis: Object.freeze({
      label: 'Calculadora de Tesis',
      services: Object.freeze({
        tesis: Object.freeze({
          label: 'Cotización de tesis',
          fields: Object.freeze({
            itlaCheckbox: field('Precio especial ITLA', 'boolean'),
            tamano: field('Tamaño de papel', 'select', ['carta', 'legal', 'tabloide']),
            papel: field('Tipo de papel', 'select', ['bond', 'hilo', 'satinado']),
            bn: quantity('Páginas blanco y negro'),
            color: quantity('Páginas a color'),
            paginas: quantity('Total de páginas', 1),
            tomos: quantity('Cantidad de tomos', 1, 10),
            tipoEmpastado: field('Tipo de empastado', 'select', ['tapa_dura', 'vinil', 'espiral']),
            colorTapa: field('Color de tapa', 'select', [
              'beige', 'negro', 'morado', 'azul_marino', 'azul_cielo',
              'rojo', 'verde_botella', 'amarillo_medicina', 'blanco'
            ]),
            lomo: field('¿Lleva lomo?', 'select', ['no', 'si']),
            llevaCd: field('¿Lleva CD?', 'select', ['no', 'si']),
            cantidadCd: quantity('Cantidad de CD', 1, 10)
          })
        })
      })
    }),
    general: Object.freeze({
      label: 'Calculadora de Servicios Generales',
      services: Object.freeze({
        impresion: Object.freeze({
          label: 'Impresiones',
          fields: Object.freeze({
            tamanoImpresion: field('Tamaño', 'select', ['carta', 'legal', 'tabloide']),
            tipoImpresion: field('Tipo de impresión', 'select', ['bn', 'color', 'full_color', 'especial']),
            caras: field('Caras', 'select', ['doble', 'simple']),
            cantidadPaginas: quantity('Cantidad de páginas', 1)
          })
        }),
        encuadernado: Object.freeze({
          label: 'Encuadernado espiral',
          fields: Object.freeze({
            paginasEncuadernado: quantity('Cantidad de páginas', 1, 1000),
            cantidadEncuadernado: quantity('Cantidad de encuadernados', 1)
          })
        }),
        empastado: Object.freeze({
          label: 'Empastado',
          fields: Object.freeze({
            tipoEmpastadoGeneral: field('Tipo de empastado', 'select', ['tapa_dura', 'tapa_blanda']),
            tamanoEmpastado: field('Tamaño', 'select', ['carta', 'legal', 'tabloide']),
            cantidadEmpastado: quantity('Cantidad', 1)
          })
        }),
        ploteo: Object.freeze({
          label: 'Ploteo',
          fields: Object.freeze({
            tipoPloteo: field('Material / impresión', 'select', [
              'bond_bn', 'bond_color', 'bond_full_color', 'cartonite',
              'fotografico', 'canvas', 'lona', 'cintra'
            ]),
            opcionTamanoPloteo: field('Tipo de tamaño', 'select', ['predefinido', 'personalizado']),
            tamanoPloteo: field('Tamaño predefinido', 'select', ['17x22', '18x24', '24x36', '36x48']),
            anchoPloteo: quantity('Ancho en pulgadas', 1, 10000, 0.1),
            altoPloteo: quantity('Alto en pulgadas', 1, 10000, 0.1),
            cantidadPloteo: quantity('Cantidad', 1)
          })
        }),
        plastificado: Object.freeze({
          label: 'Plastificado',
          fields: Object.freeze({
            tamanoPlastificado: field('Tamaño', 'select', ['cedula', 'carta', 'legal', 'tabloide']),
            llevaCorte: field('¿Lleva corte?', 'select', ['no', 'si']),
            cantidadPiezas: quantity('Piezas por hoja', 1),
            cantidadPlastificado: quantity('Cantidad de hojas', 1)
          })
        }),
        libro: Object.freeze({
          label: 'Libro completo',
          fields: Object.freeze({
            libroPaginasBN: quantity('Páginas B/N'),
            libroPaginasColor: quantity('Páginas a color'),
            libroPaginasFullColor: quantity('Páginas full color'),
            libroTamano: field('Tamaño', 'select', ['carta', 'legal', 'tabloide']),
            libroTerminacion: field('Terminación', 'select', ['ninguna', 'espiral', 'tapa_blanda', 'tapa_dura']),
            libroJuegos: quantity('Cantidad de copias / juegos', 1)
          })
        }),
        booklet: Object.freeze({
          label: 'Booklet / folleto',
          fields: Object.freeze({
            bookletPaginasBN: quantity('Páginas B/N'),
            bookletPaginasColor: quantity('Páginas a color'),
            bookletPapel: field('Tipo de papel', 'radio', ['bond', 'hilo', 'satinado']),
            bookletEmpastado: field('Encuadernado / empastado', 'radio', [
              'grapado', 'cartonite', 'tapa_blanda', 'tapa_dura', 'vinyl'
            ]),
            bookletEjemplares: quantity('Cantidad de ejemplares', 1)
          })
        })
      })
    })
  });

  function getService(surface, service) {
    return CALCULATORS[surface]?.services?.[service] || null;
  }

  function normalizeFieldValue(definition, value) {
    if (definition.type === 'boolean') {
      return typeof value === 'boolean' ? value : null;
    }

    if (definition.type === 'select' || definition.type === 'radio') {
      return typeof value === 'string' && definition.options.includes(value) ? value : null;
    }

    if (definition.type === 'number') {
      const number = typeof value === 'number' ? value : Number(value);
      if (!Number.isFinite(number) || number < definition.min || number > definition.max) return null;
      if (definition.step === 1 && !Number.isSafeInteger(number)) return null;
      if (definition.step !== 1 && Math.abs(number / definition.step - Math.round(number / definition.step)) > 1e-8) return null;
      return String(number);
    }

    return null;
  }

  function validateActionDetailed(action, expectedSurface, currentValues = {}) {
    if (!action || typeof action !== 'object' || Array.isArray(action)) {
      return { action: null, reason: 'la acción no tiene un formato válido.' };
    }
    if (action.surface !== expectedSurface) {
      return { action: null, reason: `la acción corresponde a "${action.surface}" y estás en "${expectedSurface}".` };
    }

    const service = getService(action.surface, action.service);
    if (!service || !action.fields || typeof action.fields !== 'object' || Array.isArray(action.fields)) {
      return { action: null, reason: `el servicio "${action.service || ''}" no existe en esta calculadora.` };
    }

    const entries = Object.entries(action.fields);
    if (!entries.length || entries.length > 12) {
      return { action: null, reason: 'la cantidad de campos propuestos no es válida.' };
    }

    const fields = {};
    for (const [id, value] of entries) {
      const definition = service.fields[id];
      if (!definition) {
        return { action: null, reason: `el campo "${id}" no existe en ${service.label}.` };
      }
      const normalizedValue = normalizeFieldValue(definition, value);
      if (normalizedValue === null) {
        return { action: null, reason: `el valor "${value}" no es válido para "${definition.label}".` };
      }
      fields[id] = normalizedValue;
    }

    const effectiveFields = { ...currentValues, ...fields };
    if (
      action.surface === 'tesis' &&
      ((fields.paginas !== undefined && effectiveFields.tamano !== 'tabloide') ||
        (effectiveFields.tamano === 'tabloide' &&
          (fields.bn !== undefined || fields.color !== undefined)))
    ) {
      return { action: null, reason: 'en Tesis, Tabloide usa "paginas" y Carta/Legal usan "bn" y "color".' };
    }
    if (
      action.surface === 'tesis' &&
      effectiveFields.tamano === 'tabloide' &&
      ((fields.papel && fields.papel !== 'satinado') ||
        (fields.tipoEmpastado && fields.tipoEmpastado !== 'vinil'))
    ) {
      return { action: null, reason: 'en Tesis Tabloide solo se permite papel Satinado y empastado Vinil.' };
    }
    if (
      action.surface === 'general' &&
      action.service === 'empastado' &&
      effectiveFields.tipoEmpastadoGeneral === 'tapa_blanda' &&
      effectiveFields.tamanoEmpastado &&
      effectiveFields.tamanoEmpastado !== 'carta'
    ) {
      return { action: null, reason: 'el empastado Tapa Blanda solo está disponible en tamaño Carta.' };
    }
    if (
      action.surface === 'general' &&
      action.service === 'ploteo' &&
      effectiveFields.opcionTamanoPloteo === 'personalizado' &&
      (!effectiveFields.anchoPloteo || !effectiveFields.altoPloteo)
    ) {
      return { action: null, reason: 'el ploteo personalizado requiere ancho y alto en pulgadas.' };
    }

    return {
      action: {
        surface: action.surface,
        service: action.service,
        fields
      },
      reason: null
    };
  }

  function validateAction(action, expectedSurface, currentValues = {}) {
    return validateActionDetailed(action, expectedSurface, currentValues).action;
  }

  function getCurrentContext(doc) {
    const isThesis = doc.body.classList.contains('tesis-page');
    const surface = isThesis ? 'tesis' : 'general';
    const serviceId = surface === 'tesis'
      ? 'tesis'
      : (doc.getElementById('tipoServicio')?.value || '');
    const service = getService(surface, serviceId);
    const values = {};

    if (service) {
      Object.entries(service.fields).forEach(([id, definition]) => {
        let element;
        if (definition.type === 'radio') {
          element = doc.querySelector(`input[name="${id}"]:checked`);
        } else {
          element = doc.getElementById(id);
        }
        if (!element) return;
        values[id] = definition.type === 'boolean' ? element.checked : element.value;
      });
    }

    return { surface, service: serviceId, values };
  }

  function sanitizeContext(context) {
    if (!context || typeof context !== 'object' || Array.isArray(context)) return null;
    if (!CALCULATORS[context.surface]) return null;

    const serviceId = typeof context.service === 'string' ? context.service : '';
    if (serviceId.length > 40 || (serviceId && !/^[a-z][a-z0-9_-]*$/i.test(serviceId))) return null;
    const service = getService(context.surface, serviceId);
    const values = {};
    if (service && context.values && typeof context.values === 'object' && !Array.isArray(context.values)) {
      Object.entries(context.values).slice(0, 12).forEach(([id, value]) => {
        const definition = service.fields[id];
        if (!definition) return;
        if (value === '' || value === null || value === undefined) return;
        const normalized = normalizeFieldValue(definition, value);
        if (normalized !== null) values[id] = normalized;
      });
    }

    return { surface: context.surface, service: serviceId, values };
  }

  function parseOperatorPriceCorrection(text) {
    if (typeof text !== 'string' || !/\bcartonites?\b/i.test(text)) return null;

    const patterns = [
      /\b(?:son|est[aá]n?|cuesta|vale|sale)\s+(?:a\s+)?(?:rd\s*\$?\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:pesos?\s+)?(?:cada\s+|los?\s+|las?\s+|por\s+)?cartonites?\b/i,
      /\bcartonites?\b.{0,30}\b(?:son|est[aá]n?|cuesta|vale|sale)\s+(?:a\s+|en\s+)?(?:rd\s*\$?\s*)?(\d+(?:[.,]\d{1,2})?)/i
    ];
    const match = patterns.map(pattern => text.match(pattern)).find(Boolean);
    if (!match) return null;

    const unitPrice = Number(match[1].replace(',', '.'));
    if (!Number.isFinite(unitPrice) || unitPrice < 0) return null;
    return { product: 'cartonite', unitPrice };
  }

  function extractCartoniteQuantity(history) {
    if (!Array.isArray(history)) return null;

    for (const entry of history.slice(-20).reverse()) {
      if (!entry || typeof entry.content !== 'string') continue;
      if (parseOperatorPriceCorrection(entry.content)) continue;
      const quantityMatch = entry.content.match(
        /\b(\d{1,4})\s*(?:unidades?\s+de\s+)?cartonites?\b|\bcartonites?\s*(?:x|×|:)\s*(\d{1,4})\b/i
      );
      if (!quantityMatch) continue;

      const quantity = Number(quantityMatch[1] || quantityMatch[2]);
      if (Number.isSafeInteger(quantity) && quantity > 0) return quantity;
    }

    return null;
  }

  function extractJsonObject(text) {
    if (typeof text !== 'string') return null;
    const trimmed = text.trim();
    if (!trimmed) return null;

    const candidates = [trimmed];
    const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fencedMatch && fencedMatch[1]) {
      candidates.push(fencedMatch[1].trim());
    }
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
    }

    for (const candidate of candidates) {
      try {
        const parsed = JSON.parse(candidate);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed;
        }
      } catch (_) {
        // Intentar siguiente candidato
      }
    }
    return null;
  }

  function parseAssistantResponse(text, surface, currentValues = {}) {
    const result = extractJsonObject(text);
    if (!result) {
      const fallbackReply = typeof text === 'string' ? text.trim().slice(0, 4000) : '';
      if (!fallbackReply) {
        throw new Error('La respuesta del asistente debe ser un objeto JSON.');
      }
      return { reply: fallbackReply, formAction: null };
    }

    const reply = typeof result.reply === 'string' ? result.reply.trim() : '';
    if (!reply || reply.length > 4000) {
      throw new Error('La respuesta del asistente no contiene un texto válido.');
    }

    let formAction = null;
    let finalReply = reply;
    if (result.formAction !== null && result.formAction !== undefined) {
      const validation = validateActionDetailed(result.formAction, surface, currentValues);
      formAction = validation.action;
      if (!formAction) {
        finalReply += `\nNo preparé los campos: ${validation.reason}`;
      }
    }

    return { reply: finalReply, formAction };
  }

  function describeCalculators() {
    return Object.entries(CALCULATORS).map(([surface, calculator]) => {
      const serviceList = Object.entries(calculator.services).map(([serviceId, service]) => {
        const fields = Object.entries(service.fields)
          .map(([id, definition]) => {
            const allowedValues = definition.options
              ? `; valores: ${definition.options.join('|')}`
              : definition.type === 'boolean'
                ? '; valores: true|false'
                : definition.type === 'number'
                  ? `; rango: ${definition.min}–${definition.max}, paso ${definition.step}`
                  : '';
            return `${definition.label} (${id}${allowedValues})`;
          })
          .join(', ');
        return `- ${serviceId}: ${service.label}. Campos configurables: ${fields}.`;
      }).join('\n');
      return `${surface} — ${calculator.label}:\n${serviceList}`;
    }).join('\n\n');
  }

  const api = Object.freeze({
    CALCULATORS,
    getService,
    validateAction,
    getCurrentContext,
    sanitizeContext,
    parseOperatorPriceCorrection,
    extractCartoniteQuantity,
    parseAssistantResponse,
    describeCalculators
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.ServigacoAssistantConfig = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
