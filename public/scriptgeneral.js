// ============================================
// 📝 COTIZACIÓN - GLOBAL
// ============================================
let cotizacion = [];
let todasLasCotizaciones = []; // Para guardar múltiples cotizaciones
let idCotizacionActiva = null; // Para saber si estamos editando una cotización existente
let nombreCotizacionActiva = ''; // Para recordar el nombre del cliente y que no se borre
let cotizacionAFacturar = null; // Variable temporal para el proceso de facturación
let todasLasFacturas = []; // Para el historial de facturas
let searchDebounceTimer; // Timer para la búsqueda
let idFacturaAAnular = null; // Variable temporal para anulación segura
let idCotizacionAEliminar = null; // Variable temporal para eliminar cotización
let isGeneratingPDF = false; // Flag para evitar doble click en la generación de PDF

function obtenerOperadorActual() {
  try {
    const user = (typeof auth !== 'undefined' && auth) ? auth.currentUser : null;
    if (!user) return 'Mostrador';
    if (user.displayName && user.displayName.trim()) return user.displayName.trim();
    if (user.email) return user.email.split('@')[0];
    return 'Mostrador';
  } catch {
    return 'Mostrador';
  }
}

// ============================================
// 🛡️ INTERRUPTOR DE SEGURIDAD
// ============================================
// FALSE = Modo Desarrollo (Todo abierto, fácil de trabajar)
// TRUE  = Modo Producción (Pide login para facturar)
const ACTIVAR_SEGURIDAD = true; 

// ============================================
// 🔥 CONFIGURACIÓN DE FIREBASE (BASE DE DATOS)
// ============================================
const firebaseConfig = {
  apiKey: "AIzaSyBgVrMPSwZg3O5zbuIozstpG0bM8XFEeZE",
  authDomain: "servigaco.firebaseapp.com",
  databaseURL: "https://servigaco-default-rtdb.firebaseio.com",
  projectId: "servigaco",
  storageBucket: "servigaco.firebasestorage.app",
  messagingSenderId: "516579834487",
  appId: "1:516579834487:web:e7fb1c46d93bb62a98a472"
};

// Inicializar Firebase
let db = null;
let auth = null;
if (typeof firebase !== 'undefined') {
  try {
    if (!firebase.apps?.length) {
      firebase.initializeApp(firebaseConfig);
    }
    db = firebase.database();
    auth = firebase.auth(); // Inicializar Auth
  } catch (err) {
    console.warn('Firebase no se pudo inicializar en scriptgeneral.js:', err);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  cargarDeLocalStorage(); // Carga la cotización en curso si la página se recarga
});

// ============================================
// 💰 TABLAS DE PRECIOS ACTUALIZADAS
// ============================================

// IMPRESIONES B/N (Blanco y Negro)
let preciosBN = window.ServigacoPricing.get().general.impresion.bn;
let preciosColor = window.ServigacoPricing.get().general.impresion.color;
let preciosFullColor = window.ServigacoPricing.get().general.impresion.fullColor;
let preciosEspeciales = window.ServigacoPricing.get().general.impresion.especiales;
let preciosEncuadernado = window.ServigacoPricing.get().general.encuadernado;
let preciosEmpastado = {
  'Tapa Dura': window.ServigacoPricing.get().general.empastado.tapaDura,
  'Tapa Blanda': window.ServigacoPricing.get().general.empastado.tapaBlanda
};
let preciosPlastificado = window.ServigacoPricing.get().general.plastificado;
let preciosPloteo = window.ServigacoPricing.get().general.ploteo;
let servicioConfiguradoActual = null;

function renderServiciosConfigurados(catalog = window.ServigacoPricing.get()) {
  const select = document.getElementById('tipoServicio');
  const list = document.getElementById('sgDropdownList');
  if (!select || !list) return;
  const selectedValue = select.value;
  const availableServices = new Set();
  select.querySelectorAll('option[data-configured-service]').forEach(option => option.remove());
  list.querySelectorAll('[data-configured-service]').forEach(option => option.remove());
  Object.entries(catalog.customServices || {}).forEach(([id, service]) => {
    if (!service?.active || service.placement !== 'general') return;
    const value = `servicio-${id}`;
    availableServices.add(value);
    const option = document.createElement('option');
    option.value = value;
    option.textContent = service.name;
    option.dataset.configuredService = 'true';
    select.append(option);

    const item = document.createElement('li');
    item.className = 'sg-option';
    item.setAttribute('role', 'option');
    item.setAttribute('aria-selected', 'false');
    item.dataset.value = value;
    item.dataset.configuredService = 'true';
    const icon = document.createElement('div');
    icon.className = 'sg-option-icon-box sg-icon-cyan';
    icon.innerHTML = '<i class="ti ti-tool" aria-hidden="true"></i>';
    const info = document.createElement('div');
    info.className = 'sg-option-info';
    const title = document.createElement('span');
    title.className = 'sg-option-title';
    title.textContent = service.name;
    const description = document.createElement('span');
    description.className = 'sg-option-desc';
    description.textContent = service.pricingMode === 'fixed' ? 'Servicio adicional · precio fijo' : `Servicio adicional · ${service.quantityLabel || 'Cantidad'}`;
    const check = document.createElement('span');
    check.className = 'sg-check-icon';
    check.setAttribute('aria-hidden', 'true');
    check.textContent = '✓';
    info.append(title, description);
    item.append(icon, info, check);
    list.append(item);
  });
  if (selectedValue.startsWith('servicio-')) {
    select.value = availableServices.has(selectedValue) ? selectedValue : '';
    select.dispatchEvent(new Event('change'));
  }
}

function renderCamposServicioConfigurado(service) {
  const container = document.getElementById('configuredServiceFields');
  if (!container) return;
  container.replaceChildren();

  const fields = service.fields || [];
  container.style.display = fields.length ? 'grid' : 'none';
  fields.forEach(field => {
    const wrapper = document.createElement('div');
    wrapper.className = 'group';
    const id = `configured-${service.id}-${field.id}`;
    const label = document.createElement('label');
    label.className = 'block text-sm font-bold text-gray-700 mb-2';
    label.htmlFor = id;
    label.textContent = field.label;
    const input = field.type === 'select'
      ? document.createElement('select')
      : document.createElement('input');
    input.id = id;
    input.className = 'w-full px-4 py-3 rounded-xl bg-gray-50 border border-gray-200 text-gray-700 focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all duration-200 outline-none font-medium';
    input.dataset.configuredField = field.id;
    input.dataset.configuredFieldLabel = field.label;
    input.required = field.required;
    if (field.type === 'select') {
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = `Selecciona ${field.label.toLocaleLowerCase()}`;
      placeholder.disabled = field.required;
      placeholder.selected = true;
      input.append(placeholder);
      (field.options || []).forEach(option => {
        const optionElement = document.createElement('option');
        optionElement.value = option.id;
        optionElement.textContent = option.label;
        input.append(optionElement);
      });
    } else if (field.type === 'number') {
      input.type = 'number';
      input.min = '0';
      input.step = 'any';
    } else if (field.type === 'text') {
      input.maxLength = 300;
    }
    wrapper.append(label, input);
    container.append(wrapper);
  });
}

function limpiarFormularioPersonalizado(limpiarValores = false) {
  servicioConfiguradoActual = null;
  const form = document.getElementById('formPersonalizado');
  const heading = form?.querySelector('h3');
  if (heading) heading.innerHTML = '<span class="text-2xl"><i class="ti ti-tools" aria-hidden="true"></i></span> Servicio Personalizado';
  const description = document.getElementById('descPersonalizado');
  const quantity = document.getElementById('cantPersonalizado');
  const price = document.getElementById('precioPersonalizado');
  const quantityGroup = document.getElementById('personalQuantityGroup');
  const descriptionGroup = document.getElementById('personalDescriptionGroup');
  const priceGroup = document.getElementById('personalPriceGroup');
  if (description) {
    description.readOnly = false;
    if (limpiarValores) description.value = '';
  }
  if (quantity) {
    quantity.disabled = false;
    quantity.required = false;
    quantity.setCustomValidity('');
    if (limpiarValores) quantity.value = '';
  }
  if (price) {
    price.readOnly = false;
    if (limpiarValores) price.value = '';
  }
  if (descriptionGroup) descriptionGroup.style.display = '';
  if (quantityGroup) quantityGroup.style.display = '';
  if (priceGroup) priceGroup.style.display = '';
  const quantityLabel = document.getElementById('personalizedQuantityLabel');
  if (quantityLabel) quantityLabel.textContent = 'Cantidad';
  const fields = document.getElementById('configuredServiceFields');
  if (fields) {
    fields.replaceChildren();
    fields.style.display = 'none';
  }
  const summary = document.getElementById('resumenPersonalizado');
  if (summary) summary.style.display = 'none';
}

function aplicarCatalogoPreciosGeneral(catalog) {
  const prices = catalog.general;
  preciosBN = prices.impresion.bn;
  preciosColor = prices.impresion.color;
  preciosFullColor = prices.impresion.fullColor;
  preciosEspeciales = prices.impresion.especiales;
  preciosEncuadernado = prices.encuadernado;
  preciosEmpastado = {
    'Tapa Dura': prices.empastado.tapaDura,
    'Tapa Blanda': prices.empastado.tapaBlanda
  };
  preciosPlastificado = prices.plastificado;
  preciosPloteo = prices.ploteo;
  preciosBooklet = catalog.booklet;
  renderServiciosConfigurados(catalog);

  if (typeof inicializarPreciosBooklet === 'function') {
    actualizarEtiquetasPreciosBooklet();
    actualizarResumenBooklet();
  }
  recalcularResumenesPrecioTiempoReal();
  if (cotizacion.length && !idCotizacionActiva) recalcularCotizacionConCatalogo();
}

// ============================================
// 🧮 FUNCIONES DE CÁLCULO
// ============================================

function calcularPrecioImpresion(cantidad, tipo, tamano) {
  let tablaPrecios;
  
  switch (tipo) {
    case 'bn':
      tablaPrecios = preciosBN[tamano];
      break;
    case 'color':
      tablaPrecios = preciosColor[tamano];
      break;
    case 'full_color':
      tablaPrecios = preciosFullColor[tamano];
      break;
    case 'especial':
      tablaPrecios = preciosEspeciales[tamano];
      break;
    default:
      return 0;
  }
  
  if (!tablaPrecios) return 0;
  
  // Buscar el rango correspondiente
  const rango = tablaPrecios.find(r => cantidad >= r.min && (r.max === null || cantidad <= r.max));
  
  if (!rango) return 0;
  
  // Precio total = cantidad × precio unitario del rango
  return cantidad * rango.precio;
}

function calcularPrecioEncuadernado(paginas) {
  const rango = preciosEncuadernado.find(r => paginas >= r.min && (r.max === null || paginas <= r.max));
  return rango ? rango.precio : 0;
}

function calcularPrecioEmpastado(tipo, tamano) {
  return preciosEmpastado[tipo]?.[tamano] || 0;
}

function calcularPrecioPloteo(tipo, tamano, cantidad, anchoCustom = 0, altoCustom = 0) {
  const { bondFullColor, bondColor, bondBN, bondPorPie, porPie, fallbackPorPie } = preciosPloteo;
  
  // Si es tamaño personalizado
  if (tamano === 'custom') {
    const pulgadasCuadradas = anchoCustom * altoCustom;
    const piesCuadrados = pulgadasCuadradas / 144;
    const precioPorPie = bondPorPie[tipo] ?? porPie[tipo];
    if (precioPorPie === undefined) return 0;
    return piesCuadrados * precioPorPie * cantidad;
  }
  
  // Si es Bond B/N
  if (tipo === 'bond_bn') {
    const precioUnitario = bondBN[tamano] || 0;
    return precioUnitario * cantidad;
  }
  
  // Si es Bond Color
  if (tipo === 'bond_color') {
    const precioUnitario = bondColor[tamano] || 0;
    return precioUnitario * cantidad;
  }
  
  // Si es Bond Full Color
  if (tipo === 'bond_full_color') {
    const precioUnitario = bondFullColor[tamano] || 0;
    return precioUnitario * cantidad;
  }
  
  // Si es material por pie cuadrado (cartonite, fotográfico, etc.)
  const [ancho, alto] = tamano.split('x').map(Number);
  const pulgadasCuadradas = ancho * alto;
  const piesCuadrados = pulgadasCuadradas / 144;
  const precioPorPie = porPie[tipo] ?? fallbackPorPie;
  
  return piesCuadrados * precioPorPie * cantidad;
}

function calcularPrecioPlastificado(tamano, llevaCorte, cantidadHojas, piezasPorHoja = 1) {
  const precioBase = preciosPlastificado[tamano] || 0;
  
  if (llevaCorte) {
    // Si lleva corte, se cobra por cada pieza individual
    const totalPiezas = cantidadHojas * piezasPorHoja;
    return precioBase * totalPiezas;
  } else {
    // Sin corte, se cobra por hoja completa
    return precioBase * cantidadHojas;
  }
}

function esPrecioManualValido(precio) {
  return Number.isFinite(precio) && precio >= 0;
}

function calcularCostosLibro({ paginasBN, paginasColor, paginasFullColor, tamano, tipoTerminacion, juegos }) {
  const totalPaginas = paginasBN + paginasColor + paginasFullColor;
  const costoBN = paginasBN > 0
    ? calcularPrecioImpresion(paginasBN * juegos, 'bn', tamano) / juegos
    : 0;
  const costoColor = paginasColor > 0
    ? calcularPrecioImpresion(paginasColor * juegos, 'color', tamano) / juegos
    : 0;
  const costoFullColor = paginasFullColor > 0
    ? calcularPrecioImpresion(paginasFullColor * juegos, 'full_color', tamano) / juegos
    : 0;
  let costoTerminacion = 0;

  if (tipoTerminacion === 'espiral') {
    costoTerminacion = calcularPrecioEncuadernado(totalPaginas);
  } else if (tipoTerminacion === 'tapa_dura') {
    costoTerminacion = calcularPrecioEmpastado('Tapa Dura', tamano);
  } else if (tipoTerminacion === 'tapa_blanda') {
    costoTerminacion = calcularPrecioEmpastado('Tapa Blanda', tamano);
  }

  const costoPorLibro = costoBN + costoColor + costoFullColor + costoTerminacion;
  return {
    totalPaginas,
    costoBN,
    costoColor,
    costoFullColor,
    costoTerminacion,
    costoPorLibro,
    costoTotal: costoPorLibro * juegos
  };
}

function recalcularResumenesPrecioTiempoReal() {
  [
    calcularPrecioImpresionTiempoReal,
    calcularPrecioEncuadernadoTiempoReal,
    calcularPrecioEmpastadoTiempoReal,
    calcularPrecioPloteoTiempoReal,
    calcularPrecioPlastificadoTiempoReal,
    actualizarResumenLibro,
    actualizarResumenBooklet
  ].forEach(update => {
    if (typeof update === 'function') update();
  });
}

function recalcularCotizacionConCatalogo() {
  if (idCotizacionActiva) return;

  cotizacion.forEach(item => {
    const data = item.datosPrecio;
    if (!data) return;

    if (data.tipo === 'impresion') {
      const precioUnitario = data.precioManual > 0
        ? item.precioUnitario
        : calcularPrecioImpresion(item.cantidad, data.tipoImpresion, data.tamano) / item.cantidad;
      item.precioUnitario = precioUnitario;
      item.precio = precioUnitario * item.cantidad;
    } else if (data.tipo === 'libro') {
      const costos = calcularCostosLibro(data);
      item.precioUnitario = costos.costoPorLibro;
      item.precio = costos.costoTotal;
      item.descripcion = construirDescripcionLibro(data, costos);
    } else if (data.tipo === 'encuadernado') {
      const unitario = data.precioManual > 0 ? item.precioUnitario : calcularPrecioEncuadernado(data.paginas);
      item.precioUnitario = unitario;
      item.precio = unitario * item.cantidad;
    } else if (data.tipo === 'empastado') {
      const unitario = data.precioManual > 0
        ? item.precioUnitario
        : calcularPrecioEmpastado(data.tipoEmpastado, data.tamano);
      item.precioUnitario = unitario;
      item.precio = unitario * item.cantidad;
    } else if (data.tipo === 'ploteo') {
      const unitario = data.precioManual > 0
        ? item.precioUnitario
        : data.tipoTam === 'personalizado'
          ? calcularPrecioPloteo(data.tipoPloteo, 'custom', 1, data.ancho, data.alto)
          : calcularPrecioPloteo(data.tipoPloteo, data.tamano, 1);
      item.precioUnitario = unitario;
      item.precio = unitario * item.cantidad;
    } else if (data.tipo === 'plastificado') {
      const unitario = data.precioManual > 0 ? item.precioUnitario : preciosPlastificado[data.tamano] || 0;
      item.precioUnitario = unitario;
      item.precio = unitario * item.cantidad;
    } else if (data.tipo === 'booklet') {
      let costoInterior = 0;
      if (data.paginasBN !== undefined || data.paginasColor !== undefined) {
        const pBN = data.paginasBN || 0;
        const pColor = data.paginasColor || 0;
        const hojasTotal = Math.ceil((pBN + pColor) / 2);
        const hojasColor = Math.min(hojasTotal, Math.ceil(pColor / 2));
        const hojasBN = Math.max(0, hojasTotal - hojasColor);

        if (data.papel === 'satinado') {
          costoInterior = hojasTotal * (preciosBooklet.satinado ?? 30);
        } else if (data.papel === 'hilo') {
          costoInterior = (hojasBN * (preciosBooklet.hilo?.bn ?? 8)) + (hojasColor * (preciosBooklet.hilo?.color ?? 18));
        } else {
          costoInterior = (hojasBN * (preciosBooklet.bond?.bn ?? preciosBooklet.bondBN ?? 5)) + (hojasColor * (preciosBooklet.bond?.color ?? preciosBooklet.bondColor ?? 15));
        }
      } else {
        const hojasFisicas = Math.ceil((data.paginas || 0) / 2);
        let precioHoja = 0;
        if (data.papel === 'satinado') {
          precioHoja = preciosBooklet.satinado ?? 30;
        } else if (data.papel === 'hilo') {
          precioHoja = data.tipoInterior === 'color' ? (preciosBooklet.hilo?.color ?? 18) : (preciosBooklet.hilo?.bn ?? 8);
        } else {
          precioHoja = data.tipoInterior === 'color'
            ? (preciosBooklet.bond?.color ?? preciosBooklet.bondColor ?? 15)
            : (preciosBooklet.bond?.bn ?? preciosBooklet.bondBN ?? 5);
        }
        costoInterior = hojasFisicas * precioHoja;
      }
      const preciosEmp = {
        grapado: preciosBooklet.empastado?.grapado ?? 0,
        cartonite: preciosBooklet.empastado?.cartonite ?? preciosBooklet.cartonite ?? 150,
        tapa_blanda: preciosBooklet.empastado?.tapa_blanda ?? 350,
        tapa_dura: preciosBooklet.empastado?.tapa_dura ?? 500,
        vinyl: preciosBooklet.empastado?.vinyl ?? 950
      };
      const costoEmpastado = preciosEmp[data.tipoEmpastado] ?? 0;
      const costoUnitario = costoInterior + costoEmpastado;
      item.precioUnitario = costoUnitario;
      item.precio = costoUnitario * item.cantidad;
    } else if (data.tipo === 'servicio-configurado') {
      const service = window.ServigacoPricing.get().customServices?.[data.id];
      if (!service) return;
      try {
        const price = window.ServigacoPricing.calculateCustomServicePrice(service, item.cantidad, data.selections);
        data.pricingMode = service.pricingMode;
        item.nombre = service.name;
        item.cantidad = price.quantity;
        item.precioUnitario = price.unitPrice;
        item.precio = price.total;
      } catch (error) {
        console.error('[Servicios] No se pudo recalcular el servicio configurado:', error);
      }
    }
  });
  actualizarCotizacion();
}

function construirDescripcionLibro(datos, costos) {
  const tamanos = {
    carta: '8½ x 11',
    legal: '8½ x 14',
    tabloide: '11 x 17'
  };
  const terminacionTexto = {
    espiral: 'Encuadernado espiral',
    tapa_dura: 'Empastado tapa dura',
    tapa_blanda: 'Empastado tapa blanda',
    ninguna: 'Sin terminación'
  };
  const descripcion = `${datos.juegos} libro(s) · ${costos.totalPaginas} páginas totales · ${tamanos[datos.tamano]}`;
  const desglosePaginas = [];
  if (datos.paginasBN > 0) desglosePaginas.push(`${datos.paginasBN} B/N`);
  if (datos.paginasColor > 0) desglosePaginas.push(`${datos.paginasColor} Color`);
  if (datos.paginasFullColor > 0) desglosePaginas.push(`${datos.paginasFullColor} Full Color`);

  let resultado = `${descripcion}\n(${desglosePaginas.join(' + ')})\n${terminacionTexto[datos.tipoTerminacion]}`;
  const desgloseCostos = [];
  if (costos.costoBN > 0) desgloseCostos.push(`B/N: RD$${costos.costoBN.toFixed(2)}`);
  if (costos.costoColor > 0) desgloseCostos.push(`Color: RD$${costos.costoColor.toFixed(2)}`);
  if (costos.costoFullColor > 0) desgloseCostos.push(`Full Color: RD$${costos.costoFullColor.toFixed(2)}`);
  if (costos.costoTerminacion > 0) {
    desgloseCostos.push(`${terminacionTexto[datos.tipoTerminacion]}: RD$${costos.costoTerminacion.toFixed(2)}`);
  }

  if (desgloseCostos.length > 0 && datos.juegos === 1) {
    resultado += `\n[${desgloseCostos.join(' + ')}]`;
  } else if (desgloseCostos.length > 0) {
    resultado += `\nCosto unitario: RD$${costos.costoPorLibro.toFixed(2)}`;
  }
  return resultado;
}

// ============================================
// 📝 FUNCIONES DE COTIZACIÓN
// ============================================

function agregarACotizacion(servicio) {
  cotizacion.push(servicio);
  actualizarCotizacion();
  mostrarNotificacion('Servicio agregado correctamente', 'success');
}

function eliminarDeCotizacion(index) {
  cotizacion.splice(index, 1);
  actualizarCotizacion();
  mostrarNotificacion('Servicio eliminado', 'warning');
}

function cambiarCantidad(index, delta) {
  const item = cotizacion[index];
  if (!item) return;

  const nuevaCantidad = (item.cantidad || 1) + delta;
  if (nuevaCantidad < 1) return;

  const datosPrecio = item.datosPrecio;
  if (datosPrecio?.tipo === 'servicio-configurado') {
    const service = window.ServigacoPricing.get().customServices?.[datosPrecio.id];
    if (service?.pricingMode === 'fixed') return;
    if (!service) {
      if (datosPrecio.pricingMode !== 'unit') return;
      item.cantidad = nuevaCantidad;
      item.precio = item.precioUnitario * nuevaCantidad;
      actualizarCotizacion();
      return;
    }
    try {
      const price = window.ServigacoPricing.calculateCustomServicePrice(service, nuevaCantidad, datosPrecio.selections);
      item.cantidad = price.quantity;
      item.precioUnitario = price.unitPrice;
      item.precio = price.total;
      datosPrecio.pricingMode = service.pricingMode;
    } catch (error) {
      mostrarNotificacion(error.message, 'error');
      return;
    }
    actualizarCotizacion();
    return;
  }
  if (datosPrecio?.tipo === 'impresion') {
    const precio = datosPrecio.precioManual > 0
      ? datosPrecio.precioManual * nuevaCantidad
      : calcularPrecioImpresion(nuevaCantidad, datosPrecio.tipoImpresion, datosPrecio.tamano);
    if (precio <= 0) return;

    const tamanos = {
      carta: '8½ x 11 (Carta)',
      legal: '8½ x 14 (Legal)',
      tabloide: '11 x 17 (Tabloide)'
    };
    const hojas = datosPrecio.caras === 'doble' ? Math.ceil(nuevaCantidad / 2) : nuevaCantidad;
    item.cantidad = nuevaCantidad;
    item.precio = precio;
    item.precioUnitario = precio / nuevaCantidad;
    item.descripcion = `${nuevaCantidad} páginas (${hojas} hojas) · ${tamanos[datosPrecio.tamano]} · ${datosPrecio.caras === 'doble' ? 'Doble Cara' : 'Simple Cara'}`;
  } else if (datosPrecio?.tipo === 'libro') {
    const nuevosDatos = { ...datosPrecio, juegos: nuevaCantidad };
    const costos = calcularCostosLibro(nuevosDatos);
    item.cantidad = nuevaCantidad;
    item.precio = costos.costoTotal;
    item.precioUnitario = costos.costoPorLibro;
    item.descripcion = construirDescripcionLibro(nuevosDatos, costos);
    item.datosPrecio = nuevosDatos;
  } else {
    const cantidadAnterior = item.cantidad || 1;
    if (item.descripcion && item.descripcion.startsWith(cantidadAnterior.toString())) {
      item.descripcion = item.descripcion.replace(new RegExp('^' + cantidadAnterior), nuevaCantidad);
    }
  
    item.cantidad = nuevaCantidad;
    if (item.precioUnitario !== undefined) {
      item.precio = item.precioUnitario * nuevaCantidad;
    }
  }

  actualizarCotizacion();
}

function limpiarCotizacion() {
  if (cotizacion.length === 0) {
    mostrarNotificacion('La cotización ya está vacía', 'warning');
    return;
  }
  
  // ABRIR MODAL EN LUGAR DE CONFIRM
  const modal = document.getElementById('modalConfirmarLimpiar');
  const texto = document.getElementById('textoConfirmarLimpiar');
  
  if (modal && texto) {
    texto.textContent = idCotizacionActiva
    ? '¿Salir de la edición y limpiar? Los cambios no guardados se perderán.'
    : '¿Limpiar toda la cotización actual?';
    
    modal.classList.remove('hidden');
  }
}

function ejecutarLimpiarCotizacion() {
  cotizacion = [];
  idCotizacionActiva = null;
  nombreCotizacionActiva = '';
  localStorage.removeItem('cotizacion_servigaco_id');
  localStorage.removeItem('cotizacion_servigaco_nombre');
  localStorage.removeItem('cotizacion_servigaco_tipo_comprobante');
  const tipoComprobante = document.getElementById('tipoComprobante');
  if (tipoComprobante) tipoComprobante.value = 'ninguno';
  actualizarCotizacion();
  document.getElementById('modalConfirmarLimpiar').classList.add('hidden');
  mostrarNotificacion('Cotización limpiada', 'success');
}

function sincronizarSelectorComprobante() {
  const select = document.getElementById('tipoComprobante');
  const wrapper = select?.closest('.sg-thesis-select');
  if (!select || !wrapper) return;
  const triggerIcon = wrapper.querySelector('.sg-trigger-icon-box');
  const triggerTitle = wrapper.querySelector('.sg-trigger-title');
  const triggerDesc = wrapper.querySelector('.sg-trigger-desc');
  const options = Array.from(wrapper.querySelectorAll('.sg-option'));
  const selected = options.find(opt => opt.dataset.value === select.value);

  if (selected) {
    options.forEach(opt => opt.setAttribute('aria-selected', String(opt === selected)));
    triggerTitle.textContent = selected.querySelector('.sg-option-title').textContent;
    triggerDesc.textContent = selected.querySelector('.sg-option-desc').textContent;
    const optionIcon = selected.querySelector('.sg-option-icon-box');
    const toneClass = Array.from(optionIcon.classList).find(c => c.startsWith('sg-thesis-tone-')) || 'sg-thesis-tone-slate';
    triggerIcon.className = `sg-trigger-icon-box ${toneClass}`;
    triggerIcon.replaceChildren(...Array.from(optionIcon.childNodes).map(n => n.cloneNode(true)));
  }
}

function inicializarSelectorComprobante(select) {
  if (!select || select.dataset.comprobantePicker === 'true') return;
  const presets = {
    ninguno: { title: 'Sin comprobante', description: 'Cotización estándar sin ITBIS', icon: 'ti-file-text', tone: 'slate' },
    fiscal: { title: 'Comprobante Fiscal (ITBIS 18%)', description: 'Incluye el 18% de ITBIS en el total', icon: 'ti-receipt', tone: 'blue' }
  };

  const label = document.querySelector(`label[for="${select.id}"]`);
  const wrapper = document.createElement('div');
  wrapper.className = 'sg-select-wrapper sg-thesis-select';

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'sg-trigger';
  trigger.id = 'comprobante-select-trigger';
  trigger.setAttribute('role', 'combobox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-controls', 'comprobante-select-options');
  if (label) {
    if (!label.id) label.id = 'comprobante-select-label';
    trigger.setAttribute('aria-labelledby', label.id);
  }

  const left = document.createElement('span');
  left.className = 'sg-trigger-left';
  const triggerIcon = document.createElement('span');
  triggerIcon.className = 'sg-trigger-icon-box sg-thesis-tone-slate';
  const text = document.createElement('span');
  text.className = 'sg-trigger-text';
  const title = document.createElement('span');
  title.className = 'sg-trigger-title';
  const desc = document.createElement('span');
  desc.className = 'sg-trigger-desc';
  text.append(title, desc);
  left.append(triggerIcon, text);

  const arrow = document.createElement('span');
  arrow.className = 'sg-arrow';
  arrow.setAttribute('aria-hidden', 'true');
  arrow.innerHTML = '<svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clip-rule="evenodd" /></svg>';
  trigger.append(left, arrow);

  const dropdown = document.createElement('div');
  dropdown.className = 'sg-dropdown';
  dropdown.setAttribute('aria-hidden', 'true');
  const list = document.createElement('ul');
  list.className = 'sg-options-list';
  list.id = 'comprobante-select-options';
  list.setAttribute('role', 'listbox');

  Array.from(select.options).forEach((nativeOpt, idx) => {
    const cfg = presets[nativeOpt.value] || { title: nativeOpt.textContent.trim(), description: '', icon: 'ti-receipt', tone: 'blue' };
    const li = document.createElement('li');
    li.className = 'sg-option';
    li.id = `comprobante-option-${idx}`;
    li.setAttribute('role', 'option');
    li.setAttribute('aria-selected', 'false');
    li.dataset.value = nativeOpt.value;

    const iconBox = document.createElement('span');
    iconBox.className = `sg-option-icon-box sg-thesis-tone-${cfg.tone}`;
    const icon = document.createElement('i');
    icon.className = `ti ${cfg.icon}`;
    icon.setAttribute('aria-hidden', 'true');
    iconBox.append(icon);

    const info = document.createElement('span');
    info.className = 'sg-option-info';
    const optTitle = document.createElement('span');
    optTitle.className = 'sg-option-title';
    optTitle.textContent = cfg.title;
    const optDesc = document.createElement('span');
    optDesc.className = 'sg-option-desc';
    optDesc.textContent = cfg.description;
    info.append(optTitle, optDesc);

    const check = document.createElement('span');
    check.className = 'sg-check-icon';
    check.setAttribute('aria-hidden', 'true');
    check.innerHTML = '<i class="ti ti-check"></i>';

    li.append(iconBox, info, check);
    list.append(li);
  });
  dropdown.append(list);

  select.parentNode.insertBefore(wrapper, select);
  wrapper.append(select, trigger, dropdown);
  select.classList.add('sg-native-select');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');
  select.dataset.comprobantePicker = 'true';

  const close = (returnFocus = false) => {
    wrapper.classList.remove('sg-open');
    trigger.setAttribute('aria-expanded', 'false');
    dropdown.setAttribute('aria-hidden', 'true');
    if (returnFocus) trigger.focus();
  };
  const open = () => {
    wrapper.classList.add('sg-open');
    trigger.setAttribute('aria-expanded', 'true');
    dropdown.setAttribute('aria-hidden', 'false');
    list.scrollTop = 0;
  };
  const choose = (opt) => {
    if (!opt) return;
    select.value = opt.dataset.value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    close(true);
  };

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    if (wrapper.classList.contains('sg-open')) close();
    else open();
  });
  trigger.addEventListener('keydown', (e) => {
    const isOpen = wrapper.classList.contains('sg-open');
    if (!isOpen && ['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault();
      open();
      return;
    }
    if (isOpen && e.key === 'Escape') {
      e.preventDefault();
      close(true);
    } else if (isOpen && e.key === 'Tab') {
      close();
    }
  });
  list.addEventListener('click', (e) => {
    const opt = e.target.closest('.sg-option');
    if (opt) choose(opt);
  });
  label?.addEventListener('click', (e) => {
    e.preventDefault();
    trigger.focus();
  });
  select.addEventListener('change', sincronizarSelectorComprobante);
  document.addEventListener('click', (e) => {
    if (!wrapper.contains(e.target)) close();
  });

  sincronizarSelectorComprobante();
}

function actualizarCotizacion() {
  const contador = document.getElementById('cotizacionCount');
  const cuerpoTabla = document.getElementById('cotizacionBody');
  const footerTabla = document.getElementById('cotizacionFooter');
  const subtotalEl = document.getElementById('subtotalAmount');
  const impuestoEl = document.getElementById('impuestoAmount');
  const impuestoRow = document.getElementById('impuestoRow');
  const subtotalRow = document.getElementById('subtotalRow');
  const totalEl = document.getElementById('totalAmount');
  const comprobanteSection = document.getElementById('comprobanteSection');
  const cotizacionAcciones = document.getElementById('cotizacionAcciones');
  const btnGuardar = document.getElementById('btnGuardarCotizacion');
  const btnCambios = document.getElementById('btnGuardarCambios');

  // Guardar en LocalStorage cada vez que cambia
  guardarEnLocalStorage();

  // Indicador de edición
  const headerH2 = document.querySelector('.cotizacion-header h2');
  const existingIndicator = headerH2?.querySelector('.editing-indicator');
  if (existingIndicator) {
    existingIndicator.remove();
  }

  if (contador) contador.textContent = cotizacion.length;

  if (cotizacion.length === 0) {
    if (cuerpoTabla) {
      cuerpoTabla.innerHTML = `
        <tr class="cotizacion-vacia bg-gray-50 dark:bg-gray-800">
          <td colspan="6" class="p-12 text-center">
            <div class="flex flex-col items-center justify-center text-gray-500 dark:text-gray-400">
              <span class="text-6xl mb-4">${window.servigacoIcon('mailbox')}</span>
              <p class="text-lg font-medium">No hay servicios en la cotización</p>
              <p class="text-sm text-gray-400 mt-1">Selecciona un servicio abajo para empezar</p>
            </div>
          </td>
        </tr>
      `;
    }
    if (footerTabla) footerTabla.style.display = 'none';
    if (comprobanteSection) comprobanteSection.style.display = 'none';
    if (cotizacionAcciones) cotizacionAcciones.style.display = 'none';
    return;
  }

  // Añadir indicador si se está editando
  if (idCotizacionActiva && headerH2) {
    const nombre = nombreCotizacionActiva || '...';
    const indicator = document.createElement('span');
    indicator.className = 'editing-indicator ml-4 text-sm font-normal bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300 px-3 py-1 rounded-full';
    window.servigacoSetIconText(indicator, 'notes', `Editando: ${nombre}`);
    headerH2.appendChild(indicator);
  }

  // Alternar botones según si estamos editando o creando
  if (idCotizacionActiva) {
    if (btnGuardar) btnGuardar.style.display = 'none';
    if (btnCambios) btnCambios.style.display = 'flex';
  } else {
    if (btnGuardar) btnGuardar.style.display = 'flex';
    if (btnCambios) btnCambios.style.display = 'none';
  }

  if (comprobanteSection) comprobanteSection.style.display = 'block';
  if (cotizacionAcciones) cotizacionAcciones.style.display = 'flex';
  if (footerTabla) footerTabla.style.display = 'table-footer-group';

  const subtotal = cotizacion.reduce((sum, item) => sum + item.precio, 0);
  sincronizarSelectorComprobante();
  const tipoComp = document.getElementById('tipoComprobante')?.value || 'ninguno';

  let impuesto = 0;
  let nombreImpuesto = '';
  if (tipoComp === 'fiscal') { impuesto = subtotal * 0.18; nombreImpuesto = 'ITBIS (18%)'; }
  else if (tipoComp === 'gubernamental') { impuesto = subtotal * 0.10; nombreImpuesto = 'ISR (10%)'; }

  const total = subtotal + impuesto;

  if (subtotalEl) subtotalEl.textContent = `RD$${subtotal.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;

  if (tipoComp !== 'ninguno') {
    if (subtotalRow) subtotalRow.style.display = 'table-row';
    if (impuestoRow) {
      impuestoRow.style.display = 'table-row';
      const label = impuestoRow.querySelector('.total-label');
      if (label) label.textContent = nombreImpuesto + ':';
      if (impuestoEl) impuestoEl.textContent = `RD$${impuesto.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
    }
  } else {
    if (subtotalRow) subtotalRow.style.display = 'none';
    if (impuestoRow) impuestoRow.style.display = 'none';
  }

  if (totalEl) totalEl.textContent = `RD$${total.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;

  if (cuerpoTabla) {
    cuerpoTabla.innerHTML = cotizacion.map((item, i) => `
      <tr class="bg-white dark:bg-gray-900 hover:bg-blue-50 dark:hover:bg-gray-700 transition-colors duration-150 group border-b border-gray-50 dark:border-gray-700 last:border-none">
        <td class="px-6 py-4 text-gray-800 dark:text-gray-100 font-medium break-words">${escapeHtml(item.nombre)}</td>
        <td class="px-6 py-4 text-gray-600 dark:text-gray-300 text-sm break-words whitespace-pre-line">${escapeHtml(item.descripcion)}</td>
        <td class="px-6 py-4 text-center text-gray-700 dark:text-gray-200 font-medium bg-gray-50/50 dark:bg-gray-700/50">
          <div class="flex items-center justify-center gap-2">
            <button onclick="cambiarCantidad(${i}, -1)" class="w-6 h-6 rounded-full bg-gray-200 hover:bg-gray-300 text-gray-600 font-bold flex items-center justify-center text-xs transition-colors" type="button" aria-label="Reducir cantidad" ${item.datosPrecio?.tipo === 'servicio-configurado' && item.datosPrecio.pricingMode === 'fixed' ? 'disabled' : ''}>−</button>
            <span>${item.cantidad || 1}</span>
            <button onclick="cambiarCantidad(${i}, 1)" class="w-6 h-6 rounded-full bg-blue-100 hover:bg-blue-200 text-blue-600 font-bold flex items-center justify-center text-xs transition-colors" type="button" aria-label="Aumentar cantidad" ${item.datosPrecio?.tipo === 'servicio-configurado' && item.datosPrecio.pricingMode === 'fixed' ? 'disabled' : ''}>+</button>
          </div>
        </td>
        <td class="px-6 py-4 text-right text-gray-600 dark:text-gray-300 font-medium">RD$${(item.precioUnitario || item.precio).toFixed(2)}</td>
        <td class="px-6 py-4 text-right font-bold text-blue-700 dark:text-blue-300 bg-blue-50/30 dark:bg-blue-900/20">RD$${item.precio.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}</td>
        <td class="px-6 py-4 text-center">
          <button class="p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-100 transition-all duration-200 transform hover:scale-110 shadow-sm border border-transparent hover:border-red-200" onclick="eliminarDeCotizacion(${i})" title="Eliminar">
            ${window.servigacoIcon('trash')}
          </button>
        </td>
      </tr>
    `).join('');
  }
}

// ============================================
// ➕ AGREGAR SERVICIOS
// ============================================

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function agregarImpresion() {
  const cant = parseInt(document.getElementById('cantidadPaginas')?.value);
  const tipo = document.getElementById('tipoImpresion')?.value;
  const tamano = document.getElementById('tamanoImpresion')?.value;
  const caras = document.getElementById('caras')?.value;
  const manual = parseFloat(document.getElementById('precioPersonalImpresion')?.value || 0);

  if (!cant || cant <= 0) { mostrarNotificacion('Cantidad inválida', 'error'); return; }
  if (!tipo) { mostrarNotificacion('Seleccione el tipo de impresión', 'error'); return; }
  if (!tamano) { mostrarNotificacion('Seleccione el tamaño', 'error'); return; }
  if (!esPrecioManualValido(manual)) { mostrarNotificacion('Precio personalizado inválido', 'error'); return; }

  const tipos = { 
    bn: 'B/N', 
    color: 'Color', 
    full_color: 'Full Color',
    especial: 'Cartonite/Satinado/Adhesivo'
  };
  
  const tamanos = {
    carta: '8½ x 11 (Carta)',
    legal: '8½ x 14 (Legal)',
    tabloide: '11 x 17 (Tabloide)'
  };
  
  let precio;
  
  // ✅ CORRECCIÓN: Precio manual es POR PÁGINA
  if (manual) {
    precio = manual * cant; // Precio manual × cantidad de páginas
  } else {
    precio = calcularPrecioImpresion(cant, tipo, tamano);
    
    if (precio === 0) {
      mostrarNotificacion('No se pudo calcular el precio. Use precio personalizado.', 'error');
      return;
    }
  }

  const carasTexto = caras === 'doble' ? 'Doble Cara' : 'Simple Cara';
  const hojas = caras === 'doble' ? Math.ceil(cant / 2) : cant;
  
  agregarACotizacion({ 
    nombre: `Impresión ${tipos[tipo]}`, 
    descripcion: `${cant} páginas (${hojas} hojas) · ${tamanos[tamano]} · ${carasTexto}`, 
    cantidad: cant,
    precioUnitario: precio / cant,
    precio,
    datosPrecio: {
      tipo: 'impresion',
      tipoImpresion: tipo,
      tamano,
      caras,
      precioManual: manual
    }
  });
  limpiarFormulario('formImpresion');
}



// ============================================
// 📘 FUNCIÓN MEJORADA: LIBRO COMPLETO
// Permite especificar páginas B/N, Color y Full Color por separado
// ============================================

function agregarLibro() {
  // Obtener valores de los campos
  const paginasBN = Number(document.getElementById('libroPaginasBN')?.value || 0);
  const paginasColor = Number(document.getElementById('libroPaginasColor')?.value || 0);
  const paginasFullColor = Number(document.getElementById('libroPaginasFullColor')?.value || 0);
  const tamano = document.getElementById('libroTamano')?.value || 'carta';
  const tipoTerminacion = document.getElementById('libroTerminacion')?.value || 'ninguna';
  const juegos = Number(document.getElementById('libroJuegos')?.value || 1);

  // Validaciones
  const totalPaginas = paginasBN + paginasColor + paginasFullColor;
  if (![paginasBN, paginasColor, paginasFullColor].every(Number.isSafeInteger) ||
      paginasBN < 0 || paginasColor < 0 || paginasFullColor < 0) {
    mostrarNotificacion('Las cantidades de páginas deben ser números enteros no negativos', 'error');
    return;
  }
  
  if (totalPaginas <= 0) {
    mostrarNotificacion('Debe especificar al menos 1 página', 'error');
    return;
  }

  if (!Number.isSafeInteger(juegos) || juegos <= 0) {
    mostrarNotificacion('Número de juegos inválido', 'error');
    return;
  }

  // Validar tapa blanda solo para carta
  if (tipoTerminacion === 'tapa_blanda' && tamano !== 'carta') {
    mostrarNotificacion('Tapa blanda solo disponible para carta', 'error');
    return;
  }

  const datosPrecio = { tipo: 'libro', paginasBN, paginasColor, paginasFullColor, tamano, tipoTerminacion, juegos };
  const costos = calcularCostosLibro(datosPrecio);
  const descripcion = construirDescripcionLibro(datosPrecio, costos);

  // ===============================================
  // AGREGAR A COTIZACIÓN
  // ===============================================
  
  agregarACotizacion({
    nombre: 'Libro Completo',
    descripcion: descripcion,
    cantidad: juegos,
    precioUnitario: costos.costoPorLibro,
    precio: costos.costoTotal,
    datosPrecio
  });

  // Limpiar formulario
  limpiarFormulario('formLibro');
  
  // Ocultar resumen
  const resumenDiv = document.getElementById('resumenLibro');
  if (resumenDiv) resumenDiv.style.display = 'none';
}

function agregarEncuadernado() {
  const pag = parseInt(document.getElementById('paginasEncuadernado')?.value);
  const cant = parseInt(document.getElementById('cantidadEncuadernado')?.value || 1);
  const manual = parseFloat(document.getElementById('precioPersonalEncuadernado')?.value || 0);

  if (!pag || pag <= 0) { mostrarNotificacion('Páginas inválidas', 'error'); return; }
  if (!cant || cant <= 0) { mostrarNotificacion('Cantidad inválida', 'error'); return; }
  if (!esPrecioManualValido(manual)) { mostrarNotificacion('Precio personalizado inválido', 'error'); return; }

  // Validar límite máximo
  if (pag > 1000 && !manual) {
    mostrarNotificacion('Límite de 1000 páginas. Use precio personalizado.', 'warning');
    return;
  }

  // ✅ CORRECCIÓN: Precio manual es POR UNIDAD
  let precioUnitario;
  if (manual) {
    precioUnitario = manual; // Precio manual es por encuadernado
  } else {
    precioUnitario = calcularPrecioEncuadernado(pag);
  }
  
  if (precioUnitario === 0 && !manual) {
    mostrarNotificacion('No se puede calcular. Use precio personalizado.', 'error');
    return;
  }
  
  const precioTotal = precioUnitario * cant; // ✅ SIEMPRE multiplica

  agregarACotizacion({ 
    nombre: 'Encuadernado Espiral', 
    descripcion: `${cant} encuadernado(s) de ${pag} páginas`, 
    cantidad: cant,
    precioUnitario: precioUnitario,
    precio: precioTotal,
    datosPrecio: { tipo: 'encuadernado', paginas: pag, precioManual: manual }
  });
  limpiarFormulario('formEncuadernado');
}

function agregarEmpastado() {
  const tipoRaw = document.getElementById('tipoEmpastadoGeneral')?.value;
  const tam = document.getElementById('tamanoEmpastado')?.value;
  const cant = parseInt(document.getElementById('cantidadEmpastado')?.value);
  const manual = parseFloat(document.getElementById('precioPersonalEmpastado')?.value || 0);

  if (!cant || cant <= 0) { mostrarNotificacion('Cantidad inválida', 'error'); return; }
  if (!esPrecioManualValido(manual)) { mostrarNotificacion('Precio personalizado inválido', 'error'); return; }

  const tipoMap = { tapa_dura: 'Tapa Dura', tapa_blanda: 'Tapa Blanda' };
  const tipo = tipoMap[tipoRaw];
  
  // Validar tapa blanda solo para carta
  if (tipoRaw === 'tapa_blanda' && tam !== 'carta') {
    mostrarNotificacion('Tapa blanda solo para carta. Use personalizado.', 'warning');
    return;
  }
  
  // ✅ CORRECCIÓN: Precio manual es POR UNIDAD
  let precioUnitario;
  if (manual) {
    precioUnitario = manual; // Precio manual es por empastado
  } else {
    precioUnitario = calcularPrecioEmpastado(tipo, tam);
  }
  
  if (precioUnitario === 0 && !manual) {
    mostrarNotificacion('Tamaño no disponible. Use precio personalizado.', 'error');
    return;
  }
  
  const precioTotal = precioUnitario * cant; // ✅ SIEMPRE multiplica
  const tamanoTexto = tam === 'carta' ? '8.5x11' : tam === 'legal' ? '8.5x14' : '11x17';

  agregarACotizacion({ 
    nombre: `Empastado ${tipo}`, 
    descripcion: `${cant} empastado(s) ${tamanoTexto}`, 
    cantidad: cant,
    precioUnitario: precioUnitario,
    precio: precioTotal,
    datosPrecio: { tipo: 'empastado', tipoEmpastado: tipo, tamano: tam, precioManual: manual }
  });
  limpiarFormulario('formEmpastado');
}

function agregarPloteo() {
  const tipoPloteo = document.getElementById('tipoPloteo')?.value;
  const tipoTam = document.getElementById('opcionTamanoPloteo')?.value;
  const tam = document.getElementById('tamanoPloteo')?.value;
  const cant = Number(document.getElementById('cantidadPloteo')?.value);
  const ancho = parseFloat(document.getElementById('anchoPloteo')?.value || 0);
  const alto = parseFloat(document.getElementById('altoPloteo')?.value || 0);
  const manual = parseFloat(document.getElementById('precioPersonalPloteo')?.value || 0);

  if (!Number.isSafeInteger(cant) || cant <= 0) { mostrarNotificacion('Cantidad inválida', 'error'); return; }
  if (tipoTam === 'personalizado' && (!Number.isFinite(ancho) || !Number.isFinite(alto) || ancho <= 0 || alto <= 0)) {
    mostrarNotificacion('Ingrese medidas válidas mayores que cero', 'error');
    return;
  }
  if (manual < 0 || !Number.isFinite(manual)) { mostrarNotificacion('Precio personalizado inválido', 'error'); return; }

  let precio;
  let precioUnitario;
  let desc;
  
  // ✅ CORRECCIÓN: Precio manual es POR UNIDAD
  if (manual) {
    precio = manual * cant; // Precio manual × cantidad (total)
    precioUnitario = manual;
  } else if (tipoTam === 'personalizado') {
    precio = calcularPrecioPloteo(tipoPloteo, 'custom', cant, ancho, alto);
    precioUnitario = precio / cant;
  } else {
    precio = calcularPrecioPloteo(tipoPloteo, tam, cant);
    precioUnitario = precio / cant;
  }
  
  if (!Number.isFinite(precio) || precio <= 0 || !Number.isFinite(precioUnitario) || precioUnitario <= 0) {
    mostrarNotificacion('No se pudo calcular el precio. Ingrese un precio personalizado válido.', 'error');
    return;
  }

  const tipoTexto = {
    'bond_bn': 'Bond B/N',
    'bond_color': 'Bond Color',
    'bond_full_color': 'Bond Full Color',
    'cartonite': 'Cartonite',
    'fotografico': 'Fotográfico',
    'canvas': 'Canvas',
    'lona': 'Lona',
    'cintra': 'Cintra'
  };
  
  desc = tipoTam === 'personalizado' ?
    `${cant} ${tipoTexto[tipoPloteo]} · ${ancho}" x ${alto}"` :
    `${cant} ${tipoTexto[tipoPloteo]} · ${tam}`;

  agregarACotizacion({
    nombre: 'Ploteo',
    descripcion: desc,
    cantidad: cant,
    precioUnitario: precioUnitario,
    precio: precio,
    datosPrecio: { tipo: 'ploteo', tipoPloteo, tipoTam, tamano: tam, ancho, alto, precioManual: manual }
  });
  limpiarFormulario('formPloteo');
}

function agregarPlastificado() {
  const tam = document.getElementById('tamanoPlastificado')?.value;
  const corte = document.getElementById('llevaCorte')?.value === 'si';
  const piezas = corte ? parseInt(document.getElementById('cantidadPiezas')?.value || 1) : 1;
  const cant = parseInt(document.getElementById('cantidadPlastificado')?.value);
  const manual = parseFloat(document.getElementById('precioPersonalPlastificado')?.value || 0);

  if (!cant || cant <= 0) { mostrarNotificacion('Cantidad inválida', 'error'); return; }
  if (corte && (!piezas || piezas <= 0)) { mostrarNotificacion('Cantidad de piezas inválida', 'error'); return; }
  if (!esPrecioManualValido(manual)) { mostrarNotificacion('Precio personalizado inválido', 'error'); return; }

  const tamanoTexto = {
    cedula: 'Cédula',
    carta: 'Carta (8.5x11)',
    legal: 'Legal (8.5x14)',
    tabloide: 'Tabloide (11x17)'
  };
  
  const desc = corte ? 
    `${cant * piezas} piezas plastificadas y cortadas (${cant} hojas ${tamanoTexto[tam]}, ${piezas} piezas/hoja)` :
    `${cant} hoja(s) plastificadas ${tamanoTexto[tam]}`;
  
  // ✅ CORRECCIÓN: Precio manual es POR HOJA/PIEZA
  let precioTotal;
  if (manual) {
    if (corte) {
      const totalPiezas = cant * piezas;
      precioTotal = manual * totalPiezas; // Precio manual × piezas
    } else {
      precioTotal = manual * cant; // Precio manual × hojas
    }
  } else {
    precioTotal = calcularPrecioPlastificado(tam, corte, cant, piezas);
  }

  agregarACotizacion({
    nombre: 'Plastificado',
    descripcion: desc,
    cantidad: corte ? cant * piezas : cant,
    precioUnitario: corte ? precioTotal / (cant * piezas) : precioTotal / cant,
    precio: precioTotal,
    datosPrecio: { tipo: 'plastificado', tamano: tam, llevaCorte: corte, cantidadHojas: cant, piezas, precioManual: manual }
  });
  limpiarFormulario('formPlastificado');
}

function agregarPersonalizado() {
  const configured = servicioConfiguradoActual;
  if (configured) {
    const quantity = document.getElementById('cantPersonalizado');
    if (quantity && !quantity.reportValidity()) return;
    const fieldInputs = Array.from(document.querySelectorAll('#configuredServiceFields [data-configured-field]'));
    for (const input of fieldInputs) {
      if (input.required && !input.value.trim()) {
        input.setCustomValidity('Completa este campo.');
      } else {
        input.setCustomValidity('');
      }
      if (!input.reportValidity()) return;
    }

    const fields = [];
    const selections = {};
    for (const input of fieldInputs) {
      let value = input.value.trim();
      if (input.tagName === 'SELECT') {
        if (value) selections[input.dataset.configuredField] = value;
        value = input.selectedOptions[0]?.textContent?.trim() || '';
      } else if (input.type === 'number' && value !== '') {
        value = Number(value);
        if (!Number.isFinite(value) || value < 0) {
          mostrarNotificacion(`El campo "${input.dataset.configuredFieldLabel}" debe ser un número no negativo.`, 'error');
          input.focus();
          return;
        }
      }
      if (value !== '') {
        fields.push({ label: input.dataset.configuredFieldLabel, value: String(value) });
      }
    }

    try {
      const price = window.ServigacoPricing.calculateCustomServicePrice(configured, Number(quantity?.value || 1), selections);
      const descriptionParts = [];
      if (configured.pricingMode === 'unit') {
        descriptionParts.push(`${configured.quantityLabel}: ${price.quantity}`);
      }
      descriptionParts.push(...fields.map(field => `${field.label}: ${field.value}`));
      agregarACotizacion({
        nombre: configured.name,
        descripcion: descriptionParts.join(' · ') || configured.name,
        cantidad: price.quantity,
        precioUnitario: price.unitPrice,
        precio: price.total,
        datosPrecio: {
          tipo: 'servicio-configurado',
          id: configured.id,
          pricingMode: configured.pricingMode,
          selections,
          fields
        }
      });
    } catch (error) {
      mostrarNotificacion(error.message, 'error');
      return;
    }

    limpiarFormularioPersonalizado(true);
    const select = document.getElementById('tipoServicio');
    if (select) {
      select.value = '';
      select.dispatchEvent(new Event('change'));
    }
    return;
  }

  const desc = document.getElementById('descPersonalizado')?.value;
  const cant = parseInt(document.getElementById('cantPersonalizado')?.value || 1);
  const precioUnit = parseFloat(document.getElementById('precioPersonalizado')?.value || 0);

  if (!desc) { mostrarNotificacion('Ingrese una descripción', 'error'); return; }
  if (!cant || cant <= 0) { mostrarNotificacion('Cantidad inválida', 'error'); return; }
  if (precioUnit <= 0) { mostrarNotificacion('Ingrese el precio unitario', 'error'); return; }

  agregarACotizacion({
    nombre: 'Servicio Personalizado',
    descripcion: desc,
    cantidad: cant,
    precioUnitario: precioUnit,
    precio: cant * precioUnit
  });
  limpiarFormulario('formPersonalizado');
}

// ============================================
// 🧹 LIMPIAR FORMULARIOS
// ============================================

function limpiarFormulario(formId) {
  const form = document.getElementById(formId);
  if (!form) return;

  form.querySelectorAll('input[type="number"], input[type="text"]').forEach(i => i.value = '');
  form.querySelectorAll('input[type="checkbox"]').forEach(c => c.checked = false);
  form.querySelectorAll('.precio-calculado').forEach(resumen => {
    resumen.style.display = 'none';
  });

  if (formId === 'formPloteo') {
    const cf = document.getElementById('tamanoPersonalizado');
    if (cf) cf.style.display = 'none';
    const tp = document.getElementById('tamanosPredefinidos');
    if (tp) tp.style.display = 'block';
  }
  if (formId === 'formPlastificado') {
    const cc = document.getElementById('seccionPiezas');
    if (cc) cc.style.display = 'none';
  }
  if (formId === 'formBooklet') {
    const radioBond = document.getElementById('bookletPapelBond');
    if (radioBond) radioBond.checked = true;
    const radioGrapado = document.getElementById('bookletEmpastadoGrapado');
    if (radioGrapado) radioGrapado.checked = true;
    const resumen = document.getElementById('resumenBooklet');
    if (resumen) resumen.style.display = 'none';
    const infoEl = document.getElementById('bookletPaginasInfo');
    if (infoEl) infoEl.textContent = 'Si el total de páginas es impar, se redondea hacia arriba automáticamente al convertir a hojas físicas.';
    if (typeof actualizarEtiquetasPreciosBooklet === 'function') {
      actualizarEtiquetasPreciosBooklet();
    }
  }
}

// ============================================
// 📄 GENERAR COTIZACIÓN
// ============================================

function generarCotizacion() {
  if (cotizacion.length === 0) { mostrarNotificacion('Cotización vacía', 'warning'); return; }

  let txt = '=== COTIZACIÓN ===\n\n';
  cotizacion.forEach((item, i) => {
    txt += `${i + 1}. ${item.nombre}\n   ${item.descripcion}\n   RD$${item.precio.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}\n\n`;
  });

  const subtotal = cotizacion.reduce((s, i) => s + i.precio, 0);
  const tipoC = document.getElementById('tipoComprobante')?.value || 'ninguno';
  let imp = 0;

  if (tipoC === 'fiscal') { 
    imp = subtotal * 0.18; 
    txt += `Subtotal: RD$${subtotal.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}\nITBIS (18%): RD$${imp.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}\n`; 
  } else if (tipoC === 'gubernamental') { 
    imp = subtotal * 0.10; 
    txt += `Subtotal: RD$${subtotal.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}\nISR (10%): RD$${imp.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}\n`; 
  }

  txt += `\nTOTAL: RD$${(subtotal + imp).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
  
  // Guardar registro en Firebase
  registrarLogVenta({
    tipo: 'General',
    total: (subtotal + imp).toFixed(2),
    detalle: cotizacion.map(i => `• ${i.cantidad}x ${i.nombre} - RD$${i.precio.toFixed(2)}`).join('\n')
  });

  // En lugar de alert, copiamos al portapapeles o usamos la notificación
  mostrarNotificacion('Resumen generado (ver PDF para detalle)', 'success');
}

// ============================================
// 💾 EXPORTACIÓN A SISTEMA LEGACY (VIEJO)
// ============================================

function exportarParaSistemaViejo() {
  if (cotizacion.length === 0) {
    mostrarNotificacion('No hay datos para exportar', 'warning');
    return;
  }

  // 1. Definir el formato. La mayoría de sistemas viejos aceptan CSV (valores separados por comas)
  // Formato genérico: CODIGO, CANTIDAD, DESCRIPCION, PRECIO_UNITARIO, TOTAL
  let csvContent = "data:text/csv;charset=utf-8,";
  
  // Encabezados (Opcional: algunos sistemas viejos no quieren encabezados, puedes comentar esta línea)
  csvContent += "Codigo,Cantidad,Descripcion,PrecioUnitario,Total\r\n";

  cotizacion.forEach((item, index) => {
    // Limpiamos la descripción para quitar comas o saltos de línea que rompan el CSV
    const descripcionLimpia = item.descripcion.replace(/(\r\n|\n|\r)/gm, " ").replace(/,/g, " ");
    const codigo = `SERV-${index + 1}`; // Generamos un código genérico
    
    // Construimos la línea
    const row = `${codigo},${item.cantidad},"${item.nombre} - ${descripcionLimpia}",${item.precioUnitario.toFixed(2)},${item.precio.toFixed(2)}`;
    csvContent += row + "\r\n";
  });

  // 2. Crear enlace de descarga invisible
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", `importacion_factura_${new Date().getTime()}.csv`);
  document.body.appendChild(link); // Requerido para Firefox
  link.click();
  document.body.removeChild(link);
  
  mostrarNotificacion('Archivo de integración descargado', 'success');
}

// ============================================
// 🧭 NAVEGACIÓN
// ============================================

function marcarPaginaActiva() {
  const pag = window.location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
  if (pag === 'index.html' || pag === '') document.getElementById('navTesis')?.classList.add('active');
  else if (pag === 'calculadora_general.html') document.getElementById('navGeneral')?.classList.add('active');
}

// ============================================
// 🎯 EVENT LISTENERS
// ============================================

function inicializarEventListeners() {
  const tipoSrv = document.getElementById('tipoServicio');
  if (tipoSrv) {
    tipoSrv.addEventListener('change', e => {
      const val = e.target.value;
      document.querySelectorAll('.form-servicio').forEach(f => f.style.display = 'none');
      const esConfigurado = val.startsWith('servicio-');
      limpiarFormularioPersonalizado(Boolean(servicioConfiguradoActual) || esConfigurado);
      if (esConfigurado) {
        const id = val.slice('servicio-'.length);
        const service = window.ServigacoPricing.get().customServices?.[id];
        if (service?.active && service.placement === 'general') {
          servicioConfiguradoActual = { id, ...service };
          const form = document.getElementById('formPersonalizado');
          const quantity = document.getElementById('cantPersonalizado');
          const price = document.getElementById('precioPersonalizado');
          const descriptionGroup = document.getElementById('personalDescriptionGroup');
          const quantityGroup = document.getElementById('personalQuantityGroup');
          const priceGroup = document.getElementById('personalPriceGroup');
          if (form) form.style.display = 'block';
          const heading = form?.querySelector('h3');
          if (heading) heading.textContent = service.name;
          if (descriptionGroup) descriptionGroup.style.display = 'none';
          if (priceGroup) priceGroup.style.display = 'none';
          if (quantityGroup) quantityGroup.style.display = service.pricingMode === 'fixed' ? 'none' : '';
          const quantityLabel = document.getElementById('personalizedQuantityLabel');
          if (quantityLabel) quantityLabel.textContent = service.quantityLabel || 'Cantidad';
          if (quantity) {
            quantity.value = '';
            quantity.disabled = service.pricingMode === 'fixed';
            quantity.required = service.pricingMode === 'unit';
            quantity.min = '1';
          }
          if (price) price.readOnly = true;
          renderCamposServicioConfigurado(servicioConfiguradoActual);
          calcularPrecioPersonalizadoTiempoReal();
        }
        return;
      }
      if (val === 'lomo') {
        window.lomo_abrirModal?.();
        tipoSrv.value = '';
        return;
      }
      if (val) {
        const formId = `form${val.charAt(0).toUpperCase() + val.slice(1)}`;
        const form = document.getElementById(formId);
        if (form) form.style.display = 'block';
      }
    });
  }

  const tamPlot = document.getElementById('opcionTamanoPloteo');
  if (tamPlot) {
    tamPlot.addEventListener('change', e => {
      const cf = document.getElementById('tamanoPersonalizado');
      const tp = document.getElementById('tamanosPredefinidos');
      if (e.target.value === 'personalizado') {
        if (cf) cf.style.display = 'block';
        if (tp) tp.style.display = 'none';
      } else {
        if (cf) cf.style.display = 'none';
        if (tp) tp.style.display = 'block';
      }
    });
  }

  const corte = document.getElementById('llevaCorte');
  if (corte) {
    corte.addEventListener('change', e => {
      const cc = document.getElementById('seccionPiezas');
      if (cc) cc.style.display = e.target.value === 'si' ? 'block' : 'none';
    });
  }

  const tipoComp = document.getElementById('tipoComprobante');
  if (tipoComp) {
    inicializarSelectorComprobante(tipoComp);
    tipoComp.addEventListener('change', actualizarCotizacion);
  }

  const btnLimp = document.getElementById('btnLimpiarCotizacion');
  if (btnLimp) btnLimp.addEventListener('click', limpiarCotizacion);

  const btnGen = document.getElementById('btnGenerarCotizacion'); // Botón pequeño
  if (btnGen) btnGen.addEventListener('click', generarCotizacion);

  const btnWsp = document.getElementById('btnWhatsapp');
  if (btnWsp) btnWsp.addEventListener('click', enviarWhatsApp);

  const btnExp = document.getElementById('btnExportarSistema');
  if (btnExp) btnExp.addEventListener('click', exportarParaSistemaViejo);
  
  // --- EVENTOS LOGIN ---
  const btnAuthNav = document.getElementById('btnAuthNav');
  if (btnAuthNav) btnAuthNav.addEventListener('click', manejarClickAuth);
  document.getElementById('formLogin')?.addEventListener('submit', procesarLogin);
  document.getElementById('btnCerrarLogin')?.addEventListener('click', () => document.getElementById('modalLogin').classList.add('hidden'));

  // Event listeners para el resumen del libro en tiempo real
  const camposLibro = ['libroPaginasBN', 'libroPaginasColor', 'libroPaginasFullColor', 'libroJuegos', 'libroTerminacion'];
  camposLibro.forEach(id => {
    const elemento = document.getElementById(id);
    if (elemento) {
      elemento.addEventListener('input', actualizarResumenLibro);
      elemento.addEventListener('change', actualizarResumenLibro);
    }
  });

  // --- NUEVOS EVENT LISTENERS PARA GESTIÓN DE COTIZACIONES ---
  const btnGuardar = document.getElementById('btnGuardarCotizacion');
  if (btnGuardar) btnGuardar.addEventListener('click', guardarCotizacionActual);

  const btnCambios = document.getElementById('btnGuardarCambios');
  if (btnCambios) btnCambios.addEventListener('click', guardarCambiosCotizacion);

  const btnVer = document.getElementById('btnVerGuardadas');
  if (btnVer) btnVer.addEventListener('click', abrirModalCotizaciones);

  // --- EVENTO DASHBOARD ---
  const btnDashboard = document.getElementById('btnDashboard');
  if (btnDashboard) btnDashboard.addEventListener('click', abrirModalDashboard);

  const btnCerrarModal = document.getElementById('btnCerrarModal');
  if (btnCerrarModal) btnCerrarModal.addEventListener('click', cerrarModalCotizaciones);

  // Cerrar modal con ESC
  document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !document.getElementById('modalCotizacionesGuardadas')?.classList.contains('hidden')) {
          cerrarModalCotizaciones();
      }
  });
  
  const btnCerrarDashboard = document.getElementById('btnCerrarDashboard');
  if (btnCerrarDashboard) btnCerrarDashboard.addEventListener('click', () => {
    document.getElementById('modalDashboard').classList.add('hidden');
  });
  const btnFiltrarDashboard = document.getElementById('btnFiltrarDashboard');
  if (btnFiltrarDashboard) btnFiltrarDashboard.addEventListener('click', cargarDatosDashboard);

  // Cerrar modal al hacer click fuera del contenido
  const modalDash = document.getElementById('modalDashboard');
  if (modalDash) {
    modalDash.addEventListener('click', (e) => {
      if (e.target === modalDash) document.getElementById('modalDashboard').classList.add('hidden');
    });
  }

  // Cerrar modal al hacer click fuera del contenido
  const modal = document.getElementById('modalCotizacionesGuardadas');
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) cerrarModalCotizaciones();
    });
  }

  // --- EVENTOS FACTURACIÓN ---
  const btnBuscarRNC = document.getElementById('btnBuscarRNC');
  if (btnBuscarRNC) btnBuscarRNC.addEventListener('click', buscarClientePorRNC);

  const btnConfirmarFactura = document.getElementById('btnConfirmarFactura');
  if (btnConfirmarFactura) btnConfirmarFactura.addEventListener('click', generarFacturaFinal);

  const btnCancelarFactura = document.getElementById('btnCancelarFactura');
  if (btnCancelarFactura) btnCancelarFactura.addEventListener('click', () => {
    document.getElementById('modalFacturacion').classList.add('hidden');
  });

  // Actualizar preview de secuencia al cambiar tipo
  const selectNCF = document.getElementById('selectTipoNCF');
  if (selectNCF) selectNCF.addEventListener('change', actualizarPreviewNCF);
  
  // Evento de búsqueda en tiempo real
  const inputRNC = document.getElementById('inputRNCFactura');
  if (inputRNC) {
    inputRNC.addEventListener('input', manejarBusquedaCliente);
  }

  // --- EVENTOS HISTORIAL FACTURAS ---
  const btnVerFacturas = document.getElementById('btnVerFacturas');
  if (btnVerFacturas) btnVerFacturas.addEventListener('click', abrirModalFacturas);

  const btnCerrarModalFacturas = document.getElementById('btnCerrarModalFacturas');
  if (btnCerrarModalFacturas) btnCerrarModalFacturas.addEventListener('click', () => document.getElementById('modalFacturasEmitidas').classList.add('hidden'));

  const filtroMes = document.getElementById('filtroMesFacturas');
  if (filtroMes) filtroMes.addEventListener('change', cargarFacturasPorMes);

  const checkAnuladas = document.getElementById('checkOcultarAnuladas');
  if (checkAnuladas) checkAnuladas.addEventListener('change', renderizarFacturas);

  const buscadorFacturas = document.getElementById('buscadorFacturas');
  if (buscadorFacturas) buscadorFacturas.addEventListener('input', renderizarFacturas);

  const btnExportar607 = document.getElementById('btnExportar607');
  if (btnExportar607) btnExportar607.addEventListener('click', generarReporte607);

  const btnBackup = document.getElementById('btnBackupFacturas');
  if (btnBackup) btnBackup.addEventListener('click', descargarBackupJSON);

  const btnReporteDiario = document.getElementById('btnReporteDiario');
  if (btnReporteDiario) btnReporteDiario.addEventListener('click', generarReporteDiario);

  const btnIT1Excel = document.getElementById('btnReporteIT1Excel');
  if (btnIT1Excel) btnIT1Excel.addEventListener('click', () => generarReporteIT1('excel'));

  const btnIT1PDF = document.getElementById('btnReporteIT1PDF');
  if (btnIT1PDF) btnIT1PDF.addEventListener('click', () => generarReporteIT1('pdf'));

  // --- EVENTOS MODAL ANULACIÓN SEGURA ---
  const btnEjecutarAnulacion = document.getElementById('btnEjecutarAnulacion');
  if (btnEjecutarAnulacion) btnEjecutarAnulacion.addEventListener('click', procesarAnulacion);

  const btnCancelarAnulacion = document.getElementById('btnCancelarAnulacion');
  if (btnCancelarAnulacion) btnCancelarAnulacion.addEventListener('click', () => {
    document.getElementById('modalConfirmarAnulacion').classList.add('hidden');
    idFacturaAAnular = null;
  });

  const inputAnulacion = document.getElementById('inputConfirmacionAnular');
  if (inputAnulacion) {
    inputAnulacion.addEventListener('input', (e) => {
      const btn = document.getElementById('btnEjecutarAnulacion');
      // Habilitar botón solo si escribe "anular" (sin importar mayúsculas/minúsculas)
      if (btn) btn.disabled = e.target.value.toLowerCase() !== 'anular';
    });
    // Permitir confirmar con Enter
    inputAnulacion.addEventListener('keyup', (e) => {
      if (e.key === 'Enter' && e.target.value.toLowerCase() === 'anular') {
        procesarAnulacion();
      }
    });
  }

  // --- EVENTOS MODAL LIMPIAR ---
  const btnEjecutarLimpiar = document.getElementById('btnEjecutarLimpiar');
  if (btnEjecutarLimpiar) btnEjecutarLimpiar.addEventListener('click', ejecutarLimpiarCotizacion);

  const btnCancelarLimpiar = document.getElementById('btnCancelarLimpiar');
  if (btnCancelarLimpiar) btnCancelarLimpiar.addEventListener('click', () => {
    document.getElementById('modalConfirmarLimpiar').classList.add('hidden');
  });

  // --- EVENTOS MODAL ELIMINAR COTIZACIÓN ---
  const btnConfirmarEliminar = document.getElementById('btnConfirmarEliminar');
  if (btnConfirmarEliminar) btnConfirmarEliminar.addEventListener('click', ejecutarEliminacionCotizacion);

  const btnCancelarEliminar = document.getElementById('btnCancelarEliminar');
  if (btnCancelarEliminar) btnCancelarEliminar.addEventListener('click', () => {
    document.getElementById('modalConfirmarEliminar').classList.add('hidden');
    idCotizacionAEliminar = null;
  });
}

// ============================================
// 📊 RESUMEN AUTOMÁTICO DEL LIBRO
// ============================================

function actualizarResumenLibro() {
  const bn = parseInt(document.getElementById('libroPaginasBN')?.value || 0);
  const color = parseInt(document.getElementById('libroPaginasColor')?.value || 0);
  const fullColor = parseInt(document.getElementById('libroPaginasFullColor')?.value || 0);
  const juegos = parseInt(document.getElementById('libroJuegos')?.value || 1);
  const terminacion = document.getElementById('libroTerminacion')?.value;
  
  const totalPaginas = bn + color + fullColor;
  
  if (totalPaginas > 0) {
    const resumenDiv = document.getElementById('resumenLibro');
    const contentDiv = document.getElementById('resumenContent');
    
    if (resumenDiv && contentDiv) {
      resumenDiv.style.display = 'block';
      
      let html = `<p><strong>Total de páginas:</strong> ${totalPaginas}</p>`;
      if (bn > 0) html += `<p>• ${bn} páginas B/N</p>`;
      if (color > 0) html += `<p>• ${color} páginas Color</p>`;
      if (fullColor > 0) html += `<p>• ${fullColor} páginas Full Color</p>`;
      
      const termTexto = {
        'ninguna': 'Sin terminación',
        'espiral': 'Con encuadernado espiral',
        'tapa_blanda': 'Con empastado tapa blanda',
        'tapa_dura': 'Con empastado tapa dura'
      };
      
      html += `<p><strong>Terminación:</strong> ${termTexto[terminacion] || 'N/A'}</p>`;
      html += `<p><strong>Copias:</strong> ${juegos} libro(s)</p>`;
      
      contentDiv.innerHTML = html;
    }
  } else {
    const resumenDiv = document.getElementById('resumenLibro');
    if (resumenDiv) resumenDiv.style.display = 'none';
  }
}

// ============================================
// � CÁLCULO DE PRECIOS EN TIEMPO REAL
// ============================================

function calcularPrecioImpresionTiempoReal() {
  const cantidad = parseInt(document.getElementById('cantidadPaginas')?.value || 0);
  const tipo = document.getElementById('tipoImpresion')?.value;
  const tamano = document.getElementById('tamanoImpresion')?.value;
  const manual = parseFloat(document.getElementById('precioPersonalImpresion')?.value || 0);
  const precioDiv = document.getElementById('precioImpresion');
  const unitarioSpan = document.getElementById('precioUnitarioImpresion');
  const totalSpan = document.getElementById('precioTotalImpresion');

  if (!cantidad || !tipo || !tamano || cantidad <= 0 || !esPrecioManualValido(manual)) {
    if (precioDiv) precioDiv.style.display = 'none';
    return;
  }

  const precioTotal = manual > 0
    ? manual * cantidad
    : calcularPrecioImpresion(cantidad, tipo, tamano);
  const precioUnitario = precioTotal / cantidad;

  if (precioUnitario > 0) {
    if (unitarioSpan) unitarioSpan.textContent = `RD$${precioUnitario.toFixed(2)}`;
    if (totalSpan) totalSpan.textContent = `RD$${precioTotal.toFixed(2)}`;
    if (precioDiv) precioDiv.style.display = 'block';
  } else {
    if (precioDiv) precioDiv.style.display = 'none';
  }
}

function calcularPrecioEncuadernadoTiempoReal() {
  const paginas = parseInt(document.getElementById('paginasEncuadernado')?.value || 0);
  const cantidad = parseInt(document.getElementById('cantidadEncuadernado')?.value || 1);
  const manual = parseFloat(document.getElementById('precioPersonalEncuadernado')?.value || 0);
  const precioDiv = document.getElementById('precioEncuadernado');
  const unitarioSpan = document.getElementById('precioUnitarioEncuadernado');
  const totalSpan = document.getElementById('precioTotalEncuadernado');

  if (!paginas || paginas <= 0 || !cantidad || cantidad <= 0 || !esPrecioManualValido(manual)) {
    if (precioDiv) precioDiv.style.display = 'none';
    return;
  }

  const precioUnitario = manual > 0 ? manual : calcularPrecioEncuadernado(paginas);
  const precioTotal = precioUnitario * cantidad;

  if (precioUnitario > 0) {
    if (unitarioSpan) unitarioSpan.textContent = `RD$${precioUnitario.toFixed(2)}`;
    if (totalSpan) totalSpan.textContent = `RD$${precioTotal.toFixed(2)}`;
    if (precioDiv) precioDiv.style.display = 'block';
  } else {
    if (precioDiv) precioDiv.style.display = 'none';
  }
}

function calcularPrecioEmpastadoTiempoReal() {
  const tipoRaw = document.getElementById('tipoEmpastadoGeneral')?.value;
  const tamano = document.getElementById('tamanoEmpastado')?.value;
  const cantidad = parseInt(document.getElementById('cantidadEmpastado')?.value || 1);
  const manual = parseFloat(document.getElementById('precioPersonalEmpastado')?.value || 0);
  const precioDiv = document.getElementById('precioEmpastado');
  const unitarioSpan = document.getElementById('precioUnitarioEmpastado');
  const totalSpan = document.getElementById('precioTotalEmpastado');

  if (!tipoRaw || !tamano || !cantidad || cantidad <= 0 || !esPrecioManualValido(manual)) {
    if (precioDiv) precioDiv.style.display = 'none';
    return;
  }

  const tipoMap = { tapa_dura: 'Tapa Dura', tapa_blanda: 'Tapa Blanda' };
  const tipo = tipoMap[tipoRaw];
  const precioUnitario = manual > 0 ? manual : calcularPrecioEmpastado(tipo, tamano);
  const precioTotal = precioUnitario * cantidad;

  if (precioUnitario > 0) {
    if (unitarioSpan) unitarioSpan.textContent = `RD$${precioUnitario.toFixed(2)}`;
    if (totalSpan) totalSpan.textContent = `RD$${precioTotal.toFixed(2)}`;
    if (precioDiv) precioDiv.style.display = 'block';
  } else {
    if (precioDiv) precioDiv.style.display = 'none';
  }
}

function calcularPrecioPloteoTiempoReal() {
  const tipo = document.getElementById('tipoPloteo')?.value;
  const opcionTamano = document.getElementById('opcionTamanoPloteo')?.value;
  const tamano = document.getElementById('tamanoPloteo')?.value;
  const cantidad = Number(document.getElementById('cantidadPloteo')?.value || 1);
  const ancho = parseFloat(document.getElementById('anchoPloteo')?.value || 0);
  const alto = parseFloat(document.getElementById('altoPloteo')?.value || 0);
  const precioManual = parseFloat(document.getElementById('precioPersonalPloteo')?.value || 0);
  const precioDiv = document.getElementById('precioPloteo');
  const unitarioSpan = document.getElementById('precioUnitarioPloteo');
  const totalSpan = document.getElementById('precioTotalPloteo');

  if (!tipo || !opcionTamano || !Number.isSafeInteger(cantidad) || cantidad <= 0 ||
      !esPrecioManualValido(precioManual)) {
    if (precioDiv) precioDiv.style.display = 'none';
    return;
  }

  let precioUnitario = 0;
  if (precioManual > 0) {
    precioUnitario = precioManual;
  } else if (opcionTamano === 'personalizado' && ancho > 0 && alto > 0) {
    precioUnitario = calcularPrecioPloteo(tipo, 'custom', 1, ancho, alto);
  } else if (tamano) {
    precioUnitario = calcularPrecioPloteo(tipo, tamano, 1);
  }

  const precioTotal = precioUnitario * cantidad;

  if (precioUnitario > 0) {
    if (unitarioSpan) unitarioSpan.textContent = `RD$${precioUnitario.toFixed(2)}`;
    if (totalSpan) totalSpan.textContent = `RD$${precioTotal.toFixed(2)}`;
    if (precioDiv) precioDiv.style.display = 'block';
  } else {
    if (precioDiv) precioDiv.style.display = 'none';
  }
}

function calcularPrecioPlastificadoTiempoReal() {
  const tamano = document.getElementById('tamanoPlastificado')?.value;
  const llevaCorte = document.getElementById('llevaCorte')?.value === 'si';
  const cantidadHojas = parseInt(document.getElementById('cantidadPlastificado')?.value || 1);
  const piezasPorHoja = llevaCorte ? parseInt(document.getElementById('cantidadPiezas')?.value || 1) : 1;
  const manual = parseFloat(document.getElementById('precioPersonalPlastificado')?.value || 0);
  const precioDiv = document.getElementById('precioPlastificado');
  const unitarioSpan = document.getElementById('precioUnitarioPlastificado');
  const totalSpan = document.getElementById('precioTotalPlastificado');

  if (!tamano || cantidadHojas <= 0 ||
      (llevaCorte && piezasPorHoja <= 0) || !esPrecioManualValido(manual)) {
    if (precioDiv) precioDiv.style.display = 'none';
    return;
  }

  const cantidadUnidades = llevaCorte ? cantidadHojas * piezasPorHoja : cantidadHojas;
  const precioUnitario = manual > 0
    ? manual
    : calcularPrecioPlastificado(tamano, llevaCorte, cantidadHojas, piezasPorHoja) / cantidadUnidades;
  const precioTotal = precioUnitario * cantidadUnidades;

  if (precioUnitario > 0) {
    if (unitarioSpan) unitarioSpan.textContent = `RD$${precioUnitario.toFixed(2)}`;
    if (totalSpan) totalSpan.textContent = `RD$${precioTotal.toFixed(2)}`;
    if (precioDiv) precioDiv.style.display = 'block';
  } else {
    if (precioDiv) precioDiv.style.display = 'none';
  }
}

function calcularPrecioPersonalizadoTiempoReal() {
  if (servicioConfiguradoActual) {
    const quantity = document.getElementById('cantPersonalizado')?.value || '1';
    const quantityInput = document.getElementById('cantPersonalizado');
    const div = document.getElementById('resumenPersonalizado');
    const totalSpan = document.getElementById('totalPersonalizado');
    const priceField = servicioConfiguradoActual.fields?.find(field => field.type === 'select' && field.priceAffectsTotal);
    const priceSelect = priceField
      ? document.querySelector(`#configuredServiceFields [data-configured-field="${priceField.id}"]`)
      : null;
    const selections = Object.fromEntries(Array.from(document.querySelectorAll('#configuredServiceFields [data-configured-field]'))
      .filter(input => input.tagName === 'SELECT' && input.value)
      .map(input => [input.dataset.configuredField, input.value]));
    quantityInput?.setCustomValidity('');
    priceSelect?.setCustomValidity('');
    try {
      const price = window.ServigacoPricing.calculateCustomServicePrice(servicioConfiguradoActual, Number(quantity), selections);
      if (div) div.style.display = 'block';
      if (totalSpan) totalSpan.textContent = `RD$${price.total.toFixed(2)}`;
    } catch (error) {
      if (priceSelect && !priceSelect.value) priceSelect.setCustomValidity(error.message);
      else quantityInput?.setCustomValidity(error.message);
      if (div) div.style.display = 'none';
    }
    return;
  }

  const cant = parseInt(document.getElementById('cantPersonalizado')?.value || 0);
  const precio = parseFloat(document.getElementById('precioPersonalizado')?.value || 0);
  const div = document.getElementById('resumenPersonalizado');
  const totalSpan = document.getElementById('totalPersonalizado');

  if (cant > 0 && precio > 0) {
    if (div) div.style.display = 'block';
    if (totalSpan) totalSpan.textContent = `RD$${(cant * precio).toFixed(2)}`;
  } else {
    if (div) div.style.display = 'none';
  }
}

// ============================================
// 🎯 EVENT LISTENERS PARA PRECIOS EN TIEMPO REAL
// ============================================

function inicializarPrecioTiempoReal() {
  // Impresión
  const camposImpresion = ['cantidadPaginas', 'tipoImpresion', 'tamanoImpresion', 'precioPersonalImpresion'];
  camposImpresion.forEach(id => {
    const elemento = document.getElementById(id);
    if (elemento) {
      elemento.addEventListener('input', calcularPrecioImpresionTiempoReal);
      elemento.addEventListener('change', calcularPrecioImpresionTiempoReal);
    }
  });

  // Encuadernado
  const camposEncuadernado = ['paginasEncuadernado', 'cantidadEncuadernado', 'precioPersonalEncuadernado'];
  camposEncuadernado.forEach(id => {
    const elemento = document.getElementById(id);
    if (elemento) {
      elemento.addEventListener('input', calcularPrecioEncuadernadoTiempoReal);
      elemento.addEventListener('change', calcularPrecioEncuadernadoTiempoReal);
    }
  });

  // Empastado
  const camposEmpastado = ['tipoEmpastadoGeneral', 'tamanoEmpastado', 'cantidadEmpastado', 'precioPersonalEmpastado'];
  camposEmpastado.forEach(id => {
    const elemento = document.getElementById(id);
    if (elemento) {
      elemento.addEventListener('input', calcularPrecioEmpastadoTiempoReal);
      elemento.addEventListener('change', calcularPrecioEmpastadoTiempoReal);
    }
  });

  // Ploteo
  const camposPloteo = ['tipoPloteo', 'opcionTamanoPloteo', 'tamanoPloteo', 'cantidadPloteo', 'anchoPloteo', 'altoPloteo', 'precioPersonalPloteo'];
  camposPloteo.forEach(id => {
    const elemento = document.getElementById(id);
    if (elemento) {
      elemento.addEventListener('input', calcularPrecioPloteoTiempoReal);
      elemento.addEventListener('change', calcularPrecioPloteoTiempoReal);
    }
  });

  // Plastificado
  const camposPlastificado = ['tamanoPlastificado', 'llevaCorte', 'cantidadPlastificado', 'cantidadPiezas', 'precioPersonalPlastificado'];
  camposPlastificado.forEach(id => {
    const elemento = document.getElementById(id);
    if (elemento) {
      elemento.addEventListener('input', calcularPrecioPlastificadoTiempoReal);
      elemento.addEventListener('change', calcularPrecioPlastificadoTiempoReal);
    }
  });

  // Personalizado
  const camposPersonalizado = ['cantPersonalizado', 'precioPersonalizado'];
  camposPersonalizado.forEach(id => {
    const elemento = document.getElementById(id);
    if (elemento) {
      elemento.addEventListener('input', calcularPrecioPersonalizadoTiempoReal);
      elemento.addEventListener('change', calcularPrecioPersonalizadoTiempoReal);
    }
  });

  const camposConfigurados = document.getElementById('configuredServiceFields');
  if (camposConfigurados) {
    camposConfigurados.addEventListener('input', calcularPrecioPersonalizadoTiempoReal);
    camposConfigurados.addEventListener('change', calcularPrecioPersonalizadoTiempoReal);
  }
}

// ============================================
// 🖨️ IMPRIMIR Y DESCARGAR PDF DE COTIZACIÓN
// ============================================

function construirCotizacionDocumento() {
  const originalTable = document.getElementById('cotizacionTabla');
  if (!originalTable) throw new Error('No se encontró la tabla');
  const tableClone = originalTable.cloneNode(true);
  tableClone.querySelectorAll('tr').forEach(row => {
    row.querySelectorAll('button, input, select').forEach(n => n.remove());
    const cells = row.querySelectorAll('th, td');
    if (cells.length > 0) cells[cells.length - 1].remove();
  });

  const fecha = new Date().toLocaleString();
  const tipoComp = document.getElementById('tipoComprobante')?.value || 'ninguno';
  const subtotal = cotizacion.reduce((s, i) => s + i.precio, 0);
  

  let impuesto = 0;
  let nombreImpuesto = '';
  if (tipoComp === 'fiscal') { impuesto = subtotal * 0.18; nombreImpuesto = 'ITBIS (18%)'; }
  else if (tipoComp === 'gubernamental') { impuesto = subtotal * 0.10; nombreImpuesto = 'ISR (10%)'; }


  const total = subtotal + impuesto;

  // Preparamos los textos para asegurar compatibilidad
  const descripcionTexto = cotizacion.map(i => `${i.cantidad || 1}x ${i.nombre} ${i.descripcion ? '(' + i.descripcion + ')' : ''}`).join('\n');

  const resumenHTML = tipoComp !== 'ninguno' ? `
    <tr style="background-color: #f0f9ff;">
      <td colspan="4" style="text-align: right; font-weight: bold; color: #475569; padding: 12px 16px;">Subtotal:</td>
      <td style="text-align: right; font-weight: bold; color: #2563eb; padding: 12px 16px; font-size: 16px;">RD$${subtotal.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}</td>
    </tr>
    <tr>
      <td colspan="4" style="text-align: right; font-weight: bold; color: #475569; padding: 12px 16px;">Impuesto (${nombreImpuesto}):</td>
      <td style="text-align: right; font-weight: bold; color: #ea580c; padding: 12px 16px; font-size: 16px;">RD$${impuesto.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}</td>
    </tr>
    <tr style="background: linear-gradient(to right, #2563eb, #1e40af);">
      <td colspan="4" style="text-align: right; font-weight: bold; color: white; padding: 16px; font-size: 14px;">TOTAL A PAGAR:</td>
      <td style="text-align: right; font-weight: 900; color: white; padding: 16px; font-size: 18px; background: linear-gradient(to right, #ea580c, #c2410c);">RD$${total.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}</td>
    </tr>
  ` : `
    <tr style="background: linear-gradient(to right, #2563eb, #1e40af);">
      <td colspan="4" style="text-align: right; font-weight: bold; color: white; padding: 16px; font-size: 14px;">TOTAL:</td>
      <td style="text-align: right; font-weight: 900; color: white; padding: 16px; font-size: 18px; background: linear-gradient(to right, #ea580c, #c2410c);">RD$${total.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}</td>
    </tr>
  `;

  const html = `
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="utf-8">
      <base href="${window.location.origin}/">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Cotización - ServiGaco</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif; background: white; }
        .container { max-width: 900px; margin: 0 auto; background: white; overflow: hidden; }
        .header { background: linear-gradient(135deg, #2563eb 0%, #1e40af 50%, #1e3a8a 100%); color: white; padding: 40px 30px; position: relative; overflow: hidden; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .header::before { content: ''; position: absolute; top: -50%; right: -50%; width: 400px; height: 400px; background: rgba(234, 88, 12, 0.15); border-radius: 50%; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .header::after { content: ''; position: absolute; bottom: -30%; left: -30%; width: 300px; height: 300px; background: rgba(234, 88, 12, 0.1); border-radius: 50%; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .header-content { position: relative; z-index: 1; text-align: center; }
        .logo { width: 140px; height: auto; margin: 0 auto 15px; display: block; }
        .header h1 { font-size: 28px; font-weight: 900; margin-bottom: 5px; letter-spacing: -0.5px; }
        .header-divider { width: 50px; height: 4px; background: linear-gradient(to right, #f97316, #ea580c); margin: 10px auto 15px; border-radius: 10px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .header p { font-size: 12px; color: #bfdbfe; font-weight: 600; letter-spacing: 1px; margin-bottom: 15px; }
        .header-badge { display: inline-block; background: rgba(255,255,255,0.15); border: 1px solid rgba(255,255,255,0.3); border-radius: 8px; padding: 12px 20px; font-size: 12px; font-weight: 600; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .content { padding: 30px; }
        table { width: 100%; border-collapse: collapse; }
        thead tr { background: linear-gradient(to right, #2563eb, #1e40af); color: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        thead th { padding: 14px 16px; text-align: left; font-weight: 700; font-size: 12px; letter-spacing: 0.5px; text-transform: uppercase; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        tbody tr { border-bottom: 1px solid #e0e7ff; }
        tbody tr:nth-child(odd) { background: #f0f9ff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        tbody tr:nth-child(even) { background: white; }
        tbody td { padding: 14px 16px; font-size: 13px; }
        tbody td:first-child { font-weight: 700; color: #1e3a8a; }
        tbody td:nth-child(3) { text-align: center; font-weight: 600; }
        tbody td:nth-child(4), tbody td:nth-child(5) { text-align: right; }
        tbody td:nth-child(4) { color: #2563eb; font-weight: 600; }
        tbody td:nth-child(5) { color: #ea580c; font-weight: 700; }
        .footer { background: linear-gradient(to right, #1f2937, #111827); border-top: 4px solid #ea580c; padding: 25px 30px; text-align: center; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .footer-brand { color: #f97316; font-weight: 900; font-size: 16px; letter-spacing: 1px; margin-bottom: 5px; }
        .footer-subtitle { color: #cbd5e1; font-size: 11px; font-weight: 600; margin-bottom: 12px; }
        .footer-text { color: #94a3b8; font-size: 11px; line-height: 1.6; border-top: 1px solid #374151; padding-top: 12px; margin-top: 12px; }
        @page { size: 8.5in 11in; margin: 0.3in; }
        @media print {
          html, body { width: 8.5in; margin: 0; padding: 0; }
          body { background: white; }
          .container { box-shadow: none; border-radius: 0; }
          * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .header { padding: 25px 20px; }
          .header h1 { font-size: 24px; }
          .header p { font-size: 10px; }
          .content { padding: 15px; }
          table { font-size: 11px; }
          thead { display: table-header-group; } /* repite el encabezado de la tabla en cada hoja si hay varias */
          thead th { padding: 10px 12px; font-size: 10px; }
          tbody td { padding: 8px 12px; font-size: 10px; }
          tbody tr { page-break-inside: avoid; } /* una fila no se corta a la mitad entre dos hojas */
          tfoot { page-break-inside: avoid; } /* Subtotal/Impuesto/TOTAL se mantienen juntos, nunca se cortan ni se pierden */
          .footer { padding: 15px 20px; font-size: 9px; page-break-inside: avoid; }
          .footer-brand { font-size: 13px; }
          .footer-subtitle { font-size: 9px; }
          .footer-text { font-size: 9px; }
          .logo { width: 100px; }
        }
      </style>
    </head>
    <body>
      <div class="container">
        <!-- HEADER -->
        <div class="header">
          <div class="header-content">
            <img src="${new URL('/logo.webp', window.location.origin).href}" alt="Logo de ServiGaco" class="logo" width="384" height="297" />
            <div class="header-divider"></div>
            <p>COTIZACIÓN DE SERVICIOS PROFESIONALES</p>
            <div class="header-badge">
              📅 ${fecha} | ✓ Presupuesto Válido
            </div>
          </div>
        </div>

        <!-- CONTENIDO -->
        <div class="content">
          <table>
            <thead>
              <tr>
                <th>Servicio</th>
                <th>Descripción</th>
                <th style="width: 80px; text-align: center;">Cantidad</th>
                <th style="width: 110px; text-align: right;">Precio Unit.</th>
                <th style="width: 110px; text-align: right;">Total</th>
              </tr>
            </thead>
            <tbody>
              ${Array.from(tableClone.querySelectorAll('tbody tr')).map((row, idx) => {
                const cells = row.querySelectorAll('td');
                if (cells.length >= 5) {
                  return '<tr>' +
                    '<td>' + cells[0].textContent.trim() + '</td>' +
                    '<td>' + cells[1].textContent.trim() + '</td>' +
                    '<td style="text-align: center;">' + cells[2].textContent.trim() + '</td>' +
                    '<td style="text-align: right;">' + cells[3].textContent.trim() + '</td>' +
                    '<td style="text-align: right;">' + cells[4].textContent.trim() + '</td>' +
                  '</tr>';
                }
                return '';
              }).join('')}
            </tbody>
            <tfoot>
              ${resumenHTML}
            </tfoot>
          </table>
        </div>

        <!-- FOOTER -->
        <div class="footer">
          <div class="footer-brand">ServiGaco®</div>
          <div class="footer-subtitle">SERVICIOS DE IMPRESIÓN PROFESIONALES</div>
          <div class="footer-text">
            Cotización generada automáticamente. Válida por 30 días.<br>
            Para confirmar el pedido, contacta con nuestro equipo de ventas.
          </div>
        </div>
      </div>
    </body>
    </html>
  `;

  return { html, total, descripcionTexto };
}

function imprimirCotizacion() {
  if (isGeneratingPDF) {
    mostrarNotificacion('Espere a que la acción actual termine.', 'warning');
    return;
  }
  if (cotizacion.length === 0) {
    mostrarNotificacion('Cotización vacía', 'warning');
    return;
  }

  const btn = document.getElementById('btnImprimirCotizacion');
  const originalBtnHTML = btn ? btn.innerHTML : '';
  if (btn) btn.disabled = true;

  try {
    const { html, total, descripcionTexto } = construirCotizacionDocumento();
    const ventana = window.open('', 'cotizacion', 'width=1200,height=800');
    if (!ventana) throw new Error('El navegador bloqueó la ventana de impresión. Permite ventanas emergentes e inténtalo de nuevo.');
    ventana.document.write(html);
    ventana.document.close();
    setTimeout(() => {
      ventana.print();
    }, 500);

    registrarLogVenta({
      tipo: 'General',
      total: total.toFixed(2),
      detalle: descripcionTexto
    });
  } catch (error) {
    console.error('Error al preparar impresión:', error);
    mostrarNotificacion(error.message || 'Error al abrir vista de impresión', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = originalBtnHTML;
    }
  }
}

async function descargarPDFCotizacion() {
  if (isGeneratingPDF) {
    mostrarNotificacion('Ya se está generando un PDF, por favor espere.', 'warning');
    return;
  }
  if (cotizacion.length === 0) {
    mostrarNotificacion('Cotización vacía', 'warning');
    return;
  }

  isGeneratingPDF = true;
  const btn = document.getElementById('generarPDF');
  const originalBtnHTML = btn ? btn.innerHTML : '';
  const actualizarBtnProgreso = (pct) => {
    if (!btn) return;
    btn.innerHTML = `${window.servigacoIcon('settings')} Generando PDF... ${pct}%`;
    btn.querySelector('.ti')?.classList.add('text-2xl', 'animate-spin');
  };
  if (btn) {
    btn.disabled = true;
    actualizarBtnProgreso(0);
  }

  try {
    const { html, total, descripcionTexto } = construirCotizacionDocumento();
    const filename = `cotizacion-general-${new Date().getTime()}.pdf`;
    let pdfBlob;
    if (window.ServigacoPdfProgress) {
      pdfBlob = await window.ServigacoPdfProgress.fetchPdfConProgreso(
        '/generar-pdf',
        { html: html, filename: filename },
        {
          title: 'Generando PDF de Cotización...',
          onProgress: actualizarBtnProgreso
        }
      );
    } else {
      const response = await fetch('/generar-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ html: html, filename: filename })
      });
      if (!response.ok) {
        const contentType = response.headers.get("content-type");
        if (contentType && contentType.includes("application/json")) {
          const errorData = await response.json();
          throw new Error(errorData.error || 'El servidor no pudo generar el PDF.');
        } else {
          throw new Error(`Error ${response.status}: El endpoint /generar-pdf no existe.\n\n⚠️ Asegúrate de ejecutar 'node server.js'.`);
        }
      }
      pdfBlob = await response.blob();
    }

    const url = window.URL.createObjectURL(pdfBlob);
    const a = document.createElement('a');
    a.style.display = 'none';
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    a.remove();

    // Guardar reporte de venta en Firebase
    registrarLogVenta({
      tipo: 'General',
      total: total.toFixed(2),
      detalle: descripcionTexto
    });
  } catch (error) {
    console.error('Error al generar PDF desde backend:', error);
    mostrarNotificacion(error.message || 'Error al generar el PDF', 'error');
  } finally {
    isGeneratingPDF = false;
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = originalBtnHTML;
    }
  }
}

// ============================================
// 💾 PERSISTENCIA (LOCALSTORAGE)
// ============================================

function guardarEnLocalStorage() {
  localStorage.setItem('cotizacion_servigaco', JSON.stringify(cotizacion));
  localStorage.setItem('cotizacion_servigaco_tipo_comprobante', document.getElementById('tipoComprobante')?.value || 'ninguno');
  // Guardamos también el ID para no perder la referencia si se recarga la página
  if (idCotizacionActiva) localStorage.setItem('cotizacion_servigaco_id', idCotizacionActiva);
  if (nombreCotizacionActiva) localStorage.setItem('cotizacion_servigaco_nombre', nombreCotizacionActiva);
}

function cargarDeLocalStorage() {
  const guardado = localStorage.getItem('cotizacion_servigaco');
  let tieneCotizacionGuardada = false;
  if (guardado) {
    try {
      cotizacion = JSON.parse(guardado);
      tieneCotizacionGuardada = true;
    } catch (e) {
      console.error('Error cargando cotización guardada', e);
    }
  }
  const tipoComprobanteGuardado = localStorage.getItem('cotizacion_servigaco_tipo_comprobante');
  const tipoComprobante = document.getElementById('tipoComprobante');
  if (tipoComprobante) tipoComprobante.value = tipoComprobanteGuardado || 'ninguno';
  // Recuperar el ID si existe
  const idGuardado = localStorage.getItem('cotizacion_servigaco_id');
  if (idGuardado) {
    idCotizacionActiva = idGuardado;
  }
  const nombreGuardado = localStorage.getItem('cotizacion_servigaco_nombre');
  if (nombreGuardado) {
    nombreCotizacionActiva = nombreGuardado;
  }
  if (tieneCotizacionGuardada || idGuardado || nombreGuardado) actualizarCotizacion();
}

// ============================================
// ☁️ GESTIÓN CON FIREBASE REALTIME DATABASE
// ============================================

async function guardarCotizacionActual() {
  // 1. Validar que haya items
  if (cotizacion.length === 0) {
    mostrarNotificacion("⚠️ La cotización está vacía. Agrega servicios primero.", "warning");
    return;
  }

  // 2. Usar el nombre activo o uno por defecto (SIN PREGUNTAR NADA)
  const nombre = nombreCotizacionActiva || "Cliente General";

  // 3. Calcular Totales
  const subtotal = cotizacion.reduce((sum, item) => sum + item.precio, 0);
  const tipoComp = document.getElementById('tipoComprobante')?.value || 'ninguno';
  let impuesto = 0;
  if (tipoComp === 'fiscal') impuesto = subtotal * 0.18;
  else if (tipoComp === 'gubernamental') impuesto = subtotal * 0.10;
  const total = subtotal + impuesto;

  // 4. Generar Descripción Detallada
  const detallesTexto = cotizacion.map(item => `${item.cantidad}x ${item.nombre}`).join(', ');
  const descripcionFinal = detallesTexto.length > 100 ? detallesTexto.substring(0, 97) + '...' : detallesTexto;

  // 5. Construir Objeto
  const paqueteDeDatos = {
    fecha: new Date().toISOString(),
    timestamp: (typeof firebase !== 'undefined' && firebase.database?.ServerValue) ? firebase.database.ServerValue.TIMESTAMP : Date.now(),
    tipo: "General",
    nombre: nombre,
    operador: obtenerOperadorActual(),
    tipoComprobante: tipoComp,
    total: total.toFixed(2),
    descripcion: descripcionFinal,
    items: cotizacion
  };

  if (!db) {
    mostrarNotificacion("⚠️ Base de datos no disponible. Cotización guardada localmente.", "warning");
    guardarEnLocalStorage();
    actualizarCotizacion();
    return;
  }

  // 6. Enviar
  try {
    // CREAMOS un registro nuevo siempre
    const newRef = await db.ref("cotizaciones").push(paqueteDeDatos);
    idCotizacionActiva = newRef.key; // Pasamos a modo edición de la nueva cotización
    nombreCotizacionActiva = nombre;
    guardarEnLocalStorage(); // Guardamos el nuevo ID inmediatamente
    actualizarCotizacion(); // Actualiza la UI (esto ocultará "Guardar" y mostrará "Guardar Cambios")
    mostrarNotificacion(`✅ Cotización guardada`, "success");

  } catch (error) {
    console.error("❌ Error:", error);
    mostrarNotificacion("Error al guardar: " + error.message, "error");
  }
}

async function guardarCambiosCotizacion() {
  if (!idCotizacionActiva) {
    mostrarNotificacion("⚠️ No hay una cotización activa para editar.", "error");
    return;
  }

  const nombre = nombreCotizacionActiva || "Cliente General";
  const subtotal = cotizacion.reduce((sum, item) => sum + item.precio, 0);
  const tipoComp = document.getElementById('tipoComprobante')?.value || 'ninguno';
  let impuesto = 0;
  if (tipoComp === 'fiscal') impuesto = subtotal * 0.18;
  else if (tipoComp === 'gubernamental') impuesto = subtotal * 0.10;
  const total = subtotal + impuesto;

  const detallesTexto = cotizacion.map(item => `${item.cantidad}x ${item.nombre}`).join(', ');
  const descripcionFinal = detallesTexto.length > 100 ? detallesTexto.substring(0, 97) + '...' : detallesTexto;

  const paqueteDeDatos = {
    fecha: new Date().toISOString(), // Actualizamos fecha de modificación
    // No sobrescribimos timestamp original si no queremos, o usamos uno de 'updatedAt'
    tipo: "General",
    nombre: nombre,
    actualizado_por: obtenerOperadorActual(),
    tipoComprobante: tipoComp,
    total: total.toFixed(2),
    descripcion: descripcionFinal,
    items: cotizacion
  };

  if (!db) {
    guardarEnLocalStorage();
    actualizarCotizacion();
    mostrarNotificacion(`✅ Cambios guardados localmente`, "success");
    return;
  }

  try {
    await db.ref("cotizaciones").child(idCotizacionActiva).update(paqueteDeDatos);
    mostrarNotificacion(`✅ Cambios guardados correctamente`, "success");
  } catch (error) {
    console.error("❌ Error actualizando:", error);
    mostrarNotificacion("Error al actualizar: " + error.message, "error");
  }
}

function cargarCotizacionGuardada(id) {
  const cotizacionGuardada = todasLasCotizaciones.find(c => c.id === id);
  if (cotizacionGuardada) {
    idCotizacionActiva = id;
    nombreCotizacionActiva = cotizacionGuardada.nombre || "Cliente General";
    const tipoComprobante = document.getElementById('tipoComprobante');
    if (tipoComprobante) tipoComprobante.value = cotizacionGuardada.tipoComprobante || 'ninguno';
    // Asegurar que items sea un array (Firebase puede devolver objeto si las claves son numéricas pero discontinuas, aunque push usa array)
    cotizacion = cotizacionGuardada.items ? Object.values(cotizacionGuardada.items) : [];
    actualizarCotizacion();
    cerrarModalCotizaciones();
    mostrarNotificacion(`Cotización "${cotizacionGuardada.nombre}" cargada para edición`, 'success');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else {
    mostrarNotificacion('Error: No se pudo encontrar la cotización seleccionada', 'error');
  }
}

function eliminarCotizacionGuardada(id) {
  const cotizacion = todasLasCotizaciones.find(c => c.id === id);
  if (cotizacion) {
    idCotizacionAEliminar = id;
    const nombreSpan = document.getElementById('nombreCotizacionEliminar');
    if (nombreSpan) nombreSpan.textContent = `"${cotizacion.nombre}"`;
    document.getElementById('modalConfirmarEliminar').classList.remove('hidden');
  }
}

async function ejecutarEliminacionCotizacion() {
  if (!idCotizacionAEliminar) return;
  const id = idCotizacionAEliminar;
  document.getElementById('modalConfirmarEliminar').classList.add('hidden');
  idCotizacionAEliminar = null;

  if (!db) {
    todasLasCotizaciones = todasLasCotizaciones.filter(c => c.id !== id);
    renderizarCotizacionesGuardadas();
    mostrarNotificacion('Cotización eliminada localmente', 'success');
    if (idCotizacionActiva === id) limpiarCotizacion();
    return;
  }

  try {
    await db.ref("cotizaciones").child(id).remove();
    todasLasCotizaciones = todasLasCotizaciones.filter(c => c.id !== id);
    renderizarCotizacionesGuardadas();
    mostrarNotificacion('Cotización eliminada', 'success');
    if (idCotizacionActiva === id) limpiarCotizacion();
  } catch (error) {
    console.error("Error eliminando:", error);
    mostrarNotificacion('Error al eliminar.', 'error');
  }
}

function renderizarCotizacionesGuardadas() {
  const container = document.getElementById('listaCotizacionesGuardadas');
  if (!container) return;

  if (!todasLasCotizaciones) {
    container.innerHTML = `<p class="text-center text-gray-500 py-8">Cargando...</p>`;
    return;
  }

  if (todasLasCotizaciones.length === 0) {
    container.innerHTML = `<p class="text-center text-gray-500 dark:text-gray-400 py-8">No hay cotizaciones guardadas.</p>`;
    return;
  }

  container.innerHTML = todasLasCotizaciones.map(c => {
    // Manejo robusto de fechas (Firebase Timestamp o String ISO)
    let fechaObj = new Date();
    if (c.timestamp && c.timestamp.toDate) {
      fechaObj = c.timestamp.toDate();
    } else if (c.fecha) {
      fechaObj = new Date(c.fecha);
    }
    
    const fechaStr = fechaObj.toLocaleDateString('es-DO', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    const total = Number(c.total || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    
    // Diferenciar visualmente entre Tesis y General
    const esTesis = c.tipo === 'Tesis';
    const icono = window.servigacoIcon(esTesis ? 'school' : 'file-text');
    const descripcion = esTesis 
      ? `Tesis: ${c.descripcion || 'Sin detalle'}` 
      : `${c.items ? c.items.length : 0} servicio(s)`;
    
    // Botón de facturar (habilitado para General y Tesis)
    const btnFacturar = (!c.ncf) 
      ? `<button onclick="abrirModalFacturacion('${c.id}')" class="flex-1 md:flex-none min-w-[100px] py-2 px-3 rounded-lg font-semibold text-sm text-white bg-green-600 hover:bg-green-700 transition-all shadow-sm whitespace-nowrap">${window.servigacoIcon('receipt')} Facturar</button>`
      : (c.ncf ? `<span class="text-xs font-bold text-green-600 dark:text-green-400 border border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/30 px-2 py-1 rounded whitespace-nowrap">${window.servigacoIcon('circle-check')} ${c.ncf}</span>` : '');

    return `
      <div class="p-4 mb-3 bg-gray-50 dark:bg-gray-900/50 rounded-xl border border-gray-200 dark:border-gray-700 flex flex-col md:flex-row justify-between items-start md:items-center gap-3 hover:bg-blue-50 dark:hover:bg-gray-700/60 transition-colors">
        <div class="flex-grow w-full md:w-auto">
          <p class="font-bold text-lg text-blue-700 dark:text-blue-400 break-words">${icono} ${c.nombre}</p>
          <p class="text-sm text-gray-500 dark:text-gray-400">Guardada el ${fechaStr} - ${descripcion}</p>
          <p class="text-md font-semibold text-gray-800 dark:text-gray-200 mt-1">Total: RD$${total}</p>
        </div>
        <div class="flex flex-wrap gap-2 w-full md:w-auto justify-end mt-2 md:mt-0">
          ${btnFacturar}
          ${!esTesis ? `<button onclick="cargarCotizacionGuardada('${c.id}')" class="flex-1 md:flex-none min-w-[90px] py-2 px-3 rounded-lg font-semibold text-sm text-white bg-blue-600 hover:bg-blue-700 transition-all shadow-sm whitespace-nowrap">${window.servigacoIcon('notes')} Editar</button>` : ''}
          <button onclick="eliminarCotizacionGuardada('${c.id}')" class="flex-1 md:flex-none min-w-[90px] py-2 px-3 rounded-lg font-semibold text-sm text-white bg-red-600 hover:bg-red-700 transition-all shadow-sm whitespace-nowrap">${window.servigacoIcon('trash')} Borrar</button>
        </div>
      </div>
    `;
  }).join('');
}

// ============================================
// 🧾 LÓGICA DE FACTURACIÓN Y RNC
// ============================================

function validarRNC(str) {
  // Algoritmo oficial DGII (Módulo 10)
  str = str.replace(/-/g, '').trim();
  if (![9, 11].includes(str.length)) return false;

  let total = 0;
  let multiplicadores;

  if (str.length === 9) {
      // RNC Empresas
      multiplicadores = [7, 9, 8, 6, 5, 4, 3, 2];
  } else {
      // Cédula Personas
      multiplicadores = [1, 2, 1, 2, 1, 2, 1, 2, 1, 2];
  }

  for (let i = 0; i < multiplicadores.length; i++) {
      let calculo = parseInt(str.charAt(i)) * multiplicadores[i];
      if (str.length === 11 && calculo >= 10) {
          let sum = calculo.toString().split('').reduce((a, b) => parseInt(a) + parseInt(b), 0);
          total += sum;
      } else {
          total += calculo;
      }
  }

  let digitoVerificador;
  if (str.length === 9) {
      let resto = total % 11;
      digitoVerificador = resto === 0 ? 2 : (resto === 1 ? 1 : 11 - resto);
  } else {
      let resto = total % 10;
      digitoVerificador = resto === 0 ? 0 : 10 - resto;
  }

  return parseInt(str.charAt(str.length - 1)) === digitoVerificador;
}

// ============================================
// 🔍 BÚSQUEDA PREDICTIVA DE CLIENTES
// ============================================

function manejarBusquedaCliente(e) {
  const termino = e.target.value.trim();
  const lista = document.getElementById('listaResultadosClientes');
  
  // Limpiar timer anterior
  clearTimeout(searchDebounceTimer);

  // OPTIMIZACIÓN: Exigir más caracteres para texto (4) que para números (3)
  const esNumero = /^\d+$/.test(termino);
  const minChars = esNumero ? 3 : 4; // Aumentado a 4 para texto para evitar congelamientos

  if (termino.length < minChars) {
    lista.classList.add('hidden');
    return;
  }

  // OPTIMIZACIÓN: Ajustado a 450ms para evitar que se congele al escribir rápido
  searchDebounceTimer = setTimeout(() => {
    ejecutarBusquedaFirebase(termino);
  }, 450);
}

// ============================================
// 💾 CACHÉ OFFLINE DE CLIENTES
// ============================================
function guardarEnCacheClientes(resultados) {
  if (!resultados) return;
  try {
    let cache = JSON.parse(localStorage.getItem('clientes_offline_cache') || '{}');
    Object.assign(cache, resultados);
    // Limitar a 500 recientes para no saturar la memoria
    const keys = Object.keys(cache);
    if (keys.length > 500) {
      const keysToKeep = keys.slice(keys.length - 500);
      const newCache = {};
      keysToKeep.forEach(k => newCache[k] = cache[k]);
      cache = newCache;
    }
    localStorage.setItem('clientes_offline_cache', JSON.stringify(cache));
  } catch (e) { console.warn('Cache full', e); }
}

function buscarEnCacheLocal(termino) {
  try {
    const cache = JSON.parse(localStorage.getItem('clientes_offline_cache') || '{}');
    const resultados = {};
    const esNumero = /^\d+$/.test(termino);
    const terminoNorm = termino.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
    let count = 0;
    for (const [rnc, data] of Object.entries(cache)) {
      if (count >= 5) break;
      const nombre = (data.n || data.nombre || '').toUpperCase();
      if ((esNumero && rnc.includes(termino)) || (!esNumero && nombre.includes(terminoNorm))) {
        resultados[rnc] = data;
        count++;
      }
    }
    return Object.keys(resultados).length > 0 ? resultados : null;
  } catch (e) { return null; }
}

async function ejecutarBusquedaFirebase(termino) {
  const lista = document.getElementById('listaResultadosClientes');
  // MEJORA VISUAL: Spinner de carga animado
  lista.innerHTML = `
    <div class="p-6 flex flex-col items-center justify-center text-blue-600">
      <svg class="animate-spin h-8 w-8 mb-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
      </svg>
      <span class="font-bold text-sm animate-pulse">Buscando clientes...</span>
    </div>
  `;
  lista.classList.remove('hidden');

  // 1. INTENTO OFFLINE INMEDIATO
  if (!navigator.onLine) {
    const resultadosLocal = buscarEnCacheLocal(termino);
    renderizarResultadosBusqueda(resultadosLocal, termino, true);
    return;
  }

  const esNumero = /^\d+$/.test(termino);
  let query;

  try {
    if (esNumero) {
      // Buscar por RNC (Clave primaria)
      // OPTIMIZACIÓN: Límite bajado a 5 para mayor velocidad
      query = db.ref('maestro_contribuyentes').orderByKey().startAt(termino).endAt(termino + "\uf8ff").limitToFirst(5);
    } else {
      // Buscar por Nombre (Propiedad 'n')
      // Normalizamos: Quitamos acentos y pasamos a mayúsculas (ej: "Café" -> "CAFE")
      const terminoNorm = termino.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
      query = db.ref('maestro_contribuyentes').orderByChild('n').startAt(terminoNorm).endAt(terminoNorm + "\uf8ff").limitToFirst(5);
    }

    const snapshot = await query.once('value');
    const resultados = snapshot.val();

    // 2. GUARDAR EN CACHÉ SI HAY ÉXITO
    if (resultados) {
      guardarEnCacheClientes(resultados);
    }

    renderizarResultadosBusqueda(resultados, termino, false);

  } catch (error) {
    console.error("Error búsqueda:", error);
    // 3. FALLBACK A CACHÉ SI FALLA LA RED
    const resultadosLocal = buscarEnCacheLocal(termino);
    if (resultadosLocal) {
      renderizarResultadosBusqueda(resultadosLocal, termino, true);
    } else {
      lista.innerHTML = '<div class="p-3 text-center text-red-500 text-xs">Error de conexión y sin datos locales</div>';
    }
  }
}

function renderizarResultadosBusqueda(resultados, termino, esOffline) {
  const lista = document.getElementById('listaResultadosClientes');
  if (!resultados) {
    lista.innerHTML = '<div class="p-3 text-center text-gray-500">No se encontraron resultados</div>';
    return;
  }
  const badge = esOffline ? `<span class="text-[10px] bg-gray-200 text-gray-600 px-1 rounded ml-2">${window.servigacoIcon('ban')} Offline</span>` : '';
  const safeTerm = termino.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const html = Object.keys(resultados).map(key => {
    const datos = resultados[key];
    const nombre = datos.n || datos.nombre;
    const nombreResaltado = nombre.replace(new RegExp(`(${safeTerm})`, 'gi'), '<span class="bg-yellow-200 text-black">$1</span>');
    return `
      <div class="p-3 hover:bg-blue-50 dark:hover:bg-gray-700 cursor-pointer border-b border-gray-100 dark:border-gray-700 last:border-0 transition-colors" onclick="seleccionarClienteBusqueda('${key}', '${nombre.replace(/'/g, "\\'")}')">
        <div class="flex justify-between items-start">
          <p class="font-bold text-gray-800 dark:text-gray-200 text-sm">${nombreResaltado}</p>
          ${badge}
        </div>
        <p class="text-xs text-gray-500 font-mono">RNC: ${key}</p>
      </div>
    `;
  }).join('');
  lista.innerHTML = html;
}

// Función global para el onclick del HTML generado
window.seleccionarClienteBusqueda = function(rnc, nombre) {
  document.getElementById('inputRNCFactura').value = rnc;
  document.getElementById('inputNombreFactura').value = nombre;
  document.getElementById('listaResultadosClientes').classList.add('hidden');
  
  // Validar RNC visualmente
  const infoLabel = document.getElementById('infoClienteRNC');
  window.servigacoSetIconText(infoLabel, 'circle-check', 'Cliente seleccionado');
  infoLabel.classList.remove('hidden');
  
  // Auto-seleccionar tipo NCF
  const selectNCF = document.getElementById('selectTipoNCF');
  if (rnc.length === 9) selectNCF.value = 'B01';
  else selectNCF.value = 'B02';
};

async function buscarClientePorRNC() {
  const rncInput = document.getElementById('inputRNCFactura');
  const nombreInput = document.getElementById('inputNombreFactura');
  const infoLabel = document.getElementById('infoClienteRNC');
  const selectNCF = document.getElementById('selectTipoNCF');
  
  const rnc = rncInput.value.replace(/-/g, '').trim();

  if (!validarRNC(rnc)) {
    mostrarNotificacion('RNC o Cédula inválido', 'error');
    infoLabel.classList.add('hidden');
    return;
  }

  mostrarNotificacion('Buscando en base de datos...', 'info');

  try {
    // Buscar en el nodo maestro_contribuyentes (que subiste con el script)
    const snapshot = await db.ref('maestro_contribuyentes/' + rnc).once('value');
    const datos = snapshot.val();

    if (datos) {
      nombreInput.value = datos.n || datos.nombre; // 'n' si usaste el script optimizado
      window.servigacoSetIconText(infoLabel, 'circle-check', 'Cliente encontrado en DGII');
      infoLabel.classList.remove('hidden');
      
      // Sugerir NCF
      if (rnc.length === 9) {
        selectNCF.value = 'B01'; // Empresa -> Crédito Fiscal
      } else {
        selectNCF.value = 'B02'; // Persona -> Consumo Final
      }
    } else {
      mostrarNotificacion('RNC válido pero no registrado en local. Ingrese nombre manual.', 'warning');
      // MODIFICADO: Botón para guardar cliente nuevo
      infoLabel.innerHTML = `
        <span class="text-yellow-600 font-bold">${window.servigacoIcon('alert-triangle')} Nuevo Cliente</span>
        <button onclick="guardarNuevoCliente()" type="button" class="ml-3 text-xs bg-blue-100 hover:bg-blue-200 text-blue-700 px-3 py-1 rounded border border-blue-200 transition-colors font-bold shadow-sm">
          ${window.servigacoIcon('device-floppy')} Guardar en BD
        </button>
      `;
      infoLabel.classList.remove('hidden');
      nombreInput.focus();
    }
  } catch (error) {
    console.error(error);
    mostrarNotificacion('Error de conexión', 'error');
  }
}

async function guardarNuevoCliente() {
  const rncInput = document.getElementById('inputRNCFactura');
  const nombreInput = document.getElementById('inputNombreFactura');
  const infoLabel = document.getElementById('infoClienteRNC');

  const rnc = rncInput.value.replace(/-/g, '').trim();
  const nombre = nombreInput.value.trim();

  if (!validarRNC(rnc)) {
    mostrarNotificacion('RNC inválido', 'error');
    return;
  }

  if (!nombre) {
    mostrarNotificacion('Ingrese el nombre del cliente para guardarlo', 'warning');
    nombreInput.focus();
    return;
  }

  // Feedback visual
  const btn = infoLabel.querySelector('button');
  if(btn) {
      btn.disabled = true;
      window.servigacoSetIconText(btn, 'refresh', 'Guardando...');
  }

  try {
    // Normalizar nombre para búsqueda (igual que en upload_rnc.js)
    const nombreNormalizado = nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
    
    await db.ref('maestro_contribuyentes/' + rnc).set({
      n: nombreNormalizado,
      nombre: nombre 
    });

    mostrarNotificacion('✅ Cliente agregado a la base de datos', 'success');
    infoLabel.innerHTML = `<span class="text-green-600 font-bold">${window.servigacoIcon('circle-check')} Cliente registrado exitosamente</span>`;
    
    // Auto-seleccionar tipo NCF si no estaba seleccionado
    const selectNCF = document.getElementById('selectTipoNCF');
    if (selectNCF && !selectNCF.value) {
        if (rnc.length === 9) selectNCF.value = 'B01';
        else selectNCF.value = 'B02';
    }
    
  } catch (error) {
    console.error(error);
    mostrarNotificacion('Error al guardar: ' + error.message, 'error');
    if(btn) {
        btn.disabled = false;
        window.servigacoSetIconText(btn, 'device-floppy', 'Guardar en BD');
    }
  }
}

// ============================================
// 🔢 CONTROL DE SECUENCIA NCF
// ============================================

async function actualizarPreviewNCF() {
  const tipo = document.getElementById('selectTipoNCF').value;
  const label = document.getElementById('previewProximoNCF');
  if (!label) return;

  window.servigacoSetIconText(label, 'refresh', 'Verificando secuencia...');
  label.className = 'text-xs font-bold mt-2 text-right text-gray-500';
  
  try {
    // Consultar solo el contador actual para ser rápidos
    const snap = await db.ref(`secuencias_ncf/${tipo}/actual`).once('value');
    const actual = snap.val() || 0;
    const siguiente = actual + 1;
    const ncfPreview = tipo + String(siguiente).padStart(8, '0');
    
    label.textContent = `Próximo NCF a emitir: ${ncfPreview}`;
    label.className = 'text-xs font-bold mt-2 text-right text-blue-600';
    
  } catch (e) {
    console.error(e);
    window.servigacoSetIconText(label, 'alert-triangle', 'Error al consultar secuencia');
    label.className = 'text-xs font-bold mt-2 text-right text-red-500';
  }
}

function abrirModalFacturacion(idCotizacion) {
  // 🛡️ VERIFICACIÓN DE SEGURIDAD
  if (!verificarPermisoAdmin()) return;

  cotizacionAFacturar = todasLasCotizaciones.find(c => c.id === idCotizacion);
  
  if (!cotizacionAFacturar) return;

  // Pre-llenar datos
  document.getElementById('montoTotalFactura').textContent = `RD$${cotizacionAFacturar.total}`;
  document.getElementById('inputNombreFactura').value = cotizacionAFacturar.nombre;
  document.getElementById('inputRNCFactura').value = '';
  document.getElementById('infoClienteRNC').classList.add('hidden');
  document.getElementById('listaResultadosClientes').classList.add('hidden'); // Ocultar lista si estaba abierta
  
  // Mostrar modal
  document.getElementById('modalFacturacion').classList.remove('hidden');
  cerrarModalCotizaciones(); // Cerrar el de lista
  actualizarPreviewNCF(); // Cargar secuencia inicial
}

function validarFormatoNCF(ncf) {
  // Formato DGII: B + 2 dígitos tipo + 8 dígitos secuencia = 11 caracteres
  // Ej: B0100000001
  const regex = /^B(01|02|04|14|15)\d{8}$/;
  return regex.test(ncf);
}

async function generarFacturaFinal() {
  if (!cotizacionAFacturar) return;

  const rnc = document.getElementById('inputRNCFactura').value;
  const nombre = document.getElementById('inputNombreFactura').value.trim();
  const tipoNCF = document.getElementById('selectTipoNCF').value;

  if (!nombre) {
    mostrarNotificacion('El nombre es obligatorio', 'error');
    return;
  }

  const rncLimpio = String(rnc || '').replace(/-/g, '').trim();
  const requiereRncObligatorio = ['B01', 'B14', 'B15'].includes(tipoNCF);

  if (requiereRncObligatorio && !validarRNC(rncLimpio)) {
    mostrarNotificacion(`Para comprobante ${tipoNCF} se requiere un RNC o Cédula válido`, 'error');
    return;
  }

  if (!requiereRncObligatorio && rncLimpio && rncLimpio.toUpperCase() !== 'NA' && !validarRNC(rncLimpio)) {
    mostrarNotificacion('El RNC o Cédula ingresado no es válido (déjalo vacío para Consumidor Final)', 'error');
    return;
  }

  mostrarNotificacion('Generando NCF...', 'info');

  try {
    // 1. Obtener secuencia de NCF (Transacción atómica para evitar duplicados)
    const secuenciaRef = db.ref(`secuencias_ncf/${tipoNCF}`);
    const result = await secuenciaRef.transaction((currentData) => {
      if (currentData === null) return { actual: 1 }; // Si no existe, empieza en 1
      return { ...currentData, actual: (currentData.actual || 0) + 1 };
    });

    const numeroSecuencia = result.snapshot.val().actual;
    // Formatear NCF (Ej: B0100000005)
    const ncfCompleto = tipoNCF + String(numeroSecuencia).padStart(8, '0');

    // --- VALIDACIÓN DE SEGURIDAD NCF ---
    if (!validarFormatoNCF(ncfCompleto)) {
      throw new Error(`El NCF generado (${ncfCompleto}) no cumple con el formato válido de la DGII.`);
    }
    // -----------------------------------

    // 2. Crear objeto Factura y normalizar detalle/totales sin alterar NCF ni total
    const operadorActual = obtenerOperadorActual();
    const facturaBase = {
      ...cotizacionAFacturar,
      tipo_documento: 'Factura',
      ncf: ncfCompleto,
      rnc_cliente: rncLimpio || 'N/A',
      razon_social: nombre,
      operador: operadorActual,
      fecha_facturacion: new Date().toISOString(),
      origen_cotizacion: cotizacionAFacturar.id
    };
    const datosFactura = prepararDatosFactura(facturaBase);
    const factura = {
      ...facturaBase,
      items: datosFactura.items,
      subtotal: datosFactura.subtotal,
      impuesto: datosFactura.impuesto
    };

    // 3. Guardar en nodo 'facturas'
    const facturaRef = await db.ref('facturas').push(factura);

    // 4. Actualizar la cotización original para marcarla como facturada
    await db.ref(`cotizaciones/${cotizacionAFacturar.id}`).update({
      ncf: ncfCompleto,
      estado: 'facturada'
    });

    mostrarNotificacion(`✅ Factura ${ncfCompleto} generada con éxito`, 'success');
    document.getElementById('modalFacturacion').classList.add('hidden');
    
    // Opcional: Recargar lista
    abrirModalCotizaciones();

  } catch (error) {
    console.error('Error facturando:', error);
    mostrarNotificacion('Error al generar factura: ' + error.message, 'error');
  }
}

// ============================================
// 📜 HISTORIAL DE FACTURAS Y REPORTE 607
// ============================================

async function abrirModalFacturas() {
  // 🛡️ VERIFICACIÓN DE SEGURIDAD
  if (!verificarPermisoAdmin()) return;

  const modal = document.getElementById('modalFacturasEmitidas');
  const lista = document.getElementById('listaFacturas');
  const filtro = document.getElementById('filtroMesFacturas');
  const buscador = document.getElementById('buscadorFacturas');
  
  if (!modal) return;
  if (buscador) buscador.value = '';
  
  modal.classList.remove('hidden');
  lista.innerHTML = `<div class="text-center py-10"><p class="text-xl animate-pulse">${window.servigacoIcon('refresh')} Cargando facturas...</p></div>`;

  // Establecer mes actual por defecto si no tiene valor
  if (!filtro.value) {
    const hoy = new Date();
    const mes = String(hoy.getMonth() + 1).padStart(2, '0');
    filtro.value = `${hoy.getFullYear()}-${mes}`;
  }

  try {
    // OPTIMIZACIÓN: Cargar solo las últimas 50 facturas inicialmente
    const snapshot = await db.ref("facturas").limitToLast(50).once("value");
    const data = snapshot.val();

    if (data) {
      todasLasFacturas = Object.keys(data).map(key => ({
        ...data[key], // 1. Cargar datos primero
        id: key       // 2. SOBRESCRIBIR con la clave real de Firebase (el ID verdadero)
      })).sort((a, b) => new Date(b.fecha_facturacion) - new Date(a.fecha_facturacion));
    } else {
      todasLasFacturas = [];
    }

    renderizarFacturas();
  } catch (error) {
    console.error("Error cargando facturas:", error);
    lista.innerHTML = '<p class="text-center text-red-500">Error al cargar datos.</p>';
  }
}

async function cargarFacturasPorMes() {
  const filtro = document.getElementById('filtroMesFacturas').value;
  if (!filtro) return;

  const lista = document.getElementById('listaFacturas');
  if (lista) lista.innerHTML = `<div class="text-center py-10"><p class="text-xl animate-pulse">${window.servigacoIcon('search')} Buscando en el servidor...</p></div>`;

  // Rango de fechas para el mes seleccionado
  const start = filtro + "-01";
  const end = filtro + "-31T23:59:59";

  try {
    const snapshot = await db.ref("facturas").orderByChild("fecha_facturacion").startAt(start).endAt(end).once("value");
    const data = snapshot.val();
    
    if (data) {
      todasLasFacturas = Object.keys(data).map(key => ({ ...data[key], id: key })).sort((a, b) => new Date(b.fecha_facturacion) - new Date(a.fecha_facturacion));
    } else {
      todasLasFacturas = [];
    }
    renderizarFacturas();
  } catch (error) {
    console.error("Error cargando mes:", error);
    if (lista) lista.innerHTML = '<p class="text-center text-red-500">Error al cargar datos del mes.</p>';
  }
}

function fechaLocalYMD(fechaValor) {
  const d = fechaValor ? new Date(fechaValor) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function actualizarResumenCierreDiario(facturas) {
  const elEmitidas = document.getElementById('cierreEmitidasHoy');
  const elTotal = document.getElementById('cierreTotalHoy');
  const elItbis = document.getElementById('cierreItbisHoy');
  const elAnuladas = document.getElementById('cierreAnuladasHoy');
  if (!elEmitidas || !elTotal || !elItbis || !elAnuladas) return;

  const hoyYmd = fechaLocalYMD(new Date());
  let emitidasHoy = 0;
  let totalHoy = 0;
  let itbisHoy = 0;
  let anuladasHoy = 0;

  (Array.isArray(facturas) ? facturas : []).forEach(f => {
    if (!f?.fecha_facturacion || fechaLocalYMD(f.fecha_facturacion) !== hoyYmd) return;
    const esAnulada = f.estado === 'anulada';
    const esNotaCredito = f.tipo_documento === 'Nota de Crédito' || String(f.ncf || '').toUpperCase().startsWith('B04');
    if (esAnulada || esNotaCredito) {
      anuladasHoy += 1;
      return;
    }
    const datosF = prepararDatosFactura(f);
    emitidasHoy += 1;
    totalHoy += Number(datosF.total || 0);
    itbisHoy += Number(datosF.impuesto || 0);
  });

  elEmitidas.textContent = String(emitidasHoy);
  elTotal.textContent = `RD$${formatearMonedaFactura(totalHoy)}`;
  elItbis.textContent = `RD$${formatearMonedaFactura(itbisHoy)}`;
  elAnuladas.textContent = String(anuladasHoy);
}

function renderizarFacturas() {
  const lista = document.getElementById('listaFacturas');
  const filtro = document.getElementById('filtroMesFacturas').value; // YYYY-MM
  const ocultarAnuladas = document.getElementById('checkOcultarAnuladas')?.checked;
  const terminoBusqueda = (document.getElementById('buscadorFacturas')?.value || '').trim().toLowerCase();
  const totalLabel = document.getElementById('totalFacturasMes');

  actualizarResumenCierreDiario(todasLasFacturas);

  if (!lista) return;

  // Filtrar por mes seleccionado, estado y búsqueda rápida
  const facturasFiltradas = todasLasFacturas.filter(f => {
    if (!f.fecha_facturacion) return false;
    
    const coincideMes = f.fecha_facturacion.startsWith(filtro);
    if (!coincideMes) return false;
    if (ocultarAnuladas && f.estado === 'anulada') return false;

    if (terminoBusqueda) {
      const campos = [
        f.ncf,
        f.razon_social,
        f.cliente?.nombre,
        f.nombre,
        f.rnc_cliente,
        f.operador,
        f.anulado_por
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!campos.includes(terminoBusqueda)) return false;
    }

    return true;
  });

  if (facturasFiltradas.length === 0) {
    const msgVacio = terminoBusqueda
      ? `No hay comprobantes que coincidan con "${escapeHtml(terminoBusqueda)}" en ${escapeHtml(filtro)}`
      : `No hay facturas emitidas en ${escapeHtml(filtro)}`;
    lista.innerHTML = `<div class="text-center py-10 text-gray-500">${msgVacio}</div>`;
    if (totalLabel) totalLabel.textContent = 'Total Facturado: RD$0.00';
    return;
  }

  let sumaTotal = 0;

  lista.innerHTML = facturasFiltradas.map(f => {
    const fecha = new Date(f.fecha_facturacion).toLocaleDateString('es-DO');
    const monto = parseFloat(f.total || 0);
    sumaTotal += monto;
    
    // Lógica de estado y botón de anular
    const esAnulada = f.estado === 'anulada';
    const esNotaCredito = f.tipo_documento === 'Nota de Crédito';
    
    // Estilos dinámicos según estado
    let estiloContenedor = "bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700 flex justify-between items-center shadow-sm hover:shadow-md transition-shadow";
    let estiloTexto = "font-bold text-gray-800 dark:text-gray-200";
    let estiloMonto = esNotaCredito ? 'text-red-600' : 'text-gray-800 dark:text-white';
    
    let etiquetaEstado;
    if (esAnulada) {
        etiquetaEstado = `<span class="text-xs text-red-500 dark:text-red-400 font-bold border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/30 px-2 py-1 rounded">${window.servigacoIcon('ban')} Anulada</span>`;
        // Modificar estilos para anuladas (Gris, tachado y opaco)
        estiloContenedor = "bg-gray-100 dark:bg-gray-900 p-4 rounded-xl border border-gray-200 dark:border-gray-800 flex justify-between items-center opacity-60 grayscale";
        estiloTexto = "font-bold text-gray-500 line-through";
        estiloMonto = "text-gray-400 line-through";
    } else if (esNotaCredito) {
        etiquetaEstado = `<span class="text-xs text-purple-600 dark:text-purple-400 font-bold border border-purple-200 dark:border-purple-800 bg-purple-50 dark:bg-purple-900/30 px-2 py-1 rounded">${window.servigacoIcon('arrow-left')} Nota Crédito</span>`;
    } else {
        etiquetaEstado = `
          <button onclick="imprimirFactura('${f.id}')" class="text-xs bg-blue-100 hover:bg-blue-200 text-blue-700 px-3 py-1 rounded border border-blue-200 transition-colors font-bold">${window.servigacoIcon('printer')} Imprimir</button>
          <button onclick="descargarPDFFactura('${f.id}')" class="text-xs bg-emerald-100 hover:bg-emerald-200 text-emerald-700 px-3 py-1 rounded border border-emerald-200 transition-colors font-bold">${window.servigacoIcon('file-text')} PDF</button>
          <button onclick="anularFactura('${f.id}')" class="text-xs bg-red-100 hover:bg-red-200 text-red-700 px-3 py-1 rounded border border-red-200 transition-colors font-bold">${window.servigacoIcon('ban')} Anular</button>
        `;
    }

    const operadorBadge = (f.operador || f.anulado_por)
      ? `<span class="text-xs text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-700/70 px-2 py-0.5 rounded">${window.servigacoIcon('user')} ${escapeHtml(f.anulado_por && esAnulada ? `Anuló: ${f.anulado_por}` : (f.operador || 'Mostrador'))}</span>`
      : '';

    return `
      <div class="${estiloContenedor}">
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-mono font-bold text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-900/30 px-2 py-0.5 rounded text-sm">${escapeHtml(f.ncf || 'SIN-NCF')}</span>
            <span class="text-sm text-gray-500">${escapeHtml(fecha)}</span>
            ${operadorBadge}
          </div>
          <p class="${estiloTexto} mt-1">${escapeHtml(f.razon_social || 'Cliente General')}</p>
          <p class="text-xs text-gray-500">RNC: ${escapeHtml(f.rnc_cliente || 'N/A')}</p>
        </div>
        <div class="text-right">
          <p class="text-lg font-black ${estiloMonto}">RD$${monto.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}</p>
          <div class="mt-1 flex items-center justify-end gap-2">
            ${etiquetaEstado}
          </div>
        </div>
      </div>
    `;
  }).join('');

  if (totalLabel) totalLabel.textContent = `Total Facturado: RD$${sumaTotal.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

function parsearMontoFactura(valor, fallback = 0) {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : fallback;
  if (typeof valor === 'string') {
    const limpio = valor.replace(/RD\$/gi, '').replace(/,/g, '').trim();
    if (!limpio) return fallback;
    const n = Number(limpio);
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

function redondearDosDecimales(valor) {
  return Math.round((Number(valor || 0) + Number.EPSILON) * 100) / 100;
}

function extraerColeccionItemsFactura(factura) {
  if (!factura || typeof factura !== 'object') return [];
  const fuentes = [factura.items, factura.productos, factura.servicios, factura.detalles];
  for (const fuente of fuentes) {
    if (Array.isArray(fuente) && fuente.length > 0) return fuente;
    if (fuente && typeof fuente === 'object' && !Array.isArray(fuente)) {
      const valores = Object.values(fuente).filter(Boolean);
      if (valores.length > 0) return valores;
    }
  }
  return [];
}

function normalizarItemFactura(rawItem) {
  const item = rawItem && typeof rawItem === 'object' ? rawItem : {};
  const cantidadRaw = parsearMontoFactura(item.cantidad ?? item.qty ?? item.unidades, 1);
  const cantidad = cantidadRaw > 0 ? cantidadRaw : 1;

  const importeExplicito = item.precio ?? item.importe ?? item.subtotal ?? item.total;
  const unitarioExplicito = item.precioUnitario ?? item.precio_unitario ?? item.valorUnitario ?? item.precioUnit ?? item.valor;

  let precioUnitario = unitarioExplicito !== undefined && unitarioExplicito !== null && unitarioExplicito !== ''
    ? parsearMontoFactura(unitarioExplicito, 0)
    : 0;
  let precio = importeExplicito !== undefined && importeExplicito !== null && importeExplicito !== ''
    ? parsearMontoFactura(importeExplicito, 0)
    : 0;

  if (precio === 0 && precioUnitario !== 0) {
    precio = redondearDosDecimales(precioUnitario * cantidad);
  }
  if (precioUnitario === 0 && precio !== 0) {
    precioUnitario = redondearDosDecimales(precio / cantidad);
  }

  return {
    nombre: String(item.nombre || item.servicio || item.producto || item.concepto || item.titulo || 'Servicio').trim(),
    descripcion: String(item.descripcion || item.detalle || item.detalle_tecnico || '').trim(),
    cantidad,
    precioUnitario: redondearDosDecimales(precioUnitario),
    precio: redondearDosDecimales(precio),
    exento: Boolean(item.exento)
  };
}

function reconstruirItemsTesisFactura(factura) {
  const s = factura?.snapshotPrecio;
  const items = [];
  if (s && typeof s === 'object') {
    const tomos = Math.max(1, parsearMontoFactura(s.tomos ?? factura.inputs?.tomos, 1));
    const impresion = parsearMontoFactura(s.impresion, 0);
    if (impresion > 0) {
      items.push({
        nombre: 'Impresión Tesis',
        descripcion: String(s.detalleImpresion || factura.inputs?.papel || '').trim(),
        cantidad: tomos,
        precioUnitario: redondearDosDecimales(impresion),
        precio: redondearDosDecimales(impresion * tomos),
        exento: Boolean(factura.exento)
      });
    }

    const empastado = parsearMontoFactura(s.empastado, 0);
    if (empastado > 0) {
      const esEspiral = s.tipoEmp === 'espiral';
      const color = s.colorTapa ? ` (${String(s.colorTapa).replace(/_/g, ' ')})` : '';
      const unitEmp = parsearMontoFactura(s.costoUnitario, 0) || (empastado / tomos);
      items.push({
        nombre: esEspiral ? 'Encuadernado' : 'Empastado',
        descripcion: esEspiral ? 'Encuadernado Espiral' : `Tapa dura${color}`,
        cantidad: tomos,
        precioUnitario: redondearDosDecimales(unitEmp),
        precio: redondearDosDecimales(empastado),
        exento: Boolean(factura.exento)
      });
    }

    const lomoVal = parsearMontoFactura(s.lomoVal, 0);
    if ((s.lomo === 'si' || s.lomo === true) && lomoVal > 0) {
      items.push({
        nombre: 'Lomo',
        descripcion: 'Rotulación / Lomo incluido',
        cantidad: tomos,
        precioUnitario: redondearDosDecimales(lomoVal / tomos),
        precio: redondearDosDecimales(lomoVal),
        exento: Boolean(factura.exento)
      });
    }

    const cdVal = parsearMontoFactura(s.cdVal, 0);
    const cantCd = Math.max(1, parsearMontoFactura(s.cantidadCd, 1));
    if ((s.cd === 'si' || s.cd === true) && cdVal > 0) {
      items.push({
        nombre: 'CD',
        descripcion: `${cantCd} unidad(es)`,
        cantidad: cantCd,
        precioUnitario: redondearDosDecimales(cdVal / cantCd),
        precio: redondearDosDecimales(cdVal),
        exento: Boolean(factura.exento)
      });
    }

    if (Array.isArray(s.serviciosConfigurados)) {
      s.serviciosConfigurados.forEach(srv => {
        const srvTotal = parsearMontoFactura(srv.total, 0);
        const srvCant = Math.max(1, parsearMontoFactura(srv.quantity, 1));
        items.push({
          nombre: String(srv.name || 'Servicio adicional').trim(),
          descripcion: String(srv.detail || '').trim(),
          cantidad: srvCant,
          precioUnitario: redondearDosDecimales(srvTotal / srvCant),
          precio: redondearDosDecimales(srvTotal),
          exento: Boolean(factura.exento)
        });
      });
    }
  }

  if (items.length > 0) {
    const totalGuardado = Math.abs(parsearMontoFactura(factura.total, 0));
    const suma = items.reduce((acc, it) => acc + it.precio, 0);
    if (totalGuardado > 0 && Math.abs(totalGuardado - suma) > 0.01 && Math.abs(totalGuardado - suma) <= 5) {
      const ajuste = redondearDosDecimales(totalGuardado - suma);
      items[0].precio = redondearDosDecimales(items[0].precio + ajuste);
      items[0].precioUnitario = redondearDosDecimales(items[0].precio / items[0].cantidad);
    }
    return items;
  }

  const totalRespaldo = Math.abs(parsearMontoFactura(factura?.total, 0));
  const cantRespaldo = Math.max(1, parsearMontoFactura(factura?.inputs?.tomos ?? factura?.cantidad, 1));
  return [{
    nombre: factura?.tipo === 'Tesis' ? 'Trabajo de Tesis' : String(factura?.concepto || 'Servicio Facturado'),
    descripcion: String(factura?.detalle_tecnico || factura?.descripcion || '').trim(),
    cantidad: cantRespaldo,
    precioUnitario: redondearDosDecimales(totalRespaldo / cantRespaldo),
    precio: redondearDosDecimales(totalRespaldo),
    exento: Boolean(factura?.exento)
  }];
}

function normalizarItemsFactura(factura) {
  const coleccion = extraerColeccionItemsFactura(factura);
  if (coleccion.length > 0) {
    return coleccion.map(normalizarItemFactura);
  }
  return reconstruirItemsTesisFactura(factura);
}

/**
 * Única fuente de verdad compartida entre Imprimir, Descargar PDF y guardar nuevas facturas.
 */
function prepararDatosFactura(factura) {
  const ncf = factura?.ncf || 'N/A';
  const ncfPrefix = factura?.ncf ? String(factura.ncf).substring(0, 3).toUpperCase() : '';
  const esNotaCredito = ncfPrefix === 'B04' || factura?.tipo_documento === 'Nota de Crédito';
  const ncfAfectado = factura?.ncf_modificado ? String(factura.ncf_modificado).substring(0, 3).toUpperCase() : '';
  const tipoFiscal = (esNotaCredito && ncfAfectado) ? ncfAfectado : ncfPrefix;

  let tituloDocumento = 'FACTURA';
  if (ncfPrefix === 'B01') tituloDocumento = 'FACTURA DE CRÉDITO FISCAL';
  else if (ncfPrefix === 'B02') tituloDocumento = 'FACTURA DE CONSUMO';
  else if (ncfPrefix === 'B14') tituloDocumento = 'REGÍMENES ESPECIALES';
  else if (ncfPrefix === 'B15') tituloDocumento = 'GUBERNAMENTAL';
  else if (ncfPrefix === 'B04') tituloDocumento = 'NOTA DE CRÉDITO';

  const items = normalizarItemsFactura(factura);
  const sumaItems = redondearDosDecimales(items.reduce((s, i) => s + i.precio, 0));
  const descuentoRaw = Math.max(0, parsearMontoFactura(factura?.descuento ?? factura?.descuento_total, 0));

  const hasTotalGuardado = factura?.total !== undefined && factura?.total !== null && factura?.total !== '';
  const totalGuardadoRaw = hasTotalGuardado ? parsearMontoFactura(factura.total, 0) : null;
  const totalGuardadoAbs = totalGuardadoRaw !== null ? Math.abs(totalGuardadoRaw) : null;

  const todosItemsExentos = items.length > 0 && items.every(i => i.exento === true);
  const esExento = (tipoFiscal === 'B14') || (factura?.exento === true) || todosItemsExentos;
  const tasaFiscal = esExento ? 0 : (tipoFiscal === 'B15' ? 0.10 : 0.18);
  const nombreImpuesto = esExento ? 'Exento' : (tipoFiscal === 'B15' ? 'ISR (10%)' : 'ITBIS (18%)');

  const impuestoExplicitoRaw = factura?.impuesto ?? factura?.itbis ?? factura?.itbis_total;
  const tieneSubtotalExplicito = factura?.subtotal !== undefined && factura?.subtotal !== null && factura?.subtotal !== '';
  const tieneImpuestoExplicito = impuestoExplicitoRaw !== undefined && impuestoExplicitoRaw !== null && impuestoExplicitoRaw !== '';

  let subtotal = sumaItems;
  let descuento = redondearDosDecimales(descuentoRaw);
  let impuesto = 0;
  let total = totalGuardadoAbs !== null ? redondearDosDecimales(totalGuardadoAbs) : redondearDosDecimales(Math.max(0, sumaItems - descuento));

  if (tieneSubtotalExplicito && tieneImpuestoExplicito) {
    subtotal = redondearDosDecimales(Math.abs(parsearMontoFactura(factura.subtotal, sumaItems)));
    impuesto = redondearDosDecimales(Math.abs(parsearMontoFactura(impuestoExplicitoRaw, 0)));
    total = totalGuardadoAbs !== null
      ? redondearDosDecimales(totalGuardadoAbs)
      : redondearDosDecimales(Math.max(0, subtotal - descuento + impuesto));
  } else if (esExento || tasaFiscal === 0) {
    subtotal = sumaItems;
    impuesto = 0;
    total = totalGuardadoAbs !== null
      ? redondearDosDecimales(totalGuardadoAbs)
      : redondearDosDecimales(Math.max(0, subtotal - descuento));
  } else if (factura?.tipoComprobante === 'fiscal' || (totalGuardadoAbs !== null && totalGuardadoAbs > Math.max(0, sumaItems - descuento) + 0.05)) {
    subtotal = sumaItems;
    const base = Math.max(0, subtotal - descuento);
    impuesto = totalGuardadoAbs !== null
      ? redondearDosDecimales(Math.max(0, totalGuardadoAbs - base))
      : redondearDosDecimales(base * tasaFiscal);
    total = totalGuardadoAbs !== null
      ? redondearDosDecimales(totalGuardadoAbs)
      : redondearDosDecimales(base + impuesto);
  } else if (['B01', 'B02', ''].includes(tipoFiscal) && tasaFiscal === 0.18) {
    // Facturas B01/B02 provenientes de cotizaciones «Sin comprobante» o históricas:
    // Mantener el total original y desglosar el ITBIS incluido (Base = total / 1.18, ITBIS = total - Base),
    // aplicando el desglose únicamente a conceptos gravados (excluyendo ítems exentos).
    const montoFinal = totalGuardadoAbs !== null
      ? redondearDosDecimales(totalGuardadoAbs)
      : redondearDosDecimales(Math.max(0, sumaItems - descuento));
    const sumaGravada = items.filter(i => !i.exento).reduce((s, i) => s + i.precio, 0);
    const sumaExenta = items.filter(i => i.exento).reduce((s, i) => s + i.precio, 0);
    const proporcionGravada = sumaItems > 0 ? Math.min(1, Math.max(0, sumaGravada / sumaItems)) : 1;

    const porcionGravada = montoFinal * proporcionGravada;
    const porcionExenta = sumaItems > 0 ? (montoFinal - porcionGravada) : (sumaExenta > 0 ? montoFinal : 0);
    const baseGravada = porcionGravada / 1.18;
    const baseTotal = redondearDosDecimales(baseGravada + porcionExenta);

    descuento = descuentoRaw > 0 ? redondearDosDecimales(descuentoRaw / (1 + (0.18 * proporcionGravada))) : 0;
    subtotal = redondearDosDecimales(baseTotal + descuento);
    impuesto = redondearDosDecimales(Math.max(0, montoFinal - (subtotal - descuento)));
    total = montoFinal;
  } else {
    // Gubernamental B15 sin recargo previo explícito
    const montoFinal = totalGuardadoAbs !== null
      ? redondearDosDecimales(totalGuardadoAbs)
      : redondearDosDecimales(Math.max(0, sumaItems - descuento));
    const base = montoFinal / (1 + tasaFiscal);
    descuento = descuentoRaw > 0 ? redondearDosDecimales(descuentoRaw / (1 + tasaFiscal)) : 0;
    subtotal = redondearDosDecimales(base + descuento);
    impuesto = redondearDosDecimales(Math.max(0, montoFinal - (subtotal - descuento)));
    total = montoFinal;
  }

  const fechaObj = new Date(factura?.fecha_facturacion || factura?.fecha || Date.now());
  const fecha = Number.isNaN(fechaObj.getTime())
    ? new Date().toLocaleDateString('es-DO')
    : fechaObj.toLocaleDateString('es-DO');

  return {
    ncf,
    ncfModificado: factura?.ncf_modificado || '',
    esNotaCredito,
    tituloDocumento,
    fecha,
    condicion: factura?.condicion || 'Contado',
    operador: String(factura?.operador || factura?.atendido_por || factura?.usuario || '').trim(),
    cliente: {
      nombre: factura?.razon_social || factura?.cliente?.nombre || (typeof factura?.cliente === 'string' ? factura.cliente : '') || factura?.nombre || 'Cliente General',
      rnc: factura?.rnc_cliente || factura?.cliente?.rnc || factura?.rnc || 'N/A',
      telefono: factura?.telefono_cliente || factura?.cliente?.telefono || factura?.telefono || 'N/A'
    },
    items,
    subtotal,
    descuento,
    impuesto,
    nombreImpuesto,
    impuestos: [{ nombre: nombreImpuesto, monto: impuesto }],
    total
  };
}

window.ServigacoFacturaUtils = {
  normalizarItemsFactura,
  prepararDatosFactura
};

function formatearMonedaFactura(valor) {
  return redondearDosDecimales(valor).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

async function imprimirFactura(idFactura) {
  const factura = todasLasFacturas.find(f => f.id === idFactura);
  if (!factura) return;

  // ── Pre-cargar sello y firma como Base64 ──────────────────────────────────
  // Las ventanas abiertas con document.write tienen baseURL = about:blank,
  // por lo que rutas relativas no resuelven. Base64 garantiza que las imágenes
  // estén embebidas y listas antes de que se abra el diálogo de impresión.
  async function toDataUrl(relPath) {
    try {
      const base = window.location.href.replace(/[^\/]*$/, '');
      const resp  = await fetch(base + relPath);
      if (!resp.ok) return null;
      const blob  = await resp.blob();
      return await new Promise(resolve => {
        const r = new FileReader();
        r.onload  = () => resolve(r.result);
        r.onerror = () => resolve(null);
        r.readAsDataURL(blob);
      });
    } catch { return null; }
  }

  const [selloDataUrl, firmaDataUrl] = await Promise.all([
    toDataUrl('sello.png'),
    toDataUrl('firma.png')
  ]);

  const datos = prepararDatosFactura(factura);
  const filasHTML = datos.items.map(item => `
    <tr>
      <td>${escapeHtml(item.nombre)}</td>
      <td>${escapeHtml(item.descripcion || '')}</td>
      <td style="text-align: center;">${item.cantidad}</td>
      <td style="text-align: right;">RD$${formatearMonedaFactura(item.precioUnitario)}</td>
      <td style="text-align: right;">RD$${formatearMonedaFactura(item.precio)}</td>
    </tr>
  `).join('');

  const descuentoHTML = datos.descuento > 0
    ? `<div class="totals-row"><span>Descuento:</span><span>-RD$${formatearMonedaFactura(datos.descuento)}</span></div>`
    : '';

  const html = `
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="utf-8">
      <title>Factura ${escapeHtml(datos.ncf)}</title>
      <style>
        body { font-family: Arial, sans-serif; padding: 40px; max-width: 900px; margin: 0 auto; color: #333; }
        .header { display: flex; justify-content: space-between; margin-bottom: 40px; border-bottom: 2px solid #2563eb; padding-bottom: 20px; }
        .company-info h1 { color: #1e3a8a; margin: 0 0 5px 0; font-size: 28px; }
        .company-info p { margin: 2px 0; font-size: 13px; color: #666; }
        .invoice-info { text-align: right; }
        .invoice-info h2 { color: #ea580c; margin: 0 0 10px 0; font-size: 18px; text-transform: uppercase; }
        .invoice-info p { margin: 3px 0; font-size: 14px; font-weight: bold; }
        .client-box { background: #f8fafc; padding: 15px; border-radius: 8px; border: 1px solid #e2e8f0; margin-bottom: 30px; }
        .client-box h3 { margin: 0 0 10px 0; font-size: 14px; color: #64748b; text-transform: uppercase; }
        .client-box p { margin: 5px 0; font-weight: bold; font-size: 15px; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
        th { background: #1e3a8a; color: white; padding: 12px; text-align: left; font-size: 12px; text-transform: uppercase; }
        td { padding: 12px; border-bottom: 1px solid #e2e8f0; font-size: 13px; }
        .totals { float: right; width: 300px; }
        .totals-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px dashed #cbd5e1; }
        .totals-row.final { border-bottom: none; border-top: 2px solid #1e3a8a; margin-top: 10px; padding-top: 10px; font-size: 18px; color: #1e3a8a; }
        .footer { clear: both; margin-top: 60px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 20px; }
        .firma-sello { clear: both; display: flex; justify-content: space-between; align-items: flex-end; margin-top: 60px; padding-top: 30px; border-top: 1px solid #e2e8f0; gap: 40px; }
        .firma-sello .bloque { text-align: center; flex: 1; }
        .firma-sello img { max-height: 90px; max-width: 210px; object-fit: contain; display: block; margin: 0 auto 6px auto; }
        .firma-sello img.sello-img { max-height: 155px; max-width: 185px; }
        .firma-sello .linea { border-top: 1px solid #64748b; margin-top: 4px; padding-top: 4px; font-size: 11px; color: #64748b; }
        @media print { .firma-sello { page-break-inside: avoid; } }
      </style>
    </head>
    <body>
      <div class="header">
        <div class="company-info">
          <h1>ServiGaco</h1>
          <p>RNC: 131279589</p>
          <p>Tel: (809) 682-1075</p>
          <p>Santo Domingo, República Dominicana</p>
        </div>
        <div class="invoice-info">
          <h2>${escapeHtml(datos.tituloDocumento)}</h2>
          <p>NCF: ${escapeHtml(datos.ncf)}</p>
          <p>Fecha: ${escapeHtml(datos.fecha)}</p>
          ${datos.operador ? `<p style="color: #475569; font-size: 12px; margin-top: 3px;">Atendido por: ${escapeHtml(datos.operador)}</p>` : ''}
          <p style="color: #64748b; font-size: 12px; margin-top: 5px;">Válida hasta: 31/12/2026</p>
        </div>
      </div>
      <div class="client-box">
        <h3>Datos del Cliente</h3>
        <p>Razón Social: <span style="color: #1e3a8a;">${escapeHtml(datos.cliente.nombre)}</span></p>
        <p>RNC / Cédula: ${escapeHtml(datos.cliente.rnc)}</p>
      </div>
      <table>
        <thead><tr><th>Servicio</th><th>Descripción</th><th style="text-align: center;">Cant.</th><th style="text-align: right;">Precio Unit.</th><th style="text-align: right;">Total</th></tr></thead>
        <tbody>${filasHTML}</tbody>
      </table>
      <div class="totals">
        <div class="totals-row"><span>Subtotal:</span><span>RD$${formatearMonedaFactura(datos.subtotal)}</span></div>
        ${descuentoHTML}
        <div class="totals-row"><span>${escapeHtml(datos.nombreImpuesto)}:</span><span>RD$${formatearMonedaFactura(datos.impuesto)}</span></div>
        <div class="totals-row final"><strong>TOTAL:</strong><strong>RD$${formatearMonedaFactura(datos.total)}</strong></div>
      </div>
      <div class="firma-sello">
        <div class="bloque">
          ${firmaDataUrl ? `<img src="${firmaDataUrl}" alt="Firma autorizada">` : ''}
          <div class="linea">Firma Autorizada</div>
        </div>
        <div class="bloque">
          ${selloDataUrl ? `<img class="sello-img" src="${selloDataUrl}" alt="Sello de la empresa">` : ''}
          <div class="linea">Sello de la Empresa</div>
        </div>
      </div>
      <div class="footer"><p>Gracias por preferirnos. Factura generada electrónicamente.</p></div>
    </body>
    </html>
  `;

  const ventana = window.open('', 'Factura', 'width=1000,height=800');
  ventana.document.write(html);
  ventana.document.close();
  setTimeout(() => ventana.print(), 500);
}

async function descargarPDFFactura(idFactura) {
  const factura = todasLasFacturas.find(f => f.id === idFactura);
  if (!factura || isGeneratingPDF) return;

  isGeneratingPDF = true;
  const datos = prepararDatosFactura(factura);
  const endpoint = window.location.port === '5500' ? 'http://localhost:3000/generar-pdf' : '/generar-pdf';
  const ncfLimpio = String(datos.ncf || 'Generada').replace(/[^a-zA-Z0-9\-_]/g, '');
  const payload = {
    ncf: datos.ncf,
    fecha: datos.fecha,
    tituloDocumento: datos.tituloDocumento,
    condicion: datos.condicion,
    operador: datos.operador,
    cliente: datos.cliente,
    items: datos.items,
    subtotal: datos.subtotal,
    descuento: datos.descuento,
    impuestos: datos.impuestos,
    total: datos.total
  };

  const targetOnclick = `descargarPDFFactura('${idFactura}')`;
  const btnFacturaPdf = Array.from(document.querySelectorAll('button[onclick]'))
    .find(b => (b.getAttribute('onclick') || '').includes(targetOnclick));
  const originalBtnHTML = btnFacturaPdf ? btnFacturaPdf.innerHTML : '';
  const actualizarBtnFactura = (pct) => {
    if (!btnFacturaPdf) return;
    btnFacturaPdf.disabled = true;
    btnFacturaPdf.innerHTML = `${window.servigacoIcon('settings')} ${pct}%`;
    btnFacturaPdf.querySelector('.ti')?.classList.add('animate-spin');
  };

  try {
    let pdfBlob;
    if (window.ServigacoPdfProgress) {
      pdfBlob = await window.ServigacoPdfProgress.fetchPdfConProgreso(endpoint, payload, {
        title: `Generando Factura ${ncfLimpio}...`,
        onProgress: actualizarBtnFactura
      });
    } else {
      mostrarNotificacion('⏳ Generando PDF de factura...', 'info');
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || `Error HTTP ${response.status} al generar PDF`);
      }

      pdfBlob = await response.blob();
    }

    const url = window.URL.createObjectURL(pdfBlob);
    const a = document.createElement('a');
    a.style.display = 'none';
    a.href = url;
    a.download = `Factura_${ncfLimpio}.pdf`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    a.remove();
    mostrarNotificacion(`✅ PDF Factura_${ncfLimpio}.pdf descargado`, 'success');
  } catch (error) {
    console.error('Error descargando PDF de factura:', error);
    mostrarNotificacion('Error al generar PDF: ' + error.message, 'error');
  } finally {
    isGeneratingPDF = false;
    if (btnFacturaPdf) {
      btnFacturaPdf.disabled = false;
      btnFacturaPdf.innerHTML = originalBtnHTML;
    }
  }
}

async function anularFactura(idFactura) {
  // 🛡️ VERIFICACIÓN DE SEGURIDAD
  if (!verificarPermisoAdmin()) return;

  const facturaOriginal = todasLasFacturas.find(f => f.id === idFactura);
  if (!facturaOriginal) return;

  // --- VALIDACIÓN DE MES CERRADO ---
  const fechaFactura = new Date(facturaOriginal.fecha_facturacion);
  const fechaActual = new Date();
  
  // Comparamos año y mes. Si es menor, es mes pasado.
  if (fechaFactura.getFullYear() < fechaActual.getFullYear() || 
     (fechaFactura.getFullYear() === fechaActual.getFullYear() && fechaFactura.getMonth() < fechaActual.getMonth())) {
    mostrarNotificacion('⛔ No se puede anular una factura de un mes fiscal cerrado.', 'error');
    return;
  }
  // ---------------------------------

  // ABRIR MODAL DE SEGURIDAD EN LUGAR DE CONFIRM()
  idFacturaAAnular = idFactura;
  const modal = document.getElementById('modalConfirmarAnulacion');
  const input = document.getElementById('inputConfirmacionAnular');
  const btn = document.getElementById('btnEjecutarAnulacion');
  
  if (modal && input && btn) {
    input.value = ''; // Limpiar input
    btn.disabled = true; // Deshabilitar botón
    modal.classList.remove('hidden');
    setTimeout(() => input.focus(), 100); // Enfocar automáticamente
  }
}

async function procesarAnulacion() {
  if (!idFacturaAAnular) return;
  const idFactura = idFacturaAAnular;
  const facturaOriginal = todasLasFacturas.find(f => f.id === idFactura);
  
  // Cerrar modal
  document.getElementById('modalConfirmarAnulacion').classList.add('hidden');
  idFacturaAAnular = null;

  if (!facturaOriginal) return;
  
  mostrarNotificacion('Generando Nota de Crédito...', 'info');

  try {
    // 1. Obtener secuencia B04 (Nota de Crédito)
    const secuenciaRef = db.ref('secuencias_ncf/B04');
    const result = await secuenciaRef.transaction((currentData) => {
      if (currentData === null) return { actual: 1 };
      return { ...currentData, actual: (currentData.actual || 0) + 1 };
    });

    const numeroSecuencia = result.snapshot.val().actual;
    const ncfNota = 'B04' + String(numeroSecuencia).padStart(8, '0');

    // 2. Crear Nota de Crédito
    const operadorAnula = obtenerOperadorActual();
    const notaCredito = {
      ...facturaOriginal,
      tipo_documento: 'Nota de Crédito',
      ncf: ncfNota,
      ncf_modificado: facturaOriginal.ncf, // IMPORTANTE PARA 607
      anulado_por: operadorAnula,
      operador: operadorAnula,
      fecha_facturacion: new Date().toISOString(),
      origen_factura: idFactura,
      total: -Math.abs(facturaOriginal.total) // Monto negativo
    };
    
    delete notaCredito.id; 

    // 3. Guardar Nota de Crédito
    const newRef = db.ref('facturas').push(notaCredito);
    await newRef; // Esperar a que se guarde

    // 4. ACTUALIZAR factura original (NO BORRAR) para marcarla visualmente
    await db.ref(`facturas/${idFactura}`).update({ estado: 'anulada', anulado_por: operadorAnula });

    // --- ACTUALIZACIÓN LOCAL (Para evitar recargar todo) ---
    // 1. Actualizar estado de la original en la lista local
    const indexOriginal = todasLasFacturas.findIndex(f => f.id === idFactura);
    if (indexOriginal !== -1) {
      todasLasFacturas[indexOriginal].estado = 'anulada';
      todasLasFacturas[indexOriginal].anulado_por = operadorAnula;
    }

    // 2. Agregar la nueva nota de crédito a la lista
    notaCredito.id = newRef.key;
    todasLasFacturas.unshift(notaCredito); // Poner al principio
    todasLasFacturas.sort((a, b) => new Date(b.fecha_facturacion) - new Date(a.fecha_facturacion)); // Reordenar
    
    renderizarFacturas(); // Pintar de nuevo
    // ------------------------------------------------------

    mostrarNotificacion(`✅ Factura anulada con ${ncfNota}`, 'success');

  } catch (error) {
    console.error(error);
    mostrarNotificacion('Error al anular: ' + error.message, 'error');
  }
}

// ⛔ SEGURIDAD FISCAL: Función de eliminación desactivada
window.eliminarFacturaPermanente = function() {
  alert("ACCIÓN DENEGADA POR SEGURIDAD FISCAL\n\nSegún la Norma General 06-2018 de la DGII, las facturas con NCF emitido NO pueden ser eliminadas.\n\nDebe realizar una Nota de Crédito (Anulación) para revertir la operación.");
};

async function generarReporte607() {
  const filtro = document.getElementById('filtroMesFacturas').value;
  
  if (!filtro) {
    mostrarNotificacion('Seleccione un mes para el reporte', 'warning');
    return;
  }

  mostrarNotificacion('⏳ Descargando datos del mes...', 'info');

  // OPTIMIZACIÓN: Descargar rango de fechas específico para el reporte
  // Formato filtro: YYYY-MM -> Rango: YYYY-MM-01 a YYYY-MM-31
  const start = filtro + "-01";
  const end = filtro + "-31T23:59:59";

  const snapshot = await db.ref("facturas")
    .orderByChild("fecha_facturacion")
    .startAt(start).endAt(end)
    .once("value");
  
  const dataRaw = snapshot.val() || {};
  const facturasFiltradas = Object.values(dataRaw);

  if (facturasFiltradas.length === 0) {
    mostrarNotificacion('No hay datos para exportar en este mes', 'warning');
    return;
  }

  try {
    await window.ensureXlsx();
  } catch (error) {
    console.error('[Excel] No se pudo cargar SheetJS:', error);
    mostrarNotificacion('No se pudo cargar la exportación a Excel. Revisa tu conexión e inténtalo de nuevo.', 'error');
    return;
  }

  // Preparar datos para Excel Profesional
  const data = facturasFiltradas.map(f => {
    const rnc = f.rnc_cliente || '';
    const tipoId = rnc.length === 9 ? 1 : 2; 
    const fecha = f.fecha_facturacion.slice(0, 10); // YYYY-MM-DD
    const total = parseFloat(f.total || 0);
    const ncfModificado = f.ncf_modificado || '';
    const motivo = f.motivo_anulacion || '';
    
    // Lógica Fiscal DGII: B01 y B02 gravados al 18%
    const esGravado = f.ncf.startsWith('B01') || f.ncf.startsWith('B02');
    const itbis = esGravado ? (total - (total / 1.18)) : 0;
    const monto = total - itbis;

    return {
      "RNC/CEDULA": rnc,
      "TIPO ID": tipoId,
      "NCF": f.ncf,
      "NCF MODIFICADO": ncfModificado || " ",
      "FECHA COMPROBANTE": fecha,
      "MONTO FACTURADO": parseFloat(monto.toFixed(2)),
      "ITBIS FACTURADO": parseFloat(itbis.toFixed(2)),
      "TOTAL": parseFloat(total.toFixed(2)),
      "ESTADO": f.estado === 'anulada' ? 'ANULADA' : 'VIGENTE',
      "MOTIVO ANULACION": motivo || " "
    };
  });

  // Generar Excel Nativo (.xlsx)
  const worksheet = XLSX.utils.json_to_sheet(data);
  
  // Ajuste de columnas profesional
  const wscols = [
    {wch: 15}, // RNC
    {wch: 8},  // TIPO ID
    {wch: 13}, // NCF
    {wch: 15}, // NCF MODIFICADO
    {wch: 12}, // FECHA
    {wch: 15}, // MONTO
    {wch: 15}, // ITBIS
    {wch: 15}, // TOTAL
    {wch: 30}  // MOTIVO
  ];
  worksheet['!cols'] = wscols;

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Reporte 607");

  XLSX.writeFile(workbook, `Reporte_607_${filtro}.xlsx`);
  
  mostrarNotificacion('Reporte 607 (Excel) descargado', 'success');
}

async function generarReporteDiario() {
  const hoy = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  mostrarNotificacion('⏳ Generando reporte de ventas de hoy...', 'info');

  // Rango de todo el día de hoy
  const start = hoy + "T00:00:00";
  const end = hoy + "T23:59:59";

  try {
    const snapshot = await db.ref("facturas")
      .orderByChild("fecha_facturacion")
      .startAt(start).endAt(end)
      .once("value");

    const dataRaw = snapshot.val() || {};
    const facturas = Object.values(dataRaw);

    if (facturas.length === 0) {
      mostrarNotificacion('No hay ventas registradas hoy', 'warning');
      return;
    }

    // Preparar datos para Excel
    const data = facturas.map(f => ({
      "Hora": new Date(f.fecha_facturacion).toLocaleTimeString('es-DO', { hour: '2-digit', minute: '2-digit' }),
      "NCF": f.ncf,
      "Cliente": f.razon_social,
      "RNC": f.rnc_cliente || "N/A",
      "Operador": f.operador || f.anulado_por || "Mostrador",
      "Estado": f.estado === 'anulada' ? 'ANULADA' : 'VIGENTE',
      "Total": parseFloat(f.total || 0)
    }));

    // Calcular total del día (excluyendo anuladas)
    const totalVentas = facturas
      .filter(f => f.estado !== 'anulada')
      .reduce((sum, f) => sum + parseFloat(f.total || 0), 0);

    // Agregar fila de total al final
    data.push({}); // Fila vacía
    data.push({ 
      "Cliente": "TOTAL VENDIDO HOY:", 
      "Total": totalVentas 
    });

    // Generar Excel
    await window.ensureXlsx();
    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Ventas Hoy");
    XLSX.writeFile(workbook, `Cierre_Caja_${hoy}.xlsx`);

    mostrarNotificacion('✅ Reporte descargado', 'success');

  } catch (error) {
    console.error(error);
    mostrarNotificacion('Error generando reporte', 'error');
  }
}

function descargarBackupJSON() {
  if (todasLasFacturas.length === 0) {
    mostrarNotificacion('No hay facturas para respaldar', 'warning');
    return;
  }

  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(todasLasFacturas, null, 2));
  const downloadAnchorNode = document.createElement('a');
  downloadAnchorNode.setAttribute("href", dataStr);
  downloadAnchorNode.setAttribute("download", "backup_facturas_" + new Date().toISOString().slice(0,10) + ".json");
  document.body.appendChild(downloadAnchorNode);
  downloadAnchorNode.click();
  downloadAnchorNode.remove();
  mostrarNotificacion('📦 Copia de seguridad descargada correctamente', 'success');
}

async function generarReporteIT1(formato = 'excel') {
  const filtro = document.getElementById('filtroMesFacturas').value;
  
  if (!filtro) return mostrarNotificacion('Seleccione mes', 'warning');
  mostrarNotificacion('⏳ Procesando IT-1...', 'info');

  // OPTIMIZACIÓN: Consulta específica por rango de fecha
  const start = filtro + "-01";
  const end = filtro + "-31T23:59:59";

  const snapshot = await db.ref("facturas")
    .orderByChild("fecha_facturacion")
    .startAt(start).endAt(end)
    .once("value");

  const dataRaw = snapshot.val() || {};
  const facturasFiltradas = Object.values(dataRaw).filter(f => f.estado !== 'anulada');

  if (facturasFiltradas.length === 0) {
    mostrarNotificacion('No hay operaciones para el reporte IT-1', 'warning');
    return;
  }

  // Inicializar acumuladores
  const resumen = {
    totalOperaciones: 0,
    ventasGravadas: 0,
    ventasExentas: 0,
    itbisFacturado: 0,
    cantidadFacturas: facturasFiltradas.length,
    periodo: filtro
  };

  facturasFiltradas.forEach(f => {
    const total = parseFloat(f.total || 0);
    const ncfPrefix = f.ncf.substring(0, 3);
    const esNotaCredito = f.tipo_documento === 'Nota de Crédito';
    
    // Lógica Fiscal IT-1
    let itbisCalculado = 0;
    let montoBase = total;
    let esExento = false;

    // B14 (Regímenes Especiales) y B15 (Gubernamental) suelen tratarse diferente, 
    // pero para impresión general asumiremos B14 exento y B15 gravado con retención.
    // Aquí simplificamos: B01/B02/B15 = Gravado 18%. B14 = Exento.
    
    if (ncfPrefix === 'B14') {
      esExento = true;
      itbisCalculado = 0;
      montoBase = total;
    } else {
      // Gravado 18%
      itbisCalculado = total - (total / 1.18);
      montoBase = total - itbisCalculado;
    }

    // Acumular (Las Notas de Crédito ya tienen 'total' negativo, así que restan)
    resumen.totalOperaciones += total;
    
    if (esExento) {
      resumen.ventasExentas += montoBase;
    } else {
      resumen.ventasGravadas += montoBase;
      resumen.itbisFacturado += itbisCalculado;
    }
  });

  const itbisAdelantado = 0.00; 
  const itbisAPagar = resumen.itbisFacturado - itbisAdelantado;
  
  if (formato === 'excel') {
    // --- EXPORTAR EXCEL ---
    try {
      await window.ensureXlsx();
    } catch (error) {
      console.error('[Excel] No se pudo cargar SheetJS:', error);
      mostrarNotificacion('No se pudo cargar la exportación a Excel. Revisa tu conexión e inténtalo de nuevo.', 'error');
      return;
    }

    const data = [
      { "CONCEPTO": "Periodo Fiscal", "VALOR": filtro },
      { "CONCEPTO": "Cantidad Comprobantes", "VALOR": resumen.cantidadFacturas },
      { "CONCEPTO": "", "VALOR": "" }, // Espacio
      { "CONCEPTO": "TOTAL OPERACIONES (VENTAS BRUTAS)", "VALOR": parseFloat(resumen.totalOperaciones.toFixed(2)) },
      { "CONCEPTO": "Ventas Exentas (B14)", "VALOR": parseFloat(resumen.ventasExentas.toFixed(2)) },
      { "CONCEPTO": "Ventas Gravadas (Base Imponible)", "VALOR": parseFloat(resumen.ventasGravadas.toFixed(2)) },
      { "CONCEPTO": "", "VALOR": "" },
      { "CONCEPTO": "ITBIS Facturado (18%)", "VALOR": parseFloat(resumen.itbisFacturado.toFixed(2)) },
      { "CONCEPTO": "ITBIS Adelantado (Compras)", "VALOR": parseFloat(itbisAdelantado.toFixed(2)) },
      { "CONCEPTO": "ITBIS A PAGAR", "VALOR": parseFloat(itbisAPagar.toFixed(2)) }
    ];

    const worksheet = XLSX.utils.json_to_sheet(data);
    const wscols = [{wch: 40}, {wch: 20}];
    worksheet['!cols'] = wscols;

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Resumen IT-1");
    XLSX.writeFile(workbook, `Resumen_IT1_${filtro}.xlsx`);
    mostrarNotificacion('📗 Excel IT-1 generado', 'success');

  } else {
    // --- EXPORTAR PDF ---
    imprimirReporteIT1(resumen, itbisAPagar);
  }
}

function imprimirReporteIT1(resumen, itbisAPagar) {
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Reporte Mensual IT-1</title>
      <style>
        body { font-family: 'Arial', sans-serif; padding: 40px; color: #333; }
        .header { text-align: center; margin-bottom: 30px; border-bottom: 3px solid #2563eb; padding-bottom: 20px; }
        .header h1 { margin: 0; color: #1e3a8a; font-size: 24px; }
        .header p { margin: 5px 0; color: #666; }
        .box { border: 1px solid #ddd; padding: 20px; border-radius: 8px; margin-bottom: 20px; background: #f9fafb; }
        .row { display: flex; justify-content: space-between; margin-bottom: 10px; border-bottom: 1px dashed #eee; padding-bottom: 5px; }
        .row:last-child { border-bottom: none; }
        .label { font-weight: bold; color: #555; }
        .value { font-family: 'Courier New', monospace; font-weight: bold; }
        .total-box { background: #1e3a8a; color: white; padding: 20px; border-radius: 8px; text-align: right; font-size: 18px; }
        .footer { margin-top: 40px; text-align: center; font-size: 10px; color: #999; }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>Resumen de Declaración IT-1</h1>
        <p>Periodo Fiscal: <strong>${resumen.periodo}</strong></p>
        <p>ServiGaco - RNC: 131279589</p>
      </div>

      <div class="box">
        <h3 style="margin-top:0; color:#2563eb;">1. Operaciones Reportadas</h3>
        <div class="row">
          <span class="label">Total Facturado (Ventas Brutas)</span>
          <span class="value">RD$ ${resumen.totalOperaciones.toLocaleString('en-US', {minimumFractionDigits: 2})}</span>
        </div>
        <div class="row">
          <span class="label">Total Ventas Exentas</span>
          <span class="value">RD$ ${resumen.ventasExentas.toLocaleString('en-US', {minimumFractionDigits: 2})}</span>
        </div>
        <div class="row">
          <span class="label">Total Ventas Gravadas (Base)</span>
          <span class="value">RD$ ${resumen.ventasGravadas.toLocaleString('en-US', {minimumFractionDigits: 2})}</span>
        </div>
      </div>

      <div class="box">
        <h3 style="margin-top:0; color:#ea580c;">2. Liquidación del Impuesto</h3>
        <div class="row">
          <span class="label">ITBIS Facturado (18%)</span>
          <span class="value">RD$ ${resumen.itbisFacturado.toLocaleString('en-US', {minimumFractionDigits: 2})}</span>
        </div>
        <div class="row">
          <span class="label">ITBIS Adelantado (Compras)</span>
          <span class="value">RD$ 0.00</span>
        </div>
      </div>

      <div class="total-box">
        ITBIS A PAGAR: <strong>RD$ ${itbisAPagar.toLocaleString('en-US', {minimumFractionDigits: 2})}</strong>
      </div>

      <div class="footer">
        Documento generado para fines de control interno. Verificar con su contador antes de declarar en DGII.
      </div>
    </body>
    </html>
  `;

  const ventana = window.open('', 'IT1', 'width=900,height=1100');
  ventana.document.write(html);
  ventana.document.close();
  setTimeout(() => ventana.print(), 500);
}

async function abrirModalCotizaciones() {
  const container = document.getElementById('listaCotizacionesGuardadas');
  if (container) container.innerHTML = `<div class="text-center py-10"><p class="text-xl animate-pulse">${window.servigacoIcon ? window.servigacoIcon('refresh') : '🔄'} Cargando desde Base de Datos...</p></div>`;
  
  document.getElementById('modalCotizacionesGuardadas')?.classList.remove('hidden');
  document.body.style.overflow = 'hidden';

  if (!db) {
    if (container) container.innerHTML = `<div class="text-center py-10"><p class="text-gray-500">Base de datos offline o no disponible en este momento.</p></div>`;
    return;
  }

  try {
    // Cargar datos frescos de Firebase
    // OPTIMIZACIÓN: Solo las últimas 50 cotizaciones generales
    const snapshot = await db.ref("cotizaciones").limitToLast(50).once("value");
    const data = snapshot.val();

    if (data) {
      todasLasCotizaciones = Object.keys(data).map(key => ({
        ...data[key], // 1. Cargar datos primero (si trae un id falso, se carga aquí)
        id: key       // 2. SOBRESCRIBIR con la clave real de Firebase (el ID verdadero)
      })).sort((a, b) => {
        // Ordenar descendente por fecha
        return new Date(b.fecha || b.fechaISO) - new Date(a.fecha || a.fechaISO);
      });
    } else {
      todasLasCotizaciones = [];
    }

    renderizarCotizacionesGuardadas();
  } catch (error) {
    console.error("Error cargando cotizaciones:", error);
    if (container) container.innerHTML = '<p class="text-center text-red-500 py-8">Error al cargar las cotizaciones.</p>';
  }
}

function cerrarModalCotizaciones() {
  document.getElementById('modalCotizacionesGuardadas')?.classList.add('hidden');
  document.body.style.overflow = 'auto';
}

// ============================================
// 📊 LÓGICA DEL DASHBOARD
// ============================================

async function abrirModalDashboard() {
  // 🛡️ VERIFICACIÓN DE SEGURIDAD
  if (!verificarPermisoAdmin()) return;

  const modal = document.getElementById('modalDashboard');
  modal.classList.remove('hidden');

  // Establecer fechas por defecto (Mes Actual)
  const date = new Date();
  const firstDay = new Date(date.getFullYear(), date.getMonth(), 1);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  
  const formatDate = (d) => d.toISOString().split('T')[0];
  
  const inputInicio = document.getElementById('dashFechaInicio');
  const inputFin = document.getElementById('dashFechaFin');
  
  if (inputInicio && inputFin) {
      inputInicio.value = formatDate(firstDay);
      inputFin.value = formatDate(lastDay);
  }

  await cargarDatosDashboard();
}

async function cargarDatosDashboard() {
  // Elementos de UI
  const elVentasHoy = document.getElementById('dashVentasHoy');
  const elVentasMes = document.getElementById('dashVentasMes');
  const elTotalTesis = document.getElementById('dashTotalTesis');
  const elTotalFacturas = document.getElementById('dashTotalFacturas');
  const listaTesis = document.getElementById('dashListaTesis');
  const listaFacturas = document.getElementById('dashListaFacturas');
  
  const fechaInicio = document.getElementById('dashFechaInicio').value;
  const fechaFin = document.getElementById('dashFechaFin').value;

  // Reset UI
  elVentasHoy.textContent = '...';
  elVentasMes.textContent = '...';
  listaTesis.innerHTML = '<p class="p-6 text-center text-gray-400 animate-pulse">Cargando datos...</p>';
  listaFacturas.innerHTML = '<p class="p-6 text-center text-gray-400 animate-pulse">Cargando datos...</p>';

  try {
    const startAt = fechaInicio;
    const endAt = fechaFin + "T23:59:59";

    // 1. Cargar Facturas
    const snapFacturas = await db.ref("facturas")
      .orderByChild("fecha_facturacion")
      .startAt(startAt)
      .endAt(endAt)
      .once("value");
      
    const dataFacturas = snapFacturas.val() || {};
    const facturasArray = Object.values(dataFacturas).sort((a, b) => new Date(b.fecha_facturacion) - new Date(a.fecha_facturacion));

    // 2. Cargar Tesis
    const snapCotizaciones = await db.ref("cotizaciones")
      .orderByChild("fecha")
      .startAt(startAt)
      .endAt(endAt)
      .once("value");
      
    const dataCotizaciones = snapCotizaciones.val() || {};
    const tesisArray = Object.values(dataCotizaciones)
      .filter(c => c.tipo === 'Tesis')
      .sort((a, b) => new Date(b.fecha || b.timestamp) - new Date(a.fecha || a.timestamp));

    // --- CÁLCULOS ---
    const hoy = new Date().toISOString().slice(0, 10);
    const mesActual = new Date().toISOString().slice(0, 7);

    let totalHoy = 0;
    let totalMes = 0;
    let countFacturasMes = 0;
    let totalPeriodo = 0;
    let countFacturasPeriodo = 0;

    facturasArray.forEach(f => {
      if (f.estado === 'anulada') return;
      const fechaF = f.fecha_facturacion.slice(0, 10);
      const mesF = f.fecha_facturacion.slice(0, 7);
      const monto = parseFloat(f.total || 0);

      if (fechaF === hoy) totalHoy += monto;
      if (mesF === mesActual) {
        totalMes += monto;
        countFacturasMes++;
      }
      
      totalPeriodo += monto;
      countFacturasPeriodo++;
    });

    // --- ACTUALIZAR UI ---
    elVentasHoy.textContent = `RD$${totalHoy.toLocaleString('es-DO', {minimumFractionDigits: 2})}`;
    elVentasMes.textContent = `RD$${totalPeriodo.toLocaleString('es-DO', {minimumFractionDigits: 2})}`;
    elTotalTesis.textContent = tesisArray.length;
    elTotalFacturas.textContent = countFacturasPeriodo;

    // --- LISTA TESIS ---
    if (tesisArray.length === 0) {
      listaTesis.innerHTML = '<p class="p-4 text-center text-gray-400">No hay tesis recientes.</p>';
    } else {
      listaTesis.innerHTML = tesisArray.slice(0, 10).map(t => {
        const fecha = new Date(t.fecha || t.timestamp).toLocaleDateString('es-DO');
        return `
          <div class="p-4 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors border-b border-gray-100 dark:border-gray-700">
            <div class="flex justify-between items-start">
              <div>
                <p class="font-bold text-gray-800 dark:text-gray-200 text-sm">${t.nombre}</p>
                <p class="text-xs text-gray-500">${t.descripcion || 'Sin detalle'}</p>
              </div>
              <span class="text-xs font-mono text-gray-400">${fecha}</span>
            </div>
            <p class="text-right font-bold text-blue-600 text-sm mt-1">RD$${parseFloat(t.total).toLocaleString()}</p>
          </div>
        `;
      }).join('');
    }

    // --- LISTA FACTURAS ---
    if (facturasArray.length === 0) {
      listaFacturas.innerHTML = '<p class="p-4 text-center text-gray-400">No hay facturas recientes.</p>';
    } else {
      listaFacturas.innerHTML = facturasArray.slice(0, 10).map(f => {
        const fecha = new Date(f.fecha_facturacion).toLocaleDateString('es-DO');
        const esAnulada = f.estado === 'anulada';
        const colorMonto = esAnulada ? 'text-gray-400 line-through' : 'text-purple-600';
        const estado = esAnulada ? '<span class="text-[10px] bg-red-100 text-red-600 px-1 rounded">Anulada</span>' : '';

        return `
          <div class="p-4 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors border-b border-gray-100 dark:border-gray-700">
            <div class="flex justify-between items-start">
              <div>
                <p class="font-bold text-gray-800 dark:text-gray-200 text-sm">${f.razon_social}</p>
                <p class="text-xs text-gray-500 font-mono">${f.ncf}</p>
              </div>
              <div class="text-right">
                <p class="font-bold ${colorMonto} text-sm">RD$${parseFloat(f.total).toLocaleString()}</p>
                ${estado}
              </div>
            </div>
            <p class="text-xs text-gray-400 mt-1">${fecha}</p>
          </div>
        `;
      }).join('');
    }

  } catch (error) {
    console.error("Error dashboard:", error);
    listaTesis.innerHTML = '<p class="text-red-500 p-4">Error al cargar datos.</p>';
  }
}

// ============================================
// 💬 WHATSAPP
// ============================================

function enviarWhatsApp() {
  if (cotizacion.length === 0) {
    mostrarNotificacion('Agrega productos antes de enviar', 'warning');
    return;
  }

  let mensaje = "*HOLA, QUIERO COTIZAR LO SIGUIENTE:*\n\n";
  
  cotizacion.forEach((item, i) => {
    mensaje += `*${i + 1}. ${item.nombre}*\n`;
    mensaje += `   ${item.descripcion}\n`;
    mensaje += `   Precio: RD$${item.precio.toFixed(2)}\n\n`;
  });

  const totalEl = document.getElementById('totalAmount');
  const totalTexto = totalEl ? totalEl.textContent : '0.00';
  
  mensaje += `*TOTAL ESTIMADO: ${totalTexto}*`;

  const numeroTelefono = "18096821075"; // Tu número
  const url = `https://wa.me/${numeroTelefono}?text=${encodeURIComponent(mensaje)}`;
  
  window.open(url, '_blank');
}

// ============================================
// 🔔 NOTIFICACIONES TOAST
// ============================================

function mostrarNotificacion(mensaje, tipo = 'success') {
  // Crear contenedor si no existe
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  // Iconos según tipo
  const iconos = {
    success: 'circle-check',
    error: 'circle-x',
    warning: 'alert-triangle',
    info: 'info-circle'
  };

  const toast = document.createElement('div');
  toast.className = `toast ${tipo}`;
  toast.innerHTML = `
    <span class="toast-icon">${window.servigacoIcon(iconos[tipo] || iconos.info)}</span>
    <span class="toast-message">${window.servigacoReplaceIconGlyphs(mensaje)}</span>
  `;

  container.appendChild(toast);

  // Eliminar después de 3 segundos
  setTimeout(() => {
    toast.style.animation = 'toastFadeOut 0.4s forwards';
    setTimeout(() => toast.remove(), 400);
  }, 3000);
}

// ============================================
// ☁️ FIREBASE DATABASE LOGS
// ============================================

function registrarLogVenta(datos, accion = 'guardar') {
  try {
    db.ref("ventas_log").push({
      ...datos,
      accion: accion,
      timestamp: firebase.database.ServerValue.TIMESTAMP
    });
  } catch (e) {
    console.error("Error guardando log de venta:", e);
  }
}

// ============================================
// �🚀 INICIALIZACIÓN
// ============================================

document.addEventListener('DOMContentLoaded', () => {
  if (window.location.protocol === 'file:') {
    alert("ATENCIÓN: Estás abriendo el archivo directamente (file://).\n\nPara que la generación de PDF funcione, debes usar el servidor local.\n\nEjecuta 'node server.js' y abre http://localhost:3000");
  }

  marcarPaginaActiva();
  inicializarEventListeners();
  inicializarSeguridad(); // ← Iniciar listener de Auth
  inicializarPrecioTiempoReal(); // ← Agregado
  inicializarPreciosBooklet();      // ← BOOKLET: Cargar precios desde Firebase
  inicializarEventListenersBooklet(); // ← BOOKLET: Registrar event listeners
  const btnImprimir = document.getElementById('btnImprimirCotizacion');
  if (btnImprimir) btnImprimir.addEventListener('click', imprimirCotizacion);
  const btnGenPDF = document.getElementById('generarPDF');
  if (btnGenPDF) btnGenPDF.addEventListener('click', descargarPDFCotizacion);
});

window.probarConexionFirebase = async function() {
  try {
    const testRef = db.ref(".info/connected");
    const snap = await testRef.once("value");
    if (snap.val() !== true) {
      alert("Sin conexión activa con Firebase Realtime Database.");
      return;
    }

    const writeRef = db.ref("diagnostico/prueba_" + Date.now());
    await writeRef.set({ prueba: "exitosa", fecha: new Date().toISOString() });
    await writeRef.remove();

    alert("Conexión verificada correctamente con Firebase Realtime Database.");
  } catch (e) {
    console.error("Error de conexión Firebase:", e);
    alert("ERROR DE CONEXIÓN: " + e.message);
  }
};

// ============================================
// 🔐 LÓGICA DE AUTENTICACIÓN Y SEGURIDAD
// ============================================

function inicializarSeguridad() {
  if (!auth) return;
  auth.onAuthStateChanged(user => {
    actualizarIconoAuth(user);
    // Si la seguridad está activa, ocultamos cosas automáticamente
    if (ACTIVAR_SEGURIDAD && !user) {
      // Opcional: Ocultar botones sensibles visualmente si se desea
      // document.getElementById('btnVerFacturas').style.display = 'none';
    }
  });
}

function verificarPermisoAdmin() {
  // 1. Si el interruptor está apagado, DEJAR PASAR A TODOS
  if (!ACTIVAR_SEGURIDAD) return true;

  // 2. Si está encendido, verificar usuario real
  const user = auth ? auth.currentUser : null;
  if (user) {
    return true; // Tiene permiso
  } else {
    // No tiene permiso, mostrar login
    document.getElementById('modalLogin').classList.remove('hidden');
    mostrarNotificacion('🔒 Acceso restringido a personal autorizado', 'warning');
    return false;
  }
}

function manejarClickAuth() {
  const user = auth ? auth.currentUser : null;
  if (user) {
    // 🛑 Confirmación de seguridad antes de salir
    if (!confirm("¿Estás seguro de que deseas cerrar la sesión?")) return;

    // Si está logueado, cerrar sesión
    auth.signOut().then(() => {
      mostrarNotificacion('Sesión cerrada', 'info');
      if (ACTIVAR_SEGURIDAD) {
        // Cerrar modales protegidos si están abiertos
        document.getElementById('modalFacturacion').classList.add('hidden');
        document.getElementById('modalFacturasEmitidas').classList.add('hidden');
      }
    });
  } else {
    // Si no, abrir modal login
    document.getElementById('modalLogin').classList.remove('hidden');
  }
}

function actualizarIconoAuth(user) {
  const btn = document.getElementById('btnAuthNav');
  if (!btn) return;

  if (user) {
    const nombreUsuario = user.email ? user.email.split('@')[0] : 'Usuario';
    // Botón rojo explícito con texto "Salir" y el nombre del usuario
    btn.innerHTML = `<span class="mr-1 text-lg">${window.servigacoIcon('logout')}</span><span class="font-bold">Salir (${nombreUsuario})</span>`;
    btn.className = "flex items-center text-white bg-red-600 hover:bg-red-700 focus:ring-4 focus:ring-red-300 font-medium rounded-lg text-sm px-3 py-2 mr-2 transition-all shadow-md";
    btn.title = "Cerrar Sesión";
  } else {
    // Estado original (Candado gris discreto)
    btn.innerHTML = `<span id="iconAuth">${window.servigacoIcon('lock')}</span>`;
    btn.className = "text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700 focus:outline-none rounded-lg text-sm p-2.5 mr-1 transition-all";
    btn.title = "Acceso Empleados";
  }
}

async function procesarLogin(e) {
  e.preventDefault();
  const usuario = document.getElementById('usuarioLogin').value.trim();
  const pass = document.getElementById('passwordLogin').value;

  const email = `${usuario}@servigaco.com`;

  try {
    await auth.signInWithEmailAndPassword(email, pass);
    document.getElementById('modalLogin').classList.add('hidden');
    mostrarNotificacion('Sesión iniciada', 'success');
    document.getElementById('formLogin').reset();
  } catch (error) {
    console.error(error);
    mostrarNotificacion('❌ Error: Credenciales incorrectas', 'error');
  }
}

// ============================================
// 🎵 EFECTOS DE SONIDO
// ============================================
function reproducirSonidoExito() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.connect(gain);
    gain.connect(ctx.destination);

    // Un "ding" suave y agradable (Onda Senoidal)
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, ctx.currentTime); // Nota Do (C5)
    osc.frequency.exponentialRampToValueAtTime(1046.5, ctx.currentTime + 0.1); // Sube a Do (C6) rápidamente

    gain.gain.setValueAtTime(0.05, ctx.currentTime); // Volumen suave (5%)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.5); // Desvanecimiento lento (Fade out)

    osc.start();
    osc.stop(ctx.currentTime + 1.5);
  } catch (e) {
    console.warn("Audio no soportado o bloqueado:", e);
  }
}

// ============================================
// 📄 MÓDULO: CÁLCULO DE HOJAS
// ============================================

/**
 * Abre el modal de cálculo de hojas y ejecuta un primer cálculo
 */
function abrirModalCalculoHojas() {
  const modal = document.getElementById('modalCalculoHojas');
  if(modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    calcularHojas(); // Calcular valores por defecto al abrir
  }
}

/**
 * Cierra el modal de cálculo de hojas
 */
function cerrarModalCalculoHojas() {
  const modal = document.getElementById('modalCalculoHojas');
  if(modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

/**
 * Lógica principal para calcular el consumo de papel
 * Se actualiza automáticamente al cambiar datos
 */
let calcHojasLibros = [];

function renderLibrosCalculoHojas() {
  const listEl = document.getElementById('calcHojasLibrosList');
  if (!listEl) return;
  if (!calcHojasLibros.length) {
    listEl.classList.add('hidden');
    listEl.innerHTML = '';
    return;
  }
  listEl.classList.remove('hidden');
  listEl.innerHTML = calcHojasLibros.map((libro, idx) => `
    <div class="flex items-center justify-between gap-2 p-2 rounded-lg bg-gray-50 dark:bg-gray-700/60 border border-gray-200 dark:border-gray-600 text-xs">
      <span class="truncate font-semibold text-gray-700 dark:text-gray-200 flex-1" title="${libro.nombre}">${libro.nombre} (${libro.paginas} págs)</span>
      <label class="flex items-center gap-1 text-gray-500 dark:text-gray-300 shrink-0">
        Copias:
        <input type="number" min="1" value="${libro.copias}" onchange="actualizarCopiasLibroHojas(${idx}, this.value)" oninput="actualizarCopiasLibroHojas(${idx}, this.value)" class="w-16 px-2 py-1 rounded border border-gray-300 dark:border-gray-500 bg-white dark:bg-gray-800 text-center font-bold">
      </label>
      <button type="button" onclick="eliminarLibroCalculoHojas(${idx})" title="Eliminar archivo" aria-label="Eliminar ${libro.nombre}" class="px-2 py-1 rounded bg-red-100 hover:bg-red-200 dark:bg-red-900/40 dark:hover:bg-red-900/70 text-red-600 dark:text-red-300 font-bold shrink-0">&times;</button>
    </div>
  `).join('');
}

function limpiarCalculoHojas() {
  calcHojasLibros = [];
  const paginasInput = document.getElementById('calcHojasPaginas');
  const copiasInput = document.getElementById('calcHojasCopias');
  const fileInput = document.getElementById('calcHojasPdfFiles');
  const statusEl = document.getElementById('calcHojasPdfStatus');
  if (paginasInput) paginasInput.value = '';
  if (copiasInput) copiasInput.value = '1';
  if (fileInput) fileInput.value = '';
  if (statusEl) statusEl.textContent = '';
  renderLibrosCalculoHojas();
  calcularHojas();
}

function eliminarLibroCalculoHojas(idx) {
  calcHojasLibros.splice(idx, 1);
  const paginasInput = document.getElementById('calcHojasPaginas');
  const statusEl = document.getElementById('calcHojasPdfStatus');
  const totalPaginas = calcHojasLibros.reduce((sum, l) => sum + l.paginas, 0);
  if (paginasInput) paginasInput.value = totalPaginas || '';
  if (statusEl) {
    statusEl.textContent = calcHojasLibros.length
      ? `${calcHojasLibros.length} libro(s) cargados (${totalPaginas} págs base). Ajusta las copias por libro:`
      : '';
  }
  renderLibrosCalculoHojas();
  calcularHojas();
}

function actualizarCopiasLibroHojas(idx, valor) {
  if (!calcHojasLibros[idx]) return;
  calcHojasLibros[idx].copias = Math.max(1, parseInt(valor) || 1);
  calcularHojas();
}

async function cargarPdfsEnCalculoHojas(fileList) {
  const files = Array.from(fileList || []);
  const statusEl = document.getElementById('calcHojasPdfStatus');
  const paginasInput = document.getElementById('calcHojasPaginas');
  if (!files.length || !paginasInput) return;

  if (statusEl) statusEl.textContent = `Leyendo ${files.length} PDF(s)...`;
  try {
    if (!window.pdfjsLib) {
      await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
        s.onload = resolve;
        s.onerror = () => reject(new Error('No se pudo cargar pdf.js'));
        document.head.appendChild(s);
      });
    }
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

    const copiasDefault = Math.max(1, parseInt(document.getElementById('calcHojasCopias')?.value) || 1);
    calcHojasLibros = [];
    let totalPaginas = 0;
    for (const file of files) {
      const buffer = await file.arrayBuffer();
      const pdf = await window.pdfjsLib.getDocument({ data: buffer }).promise;
      calcHojasLibros.push({ nombre: file.name, paginas: pdf.numPages, copias: copiasDefault });
      totalPaginas += pdf.numPages;
    }

    paginasInput.value = totalPaginas;
    if (statusEl) statusEl.textContent = `${files.length} libro(s) cargados (${totalPaginas} págs base). Ajusta las copias por libro:`;
    renderLibrosCalculoHojas();
    calcularHojas();
  } catch (err) {
    if (statusEl) statusEl.textContent = 'No se pudieron leer los PDF(s).';
    console.error('[CalculoHojas PDF]', err);
  }
}

function calcularHojas() {
  const tipo = document.getElementById('calcHojasTipo')?.value || 'doble_cara';
  const paginas = parseInt(document.getElementById('calcHojasPaginas')?.value) || 0;
  const copias = Math.max(1, parseInt(document.getElementById('calcHojasCopias')?.value) || 1);
  const hojasResma = Math.max(1, parseInt(document.getElementById('calcMatHojasResma')?.value) || 500);
  const desperdicioPct = Math.max(0, parseFloat(document.getElementById('calcMatDesperdicio')?.value) || 0);

  let hojasPorCopia = 0;
  let hojasBase = 0;
  let totalCopiasLibros = 0;

  const calcHojasLibro = (pags) => {
    if (tipo === 'una_cara') return pags;
    if (tipo === 'doble_cara') return Math.ceil(pags / 2);
    return Math.ceil(pags / 4);
  };

  if (calcHojasLibros.length > 0) {
    calcHojasLibros.forEach((libro) => {
      const h = calcHojasLibro(libro.paginas);
      hojasPorCopia += h;
      hojasBase += h * libro.copias;
      totalCopiasLibros += libro.copias;
    });
  } else {
    hojasPorCopia = calcHojasLibro(paginas);
    hojasBase = hojasPorCopia * copias;
    totalCopiasLibros = copias;
  }
  const hojasTotales = Math.ceil(hojasBase * (1 + desperdicioPct / 100));
  const remasExactas = hojasTotales / hojasResma;
  const remasNecesarias = Math.ceil(remasExactas);
  const cajasExactas = hojasTotales / (hojasResma * 10);
  const cajasNecesarias = Math.ceil(cajasExactas);

  if (document.getElementById('resHojasCopia')) {
    document.getElementById('resHojasCopia').textContent = hojasPorCopia.toLocaleString();
    document.getElementById('resHojasTotales').textContent = hojasTotales.toLocaleString();
    document.getElementById('resRemasExactas').textContent = remasExactas.toFixed(2);
    document.getElementById('resRemasNecesarias').textContent = remasNecesarias.toLocaleString();
    document.getElementById('resCajasExactas').textContent = cajasExactas.toFixed(2);
    document.getElementById('resCajasNecesarias').textContent = cajasNecesarias.toLocaleString();
  }

  // Plásticos y Espirales
  const plasticoModo = document.getElementById('calcMatPlasticoModo')?.value || 'mismo';
  const coloresWrap = document.getElementById('calcMatColoresWrap');
  if (coloresWrap) coloresWrap.classList.toggle('hidden', plasticoModo !== 'distinto');

  const fundaSize = parseInt(document.getElementById('calcMatPlasticoFunda')?.value) || 100;
  const espiralPaqSize = parseInt(document.getElementById('calcMatEspiralPaquete')?.value) || 100;
  const detalleEl = document.getElementById('resMaterialesDetalle');
  if (!detalleEl) return;

  const ESPIRALES = [
    { label: '1/4" (6 mm)', max: 25 },
    { label: '5/16" (8 mm)', max: 45 },
    { label: '3/8" (10 mm)', max: 65 },
    { label: '7/16" (11 mm)', max: 80 },
    { label: '1/2" (12 mm)', max: 95 },
    { label: '9/16" (14 mm)', max: 115 },
    { label: '5/8" (16 mm)', max: 135 },
    { label: '3/4" (19 mm)', max: 160 },
    { label: '7/8" (22 mm)', max: 190 },
    { label: '1" (25 mm)', max: 220 },
    { label: '1-1/8" (28 mm)', max: 250 },
    { label: '1-1/4" (32 mm)', max: 280 },
    { label: '1-1/2" (38 mm)', max: 340 },
    { label: '1-3/4" (44 mm)', max: 400 },
    { label: '2" (50 mm)', max: 450 }
  ];
  const medidaManual = document.getElementById('calcMatEspiralMedida')?.value || 'auto';
  const getEspiralConMargen = (hojas) => {
    if (medidaManual !== 'auto') {
      return { label: medidaManual };
    }
    const idx = ESPIRALES.findIndex(e => hojas <= e.max);
    if (idx === -1) return ESPIRALES[ESPIRALES.length - 1];
    const nextIdx = Math.min(ESPIRALES.length - 1, idx + 1);
    return ESPIRALES[nextIdx];
  };

  const copiasMateriales = totalCopiasLibros;
  const espiralElegido = getEspiralConMargen(hojasPorCopia);
  const espiralesPaquetes = Math.ceil(copiasMateriales / espiralPaqSize);
  const sobranteEspiral = (espiralesPaquetes * espiralPaqSize) - copiasMateriales;

  let html = '';
  if (paginas > 0) {
    const sobranteHojas = (remasNecesarias * hojasResma) - hojasTotales;
    html += `<div><strong>Papel:</strong> ${remasNecesarias} resma(s) de ${hojasResma} hojas (sobran ${sobranteHojas.toLocaleString()} hojas).</div>`;
  }

  const pColor = (document.getElementById('calcMatColorPortada')?.value || 'Portada').trim();
  const cColor = (document.getElementById('calcMatColorContra')?.value || 'Contraportada').trim();

  if (calcHojasLibros.length > 0) {
    const gruposEspiral = {};
    const plasticosPorColor = {};
    let detalleLibrosHtml = '<div class="mt-2 pt-2 border-t border-blue-200 dark:border-blue-800 space-y-1"><strong>Detalle por libro:</strong>';

    calcHojasLibros.forEach((libro) => {
      const h = calcHojasLibro(libro.paginas);
      const esp = getEspiralConMargen(h);
      gruposEspiral[esp.label] = (gruposEspiral[esp.label] || 0) + libro.copias;

      let plastTxt = 'Sin plásticos';
      if (plasticoModo === 'mismo') {
        const cant = libro.copias * 2;
        plasticosPorColor['Mismo color'] = (plasticosPorColor['Mismo color'] || 0) + cant;
        plastTxt = `${cant} láminas (mismo color)`;
      } else if (plasticoModo === 'distinto') {
        plasticosPorColor[pColor] = (plasticosPorColor[pColor] || 0) + libro.copias;
        plasticosPorColor[cColor] = (plasticosPorColor[cColor] || 0) + libro.copias;
        plastTxt = `${libro.copias} ${pColor} + ${libro.copias} ${cColor}`;
      }

      detalleLibrosHtml += `<div class="pl-2">• <strong>${libro.nombre}</strong> (${libro.copias} cop., ${h} h/cop): Espiral <strong>${esp.label}</strong> | Plásticos: ${plastTxt}</div>`;
    });
    detalleLibrosHtml += '</div>';

    Object.entries(plasticosPorColor).forEach(([color, cant]) => {
      const fundas = Math.ceil(cant / fundaSize);
      const sobra = (fundas * fundaSize) - cant;
      html += `<div><strong>Plástico ${color}:</strong> ${cant} láminas → <strong>${fundas} funda(s)</strong> de ${fundaSize} (sobran ${sobra}).</div>`;
    });

    Object.entries(gruposEspiral).forEach(([medida, cant]) => {
      const paq = Math.ceil(cant / espiralPaqSize);
      const sobra = (paq * espiralPaqSize) - cant;
      html += `<div><strong>Espiral ${medida} (con margen):</strong> ${cant} unidad(es) → <strong>${paq} paquete(s)</strong> de ${espiralPaqSize} (sobran ${sobra}).</div>`;
    });

    html += detalleLibrosHtml;
  } else {
    if (plasticoModo === 'mismo') {
      const laminas = copiasMateriales * 2;
      const fundas = Math.ceil(laminas / fundaSize);
      html += `<div><strong>Plásticos:</strong> ${laminas} láminas → <strong>${fundas} funda(s)</strong> de ${fundaSize} (sobran ${(fundas * fundaSize) - laminas}).</div>`;
    } else if (plasticoModo === 'distinto') {
      const fundasCada = Math.ceil(copiasMateriales / fundaSize);
      const sobraCada = (fundasCada * fundaSize) - copiasMateriales;
      html += `<div><strong>Plástico ${pColor}:</strong> ${copiasMateriales} láminas → <strong>${fundasCada} funda(s)</strong> de ${fundaSize} (sobran ${sobraCada}).</div>`;
      html += `<div><strong>Plástico ${cColor}:</strong> ${copiasMateriales} láminas → <strong>${fundasCada} funda(s)</strong> de ${fundaSize} (sobran ${sobraCada}).</div>`;
    }
    if (paginas > 0) {
      html += `<div><strong>Espiral recomendado ${espiralElegido.label} (con margen):</strong> ${copiasMateriales} unidad(es) → <strong>${espiralesPaquetes} paquete(s)</strong> de ${espiralPaqSize} (sobran ${sobranteEspiral}).</div>`;
    }
  }
  detalleEl.innerHTML = html || '<div class="opacity-70">Ingresa páginas y copias para ver el desglose de materiales.</div>';
}


// ============================================
// 📖 MÓDULO: BOOKLET / FOLLETO
// ============================================

/**
 * Precios del booklet con valores por defecto.
 * Se actualizan en tiempo real desde el catálogo compartido.
 */
let preciosBooklet = window.ServigacoPricing.get().booklet;
window.ServigacoPricing.onChange(aplicarCatalogoPreciosGeneral);

/**
 * Carga y escucha en tiempo real los precios del booklet desde Firebase.
 * Si el nodo no existe, se usan los valores por defecto definidos arriba.
 */
function inicializarPreciosBooklet() {
  preciosBooklet = window.ServigacoPricing.get().booklet;
  actualizarEtiquetasPreciosBooklet();
  actualizarResumenBooklet();
}

/**
 * Actualiza los textos de precio que se muestran junto a cada opción del form.
 */
function actualizarEtiquetasPreciosBooklet() {
  const pBondBN = preciosBooklet.bond?.bn ?? preciosBooklet.bondBN ?? 5;
  const pBondColor = preciosBooklet.bond?.color ?? preciosBooklet.bondColor ?? 15;
  const pHiloBN = preciosBooklet.hilo?.bn ?? 8;
  const pHiloColor = preciosBooklet.hilo?.color ?? 18;
  const pSatinado = preciosBooklet.satinado ?? 30;

  const labelBond = document.getElementById('bookletPrecioBondLabel');
  const labelHilo = document.getElementById('bookletPrecioHiloLabel');
  const labelSatinado = document.getElementById('bookletPrecioSatinadoLabel');

  if (labelBond) labelBond.textContent = `B/N: RD$${pBondBN.toFixed(2)} · Color: RD$${pBondColor.toFixed(2)} / hoja`;
  if (labelHilo) labelHilo.textContent = `B/N: RD$${pHiloBN.toFixed(2)} · Color: RD$${pHiloColor.toFixed(2)} / hoja`;
  if (labelSatinado) labelSatinado.textContent = `Tarifa única: RD$${pSatinado.toFixed(2)} / hoja`;

  // Etiquetas de empastado
  const pGrapado = preciosBooklet.empastado?.grapado ?? 0;
  const pCartonite = preciosBooklet.empastado?.cartonite ?? preciosBooklet.cartonite ?? 150;
  const pTapaBlanda = preciosBooklet.empastado?.tapa_blanda ?? 350;
  const pTapaDura = preciosBooklet.empastado?.tapa_dura ?? 500;
  const pVinyl = preciosBooklet.empastado?.vinyl ?? 950;

  const labelGrapado = document.getElementById('bookletPrecioGrapadoLabel');
  const labelCartonite = document.getElementById('bookletPrecioCartoniteLabel');
  const labelTapaBlanda = document.getElementById('bookletPrecioTapaBlandaLabel');
  const labelTapaDura = document.getElementById('bookletPrecioTapaDuraLabel');
  const labelVinyl = document.getElementById('bookletPrecioVinylLabel');

  if (labelGrapado) labelGrapado.textContent = `RD$${pGrapado.toFixed(2)} (Folleto)`;
  if (labelCartonite) labelCartonite.textContent = `+RD$${pCartonite.toFixed(2)}`;
  if (labelTapaBlanda) labelTapaBlanda.textContent = `+RD$${pTapaBlanda.toFixed(2)}`;
  if (labelTapaDura) labelTapaDura.textContent = `+RD$${pTapaDura.toFixed(2)}`;
  if (labelVinyl) labelVinyl.textContent = `+RD$${pVinyl.toFixed(2)}`;
}

/**
 * Calcula el costo del booklet diferenciando páginas B/N y Color y devuelve un objeto con el desglose.
 * @returns {Object|null} Objeto con el desglose o null si los datos son inválidos.
 */
function calcularBooklet() {
  const bnVal    = document.getElementById('bookletPaginasBN')?.value?.trim();
  const colorVal = document.getElementById('bookletPaginasColor')?.value?.trim();
  const paginasBN    = bnVal ? Math.max(0, parseInt(bnVal, 10) || 0) : 0;
  const paginasColor = colorVal ? Math.max(0, parseInt(colorVal, 10) || 0) : 0;
  const paginas      = paginasBN + paginasColor;

  const papel         = document.querySelector('input[name="bookletPapel"]:checked')?.value || 'bond';
  const tipoEmpastado = document.querySelector('input[name="bookletEmpastado"]:checked')?.value || 'grapado';
  const ejemplaresVal = document.getElementById('bookletEjemplares')?.value?.trim();
  const ejemplares    = ejemplaresVal ? Math.max(1, parseInt(ejemplaresVal, 10) || 1) : 1;

  if (!paginas || paginas < 1) return null;
  if (!ejemplares || ejemplares < 1) return null;

  // Hojas físicas = páginas ÷ 2 (redondeado hacia arriba)
  const hojasFisicas = Math.ceil(paginas / 2);
  const hojasColor   = Math.min(hojasFisicas, Math.ceil(paginasColor / 2));
  const hojasBN      = Math.max(0, hojasFisicas - hojasColor);

  // Precios por hoja según papel
  let precioHojaBN = 0;
  let precioHojaColor = 0;
  if (papel === 'satinado') {
    const pSat = preciosBooklet.satinado ?? 30;
    precioHojaBN = pSat;
    precioHojaColor = pSat;
  } else if (papel === 'hilo') {
    precioHojaBN = preciosBooklet.hilo?.bn ?? 8;
    precioHojaColor = preciosBooklet.hilo?.color ?? 18;
  } else {
    precioHojaBN = preciosBooklet.bond?.bn ?? preciosBooklet.bondBN ?? 5;
    precioHojaColor = preciosBooklet.bond?.color ?? preciosBooklet.bondColor ?? 15;
  }

  const costoBN = hojasBN * precioHojaBN;
  const costoColor = hojasColor * precioHojaColor;
  const costoInterior = papel === 'satinado'
    ? hojasFisicas * precioHojaBN
    : costoBN + costoColor;

  // Precios de empastado
  const preciosEmpastadoMap = {
    grapado: preciosBooklet.empastado?.grapado ?? 0,
    cartonite: preciosBooklet.empastado?.cartonite ?? preciosBooklet.cartonite ?? 150,
    tapa_blanda: preciosBooklet.empastado?.tapa_blanda ?? 350,
    tapa_dura: preciosBooklet.empastado?.tapa_dura ?? 500,
    vinyl: preciosBooklet.empastado?.vinyl ?? 950
  };

  const costoEmpastado = preciosEmpastadoMap[tipoEmpastado] ?? 0;

  // Costo por ejemplar y total
  const costoEjemplar = costoInterior + costoEmpastado;
  const costoTotal    = costoEjemplar * ejemplares;

  return {
    paginas,
    paginasBN,
    paginasColor,
    hojasFisicas,
    hojasBN,
    hojasColor,
    papel,
    precioHojaBN,
    precioHojaColor,
    costoBN,
    costoColor,
    costoInterior,
    tipoEmpastado,
    costoEmpastado,
    ejemplares,
    costoEjemplar,
    costoTotal
  };
}

/**
 * Actualiza el panel de desglose/resumen en tiempo real mientras el usuario escribe.
 */
function actualizarResumenBooklet() {
  const resumenDiv     = document.getElementById('resumenBooklet');
  const resumenContent = document.getElementById('resumenBookletContent');
  const totalDisplay   = document.getElementById('bookletTotalDisplay');
  const infoEl         = document.getElementById('bookletPaginasInfo');

  if (!resumenDiv) return;

  const datos = calcularBooklet();

  if (!datos) {
    resumenDiv.style.display = 'none';
    if (infoEl) infoEl.textContent = 'Si el total de páginas es impar, se redondea hacia arriba automáticamente al convertir a hojas físicas.';
    return;
  }

  resumenDiv.style.display = 'block';
  if (infoEl) {
    infoEl.textContent = `Total: ${datos.paginas} páginas → ${datos.hojasFisicas} hojas físicas (${datos.hojasBN} B/N + ${datos.hojasColor} Color)`;
  }

  const icon = (name) => typeof window.servigacoIcon === 'function' ? window.servigacoIcon(name) : '';
  const papelNombres = {
    bond: 'Papel Bond (20)',
    hilo: 'Papel Hilo (20)',
    satinado: 'Papel Satinado'
  };
  const empastadoNombres = {
    grapado: 'Grapado simple (folleto)',
    cartonite: 'Portada en Cartonite',
    tapa_blanda: 'Tapa Blanda',
    tapa_dura: 'Tapa Dura',
    vinyl: 'Vinyl (Vinil)'
  };

  const papelTexto = papelNombres[datos.papel] || datos.papel;
  const empastadoTexto = empastadoNombres[datos.tipoEmpastado] || datos.tipoEmpastado;

  let desglosePags = [];
  if (datos.paginasBN > 0) desglosePags.push(`${datos.paginasBN} B/N`);
  if (datos.paginasColor > 0) desglosePags.push(`${datos.paginasColor} Color`);

  let html = `
    <div class="flex justify-between items-center py-1 border-b border-amber-100">
      <span class="text-gray-600">${icon('file-text')} Páginas del documento</span>
      <span class="font-bold text-gray-800">${datos.paginas} páginas (${desglosePags.join(' + ')})</span>
    </div>
    <div class="flex justify-between items-center py-1 border-b border-amber-100">
      <span class="text-gray-600">${icon('calculator')} Conversión a hojas físicas</span>
      <span class="font-bold text-gray-800">${datos.paginas} ÷ 2 = <strong class="text-blue-600">${datos.hojasFisicas} hojas</strong></span>
    </div>`;

  if (datos.papel === 'satinado') {
    html += `
    <div class="flex justify-between items-center py-1 border-b border-amber-100">
      <span class="text-gray-600">${icon('palette')} ${papelTexto} (Tarifa única)</span>
      <span class="font-bold text-gray-800">${datos.hojasFisicas} × RD$${datos.precioHojaBN.toFixed(2)} = <strong>RD$${datos.costoInterior.toFixed(2)}</strong></span>
    </div>`;
  } else {
    if (datos.hojasBN > 0) {
      html += `
      <div class="flex justify-between items-center py-1 border-b border-amber-100">
        <span class="text-gray-600">${icon('contrast-2')} ${papelTexto} — Hojas B/N</span>
        <span class="font-bold text-gray-800">${datos.hojasBN} × RD$${datos.precioHojaBN.toFixed(2)} = <strong>RD$${datos.costoBN.toFixed(2)}</strong></span>
      </div>`;
    }
    if (datos.hojasColor > 0) {
      html += `
      <div class="flex justify-between items-center py-1 border-b border-amber-100">
        <span class="text-gray-600">${icon('palette')} ${papelTexto} — Hojas Color</span>
        <span class="font-bold text-green-700">${datos.hojasColor} × RD$${datos.precioHojaColor.toFixed(2)} = <strong>RD$${datos.costoColor.toFixed(2)}</strong></span>
      </div>`;
    }
  }

  html += `
    <div class="flex justify-between items-center py-1 border-b border-amber-100">
      <span class="text-gray-600">${icon('book')} Encuadernado: ${empastadoTexto}</span>
      <span class="font-bold ${datos.costoEmpastado > 0 ? 'text-orange-600' : 'text-gray-500'}">
        ${datos.costoEmpastado > 0 ? '+ RD$' + datos.costoEmpastado.toFixed(2) : 'RD$0.00 (Incluido)'}
      </span>
    </div>
    <div class="flex justify-between items-center py-1 border-b border-amber-100">
      <span class="text-gray-600">${icon('currency-dollar')} Costo por ejemplar</span>
      <span class="font-bold text-gray-800">RD$${datos.costoEjemplar.toFixed(2)}</span>
    </div>
    <div class="flex justify-between items-center py-1">
      <span class="text-gray-600">${icon('book-2')} Cantidad de ejemplares</span>
      <span class="font-bold text-gray-800">${datos.ejemplares} ejemplar(es)</span>
    </div>`;

  resumenContent.innerHTML = html;
  if (totalDisplay) totalDisplay.textContent = `RD$${datos.costoTotal.toFixed(2)}`;
}

/**
 * Agrega el booklet calculado a la cotización.
 */
function agregarBooklet() {
  const datos = calcularBooklet();

  if (!datos) {
    mostrarNotificacion('Ingresa una cantidad de páginas válida (B/N o Color)', 'error');
    return;
  }
  if (datos.paginas < 2) {
    mostrarNotificacion('El booklet debe tener al menos 2 páginas', 'error');
    return;
  }
  if (datos.ejemplares < 1) {
    mostrarNotificacion('La cantidad de ejemplares debe ser al menos 1', 'error');
    return;
  }
  if (datos.costoTotal <= 0) {
    mostrarNotificacion('No se pudo calcular el precio. Revise los datos.', 'error');
    return;
  }

  const papelNombres = {
    bond: 'Papel Bond (20)',
    hilo: 'Papel Hilo (20)',
    satinado: 'Papel Satinado'
  };
  const empastadoNombres = {
    grapado: 'Grapado simple (folleto)',
    cartonite: 'Portada en Cartonite',
    tapa_blanda: 'Tapa Blanda',
    tapa_dura: 'Tapa Dura',
    vinyl: 'Vinyl (Vinil)'
  };

  const papelTexto = papelNombres[datos.papel] || datos.papel;
  const empTexto = empastadoNombres[datos.tipoEmpastado] || datos.tipoEmpastado;

  let tipoInteriorResumen = '';
  if (datos.papel === 'satinado') {
    tipoInteriorResumen = 'Tarifa única';
  } else if (datos.paginasBN > 0 && datos.paginasColor > 0) {
    tipoInteriorResumen = `Mixto (${datos.paginasBN} B/N + ${datos.paginasColor} Color)`;
  } else if (datos.paginasColor > 0) {
    tipoInteriorResumen = `Color (${datos.paginasColor} págs.)`;
  } else {
    tipoInteriorResumen = `B/N (${datos.paginasBN} págs.)`;
  }

  const partesInterior = [];
  if (datos.papel === 'satinado') {
    partesInterior.push(`${datos.hojasFisicas} hojas × RD$${datos.precioHojaBN.toFixed(2)}`);
  } else {
    if (datos.hojasBN > 0) partesInterior.push(`${datos.hojasBN} hojas B/N × RD$${datos.precioHojaBN.toFixed(2)}`);
    if (datos.hojasColor > 0) partesInterior.push(`${datos.hojasColor} hojas Color × RD$${datos.precioHojaColor.toFixed(2)}`);
  }

  const desglose = datos.costoEmpastado > 0
    ? `${partesInterior.join(' + ')} + ${empTexto} RD$${datos.costoEmpastado.toFixed(2)}`
    : partesInterior.join(' + ');

  let descripcion = `${datos.paginas} páginas · ${datos.hojasFisicas} hojas físicas · ${papelTexto} · ${tipoInteriorResumen}`;
  descripcion += `\nEncuadernado: ${empTexto}`;
  if (datos.ejemplares > 1) {
    descripcion += `\nCosto por ejemplar: RD$${datos.costoEjemplar.toFixed(2)}`;
  }
  descripcion += `\n[${desglose}]`;

  agregarACotizacion({
    nombre: 'Booklet / Folleto',
    descripcion: descripcion,
    cantidad: datos.ejemplares,
    precioUnitario: datos.costoEjemplar,
    precio: datos.costoTotal,
    datosPrecio: {
      tipo: 'booklet',
      paginas: datos.paginas,
      paginasBN: datos.paginasBN,
      paginasColor: datos.paginasColor,
      hojasFisicas: datos.hojasFisicas,
      hojasBN: datos.hojasBN,
      hojasColor: datos.hojasColor,
      papel: datos.papel,
      tipoEmpastado: datos.tipoEmpastado,
      precioHojaBN: datos.precioHojaBN,
      precioHojaColor: datos.precioHojaColor,
      costoEmpastado: datos.costoEmpastado
    }
  });

  // Limpiar formulario
  limpiarFormulario('formBooklet');
  const resumenDiv = document.getElementById('resumenBooklet');
  if (resumenDiv) resumenDiv.style.display = 'none';
}

/**
 * Inicializa los event listeners del formulario del booklet para el resumen en tiempo real.
 */
function inicializarEventListenersBooklet() {
  const camposBooklet = ['bookletPaginasBN', 'bookletPaginasColor', 'bookletEjemplares'];
  camposBooklet.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input',  actualizarResumenBooklet);
      el.addEventListener('change', actualizarResumenBooklet);
    }
  });

  // Event listeners para los radio buttons de tipo de papel
  document.querySelectorAll('input[name="bookletPapel"]').forEach(radio => {
    radio.addEventListener('change', () => {
      actualizarEtiquetasPreciosBooklet();
      actualizarResumenBooklet();
    });
  });

  // Event listeners para los radio buttons de empastado
  document.querySelectorAll('input[name="bookletEmpastado"]').forEach(radio => {
    radio.addEventListener('change', actualizarResumenBooklet);
  });
}


// ============================================
// 🎨 SELECTOR PERSONALIZADO PREMIUM SERVIGACO
// ============================================
function inicializarCustomSelect(config = {}) {
  const nativeSelectId = config.selectId || 'tipoServicio';
  const nativeSelect = document.getElementById(nativeSelectId);
  const wrapper = document.getElementById('sgSelectWrapper');
  const trigger = document.getElementById('sgTrigger');
  const triggerTitle = document.getElementById('sgTriggerTitle');
  const triggerDesc = document.getElementById('sgTriggerDesc');
  const triggerIconBox = document.getElementById('sgTriggerIconBox');
  const dropdown = document.getElementById('sgDropdown');
  const searchInput = document.getElementById('sgSearchInput');
  const optionsList = document.getElementById('sgDropdownList');
  if (!nativeSelect || !wrapper || !trigger || !dropdown || !optionsList) return;

  const getOptions = () => Array.from(optionsList.querySelectorAll('.sg-option'));
  const noResults = document.getElementById('sgNoResults');
  let highlightedIndex = -1;

  function abrirDropdown() {
    wrapper.classList.add('sg-open');
    trigger.setAttribute('aria-expanded', 'true');
    dropdown.setAttribute('aria-hidden', 'false');
    if (optionsList) optionsList.scrollTop = 0;
    searchInput.value = '';
    filtrarOpciones('');
    setTimeout(() => searchInput.focus(), 60);
    const selectedIndex = getVisibleOptions().findIndex(op => op.getAttribute('aria-selected') === 'true');
    highlightOption(selectedIndex >= 0 ? selectedIndex : 0);
  }

  function cerrarDropdown(enfocarTrigger = true) {
    if (!wrapper.classList.contains('sg-open')) return;
    wrapper.classList.remove('sg-open');
    trigger.setAttribute('aria-expanded', 'false');
    dropdown.setAttribute('aria-hidden', 'true');
    clearHighlights();
    if (enfocarTrigger) trigger.focus();
  }

  function toggleDropdown() {
    if (wrapper.classList.contains('sg-open')) {
      cerrarDropdown();
    } else {
      abrirDropdown();
    }
  }

  function getVisibleOptions() {
    return getOptions().filter(op => !op.classList.contains('sg-hidden'));
  }

  function filtrarOpciones(termino) {
    const term = termino.toLowerCase().trim();
    let coincidencias = 0;
    getOptions().forEach(option => {
      const title = option.querySelector('.sg-option-title').textContent.toLowerCase();
      const desc = option.querySelector('.sg-option-desc').textContent.toLowerCase();
      if (title.includes(term) || desc.includes(term)) {
        option.classList.remove('sg-hidden');
        coincidencias++;
      } else {
        option.classList.add('sg-hidden');
      }
    });
    if (noResults) noResults.style.display = coincidencias === 0 ? 'block' : 'none';
    clearHighlights();
    const visibles = getVisibleOptions();
    if (visibles.length > 0) highlightOption(0);
  }

  function seleccionarOpcion(optionEl) {
    if (!optionEl) return;
    const val = optionEl.getAttribute('data-value');
    const title = optionEl.querySelector('.sg-option-title').textContent;
    const desc = optionEl.querySelector('.sg-option-desc').textContent;
    const iconBox = optionEl.querySelector('.sg-option-icon-box');

    getOptions().forEach(op => op.setAttribute('aria-selected', 'false'));
    optionEl.setAttribute('aria-selected', 'true');

    triggerTitle.textContent = title;
    triggerDesc.textContent = desc;
    if (iconBox) {
      triggerIconBox.innerHTML = iconBox.innerHTML;
      triggerIconBox.className = 'sg-trigger-icon-box ' + (iconBox.classList[1] || '');
    }

    if (nativeSelect.value !== val) {
      nativeSelect.value = val;
      const changeEvent = new Event('change', { bubbles: true });
      nativeSelect.dispatchEvent(changeEvent);
    }

    cerrarDropdown();
  }

  function clearHighlights() {
    getOptions().forEach(op => op.classList.remove('sg-focused'));
    highlightedIndex = -1;
  }

  function highlightOption(index) {
    const visibles = getVisibleOptions();
    if (visibles.length === 0) return;
    clearHighlights();
    highlightedIndex = Math.max(0, Math.min(index, visibles.length - 1));
    const target = visibles[highlightedIndex];
    target.classList.add('sg-focused');
    target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleDropdown();
  });

  searchInput.addEventListener('input', (e) => {
    filtrarOpciones(e.target.value);
  });

  optionsList.addEventListener('click', (e) => {
    const option = e.target.closest('.sg-option');
    if (option) seleccionarOpcion(option);
  });

  wrapper.addEventListener('keydown', (e) => {
    const isOpen = wrapper.classList.contains('sg-open');
    if (!isOpen) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        abrirDropdown();
      }
      return;
    }
    const visibles = getVisibleOptions();
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        highlightOption(highlightedIndex + 1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        highlightOption(highlightedIndex - 1);
        break;
      case 'Enter':
        e.preventDefault();
        if (visibles.length > 0 && highlightedIndex >= 0) {
          seleccionarOpcion(visibles[highlightedIndex]);
        }
        break;
      case 'Escape':
        e.preventDefault();
        cerrarDropdown();
        break;
      case 'Tab':
        cerrarDropdown(false);
        break;
    }
  });

  document.addEventListener('click', (e) => {
    if (!wrapper.contains(e.target)) {
      cerrarDropdown(false);
    }
  });

  nativeSelect.addEventListener('change', () => {
    const options = getOptions();
    const matchingOption = options.find(op => op.getAttribute('data-value') === nativeSelect.value);
    if (matchingOption) {
      options.forEach(op => op.setAttribute('aria-selected', 'false'));
      matchingOption.setAttribute('aria-selected', 'true');
      triggerTitle.textContent = matchingOption.querySelector('.sg-option-title').textContent;
      triggerDesc.textContent = matchingOption.querySelector('.sg-option-desc').textContent;
      const iconBox = matchingOption.querySelector('.sg-option-icon-box');
      if (iconBox) {
        triggerIconBox.innerHTML = iconBox.innerHTML;
        triggerIconBox.className = 'sg-trigger-icon-box ' + (iconBox.classList[1] || '');
      }
    } else if (!nativeSelect.value) {
      options.forEach(op => op.setAttribute('aria-selected', 'false'));
      triggerTitle.textContent = 'Selecciona un servicio';
      triggerDesc.textContent = 'Elige un tipo de trabajo para cotizar';
      triggerIconBox.className = 'sg-trigger-icon-box';
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => inicializarCustomSelect());
} else {
  inicializarCustomSelect();
}
