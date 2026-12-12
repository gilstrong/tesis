class ServiGacoNav extends HTMLElement {
  connectedCallback() {
    this.innerHTML = `
      <nav class="main-nav sg-tabbar-nav" aria-label="Navegación principal">
        <div class="nav-container sg-nav-container">
          <!-- Logo -->
          <div class="nav-brand sg-nav-brand">
            <img src="/logo.webp" alt="Logo ServiGaco" class="nav-logo sg-nav-logo" width="384" height="297" />
          </div>

          <!-- Links de navegación -->
          <div class="sg-nav-stage">
            <ul class="sg-tabbar-list" aria-label="Calculadoras disponibles">
              <li class="sg-tabbar-item sg-tabbar-item--tesis">
                <a href="index.html" class="nav-link sg-tabbar-link" id="navTesis">
                  <i class="ti ti-school sg-tabbar-icon" aria-hidden="true"></i>
                  <span class="sg-tabbar-label">Calculadora de Tesis</span>
                </a>
              </li>
              <li class="sg-tabbar-item sg-tabbar-item--general">
                <a href="calculadora_general.html" class="nav-link sg-tabbar-link" id="navGeneral">
                  <i class="ti ti-calculator sg-tabbar-icon" aria-hidden="true"></i>
                  <span class="sg-tabbar-label">Servicios Generales</span>
                </a>
              </li>
              <li class="sg-tabbar-follow" aria-hidden="true"></li>
            </ul>
            <div class="nav-actions sg-nav-utilities" role="group" aria-label="Acciones de navegación">
              <button id="btnSettings" type="button" class="text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 focus:outline-none rounded-lg text-sm p-2.5 mr-1 transition-all sg-nav-settings" title="Configuración" aria-label="Configuración">
                <i class="ti ti-settings text-lg" aria-hidden="true"></i>
              </button>

              <button id="open-converter-btn" type="button" title="Convertir Word a PDF o PDF a Imágenes" aria-label="Convertidor de documentos" class="text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 focus:outline-none rounded-lg text-sm p-2.5 mr-1 transition-all">
                <i class="ti ti-transform text-xl" aria-hidden="true"></i>
              </button>
              <button id="theme-toggle" type="button" aria-label="Cambiar a modo oscuro" title="Cambiar a modo oscuro" class="text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 focus:outline-none focus:ring-4 focus:ring-gray-200 dark:focus:ring-gray-700 rounded-lg text-sm p-2.5 mr-2 transition-all duration-300">
                <i id="theme-toggle-dark-icon" class="ti ti-moon text-xl hidden" aria-hidden="true"></i>
                <i id="theme-toggle-light-icon" class="ti ti-sun text-xl hidden" aria-hidden="true"></i>
              </button>
              <button id="btnAuthNav" type="button" class="text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 focus:outline-none rounded-lg text-sm p-2.5 mr-1 transition-all" title="Acceso Empleados" aria-label="Acceso de empleados">
                <span id="iconAuth"><i class="ti ti-lock" aria-hidden="true"></i></span>
              </button>
            </div>
          </div>

        </div>
      </nav>
    `;

    this.inicializarLogica();
  }

  disconnectedCallback() {
    this._sgTabIndicatorResizeObserver?.disconnect();
    this._sgTabIndicatorResizeObserver = null;
    this._sgAtmosphereObserver?.disconnect();
    this._sgAtmosphereObserver = null;
    if (this._sgAtmosphereVisibilityHandler) {
      document.removeEventListener('visibilitychange', this._sgAtmosphereVisibilityHandler);
      this._sgAtmosphereVisibilityHandler = null;
    }
    if (this._sgNavigationTimer) {
      window.clearTimeout(this._sgNavigationTimer);
      this._sgNavigationTimer = null;
    }
    if (this._sgTabIndicatorResizeHandler) {
      window.removeEventListener('resize', this._sgTabIndicatorResizeHandler);
      this._sgTabIndicatorResizeHandler = null;
    }
  }

  inicializarLogica() {
    this._sgNavigationTimer = null;
    // 1. Marcar página activa
    const paginaActual = window.location.pathname.split('/').pop() || 'index.html';
    const linkTesis = this.querySelector('#navTesis');
    const linkGeneral = this.querySelector('#navGeneral');
    const sgTabbarMarkCurrentPage = (link, page) => {
      if (!link) return;
      const tabbar = link.closest('.sg-tabbar-nav');
      if (tabbar) tabbar.dataset.sgCurrentPage = page;
      link.classList.add('active');
      link.closest('.sg-tabbar-item')?.classList.add('active');
      link.setAttribute('aria-current', 'page');
    };

    if (paginaActual === 'index.html' || paginaActual === '') {
      sgTabbarMarkCurrentPage(linkTesis, 'tesis');
    } else if (paginaActual === 'calculadora_general.html') {
      sgTabbarMarkCurrentPage(linkGeneral, 'general');
    }

    const nav = this.querySelector('.sg-tabbar-nav');
    const navLinks = nav?.querySelector('.sg-tabbar-list');
    const atmosphereStage = nav?.querySelector('.sg-nav-stage');
    if (nav && navLinks) {
      const getIndicatorLink = () =>
        nav.querySelector('.sg-tabbar-link.is-transitioning') ||
        nav.querySelector('.sg-tabbar-link[aria-current="page"]');
      const updateTabIndicator = (link) => {
        if (!(link instanceof HTMLElement)) return;

        const listRect = navLinks.getBoundingClientRect();
        const linkRect = link.getBoundingClientRect();
        const indicatorWidth = nav.querySelector('.sg-tabbar-follow')?.getBoundingClientRect().width || 0;
        if (!listRect.width || !linkRect.width || !linkRect.height || !indicatorWidth) return;

        navLinks.style.setProperty(
          '--sg-tabbar-indicator-x',
          `${linkRect.left - listRect.left + linkRect.width / 2 - indicatorWidth / 2}px`
        );
      };

      updateTabIndicator(getIndicatorLink());

      if (typeof ResizeObserver === 'function') {
        const tabIndicatorResizeObserver = new ResizeObserver(() => {
          updateTabIndicator(getIndicatorLink());
        });
        tabIndicatorResizeObserver.observe(navLinks);
        nav.querySelectorAll('.sg-tabbar-item').forEach((item) => {
          tabIndicatorResizeObserver.observe(item);
          const link = item.querySelector('.sg-tabbar-link');
          if (link) tabIndicatorResizeObserver.observe(link);
        });
        if (atmosphereStage) tabIndicatorResizeObserver.observe(atmosphereStage);
        this._sgTabIndicatorResizeObserver = tabIndicatorResizeObserver;
      } else {
        this._sgTabIndicatorResizeHandler = () => updateTabIndicator(getIndicatorLink());
        window.addEventListener('resize', this._sgTabIndicatorResizeHandler);
      }

      navLinks.addEventListener('click', (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;

        const link = target.closest('a.sg-tabbar-link');
        if (
          !(link instanceof HTMLAnchorElement) ||
          !navLinks.contains(link) ||
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          link.hasAttribute('download')
        ) {
          return;
        }

        const targetWindow = link.getAttribute('target');
        if (targetWindow && targetWindow.toLowerCase() !== '_self') return;

        const destination = new URL(link.href, window.location.href);
        if (destination.origin !== window.location.origin) return;

        const isCurrentLocation = destination.href === window.location.href;
        if (isCurrentLocation) {
          event.preventDefault();
          return;
        }

        // Si el navegador soporta Cross-Document View Transitions (@view-transition),
        // permitimos la navegación nativa para que capture el snapshot y anime la transición
        // de forma instantánea sin retrasos artificiales de temporizador.
        if ('onpagereveal' in window || (document.startViewTransition && window.navigation)) {
          return;
        }

        event.preventDefault();
        if (this._sgNavigationTimer !== null) window.clearTimeout(this._sgNavigationTimer);

        nav.querySelectorAll('.sg-tabbar-link.is-transitioning').forEach((activeLink) => {
          activeLink.classList.remove('is-transitioning');
        });
        nav.querySelectorAll('.sg-tabbar-item.active, .sg-tabbar-link.active').forEach((activeElement) => {
          activeElement.classList.remove('active');
        });
        nav.querySelectorAll('.sg-tabbar-link[aria-current="page"]').forEach((currentLink) => {
          currentLink.removeAttribute('aria-current');
        });
        link.classList.add('is-transitioning');
        link.classList.add('active');
        link.closest('.sg-tabbar-item')?.classList.add('active');
        link.setAttribute('aria-current', 'page');
        nav.dataset.sgCurrentPage = link.id === 'navGeneral' ? 'general' : 'tesis';
        updateTabIndicator(link);

        const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const configuredDuration = Number.parseFloat(
          window.getComputedStyle(nav).getPropertyValue('--sg-tabbar-duration')
        );
        const transitionDuration = prefersReducedMotion
          ? 0
          : Number.isFinite(configuredDuration) ? configuredDuration : 240;
        this._sgNavigationTimer = window.setTimeout(() => {
          window.location.assign(destination.href);
        }, transitionDuration);
      });
    }

    // 2. Lógica Dark Mode
    const openConverterBtn = this.querySelector('#open-converter-btn');
    if (openConverterBtn) {
      openConverterBtn.addEventListener('click', () => {
        document.querySelector('servigaco-converter-modal')?.open();
      });
    }

    const themeToggleBtn = this.querySelector('#theme-toggle');
    const darkIcon = this.querySelector('#theme-toggle-dark-icon');
    const lightIcon = this.querySelector('#theme-toggle-light-icon');
    const updateThemeToggleLabel = () => {
      const label = document.documentElement.classList.contains('dark')
        ? 'Cambiar a modo claro'
        : 'Cambiar a modo oscuro';
      themeToggleBtn?.setAttribute('aria-label', label);
      themeToggleBtn?.setAttribute('title', label);
    };

    // Verificar tema inicial
    if (localStorage.getItem('color-theme') === 'dark' || (!('color-theme' in localStorage) && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
      document.documentElement.classList.add('dark');
      lightIcon.classList.remove('hidden');
    } else {
      document.documentElement.classList.remove('dark');
      darkIcon.classList.remove('hidden');
    }
    updateThemeToggleLabel();

    if (themeToggleBtn) {
      themeToggleBtn.addEventListener('click', () => {
        darkIcon.classList.toggle('hidden');
        lightIcon.classList.toggle('hidden');

        if (localStorage.getItem('color-theme')) {
          if (localStorage.getItem('color-theme') === 'light') {
            document.documentElement.classList.add('dark');
            localStorage.setItem('color-theme', 'dark');
          } else {
            document.documentElement.classList.remove('dark');
            localStorage.setItem('color-theme', 'light');
          }
        } else {
          if (document.documentElement.classList.contains('dark')) {
            document.documentElement.classList.remove('dark');
            localStorage.setItem('color-theme', 'light');
          } else {
            document.documentElement.classList.add('dark');
            localStorage.setItem('color-theme', 'dark');
          }
        }
        updateThemeToggleLabel();
      });
    }

    // 4. Lógica Botón Settings
    const btnSettings = this.querySelector('#btnSettings');
    if (btnSettings) {
        btnSettings.addEventListener('click', () => {
            document.querySelector('servigaco-settings')?.open();
        });
    }
  }
}

customElements.define('servigaco-nav', ServiGacoNav);

// Manejo seguro de promesas de View Transitions (respaldo si no se registró ya en <head>)
if (!window.__sgViewTransitionGuard) {
  window.__sgViewTransitionGuard = true;
  const attachTransitionCatch = (event) => {
    const vt = event?.viewTransition;
    if (!vt) return;
    vt.ready?.catch(() => {});
    vt.finished?.catch(() => {});
    vt.updateCallbackDone?.catch(() => {});
  };
  if ('onpagereveal' in window) window.addEventListener('pagereveal', attachTransitionCatch);
  if ('onpageswap' in window) window.addEventListener('pageswap', attachTransitionCatch);
  window.addEventListener('unhandledrejection', (event) => {
    const msg = typeof event.reason?.message === 'string' ? event.reason.message : '';
    if (
      msg.includes('ViewTransition') ||
      msg.includes('Transition was aborted') ||
      msg.includes('Transition was skipped')
    ) {
      event.preventDefault();
    }
  });
}

/**
 * Asistente de Cotización ServiGaco
 */
class ServigacoAIChat extends HTMLElement {
    constructor() {
        super();
        this.history = this.loadHistory();
        this.isOpen = false;
        this.pendingAnalysis = null; // 🛡️ Almacén temporal de metadatos
    }

    connectedCallback() {
        this.render();
        this.setupEvents();
    }

    render() {
        this.innerHTML = `
        <style>
            #chat-bubble { position: fixed; bottom: 24px; right: 24px; width: 56px; height: 56px; border-radius: 50%; background: linear-gradient(135deg, var(--primary-blue) 0%, var(--primary-dark) 100%); border: 1px solid rgba(255, 255, 255, 0.24); cursor: pointer; display: flex; align-items: center; justify-content: center; color: white; font-size: 24px; transition: opacity var(--transition-fast), transform var(--transition-normal), box-shadow var(--transition-normal); z-index: 9999; box-shadow: 0 12px 28px -8px rgba(79, 70, 229, 0.62), 0 4px 10px rgba(15, 23, 42, 0.12); }
            #chat-bubble:hover { transform: translateY(-3px); box-shadow: 0 16px 32px -8px rgba(79, 70, 229, 0.72), 0 6px 14px rgba(15, 23, 42, 0.16); }
            #chat-bubble:active { transform: scale(0.96); }
            #chat-bubble.is-open { opacity: 0; pointer-events: none; transform: translateY(8px) scale(0.82); }
            #chat-panel { position: fixed; bottom: 92px; right: 24px; width: min(380px, calc(100vw - 48px)); height: min(520px, calc(100vh - 116px)); max-height: calc(100vh - 116px); background: var(--bg-secondary); border: 1px solid var(--border-light); border-radius: 16px; display: none; flex-direction: column; overflow: hidden; z-index: 9999; box-shadow: 0 24px 48px -18px rgba(15, 23, 42, 0.42), 0 8px 20px rgba(15, 23, 42, 0.12); transition: opacity var(--transition-fast), transform var(--transition-normal); animation: panelSlideIn 0.26s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
            @keyframes panelSlideIn { from { transform: translateY(20px) scale(0.95); opacity: 0; } to { transform: translateY(0) scale(1); opacity: 1; } }
            #chat-panel.drag-over { border: 2px dashed var(--primary-blue); background: rgba(99, 102, 241, 0.03); }
            #chat-header { min-height: 64px; background: linear-gradient(135deg, var(--primary-blue) 0%, var(--primary-dark) 100%); padding: 10px 12px 10px 16px; display: flex; align-items: center; gap: 10px; border-bottom: 1px solid rgba(255, 255, 255, 0.12); }
            #chat-header span { color: white; font-size: 15px; font-weight: 800; flex: 1; letter-spacing: -0.01em; }
            #chat-header button { width: 36px; height: 36px; background: rgba(255, 255, 255, 0.12); border: 1px solid rgba(255, 255, 255, 0.10); color: white; cursor: pointer; font-size: 15px; padding: 0; line-height: 1; margin: 0; box-shadow: none; border-radius: 10px; transition: background var(--transition-fast), transform var(--transition-fast); display: flex; align-items: center; justify-content: center; }
            #chat-header button:hover { background: rgba(255, 255, 255, 0.22); transform: translateY(-1px); }
            #chat-header button:focus-visible { outline: 3px solid rgba(255, 255, 255, 0.72); outline-offset: 2px; }
            #chat-messages { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 16px; display: flex; flex-direction: column; gap: 12px; background: var(--bg-tertiary); scrollbar-width: thin; }
            #chat-messages::-webkit-scrollbar { width: 6px; }
            #chat-messages::-webkit-scrollbar-track { background: transparent; }
            #chat-messages::-webkit-scrollbar-thumb { background: rgba(156, 163, 175, 0.3); border-radius: 3px; }
            #chat-messages::-webkit-scrollbar-thumb:hover { background: rgba(156, 163, 175, 0.5); }
            .msg { max-width: 88%; padding: 10px 13px; border-radius: 14px; font-size: 13.5px; line-height: 1.48; font-family: 'Montserrat', sans-serif; font-weight: 500; word-break: break-word; }
            .msg.bot { background: var(--bg-secondary); color: var(--text-primary); align-self: flex-start; border-bottom-left-radius: 5px; box-shadow: var(--shadow-sm); border: 1px solid var(--border-light); }
            .msg.user { background: linear-gradient(135deg, var(--primary-blue) 0%, var(--primary-dark) 100%); color: white; align-self: flex-end; border-bottom-right-radius: 5px; box-shadow: 0 4px 12px rgba(99, 102, 241, 0.15); }
            .msg.loading { min-height: 36px; opacity: 0.82; display: flex; align-items: center; gap: 8px; }
            .assistant-action-card { width: min(94%, 330px); align-self: flex-start; padding: 12px; border: 1px solid var(--border-light); border-radius: 12px; background: var(--bg-secondary); color: var(--text-primary); box-shadow: var(--shadow-sm); }
            .assistant-action-card strong { display: block; margin-bottom: 4px; font-size: 13px; }
            .assistant-action-card p { margin: 0 0 10px; color: var(--text-secondary); font-size: 12px; line-height: 1.45; }
            .assistant-action-card ul { margin: 0 0 12px; padding-left: 18px; color: var(--text-secondary); font-size: 12px; line-height: 1.5; }
            .assistant-action-card button { min-height: 38px; margin: 0; border-radius: 9px; font-size: 12px; font-weight: 700; cursor: pointer; }
            .assistant-action-apply { width: 100%; border: 0; color: white; background: var(--primary-blue); }
            .assistant-action-cancel { width: 100%; margin-top: 6px !important; color: var(--text-secondary); background: transparent; border: 1px solid var(--border-light); }
            .chat-retry-button { margin: 8px 0 0; padding: 5px 10px; min-height: 32px; border: 1px solid var(--border-medium); border-radius: 8px; color: var(--primary-blue); background: var(--bg-secondary); font-size: 12px; font-weight: 700; cursor: pointer; }
            .typing-indicator { display: flex; gap: 7px; align-items: center; padding: 4px 2px; }
            .typing-label { color: var(--text-secondary); font-size: 12.5px; font-weight: 600; }
            .typing-dots { display: inline-flex; gap: 4px; align-items: center; }
            .typing-dots i { width: 6px; height: 6px; background: var(--text-primary); opacity: 0.4; border-radius: 50%; animation: typingBounce 1.4s infinite ease-in-out both; }
            .typing-dots i:nth-child(1) { animation-delay: -0.32s; }
            .typing-dots i:nth-child(2) { animation-delay: -0.16s; }
            @keyframes typingBounce { 0%, 80%, 100% { transform: scale(0.6); opacity: 0.4; } 40% { transform: scale(1.1); opacity: 1; } }
            @media (prefers-reduced-motion: reduce) { .typing-dots i { animation: none; } }
            #chat-input-area { border-top: 1px solid var(--border-light); padding: 10px 12px; display: flex; gap: 8px; align-items: flex-end; background: var(--bg-secondary); }
            #chat-input { flex: 1; resize: none; border: 1px solid var(--border-medium); border-radius: 12px; padding: 10px 12px; font-size: 13.5px; min-height: 42px; max-height: 100px; background: var(--bg-tertiary); color: var(--text-primary); margin: 0; transition: border-color var(--transition-fast), box-shadow var(--transition-fast), background var(--transition-fast); font-family: inherit; font-weight: 500; }
            #chat-input::placeholder { color: var(--text-muted); opacity: 1; }
            #chat-input:focus { outline: none; border-color: var(--primary-blue); background: var(--bg-secondary); box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.12); }
            #send-btn { background: linear-gradient(135deg, var(--primary-blue) 0%, var(--primary-dark) 100%); border: none; color: white; border-radius: 12px; width: 42px; height: 42px; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 16px; flex-shrink: 0; margin: 0; transition: all var(--transition-fast); box-shadow: 0 4px 10px rgba(99, 102, 241, 0.2); }
            #send-btn:hover { transform: translateY(-1px); box-shadow: 0 6px 14px rgba(99, 102, 241, 0.3); }
            #send-btn:disabled { background: var(--border-medium); cursor: not-allowed; transform: none; box-shadow: none; }
            .notif-dot { position: absolute; top: -2px; right: -2px; width: 14px; height: 14px; background: var(--accent-orange); border-radius: 50%; display: none; border: 2.5px solid var(--bg-secondary); transform-origin: center; animation: pulse 2s infinite; }
            @keyframes pulse { 0%, 100% { transform: scale(0.92); opacity: 0.85; } 50% { transform: scale(1.05); opacity: 1; } }
            @media (prefers-reduced-motion: reduce) { .notif-dot { animation: none; } }
            @media (max-width: 640px) {
                #chat-bubble { bottom: 16px; right: 14px; width: 50px; height: 50px; font-size: 22px; }
                body.tesis-page #chat-bubble { bottom: calc(82px + env(safe-area-inset-bottom, 0)); }
                #chat-panel { bottom: 72px; right: 12px; width: calc(100vw - 24px); height: min(520px, calc(100vh - 96px)); max-height: calc(100vh - 96px); }
                body.tesis-page #chat-panel { bottom: calc(138px + env(safe-area-inset-bottom, 0)); height: min(520px, calc(100vh - 162px)); max-height: calc(100vh - 162px); }
            }
            @media (max-width: 380px) {
                #chat-header { padding-left: 12px; }
                #chat-header button { width: 34px; height: 34px; }
                #chat-messages { padding: 12px; }
                #chat-input-area { padding: 8px; }
            }
            @media (prefers-reduced-motion: reduce) {
                #chat-bubble, #chat-panel, #chat-header button, #send-btn { transition: none; animation: none; }
            }
        </style>

        <button id="chat-bubble" type="button" aria-label="Abrir asistente" aria-expanded="false" aria-controls="chat-panel">
            <i class="ti ti-robot"></i>
            <span class="notif-dot" id="notif-dot"></span>
        </button>

        <div id="chat-panel" role="dialog" aria-modal="false" aria-labelledby="chat-title">
            <div id="chat-header">
                <i class="ti ti-robot" style="font-size:20px; color:white;"></i>
                <span id="chat-title">Asistente ServiGaco</span>
                <button id="clear-btn" title="Limpiar chat" aria-label="Limpiar chat"><i class="ti ti-trash"></i></button>
                <button id="close-btn" aria-label="Cerrar"><i class="ti ti-x"></i></button>
            </div>
            <div id="chat-messages">
                <div class="msg bot">Estoy listo para trabajar contigo. Te ayudo con las reglas, precios y opciones de ambas calculadoras; si quieres completar campos, dime qué datos cargar. <i class="ti ti-robot" aria-hidden="true"></i></div>
            </div>
            <div id="chat-input-area">
                <input type="file" id="chat-file-input" accept="application/pdf" style="display:none">
                <button id="chat-attach-btn" title="Adjuntar PDF" aria-label="Adjuntar PDF" style="background:none; color:var(--primary-blue); box-shadow:none; padding:0; margin:0 6px 0 0; font-size:22px; cursor:pointer; display:flex; align-items:center; justify-content:center; transition:transform var(--transition-fast);"><i class="ti ti-paperclip" aria-hidden="true"></i></button>
                <textarea id="chat-input" aria-label="Mensaje para el asistente" placeholder="Ej: tesis de 100 páginas..." rows="1"></textarea>
                <button id="send-btn" aria-label="Enviar"><i class="ti ti-send"></i></button>
            </div>
        </div>
        `;

        // Renderizar historial previo si existe
        if (this.history.length > 0) {
            this.history.forEach(msg => this.addMsg(msg.content, msg.role === 'user' ? 'user' : 'bot'));
        }
    }

    setupEvents() {
        const bubble = this.querySelector('#chat-bubble');
        const panel = this.querySelector('#chat-panel');
        const closeBtn = this.querySelector('#close-btn');
        const clearBtn = this.querySelector('#clear-btn');
        const attachBtn = this.querySelector('#chat-attach-btn');
        const fileInput = this.querySelector('#chat-file-input');
        const input = this.querySelector('#chat-input');
        const sendBtn = this.querySelector('#send-btn');
        const notifDot = this.querySelector('#notif-dot');

        bubble.onclick = () => {
            this.isOpen = !this.isOpen;
            panel.style.display = this.isOpen ? 'flex' : 'none';
            bubble.classList.toggle('is-open', this.isOpen);
            bubble.setAttribute('aria-expanded', String(this.isOpen));
            bubble.setAttribute('aria-label', this.isOpen ? 'Cerrar asistente' : 'Abrir asistente');
            notifDot.style.display = 'none';
            if (this.isOpen) input.focus();
        };

        closeBtn.onclick = () => {
            this.isOpen = false;
            panel.style.display = 'none';
            bubble.classList.remove('is-open');
            bubble.setAttribute('aria-expanded', 'false');
            bubble.setAttribute('aria-label', 'Abrir asistente');
            bubble.focus();
        };

        clearBtn.onclick = () => this.clearChat();

        panel.addEventListener('click', (event) => {
            const button = event.target.closest('[data-assistant-action]');
            if (!button) return;
            const card = button.closest('.assistant-action-card');
            if (!card) return;
            if (button.dataset.assistantAction === 'cancel') {
                card.remove();
                return;
            }
            this.applyFormAction(card._assistantAction, card);
        });

        attachBtn.onclick = () => fileInput.click();
        fileInput.onchange = (e) => {
            if (e.target.files.length > 0) this.handlePDFUpload(e.target.files[0]);
        };

        // Drag & Drop
        panel.ondragover = (e) => { e.preventDefault(); panel.classList.add('drag-over'); };
        panel.ondragleave = () => panel.classList.remove('drag-over');
        panel.ondrop = (e) => {
            e.preventDefault();
            panel.classList.remove('drag-over');
            const file = e.dataTransfer.files[0];
            if (file && file.type === 'application/pdf') {
                this.handlePDFUpload(file);
            } else {
                mostrarNotificacion('Solo se permiten archivos PDF', 'error');
            }
        };

        input.onkeydown = (e) => {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this.sendMessage(); }
        };

        sendBtn.onclick = () => this.sendMessage();

        input.oninput = () => {
            input.style.height = 'auto';
            input.style.height = Math.min(input.scrollHeight, 100) + 'px';
        };

        setTimeout(() => { if (!this.isOpen) notifDot.style.display = 'block'; }, 3000);
    }

    loadHistory() {
        try {
            return JSON.parse(localStorage.getItem('servigaco_chat_history')) || [];
        } catch (e) {
            return [];
        }
    }

    saveHistory() {
        localStorage.setItem('servigaco_chat_history', JSON.stringify(this.history));
    }

    clearChat() {
        if (confirm('¿Deseas borrar el historial del chat?')) {
            this.history = [];
            this.pendingAnalysis = null;
            this.saveHistory();
            const messages = this.querySelector('#chat-messages');
            messages.innerHTML = '<div class="msg bot">Estoy listo para trabajar contigo. Te ayudo con las reglas, precios y opciones de ambas calculadoras; si quieres completar campos, dime qué datos cargar. <i class="ti ti-robot" aria-hidden="true"></i></div>';
            if (typeof mostrarNotificacion === 'function') {
                mostrarNotificacion('Historial del chat borrado', 'info');
            }
        }
    }

    addMsg(text, type, id = null) {
        const messages = this.querySelector('#chat-messages');
        const div = document.createElement('div');
        div.className = 'msg ' + type;
        if (id) div.id = id;
        
        if (type.split(/\s+/).includes('loading')) {
            div.setAttribute('role', 'status');
            div.setAttribute('aria-live', 'polite');
            div.textContent = text;
        } else if (type.split(/\s+/).includes('bot')) {
            let formattedText = text
                .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>') // Negritas
                .replace(/\n/g, '<br>'); // Saltos de línea
            div.innerHTML = window.servigacoReplaceIconGlyphs(formattedText);
        } else {
            div.textContent = text;
        }

        messages.appendChild(div);
        messages.scrollTop = messages.scrollHeight;
        return div;
    }

    renderFormAction(action) {
        const config = window.ServigacoAssistantConfig;
        if (!config) return;
        const context = config.getCurrentContext(document);
        const normalized = config.validateAction(action, context.surface, context.values);
        if (!normalized) return;

        const service = config.getService(normalized.surface, normalized.service);
        const card = document.createElement('section');
        card.className = 'assistant-action-card';
        card.setAttribute('aria-label', 'Datos propuestos para la calculadora');
        card._assistantAction = normalized;

        const title = document.createElement('strong');
        title.textContent = `Preparar ${service.label}`;
        const note = document.createElement('p');
        note.textContent = `Se completarán ${Object.keys(normalized.fields).length} campos. Solo se reemplazarán los indicados; revisa los datos antes de continuar.`;
        const list = document.createElement('ul');
        const fields = Object.entries(normalized.fields).sort(([first], [second]) => {
            if (normalized.surface !== 'tesis') return 0;
            if (first === 'tamano') return -1;
            if (second === 'tamano') return 1;
            return 0;
        });
        fields.forEach(([id, value]) => {
            const item = document.createElement('li');
            const definition = service.fields[id];
            const readableValue = typeof value === 'boolean' ? (value ? 'Sí' : 'No') : value;
            item.textContent = `${definition.label}: ${readableValue}`;
            list.appendChild(item);
        });

        const applyButton = document.createElement('button');
        applyButton.type = 'button';
        applyButton.className = 'assistant-action-apply';
        applyButton.dataset.assistantAction = 'apply';
        applyButton.textContent = 'Cargar en la calculadora';

        const cancelButton = document.createElement('button');
        cancelButton.type = 'button';
        cancelButton.className = 'assistant-action-cancel';
        cancelButton.dataset.assistantAction = 'cancel';
        cancelButton.textContent = 'Ahora no';

        card.append(title, note, list, applyButton, cancelButton);
        this.querySelector('#chat-messages').appendChild(card);
        this.querySelector('#chat-messages').scrollTop = this.querySelector('#chat-messages').scrollHeight;
    }

    applyFormAction(action, card) {
        const config = window.ServigacoAssistantConfig;
        if (!config) return;
        const context = config.getCurrentContext(document);
        const normalized = config.validateAction(action, context.surface, context.values);
        if (!normalized) {
            card.remove();
            this.addMsg('No pude aplicar esos datos porque la calculadora cambió o hay una combinación que no está disponible. Revísala y vuelve a pedírmelo.', 'bot');
            return;
        }

        if (normalized.surface === 'general') {
            const serviceSelector = document.getElementById('tipoServicio');
            if (!serviceSelector) {
                this.addMsg('No encontré el selector de servicios. No cambié la cotización.', 'bot');
                return;
            }
            serviceSelector.value = normalized.service;
            serviceSelector.dispatchEvent(new Event('change', { bubbles: true }));
        }

        const service = config.getService(normalized.surface, normalized.service);
        let firstField = null;
        Object.entries(normalized.fields).forEach(([id, value]) => {
            const definition = service.fields[id];
            let element;
            if (definition.type === 'radio') {
                element = Array.from(document.querySelectorAll(`input[name="${id}"]`))
                    .find((candidate) => candidate.value === value);
                if (element) element.checked = true;
            } else {
                element = document.getElementById(id);
                if (element && definition.type === 'boolean') element.checked = value;
                else if (element) element.value = value;
            }
            if (!element) return;
            if (!firstField) firstField = element;
            element.dispatchEvent(new Event('input', { bubbles: true }));
            element.dispatchEvent(new Event('change', { bubbles: true }));
        });

        card.remove();
        if (firstField) {
            firstField.scrollIntoView({ behavior: 'smooth', block: 'center' });
            firstField.focus({ preventScroll: true });
        }
        this.addMsg('Listo. Preparé el formulario y actualicé el cálculo cuando la calculadora lo permite. Revísalo; no agregué nada a la cotización.', 'bot');
    }

    async handlePDFUpload(file) {
        const loadingId = 'pdf-loading-' + Date.now();
        const loadingMsg = this.addMsg('', 'bot loading', loadingId);
        const fileIcon = document.createElement('i');
        fileIcon.className = 'ti ti-file-text';
        fileIcon.setAttribute('aria-hidden', 'true');
        const loadingText = document.createElement('span');
        loadingText.textContent = `Analizando localmente: ${file.name}...`;
        loadingMsg.append(fileIcon, loadingText);

        try {
            // 🛡️ SOLUCIÓN: Analizar en el cliente para evitar caídas del servidor (OOM)
            await window.ensurePdfJs();

            const arrayBuffer = await file.arrayBuffer();
            const pdfDoc = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
            const totalPaginas = pdfDoc.numPages;

            let paginasColor = 0;
            let paginasBN = 0;

            // Canvas oculto para análisis
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            const ESCALA = 0.35; // Escala optimizada para velocidad

            // Analizar todas las páginas (o una muestra si es muy grande)
            const maxPages = totalPaginas > 50 ? 20 : totalPaginas; 
            
            for (let i = 1; i <= totalPaginas; i++) {
                // Si es un PDF gigante (>50mb), usamos muestreo para no congelar el navegador
                if (totalPaginas > 50 && i > 10 && i < totalPaginas - 10) continue;

                const page = await pdfDoc.getPage(i);
                const viewport = page.getViewport({ scale: ESCALA });
                canvas.width = viewport.width;
                canvas.height = viewport.height;

                await page.render({ canvasContext: ctx, viewport: viewport }).promise;
                
                // Reutilizamos la lógica de detección de color que ya tienes en script.js
                const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const data = imageData.data;
                let esColor = false;
                const TOLERANCIA = 20;

                for (let j = 0; j < data.length; j += 16) { // Muestreo de pixeles
                    const r = data[j], g = data[j+1], b = data[j+2];
                    if (Math.abs(r - g) + Math.abs(r - b) + Math.abs(g - b) > TOLERANCIA) {
                        if (r < 240 || g < 240 || b < 240) { // No es blanco/brillante
                            esColor = true;
                            break;
                        }
                    }
                }

                if (esColor) paginasColor++; else paginasBN++;
            }

            // Ajustar estimados si hubo muestreo
            const finalColor = totalPaginas > 50 ? `~${Math.round(paginasColor * (totalPaginas/20))}` : paginasColor;
            const finalBN = totalPaginas > 50 ? `~${Math.round(paginasBN * (totalPaginas/20))}` : paginasBN;

            this.querySelector(`#${loadingId}`)?.remove();

            const summary = `<i class="ti ti-circle-check" aria-hidden="true"></i> <strong>Documento analizado localmente</strong><br>Archivo: ${file.name}<br>Total: ${totalPaginas} páginas<br>Color: ${finalColor} | B/N: ${finalBN}<br><br><em>Los datos se han cargado. Ya puedes preguntarme precios sobre este archivo.</em>`;
            this.addMsg(summary, 'bot');

            // 🛡️ CAMBIO CLAVE: No llamamos a sendMessage automáticamente.
            // Guardamos los datos para incluirlos en la próxima pregunta del usuario.
            this.pendingAnalysis = {
                nombre: file.name,
                total: totalPaginas,
                color: finalColor,
                bn: finalBN
            };
            this.saveHistory();

        } catch (error) {
            console.error(error);
            this.querySelector(`#${loadingId}`)?.remove();
            this.addMsg('<i class="ti ti-alert-circle" aria-hidden="true"></i> No pude analizar el PDF. Intenta subirlo de nuevo.', 'bot');
        }
    }

    /**
     * Enviar mensaje a la IA
     * @param {string} customText - Mensaje opcional (para sistemas internos)
     * @param {boolean} silent - Si es true, no muestra el mensaje del usuario en el chat
     */
    async sendMessage(customText = null, silent = false) {
        const input = this.querySelector('#chat-input');
        const sendBtn = this.querySelector('#send-btn');
        let text = customText || input.value.trim();
        if (!text) return;

        if (!silent) {
            // 🛡️ INYECCIÓN DE CONTEXTO: 
            // Si hay un análisis de PDF reciente, lo adjuntamos al mensaje
            // para que la IA mantenga el conteo de páginas durante la conversación.
            if (this.pendingAnalysis) {
                const meta = this.pendingAnalysis;
                text = `[CONTEXTO PDF: ${meta.nombre}, ${meta.total} págs, Color:${meta.color}, BN:${meta.bn}] ${text}`;
            }
            this.addMsg(text, 'user');
            input.value = '';
            input.style.height = 'auto';
        }
        
        sendBtn.disabled = true;

        const loadingMsg = this.addMsg('', 'bot loading');
        loadingMsg.classList.add('typing-indicator');
        const loadingLabel = document.createElement('span');
        loadingLabel.className = 'typing-label';
        loadingLabel.textContent = 'Estoy pensando';
        const loadingDots = document.createElement('span');
        loadingDots.className = 'typing-dots';
        loadingDots.setAttribute('aria-hidden', 'true');
        for (let index = 0; index < 3; index += 1) {
            loadingDots.appendChild(document.createElement('i'));
        }
        loadingMsg.append(loadingLabel, loadingDots);

        try {
            // Si estamos en Live Server (puerto 5500), apuntamos al backend (puerto 3000)
            // De lo contrario, usamos ruta relativa.
            const apiUrl = window.location.port === '5500' ? 'http://localhost:3000/chat-ia' : '/chat-ia';
            const assistantConfig = window.ServigacoAssistantConfig;
            const isThesisPage = document.body.classList.contains('tesis-page');
            const fallbackContext = {
                surface: isThesisPage ? 'tesis' : 'general',
                service: isThesisPage ? 'tesis' : (document.getElementById('tipoServicio')?.value || ''),
                values: {}
            };
            const calculatorContext = typeof assistantConfig?.getCurrentContext === 'function'
                ? assistantConfig.getCurrentContext(document)
                : fallbackContext;
            if (calculatorContext === fallbackContext) {
                console.warn('[Asistente] assistant-config.js no está disponible; enviaré solo la calculadora activa.');
            }

            const res = await fetch(apiUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mensaje: text, history: this.history, context: calculatorContext })
            });

            if (!res.ok) {
                const errorData = await res.json().catch(() => ({}));
                const message = typeof errorData.error === 'string'
                    ? errorData.error
                    : errorData.error?.message;
                const requestError = new Error(message || 'No pude completar la respuesta.');
                requestError.retryable = errorData.retryable === true || res.status === 503 || res.status === 429;
                throw requestError;
            }

            const data = await res.json();
            if (loadingMsg) {
                loadingMsg.remove();
            }
            
            if (typeof data.reply !== 'string' || !data.reply.trim()) {
                throw new Error('El servidor devolvió una respuesta inválida.');
            }
            const reply = data.reply;
            this.addMsg(reply, 'bot');
            if (data.formAction) this.renderFormAction(data.formAction);
            this.history.push({ role: 'user', content: text });
            this.history.push({ role: 'assistant', content: reply });
            this.saveHistory();
        } catch(e) {
            console.error('Chat Error:', e);
            if (loadingMsg) {
                loadingMsg.remove();
            }
            const retryable = e.retryable === true || e.name === 'TypeError';
            const errorMessage = e.name === 'TypeError'
                ? 'No pude conectar con el servidor. Revisa la conexión e inténtalo otra vez.'
                : e.message || 'No pude completar la respuesta.';
            const errorBubble = this.addMsg('', 'bot');
            errorBubble.setAttribute('role', 'alert');
            const message = document.createElement('span');
            message.textContent = errorMessage;
            errorBubble.appendChild(message);
            if (retryable) {
                const retryButton = document.createElement('button');
                retryButton.type = 'button';
                retryButton.className = 'chat-retry-button';
                retryButton.textContent = 'Reintentar';
                retryButton.onclick = () => {
                    errorBubble.remove();
                    this.sendMessage(text, true);
                };
                errorBubble.appendChild(retryButton);
            }
        }
        sendBtn.disabled = false;
    }
}

// Asistente IA desactivado y removido.

const SETTINGS_SECTIONS = [
    {
        id: 'tesis',
        label: 'Tesis',
        groups: [
            {
                title: 'Impresión — Carta',
                fields: [
                    { path: ['tesis', 'impresion', 'carta', 'bond', 'bn'], label: 'Bond B/N', unit: 'RD$ / página' },
                    { path: ['tesis', 'impresion', 'carta', 'bond', 'color'], label: 'Bond color', unit: 'RD$ / página' },
                    { path: ['tesis', 'impresion', 'carta', 'hilo', 'bn'], label: 'Hilo B/N', unit: 'RD$ / página' },
                    { path: ['tesis', 'impresion', 'carta', 'hilo', 'color'], label: 'Hilo color', unit: 'RD$ / página' },
                    { path: ['tesis', 'impresion', 'carta', 'satinado', 'precio'], label: 'Satinado', unit: 'RD$ / página' }
                ]
            },
            {
                title: 'Impresión — Legal y Tabloide',
                fields: [
                    { type: 'ranges', path: ['tesis', 'impresion', 'legal', 'bondBN'], label: 'Legal B/N' },
                    { type: 'ranges', path: ['tesis', 'impresion', 'legal', 'bondColor'], label: 'Legal color' },
                    { type: 'ranges', path: ['tesis', 'impresion', 'legal', 'satinado'], label: 'Legal satinado' },
                    { path: ['tesis', 'impresion', 'legal', 'hiloExtra', 'bn'], label: 'Recargo legal hilo B/N', unit: 'RD$ / página' },
                    { path: ['tesis', 'impresion', 'legal', 'hiloExtra', 'color'], label: 'Recargo legal hilo color', unit: 'RD$ / página' },
                    { path: ['tesis', 'impresion', 'legal', 'itlaSatinado'], label: 'Precio ITLA satinado', unit: 'RD$ / página' },
                    { path: ['tesis', 'impresion', 'tabloide', 'satinado', 'precio'], label: 'Tabloide satinado', unit: 'RD$ / página' }
                ]
            },
            {
                title: 'Empastado, vinil y espiral',
                fields: [
                    ...Object.entries({
                        beige: 'Beige',
                        morado: 'Morado',
                        azul_marino: 'Azul marino',
                        azul_cielo: 'Azul cielo',
                        rojo: 'Rojo',
                        verde_botella: 'Verde botella',
                        amarillo_medicina: 'Amarillo medicina',
                        blanco: 'Blanco',
                        negro: 'Negro'
                    }).map(([color, label]) => ({
                        path: ['tesis', 'tapaDura', 'colores', color],
                        label: `Tapa dura ${label}`,
                        unit: 'RD$ / tomo'
                    })),
                    { path: ['tesis', 'tapaDura', 'legal'], label: 'Tapa dura legal', unit: 'RD$ / tomo' },
                    { path: ['tesis', 'tapaDura', 'itla'], label: 'Tapa dura ITLA', unit: 'RD$ / tomo' },
                    { path: ['tesis', 'vinil', 'carta'], label: 'Vinil carta', unit: 'RD$ / tomo' },
                    { path: ['tesis', 'vinil', 'legal'], label: 'Vinil legal', unit: 'RD$ / tomo' },
                    { path: ['tesis', 'vinil', 'tabloide'], label: 'Vinil tabloide', unit: 'RD$ / tomo' },
                    { type: 'ranges', path: ['tesis', 'encuadernado'], label: 'Encuadernado espiral' }
                ]
            },
            {
                title: 'Servicios y entrega',
                fields: [
                    { path: ['tesis', 'servicios', 'lomo'], label: 'Rotulación de lomo', unit: 'RD$ / tomo' },
                    { path: ['tesis', 'servicios', 'cd'], label: 'CD rotulado', unit: 'RD$ / unidad' },
                    { path: ['tesis', 'servicios', 'redondeoMultiplo'], label: 'Redondear total al múltiplo de', unit: 'RD$' },
                    { path: ['tesis', 'entrega', 'tapaDura'], label: 'Tiempo de tapa dura', type: 'text' },
                    { path: ['tesis', 'entrega', 'vinil'], label: 'Tiempo de vinil', type: 'text' }
                ]
            }
        ]
    },
    {
        id: 'general',
        label: 'Servicios generales',
        groups: [
            ...[
                ['bn', 'B/N'],
                ['color', 'Color'],
                ['fullColor', 'Full color'],
                ['especiales', 'Especiales (cartonite, satinado y adhesivo)']
            ].map(([kind, label]) => ({
                title: `Impresión ${label}`,
                fields: ['carta', 'legal', 'tabloide'].map(size => ({
                    type: 'ranges',
                    path: ['general', 'impresion', kind, size],
                    label: size.charAt(0).toUpperCase() + size.slice(1)
                }))
            })),
            {
                title: 'Terminación y plastificado',
                fields: [
                    { type: 'ranges', path: ['general', 'encuadernado'], label: 'Encuadernado espiral' },
                    { path: ['general', 'empastado', 'tapaDura', 'carta'], label: 'Tapa dura carta', unit: 'RD$ / unidad' },
                    { path: ['general', 'empastado', 'tapaDura', 'legal'], label: 'Tapa dura legal', unit: 'RD$ / unidad' },
                    { path: ['general', 'empastado', 'tapaDura', 'tabloide'], label: 'Tapa dura tabloide', unit: 'RD$ / unidad' },
                    { path: ['general', 'empastado', 'tapaBlanda', 'carta'], label: 'Tapa blanda carta', unit: 'RD$ / unidad' },
                    { path: ['general', 'plastificado', 'cedula'], label: 'Plastificado cédula', unit: 'RD$ / hoja' },
                    { path: ['general', 'plastificado', 'carta'], label: 'Plastificado carta', unit: 'RD$ / hoja' },
                    { path: ['general', 'plastificado', 'legal'], label: 'Plastificado legal', unit: 'RD$ / hoja' },
                    { path: ['general', 'plastificado', 'tabloide'], label: 'Plastificado tabloide', unit: 'RD$ / hoja' }
                ]
            },
            {
                title: 'Ploteo — Bond por tamaño',
                fields: [
                    ...[
                        ['bondBN', 'Bond B/N'],
                        ['bondColor', 'Bond color'],
                        ['bondFullColor', 'Bond full color']
                    ].flatMap(([kind, label]) =>
                        ['17x22', '18x24', '24x36'].map(size => ({
                            path: ['general', 'ploteo', kind, size],
                            label: `${label} ${size}"`,
                            unit: 'RD$ / unidad'
                        }))
                    )
                ]
            },
            {
                title: 'Ploteo — Tamaño personalizado y materiales',
                fields: [
                    { path: ['general', 'ploteo', 'bondPorPie', 'bond_bn'], label: 'Bond B/N personalizado', unit: 'RD$ / pie²' },
                    { path: ['general', 'ploteo', 'bondPorPie', 'bond_color'], label: 'Bond color personalizado', unit: 'RD$ / pie²' },
                    { path: ['general', 'ploteo', 'bondPorPie', 'bond_full_color'], label: 'Bond full color personalizado', unit: 'RD$ / pie²' },
                    { path: ['general', 'ploteo', 'porPie', 'cartonite'], label: 'Cartonite', unit: 'RD$ / pie²' },
                    { path: ['general', 'ploteo', 'porPie', 'fotografico'], label: 'Fotográfico', unit: 'RD$ / pie²' },
                    { path: ['general', 'ploteo', 'porPie', 'lona'], label: 'Lona', unit: 'RD$ / pie²' },
                    { path: ['general', 'ploteo', 'porPie', 'cintra'], label: 'Cintra', unit: 'RD$ / pie²' },
                    { path: ['general', 'ploteo', 'porPie', 'canvas'], label: 'Canvas', unit: 'RD$ / pie²' },
                    { path: ['general', 'ploteo', 'fallbackPorPie'], label: 'Otros materiales', unit: 'RD$ / pie²' }
                ]
            }
        ]
    },
    {
        id: 'booklet',
        label: 'Booklet',
        groups: [{
            title: 'Impresión y portada',
            fields: [
                { path: ['booklet', 'bondBN'], label: 'Impresión Bond B/N', unit: 'RD$ / hoja física' },
                { path: ['booklet', 'bondColor'], label: 'Impresión Bond color', unit: 'RD$ / hoja física' },
                { path: ['booklet', 'cartonite'], label: 'Portada en cartonite', unit: 'RD$ / portada' }
            ]
        }]
    },
    {
        id: 'services',
        label: 'Servicios',
        groups: []
    }
];

function getSettingsValue(catalog, path) {
    return path.reduce((value, key) => value && value[key], catalog);
}

function setSettingsValue(catalog, path, value) {
    const parent = path.slice(0, -1).reduce((current, key) => current[key], catalog);
    parent[path[path.length - 1]] = value;
}

function escapeSettingsHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value).replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[character]);
}

class ServigacoSettings extends HTMLElement {
    constructor() {
        super();
        this.activeSection = 'tesis';
        this.dirty = false;
        this.conflict = false;
        this.isAdmin = false;
        this.status = { ready: false, message: 'Cargando precios compartidos…' };
        this.saving = false;
        this.returnFocusTo = null;
    }

    connectedCallback() {
        this.render();
        this.setupEvents();
        if (window.ServigacoPricing) {
            window.ServigacoPricing.onChange((catalog, status) => this.handleCatalogChange(catalog, status));
        }
        if (window.firebase?.auth) {
            window.firebase.auth().onAuthStateChanged(() => this.refreshPermission());
        }
        this.refreshPermission();
    }

    open() {
        this.dirty = false;
        this.conflict = false;
        this.renderFields(window.ServigacoPricing.get());
        this.updateStatus();
        this.refreshPermission();
        this.returnFocusTo = document.activeElement;
        this.querySelector('#settings-overlay').classList.remove('hidden');
        this.querySelector('#settings-modal').classList.remove('hidden');
        document.body.style.overflow = 'hidden';
        this.querySelector('#close-settings').focus();
    }

    close() {
        if (this.saving) return;
        this.querySelector('#settings-overlay').classList.add('hidden');
        this.querySelector('#settings-modal').classList.add('hidden');
        document.body.style.overflow = '';
        this.returnFocusTo?.focus();
        this.returnFocusTo = null;
    }

    render() {
        this.innerHTML = `
        <style>
            #settings-overlay { position: fixed; inset: 0; z-index: 10000; background: rgba(15, 23, 42, .58); }
            #settings-modal { position: fixed; inset: 5vh 50% auto auto; transform: translateX(50%); z-index: 10001; width: min(940px, calc(100vw - 28px)); max-height: 90vh; display: flex; flex-direction: column; overflow: hidden; color: var(--text-primary); background: var(--bg-secondary); border: 1px solid var(--border-light); border-radius: var(--radius-lg); box-shadow: 0 24px 70px rgba(15, 23, 42, .28); }
            #settings-modal.hidden, #settings-overlay.hidden { display: none; }
            #settings-modal button { margin: 0; box-shadow: none; overflow: visible; letter-spacing: normal; transform: none; }
            #settings-modal button::before, #settings-modal button::after { content: none; display: none; }
            .settings-header { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 18px 22px; border-bottom: 1px solid var(--border-light); }
            .settings-header h2 { margin: 0; font-size: 1.15rem; font-weight: 800; display: flex; align-items: center; gap: 8px; }
            .settings-header p { margin: 3px 0 0; color: var(--text-secondary); font-size: .82rem; }
            #settings-modal .settings-close { flex: 0 0 38px; width: 38px; height: 38px; padding: 0; display: inline-flex; align-items: center; justify-content: center; border: 1px solid var(--border-light); border-radius: 10px; color: var(--text-secondary); background: var(--bg-tertiary); font-size: 1.05rem; cursor: pointer; transition: background .15s ease, color .15s ease, border-color .15s ease; }
            #settings-modal .settings-close:not(:disabled):hover { background: rgba(148, 163, 184, .18); color: var(--text-primary); border-color: var(--border-medium); transform: none; box-shadow: none; }
            .settings-close:focus-visible, .settings-tab:focus-visible, .settings-control:focus-visible, .settings-btn:focus-visible, #save-settings:focus-visible { outline: 3px solid var(--primary-blue); outline-offset: 2px; }
            .settings-header, .settings-status, .settings-tabs, .settings-footer { flex-shrink: 0; }
            .settings-status { padding: 10px 22px; color: var(--text-secondary); font-size: .82rem; background: var(--bg-tertiary); }
            .settings-status[hidden] { display: none; }
            .settings-status[data-error="true"] { color: #b42318; background: #fef3f2; }
            .settings-tabs { display: flex; gap: 6px; overflow-x: auto; padding: 10px 22px 0; border-bottom: 1px solid var(--border-light); background: var(--bg-tertiary); }
            #settings-modal .settings-tab { flex: 0 0 auto; padding: 9px 15px; border: 0; border-bottom: 2.5px solid transparent; border-radius: 8px 8px 0 0; color: var(--text-secondary); background: transparent; font: inherit; font-size: .88rem; font-weight: 700; cursor: pointer; transition: color .15s ease, background .15s ease, border-color .15s ease; }
            #settings-modal .settings-tab:not(:disabled):not([aria-selected="true"]):hover { color: var(--text-primary); background: rgba(148, 163, 184, .14); transform: none; box-shadow: none; }
            #settings-modal .settings-tab[aria-selected="true"],
            #settings-modal .settings-tab[aria-selected="true"]:hover { color: var(--primary-blue); border-bottom-color: var(--primary-blue); background: var(--bg-secondary); transform: none; box-shadow: none; }
            #settings-modal .settings-tab:disabled { cursor: not-allowed; opacity: .7; }
            .settings-content { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 18px 22px; scrollbar-color: #94a3b8 transparent; }
            .settings-section[hidden] { display: none; }
            .settings-group { margin: 0 0 22px; }
            .settings-group h3 { margin: 0 0 10px; padding-bottom: 7px; border-bottom: 1px solid var(--border-light); font-size: .98rem; font-weight: 800; }
            .settings-section-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-bottom: 10px; margin-bottom: 10px; border-bottom: 1px solid var(--border-light); flex-wrap: wrap; }
            .settings-section-head h3 { margin: 0; padding: 0; border: 0; font-size: 1rem; font-weight: 800; }
            .settings-section-head p { margin: 2px 0 0; }
            #settings-modal .settings-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 36px; padding: 0 13px; border: 1px solid transparent; border-radius: 9px; font: inherit; font-size: .82rem; font-weight: 700; line-height: 1; white-space: nowrap; cursor: pointer; transition: background .15s ease, border-color .15s ease, color .15s ease, transform .12s ease; }
            #settings-modal .settings-btn:active:not(:disabled) { transform: scale(.98); }
            #settings-modal .settings-btn:disabled { opacity: .5; cursor: not-allowed; }
            #settings-modal .settings-btn--primary-soft { color: #1d4ed8; background: rgba(37, 99, 235, .10); border-color: rgba(37, 99, 235, .24); }
            #settings-modal .settings-btn--primary-soft:not(:disabled):hover { color: #1e40af; background: rgba(37, 99, 235, .17); border-color: rgba(37, 99, 235, .40); transform: none; box-shadow: none; }
            #settings-modal .settings-btn--danger-soft { color: #dc2626; background: rgba(239, 68, 68, .08); border-color: rgba(239, 68, 68, .22); }
            #settings-modal .settings-btn--danger-soft:not(:disabled):hover { color: #b91c1c; background: rgba(239, 68, 68, .15); border-color: rgba(239, 68, 68, .40); transform: none; box-shadow: none; }
            #settings-modal .settings-btn--sm { min-height: 34px; padding: 0 11px; font-size: .78rem; }
            html.dark #settings-modal .settings-btn--primary-soft { color: #93c5fd; background: rgba(59, 130, 246, .16); border-color: rgba(96, 165, 250, .30); }
            html.dark #settings-modal .settings-btn--primary-soft:not(:disabled):hover { color: #bfdbfe; background: rgba(59, 130, 246, .26); }
            html.dark #settings-modal .settings-btn--danger-soft { color: #fca5a5; background: rgba(239, 68, 68, .14); border-color: rgba(248, 113, 113, .28); }
            html.dark #settings-modal .settings-btn--danger-soft:not(:disabled):hover { color: #fecaca; background: rgba(239, 68, 68, .24); }
            .settings-card-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; padding-bottom: 10px; border-bottom: 1px dashed var(--border-light); flex-wrap: wrap; }
            .settings-card-subhead { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 14px 0 8px; flex-wrap: wrap; }
            .settings-card-subhead h4 { margin: 0; }
            .settings-switch-stack { display: flex; flex-direction: column; gap: 8px; padding-top: 2px; }
            #settings-modal .sg-switch { display: inline-flex; align-items: center; gap: 8px; }
            .settings-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 16px; }
            .settings-field { min-width: 0; }
            .settings-field label, .settings-range-title { display: block; margin-bottom: 5px; font-size: .82rem; font-weight: 700; color: var(--text-primary); }
            .settings-input-wrap { display: flex; align-items: center; gap: 8px; min-height: 42px; padding: 0 10px; border: 1px solid var(--border-light); border-radius: 8px; background: var(--bg-secondary); }
            .settings-control { width: 100%; min-width: 0; padding: 9px 0; border: 0; outline: 0; color: var(--text-primary); background: transparent; font: inherit; font-size: .95rem; font-variant-numeric: tabular-nums; }
            .settings-control:disabled { cursor: not-allowed; color: var(--text-primary); -webkit-text-fill-color: var(--text-primary); opacity: 1; }
            .settings-unit { flex: 0 0 auto; color: var(--text-secondary); font-size: .75rem; }
            .settings-range { grid-column: 1 / -1; margin: 0; padding: 14px; border: 1px solid var(--border-light); border-radius: 12px; background: var(--bg-secondary); }
            .settings-range-title { margin-bottom: 8px; }
            .settings-range-row { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin-top: 8px; }
            .settings-range-row label { display: block; margin-bottom: 3px; color: var(--text-secondary); font-size: .72rem; }
            .settings-range-row .settings-input-wrap { min-height: 38px; }
            .settings-range-row .settings-control { padding: 7px 0; font-size: .88rem; }
            .settings-custom-field-row { display: grid; grid-template-columns: minmax(0, 1.8fr) minmax(0, 1.2fr) minmax(0, 1.3fr) auto; align-items: start; gap: 10px; margin-top: 10px; padding: 10px; border: 1px solid var(--border-light); border-radius: 10px; background: var(--bg-tertiary); }
            .settings-custom-field-row > .settings-btn { margin-top: 23px; height: 42px; }
            .settings-custom-options { grid-column: 1 / -1; margin: 4px 0 0; padding: 10px 12px; border: 1px solid var(--border-light); border-radius: 8px; background: var(--bg-secondary); }
            .settings-custom-options-foot { margin-top: 10px; display: flex; justify-content: flex-start; }
            .settings-custom-option-row { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr) auto; align-items: end; gap: 8px; margin-top: 8px; }
            .settings-custom-option-row .settings-input-wrap { min-height: 38px; }
            .settings-custom-option-row .settings-control { padding: 7px 0; font-size: .88rem; }
            .settings-custom-option-row > .settings-btn { height: 38px; }
            .settings-note { margin: 0; color: var(--text-secondary); font-size: .8rem; }
            .settings-footer { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 14px 22px; border-top: 1px solid var(--border-light); background: var(--bg-secondary); }
            .settings-permission { color: var(--text-secondary); font-size: .8rem; }
            #settings-modal #save-settings { flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 42px; padding: 0 20px; border: 1px solid transparent; border-radius: 10px; color: #fff; background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%); box-shadow: 0 4px 12px rgba(37, 99, 235, .26); font: inherit; font-size: .9rem; font-weight: 800; cursor: pointer; transition: filter .15s ease, transform .12s ease, box-shadow .15s ease; }
            #settings-modal #save-settings:not(:disabled):hover { filter: brightness(1.06); box-shadow: 0 6px 16px rgba(37, 99, 235, .34); background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%); transform: translateY(-1px); }
            #settings-modal #save-settings:active:not(:disabled) { transform: scale(.98); }
            #settings-modal #save-settings:disabled { cursor: not-allowed; color: var(--text-secondary); background: var(--bg-tertiary); border-color: var(--border-light); box-shadow: none; opacity: .75; }
            @media (max-width: 620px) {
                #settings-modal { inset: 2vh 50% auto auto; width: calc(100vw - 18px); max-height: 96vh; border-radius: 12px; }
                .settings-header, .settings-content { padding-right: 14px; padding-left: 14px; }
                .settings-status, .settings-tabs, .settings-footer { padding-right: 14px; padding-left: 14px; }
                .settings-tabs { flex-wrap: wrap; overflow-x: visible; }
                .settings-fields { grid-template-columns: minmax(0, 1fr); }
                .settings-range-row { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px; }
                .settings-custom-field-row { grid-template-columns: minmax(0, 1fr); }
                .settings-custom-field-row > .settings-btn { margin-top: 4px; width: 100%; }
                .settings-custom-options { grid-column: auto; }
                .settings-custom-option-row { grid-template-columns: minmax(0, 1fr); }
                .settings-custom-option-row > .settings-btn { width: 100%; }
                .settings-range { grid-column: auto; }
                .settings-footer { align-items: stretch; flex-direction: column; }
                #save-settings { width: 100%; }
            }
        </style>
        <div id="settings-overlay" class="hidden"></div>
        <section id="settings-modal" class="hidden" role="dialog" aria-modal="true" aria-labelledby="settings-title">
            <header class="settings-header">
                <div>
                    <h2 id="settings-title"><i class="ti ti-settings" aria-hidden="true"></i> Configuración de precios</h2>
                </div>
                <button id="close-settings" class="settings-close" type="button" aria-label="Cerrar configuración" title="Cerrar">
                    <i class="ti ti-x" aria-hidden="true"></i>
                </button>
            </header>
            <div id="settings-status" class="settings-status" role="status" aria-live="polite"></div>
            <nav class="settings-tabs" role="tablist" aria-label="Secciones de precios"></nav>
            <div class="settings-content"></div>
            <footer class="settings-footer">
                <span class="settings-permission" id="settings-permission"></span>
                <button id="save-settings" type="button"><i class="ti ti-device-floppy" aria-hidden="true"></i> Guardar precios</button>
            </footer>
        </section>`;
        this.renderTabs();
    }

    renderTabs() {
        this.renderCatalog = window.ServigacoPricing.get();
        this.querySelector('.settings-tabs').innerHTML = SETTINGS_SECTIONS.map(section => `
            <button type="button" class="settings-tab" id="settings-tab-${section.id}" role="tab" data-section="${section.id}" aria-controls="settings-panel-${section.id}" aria-selected="${section.id === this.activeSection}" tabindex="${section.id === this.activeSection ? '0' : '-1'}">
                ${section.label}
            </button>
        `).join('');
        this.querySelector('.settings-content').innerHTML = SETTINGS_SECTIONS.map(section => `
            <div class="settings-section" id="settings-panel-${section.id}" role="tabpanel" aria-labelledby="settings-tab-${section.id}" tabindex="0" data-panel="${section.id}" ${section.id === this.activeSection ? '' : 'hidden'}>
                ${section.id === 'services' ? `
                    <section class="settings-group">
                        <div class="settings-section-head">
                            <div>
                                <h3>Servicios adicionales</h3>
                                <p class="settings-note">Elige en qué calculadora aparece cada servicio y configura los datos que se pedirán al cotizarlo.</p>
                            </div>
                            <button type="button" class="settings-btn settings-btn--primary-soft" id="add-custom-service" ${Object.keys(this.renderCatalog.customServices || {}).length >= 50 ? 'disabled' : ''}><i class="ti ti-plus" aria-hidden="true"></i> Agregar servicio</button>
                        </div>
                        <div id="custom-services-list"></div>
                    </section>
                ` : ''}
                ${section.groups.map((group, groupIndex) => `
                    <section class="settings-group">
                        <h3>${group.title}</h3>
                        <div class="settings-fields">
                            ${group.fields.map((field, fieldIndex) => this.renderField(field, `${section.id}-${groupIndex}-${fieldIndex}`)).join('')}
                        </div>
                    </section>
                `).join('')}
            </div>
        `).join('');
        this.renderCustomServices();
    }

    renderCustomServices() {
        const list = this.querySelector('#custom-services-list');
        if (!list) return;
        const services = this.renderCatalog?.customServices || {};
        const entries = Object.entries(services);
        const maxOptions = window.ServigacoPricing.maxCustomServiceOptions;
        const renderField = (serviceId, service, field) => {
            const fieldId = escapeSettingsHtml(field.id);
            const fieldType = ['text', 'number', 'select'].includes(field.type) ? field.type : 'text';
            const priceAffectsTotal = field.priceAffectsTotal !== false;
            const options = Array.isArray(field.options) && field.options.length
                ? field.options
                : [{ id: 'opcion-1', label: 'Opción 1', price: '' }];
            return `
                <div class="settings-custom-field-row" data-custom-detail="${fieldId}">
                    <div class="settings-field"><label for="service-${escapeSettingsHtml(serviceId)}-field-${fieldId}">Etiqueta</label><div class="settings-input-wrap"><input id="service-${escapeSettingsHtml(serviceId)}-field-${fieldId}" class="settings-control" data-custom-field="field-label" type="text" maxlength="60" required value="${escapeSettingsHtml(field.label || '')}"></div></div>
                    <div class="settings-field"><label for="service-${escapeSettingsHtml(serviceId)}-type-${fieldId}">Tipo de dato</label><div class="settings-input-wrap"><select id="service-${escapeSettingsHtml(serviceId)}-type-${fieldId}" class="settings-control" data-custom-field="field-type">
                        <option value="text" ${fieldType === 'text' ? 'selected' : ''}>Texto</option>
                        <option value="number" ${fieldType === 'number' ? 'selected' : ''}>Número</option>
                        <option value="select" ${fieldType === 'select' ? 'selected' : ''}>Lista de opciones</option>
                    </select></div></div>
                    <div class="settings-field">
                        <label>Validación</label>
                        <div class="settings-switch-stack">
                            <label class="sg-switch settings-note"><input type="checkbox" role="switch" data-custom-field="field-required" ${fieldType === 'select' && priceAffectsTotal ? 'checked disabled' : (field.required ? 'checked' : '')}><span class="sg-switch-track" aria-hidden="true"><span class="sg-switch-thumb"></span></span><span class="sg-switch-label">Obligatorio</span></label>
                            ${fieldType === 'select' ? `
                                <label class="sg-switch settings-note"><input type="checkbox" role="switch" data-custom-field="field-price-affects" ${priceAffectsTotal ? 'checked' : ''}><span class="sg-switch-track" aria-hidden="true"><span class="sg-switch-thumb"></span></span><span class="sg-switch-label">Cada opción define el precio</span></label>
                            ` : ''}
                        </div>
                    </div>
                    <button type="button" class="settings-btn settings-btn--danger-soft settings-btn--sm" data-remove-custom-detail="${fieldId}" aria-label="Eliminar campo ${escapeSettingsHtml(field.label || '')}"><i class="ti ti-trash" aria-hidden="true"></i> Eliminar</button>
                    ${fieldType === 'select' ? `
                        <div class="settings-custom-options">
                            <p class="settings-note">${priceAffectsTotal
                                ? 'Seleccionar una opción reemplaza el precio base; en modalidad por unidad se multiplica por la cantidad.'
                                : 'Las opciones describen el servicio y no cambian el precio base.'}</p>
                            <div class="settings-custom-option-list">
                                ${options.map((option, optionIndex) => `
                                    <div class="settings-custom-option-row" data-custom-option="${escapeSettingsHtml(option.id || `opcion-${optionIndex + 1}`)}">
                                        <div class="settings-field"><label for="service-${escapeSettingsHtml(serviceId)}-${fieldId}-option-${escapeSettingsHtml(option.id || optionIndex)}-label">Nombre de opción</label><div class="settings-input-wrap"><input id="service-${escapeSettingsHtml(serviceId)}-${fieldId}-option-${escapeSettingsHtml(option.id || optionIndex)}-label" class="settings-control" data-custom-option-field="label" type="text" maxlength="60" required value="${escapeSettingsHtml(option.label || '')}"></div></div>
                                        <div class="settings-field"><label for="service-${escapeSettingsHtml(serviceId)}-${fieldId}-option-${escapeSettingsHtml(option.id || optionIndex)}-price">Precio por ${escapeSettingsHtml(service.pricingMode === 'unit' ? 'unidad' : 'servicio')} (RD$)</label><div class="settings-input-wrap"><input id="service-${escapeSettingsHtml(serviceId)}-${fieldId}-option-${escapeSettingsHtml(option.id || optionIndex)}-price" class="settings-control" data-custom-option-field="price" type="number" min="0" step="0.01" ${priceAffectsTotal ? 'required' : ''} value="${escapeSettingsHtml(option.price ?? '')}"><span class="settings-unit">RD$</span></div></div>
                                        <button type="button" class="settings-btn settings-btn--danger-soft settings-btn--sm" data-remove-custom-option="${escapeSettingsHtml(option.id || `opcion-${optionIndex + 1}`)}" aria-label="Eliminar opción ${escapeSettingsHtml(option.label || '')}"><i class="ti ti-x" aria-hidden="true"></i> Quitar</button>
                                    </div>
                                `).join('')}
                            </div>
                            <div class="settings-custom-options-foot">
                                <button type="button" class="settings-btn settings-btn--primary-soft settings-btn--sm" data-add-custom-option="${fieldId}" ${options.length >= maxOptions ? 'disabled' : ''}><i class="ti ti-plus" aria-hidden="true"></i> Agregar opción</button>
                            </div>
                        </div>
                    ` : ''}
                </div>
            `;
        };
        list.innerHTML = entries.length ? entries.map(([id, service]) => `
            <fieldset class="settings-range" data-custom-service="${escapeSettingsHtml(id)}" style="margin:12px 0">
                <legend class="settings-range-title">${escapeSettingsHtml(service.name || 'Servicio nuevo')}</legend>
                <div class="settings-card-header">
                    <label class="sg-switch settings-note"><input type="checkbox" role="switch" data-custom-field="active" ${service.active ? 'checked' : ''}><span class="sg-switch-track" aria-hidden="true"><span class="sg-switch-thumb"></span></span><span class="sg-switch-label">Disponible en la calculadora</span></label>
                    <button type="button" class="settings-btn settings-btn--danger-soft settings-btn--sm" data-remove-custom-service="${escapeSettingsHtml(id)}" aria-label="Eliminar ${escapeSettingsHtml(service.name || 'servicio')}"><i class="ti ti-trash" aria-hidden="true"></i> Eliminar servicio</button>
                </div>
                <div class="settings-fields">
                    <div class="settings-field"><label for="service-${escapeSettingsHtml(id)}-name">Nombre del servicio</label><div class="settings-input-wrap"><input id="service-${escapeSettingsHtml(id)}-name" class="settings-control" data-custom-field="name" type="text" maxlength="60" required value="${escapeSettingsHtml(service.name || '')}"></div></div>
                    <div class="settings-field"><label for="service-${escapeSettingsHtml(id)}-placement">Aparece en</label><div class="settings-input-wrap"><select id="service-${escapeSettingsHtml(id)}-placement" class="settings-control" data-custom-field="placement">
                        <option value="general" ${service.placement === 'general' ? 'selected' : ''}>Servicios Generales</option>
                        <option value="tesis" ${service.placement === 'tesis' ? 'selected' : ''}>Calculadora de Tesis</option>
                    </select></div></div>
                    <div class="settings-field"><label for="service-${escapeSettingsHtml(id)}-pricing">Cómo se cobra</label><div class="settings-input-wrap"><select id="service-${escapeSettingsHtml(id)}-pricing" class="settings-control" data-custom-field="pricingMode"><option value="fixed" ${service.pricingMode === 'fixed' ? 'selected' : ''}>Precio fijo</option><option value="unit" ${service.pricingMode === 'unit' ? 'selected' : ''}>Por unidad</option></select></div></div>
                    <div class="settings-field"><label for="service-${escapeSettingsHtml(id)}-price">Precio base (RD$)</label><div class="settings-input-wrap"><input id="service-${escapeSettingsHtml(id)}-price" class="settings-control" data-custom-field="price" type="number" min="0" step="0.01" required value="${escapeSettingsHtml(service.price ?? 0)}"><span class="settings-unit">RD$</span></div></div>
                    <div class="settings-field"><label for="service-${escapeSettingsHtml(id)}-quantity-label">Etiqueta de cantidad</label><div class="settings-input-wrap"><input id="service-${escapeSettingsHtml(id)}-quantity-label" class="settings-control" data-custom-field="quantityLabel" type="text" maxlength="40" required value="${escapeSettingsHtml(service.quantityLabel || 'Cantidad')}"></div></div>
                </div>
                <div class="settings-group" style="margin:14px 0 0">
                    <div class="settings-card-subhead">
                        <h4 class="settings-range-title">Datos que se pedirán al cotizar</h4>
                        <button type="button" class="settings-btn settings-btn--primary-soft settings-btn--sm" data-add-custom-detail="${escapeSettingsHtml(id)}"><i class="ti ti-plus" aria-hidden="true"></i> Agregar campo</button>
                    </div>
                    ${(Array.isArray(service.fields) ? service.fields : []).map(field => renderField(id, service, field)).join('')}
                </div>
            </fieldset>
        `).join('') : '<p class="settings-note" style="margin:14px 0">Todavía no hay servicios adicionales. Agrégalos aquí y aparecerán en el selector de la calculadora.</p>';
    }

    renderField(field, idPrefix) {
        if (field.type === 'ranges') {
            const ranges = getSettingsValue(this.renderCatalog, field.path);
            return `
                <fieldset class="settings-range">
                    <legend class="settings-range-title">${field.label} <span class="settings-unit">RD$ / página</span></legend>
                    ${ranges.map((range, index) => `
                        <div class="settings-range-row">
                            ${this.renderInput([...field.path, index, 'min'], 'Desde', `${idPrefix}-${index}-min`, 'number', 'páginas', '1')}
                            ${this.renderInput([...field.path, index, 'max'], 'Hasta', `${idPrefix}-${index}-max`, 'max', 'vacío = sin límite', '1')}
                            ${this.renderInput([...field.path, index, 'precio'], `Precio ${index + 1}`, `${idPrefix}-${index}-precio`, 'number', 'RD$', '0.01')}
                        </div>
                    `).join('')}
                </fieldset>
            `;
        }
        return this.renderInput(field.path, field.label, idPrefix, field.type || 'number', field.unit || 'RD$', field.step || '0.01');
    }

    renderInput(path, label, id, type, unit, step) {
        const value = getSettingsValue(this.renderCatalog, path);
        const inputType = type === 'text' ? 'text' : 'number';
        const optionalMax = type === 'max';
        const min = type === 'number' && step === '1' ? '1' : '0';
        return `
            <div class="settings-field">
                <label for="${id}">${label}</label>
                <div class="settings-input-wrap">
                    <input id="${id}" class="settings-control" type="${inputType}" data-price-input
                        data-path="${encodeURIComponent(JSON.stringify(path))}" data-kind="${type}"
                        value="${escapeSettingsHtml(value == null ? '' : value)}"
                        ${inputType === 'number' ? `min="${min}" step="${step}"` : ''}
                        ${optionalMax ? '' : 'required'}>
                    <span class="settings-unit">${unit}</span>
                </div>
            </div>
        `;
    }

    renderFields(catalog = window.ServigacoPricing.get()) {
        this.renderCatalog = catalog;
        this.querySelectorAll('[data-price-input]').forEach(input => {
            const path = JSON.parse(decodeURIComponent(input.dataset.path));
            const value = getSettingsValue(catalog, path);
            input.value = value == null ? '' : String(value);
        });
        this.renderCustomServices();
    }

    readCustomServiceFields(card) {
        return Array.from(card.querySelectorAll('[data-custom-detail]')).map(field => {
            const type = field.querySelector('[data-custom-field="field-type"]').value;
            const priceAffectsInput = field.querySelector('[data-custom-field="field-price-affects"]');
            const priceAffectsTotal = type === 'select' && (priceAffectsInput ? priceAffectsInput.checked : true);
            const required = priceAffectsTotal
                || field.querySelector('[data-custom-field="field-required"]').checked;
            const result = {
                id: field.dataset.customDetail,
                label: field.querySelector('[data-custom-field="field-label"]').value,
                type,
                required
            };
            if (type === 'select') {
                const optionRows = Array.from(field.querySelectorAll('[data-custom-option]'));
                result.priceAffectsTotal = priceAffectsTotal;
                result.options = (optionRows.length ? optionRows : [null]).map((row, index) => {
                    const id = row?.dataset.customOption || `opcion-${index + 1}`;
                    const label = row?.querySelector('[data-custom-option-field="label"]')?.value || '';
                    const rawPrice = row?.querySelector('[data-custom-option-field="price"]')?.value.trim() || '';
                    const option = { id, label };
                    if (rawPrice !== '') option.price = Number(rawPrice);
                    else if (priceAffectsTotal) option.price = null;
                    return option;
                });
            }
            return result;
        });
    }

    syncCustomServicesFromDOM() {
        const services = {};
        this.querySelectorAll('[data-custom-service]').forEach(card => {
            const readValue = name => card.querySelector(`[data-custom-field="${name}"]`);
            const priceInput = readValue('price');
            services[card.dataset.customService] = {
                name: readValue('name').value,
                placement: readValue('placement').value,
                pricingMode: readValue('pricingMode').value,
                price: Number(priceInput.value) || 0,
                quantityLabel: readValue('quantityLabel').value,
                active: readValue('active').checked,
                fields: this.readCustomServiceFields(card)
            };
        });
        this.renderCatalog.customServices = services;
    }

    setupEvents() {
        this.querySelector('#close-settings').addEventListener('click', () => this.close());
        this.querySelector('#settings-overlay').addEventListener('click', () => this.close());
        this.querySelector('#save-settings').addEventListener('click', () => this.save());
        this.querySelector('.settings-tabs').addEventListener('click', event => {
            const tab = event.target.closest('[data-section]');
            if (!tab) return;
            this.activeSection = tab.dataset.section;
            this.querySelectorAll('.settings-tabs [role="tab"]').forEach(button => {
                button.setAttribute('aria-selected', String(button === tab));
                button.tabIndex = button === tab ? 0 : -1;
            });
            this.querySelectorAll('.settings-section').forEach(panel => {
                panel.hidden = panel.dataset.panel !== this.activeSection;
            });
        });
        this.querySelector('.settings-tabs').addEventListener('keydown', event => {
            const tabs = Array.from(this.querySelectorAll('.settings-tabs [role="tab"]'));
            const currentIndex = tabs.indexOf(event.target.closest('[role="tab"]'));
            if (currentIndex < 0) return;
            let nextIndex = currentIndex;
            if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length;
            else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
            else if (event.key === 'Home') nextIndex = 0;
            else if (event.key === 'End') nextIndex = tabs.length - 1;
            else return;
            event.preventDefault();
            tabs[nextIndex].focus();
            tabs[nextIndex].click();
        });
        this.querySelector('.settings-content').addEventListener('input', event => {
            if (!event.target.matches('[data-price-input], [data-custom-field], [data-custom-option-field]')) return;
            if (event.target.dataset.customField === 'name') {
                const card = event.target.closest('[data-custom-service]');
                const legend = card?.querySelector('legend');
                if (legend) legend.textContent = event.target.value.trim() || 'Servicio nuevo';
            }
            if (event.target.matches('[data-custom-field], [data-custom-option-field]')) this.syncCustomServicesFromDOM();
            this.dirty = true;
            this.updateStatus();
            this.updateControls();
        });
        this.querySelector('.settings-content').addEventListener('change', event => {
            if (!event.target.matches('[data-custom-field], [data-custom-option-field]')) return;
            const rerender = event.target.matches('[data-custom-field="field-type"], [data-custom-field="field-price-affects"], [data-custom-field="pricingMode"]');
            const serviceId = event.target.closest('[data-custom-service]')?.dataset.customService;
            const fieldId = event.target.closest('[data-custom-detail]')?.dataset.customDetail;
            const focusOption = event.target.matches('[data-custom-field="field-type"]') && event.target.value === 'select';
            this.syncCustomServicesFromDOM();
            this.dirty = true;
            this.updateStatus();
            if (rerender) this.renderCustomServices();
            this.updateControls();
            if (rerender && serviceId && fieldId) {
                const fieldSelector = `[data-custom-service="${serviceId}"] [data-custom-detail="${fieldId}"]`;
                const focusTarget = focusOption
                    ? this.querySelector(`${fieldSelector} [data-custom-option-field="label"]`)
                    : this.querySelector(`${fieldSelector} [data-custom-field="${event.target.dataset.customField}"]`);
                focusTarget?.focus();
            }
        });
        this.querySelector('.settings-content').addEventListener('click', event => {
            if (event.target.closest('#add-custom-service')) {
                if (!this.canEdit()) return;
                this.syncCustomServicesFromDOM();
                const services = this.renderCatalog.customServices || (this.renderCatalog.customServices = {});
                if (Object.keys(services).length >= 50) {
                    this.showError('El catálogo admite hasta 50 servicios adicionales.');
                    return;
                }
                const id = `servicio-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
                services[id] = {
                    name: '',
                    placement: 'general',
                    pricingMode: 'unit',
                    price: 0,
                    quantityLabel: 'Cantidad',
                    active: true,
                    fields: [{ id: 'detalle', label: 'Descripción', type: 'text', required: true }]
                };
                this.dirty = true;
                this.renderCustomServices();
                this.updateStatus();
                this.updateControls();
                this.querySelector(`[data-custom-service="${id}"] [data-custom-field="name"]`)?.focus();
                return;
            }
            const addOption = event.target.closest('[data-add-custom-option]');
            if (addOption) {
                if (!this.canEdit()) return;
                const fieldRow = addOption.closest('[data-custom-detail]');
                const card = addOption.closest('[data-custom-service]');
                if (!fieldRow || !card) return;
                this.syncCustomServicesFromDOM();
                const serviceId = card.dataset.customService;
                const fieldId = fieldRow.dataset.customDetail;
                const service = this.renderCatalog.customServices?.[serviceId];
                const field = service?.fields.find(item => item.id === fieldId);
                if (!field) return;
                if (field.options.length >= window.ServigacoPricing.maxCustomServiceOptions) {
                    this.showError(`Cada lista admite hasta ${window.ServigacoPricing.maxCustomServiceOptions} opciones.`);
                    return;
                }
                const optionId = `opcion-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
                field.options.push({ id: optionId, label: 'Opción nueva' });
                this.dirty = true;
                this.renderCustomServices();
                this.updateStatus();
                this.updateControls();
                this.querySelector(`[data-custom-service="${serviceId}"] [data-custom-detail="${fieldId}"] [data-custom-option="${optionId}"] [data-custom-option-field="label"]`)?.focus();
                return;
            }
            const removeOption = event.target.closest('[data-remove-custom-option]');
            if (removeOption) {
                if (!this.canEdit()) return;
                const optionRow = removeOption.closest('[data-custom-option]');
                const fieldRow = removeOption.closest('[data-custom-detail]');
                const card = removeOption.closest('[data-custom-service]');
                if (!optionRow || !fieldRow || !card) return;
                const optionRows = Array.from(fieldRow.querySelectorAll('[data-custom-option]'));
                const optionIndex = optionRows.indexOf(optionRow);
                this.syncCustomServicesFromDOM();
                const serviceId = card.dataset.customService;
                const fieldId = fieldRow.dataset.customDetail;
                const service = this.renderCatalog.customServices?.[serviceId];
                const field = service?.fields.find(item => item.id === fieldId);
                if (!field) return;
                if (field.options.length <= 1) {
                    this.showError('Cada lista debe conservar al menos una opción.');
                    return;
                }
                field.options.splice(optionIndex, 1);
                const focusOptionId = field.options[Math.min(optionIndex, field.options.length - 1)]?.id;
                this.dirty = true;
                this.renderCustomServices();
                this.updateStatus();
                this.updateControls();
                if (focusOptionId) {
                    this.querySelector(`[data-custom-service="${serviceId}"] [data-custom-detail="${fieldId}"] [data-custom-option="${focusOptionId}"] [data-custom-option-field="label"]`)?.focus();
                }
                return;
            }
            const addDetail = event.target.closest('[data-add-custom-detail]');
            if (addDetail) {
                if (!this.canEdit()) return;
                this.syncCustomServicesFromDOM();
                const id = addDetail.dataset.addCustomDetail;
                const service = this.renderCatalog.customServices?.[id];
                if (!service) return;
                service.fields = Array.isArray(service.fields) ? service.fields : [];
                if (service.fields.length >= 8) {
                    this.showError('Cada servicio admite hasta 8 campos.');
                    return;
                }
                const fieldId = `dato-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
                service.fields.push({ id: fieldId, label: 'Dato nuevo', type: 'text', required: false });
                this.dirty = true;
                this.renderCustomServices();
                this.updateStatus();
                this.updateControls();
                this.querySelector(`[data-custom-service="${id}"] [data-custom-detail="${fieldId}"] [data-custom-field="field-label"]`)?.focus();
                return;
            }
            const removeDetail = event.target.closest('[data-remove-custom-detail]');
            if (removeDetail) {
                if (!this.canEdit()) return;
                const row = removeDetail.closest('[data-custom-detail]');
                const card = row?.closest('[data-custom-service]');
                const rows = Array.from(card?.querySelectorAll('[data-custom-detail]') || []);
                const rowIndex = rows.indexOf(row);
                const focusTarget = rows[rowIndex + 1]?.querySelector('[data-custom-field="field-label"]')
                    || rows[rowIndex - 1]?.querySelector('[data-custom-field="field-label"]')
                    || card?.querySelector('[data-add-custom-detail]');
                row?.remove();
                this.syncCustomServicesFromDOM();
                this.dirty = true;
                this.updateStatus();
                this.updateControls();
                focusTarget?.focus();
                return;
            }
            const remove = event.target.closest('[data-remove-custom-service]');
            if (remove) {
                if (!this.canEdit()) return;
                const card = remove.closest('[data-custom-service]');
                const cards = Array.from(this.querySelectorAll('[data-custom-service]'));
                const cardIndex = cards.indexOf(card);
                const nextId = cards[cardIndex + 1]?.dataset.customService;
                const previousId = cards[cardIndex - 1]?.dataset.customService;
                card?.remove();
                this.syncCustomServicesFromDOM();
                this.renderCustomServices();
                this.dirty = true;
                this.updateStatus();
                this.updateControls();
                const focusTarget = nextId
                    ? this.querySelector(`[data-custom-service="${nextId}"] [data-custom-field="name"]`)
                    : previousId
                        ? this.querySelector(`[data-custom-service="${previousId}"] [data-custom-field="name"]`)
                        : this.querySelector('#add-custom-service');
                focusTarget?.focus();
            }
        });
        this.addEventListener('keydown', event => {
            if (this.querySelector('#settings-modal').classList.contains('hidden')) return;
            if (event.key === 'Escape') {
                event.preventDefault();
                this.close();
                return;
            }
            if (event.key === 'Tab') {
                const focusable = Array.from(this.querySelectorAll('#settings-modal button:not([disabled]), #settings-modal input:not([disabled]), #settings-modal select:not([disabled]), #settings-modal [tabindex="0"]'))
                    .filter(element => element.getClientRects().length > 0);
                if (!focusable.length) return;
                const first = focusable[0];
                const last = focusable[focusable.length - 1];
                if (event.shiftKey && (document.activeElement === first || !this.querySelector('#settings-modal').contains(document.activeElement))) {
                    event.preventDefault();
                    last.focus();
                } else if (!event.shiftKey && (document.activeElement === last || !this.querySelector('#settings-modal').contains(document.activeElement))) {
                    event.preventDefault();
                    first.focus();
                }
            }
        });
    }

    canEdit() {
        return this.isAdmin && this.status.ready && !this.conflict && !this.saving;
    }

    showError(message) {
        const status = this.querySelector('#settings-status');
        if (!status) return;
        status.textContent = message;
        status.hidden = false;
        status.dataset.error = 'true';
    }

    handleCatalogChange(catalog, status) {
        this.status = status;
        if (!this.querySelector('#settings-modal').classList.contains('hidden')) {
            if (this.dirty) {
                this.conflict = true;
            } else {
                this.renderFields(catalog);
            }
        } else {
            this.renderCatalog = catalog;
        }
        this.updateStatus();
        this.updateControls();
    }

    async refreshPermission() {
        const user = window.firebase?.auth?.().currentUser;
        this.isAdmin = false;
        if (user) {
            try {
                const token = await user.getIdTokenResult();
                this.isAdmin = token.claims.admin === true;
            } catch (error) {
                console.error('[Configuración] No se pudo comprobar el claim de administrador:', error);
            }
        }
        this.updateStatus();
        this.updateControls();
    }

    updateStatus() {
        const status = this.querySelector('#settings-status');
        if (!status) return;
        const message = this.conflict
            ? 'Los precios cambiaron en otra sesión. Cierra y vuelve a abrir para ver los valores nuevos.'
            : !this.status.ready
                ? this.status.message
                : '';
        status.textContent = message;
        status.hidden = !message;
        status.dataset.error = String(this.conflict || !this.status.ready);
        const permission = this.querySelector('#settings-permission');
        if (permission) {
            permission.textContent = this.isAdmin
                ? ''
                : 'Solo lectura · inicia sesión como administrador para guardar.';
        }
    }

    updateControls() {
        const canEdit = this.canEdit();
        this.querySelectorAll('[data-price-input]').forEach(input => {
            input.disabled = !canEdit;
        });
        this.querySelectorAll('[data-custom-field], [data-custom-option-field], #add-custom-service, [data-remove-custom-service], [data-add-custom-detail], [data-remove-custom-detail], [data-add-custom-option], [data-remove-custom-option]').forEach(control => {
            control.disabled = !canEdit;
        });
        this.querySelectorAll('[data-custom-service]').forEach(card => {
            const addField = card.querySelector('[data-add-custom-detail]');
            if (addField) addField.disabled = !canEdit || card.querySelectorAll('[data-custom-detail]').length >= 8;
            card.querySelectorAll('[data-custom-detail]').forEach(field => {
                const optionCount = field.querySelectorAll('[data-custom-option]').length;
                const addOption = field.querySelector('[data-add-custom-option]');
                if (addOption) addOption.disabled = !canEdit || optionCount >= window.ServigacoPricing.maxCustomServiceOptions;
                const required = field.querySelector('[data-custom-field="field-required"]');
                const priceAffectsTotal = field.querySelector('[data-custom-field="field-price-affects"]')?.checked;
                if (required) required.disabled = !canEdit || priceAffectsTotal;
                field.querySelectorAll('[data-remove-custom-option]').forEach(button => {
                    button.disabled = !canEdit || optionCount <= 1;
                });
            });
        });
        const addService = this.querySelector('#add-custom-service');
        if (addService) addService.disabled = !canEdit || this.querySelectorAll('[data-custom-service]').length >= 50;
        const closeButton = this.querySelector('#close-settings');
        if (closeButton) closeButton.disabled = this.saving;
        const saveButton = this.querySelector('#save-settings');
        if (saveButton) {
            saveButton.disabled = !canEdit;
            saveButton.innerHTML = this.saving
                ? '<i class="ti ti-loader-2" aria-hidden="true"></i> Guardando…'
                : '<i class="ti ti-device-floppy" aria-hidden="true"></i> Guardar precios';
        }
    }

    async save() {
        if (!window.ServigacoPricing || !this.canEdit()) return;
        const draft = window.ServigacoPricing.get();
        let saved = false;
        try {
            this.querySelectorAll('[data-price-input]').forEach(input => {
                if (!input.reportValidity()) throw new Error('Completa todos los campos requeridos con valores válidos.');
                const path = JSON.parse(decodeURIComponent(input.dataset.path));
                const value = input.value.trim();
                if (input.dataset.kind === 'text') {
                    setSettingsValue(draft, path, value);
                } else if (input.dataset.kind === 'max' && value === '') {
                    setSettingsValue(draft, path, null);
                } else {
                    const number = Number(value);
                    if (!Number.isFinite(number)) throw new Error('Todos los precios y rangos deben ser números finitos.');
                    setSettingsValue(draft, path, number);
                }
            });
            const customServices = {};
            this.querySelectorAll('[data-custom-service]').forEach(card => {
                const id = card.dataset.customService;
                const nameInput = card.querySelector('[data-custom-field="name"]');
                const priceInput = card.querySelector('[data-custom-field="price"]');
                if (!nameInput.reportValidity() || !priceInput.reportValidity()) {
                    throw new Error('Completa el nombre y el precio de cada servicio.');
                }
                const quantityLabel = card.querySelector('[data-custom-field="quantityLabel"]');
                const fieldLabelInputs = Array.from(card.querySelectorAll('[data-custom-field="field-label"]'));
                if (!quantityLabel.reportValidity() || fieldLabelInputs.some(input => !input.reportValidity())) {
                    throw new Error('Completa las etiquetas de cantidad y de cada campo.');
                }
                const optionLabelInputs = Array.from(card.querySelectorAll('[data-custom-option-field="label"]'));
                const optionPriceInputs = Array.from(card.querySelectorAll('[data-custom-option-field="price"]'));
                if (optionLabelInputs.some(input => !input.reportValidity())
                    || optionPriceInputs.some(input => !input.reportValidity())) {
                    throw new Error('Completa el nombre y el precio requerido de cada opción.');
                }
                const fields = this.readCustomServiceFields(card).map(field => ({
                    ...field,
                    label: field.label.trim(),
                    options: field.options?.map(option => ({ ...option, label: option.label.trim() }))
                }));
                customServices[id] = {
                    name: nameInput.value.trim(),
                    placement: card.querySelector('[data-custom-field="placement"]').value,
                    pricingMode: card.querySelector('[data-custom-field="pricingMode"]').value,
                    price: Number(priceInput.value),
                    quantityLabel: quantityLabel.value.trim(),
                    fields,
                    active: card.querySelector('[data-custom-field="active"]').checked
                };
            });
            draft.customServices = customServices;
            const errors = window.ServigacoPricing.validate(draft);
            if (errors.length) throw new Error(errors[0]);
            this.saving = true;
            this.updateControls();
            await window.ServigacoPricing.save(draft);
            this.dirty = false;
            this.conflict = false;
            saved = true;
            this.updateStatus();
            if (typeof window.mostrarNotificacion === 'function') {
                window.mostrarNotificacion('Precios guardados.', 'success');
            }
        } catch (error) {
            console.error('[Configuración] Error guardando precios:', error);
            this.showError(error.message || 'No se pudieron guardar los precios.');
        } finally {
            this.saving = false;
            this.updateControls();
            if (saved) this.close();
        }
    }
}

customElements.define('servigaco-settings', ServigacoSettings);
document.body.insertAdjacentHTML('beforeend', '<servigaco-settings></servigaco-settings>');

function initLiquidGlassButtons() {
    const isTesisPage = document.body.classList.contains('tesis-page');

    if (!document.getElementById('lg-glass-button-styles')) {
        const style = document.createElement('style');
        style.id = 'lg-glass-button-styles';
        style.textContent = `
            button.lg-glass-control:not(.lg-cta-btn) {
                position: relative;
                isolation: isolate;
                -webkit-backdrop-filter: blur(10px) saturate(1.2);
                backdrop-filter: blur(10px) saturate(1.2);
                box-shadow:
                    inset 0 1.5px 0 rgba(255,255,255,.72),
                    inset 1px 0 0 rgba(255,255,255,.34),
                    inset -1px 0 0 rgba(255,255,255,.26),
                    inset 0 -1px 0 rgba(255,255,255,.24),
                    0 4px 11px rgba(22,30,50,.14);
                transition-duration: .18s;
            }
            button.lg-glass-control:not(.lg-cta-btn)::after {
                content: "";
                position: absolute;
                z-index: -1;
                inset: 1px;
                border-radius: inherit;
                background: linear-gradient(142deg, rgba(255,255,255,.26), rgba(255,255,255,.08) 34%, transparent 58%, rgba(255,255,255,.08));
                box-shadow: inset 0 1px 1px rgba(255,255,255,.58), inset 0 -1px 1px rgba(255,255,255,.2);
                pointer-events: none;
            }
            @media (hover: hover) and (pointer: fine) {
                button.lg-glass-control:not(:disabled):not(.lg-cta-btn):hover {
                    filter: brightness(1.055);
                    box-shadow:
                        inset 0 1.5px 0 rgba(255,255,255,.9),
                        inset 1px 0 0 rgba(255,255,255,.48),
                        inset -1px 0 0 rgba(255,255,255,.38),
                        inset 0 -1px 0 rgba(255,255,255,.3),
                        0 7px 16px rgba(22,30,50,.19);
                }
            }
            button.lg-glass-control:not(:disabled):not(.lg-cta-btn):active {
                filter: brightness(.97);
            }
            button.lg-glass-control:focus-visible {
                outline: 3px solid rgba(77,112,230,.72);
                outline-offset: 2px;
            }
            @media (prefers-reduced-motion: reduce) {
                button.lg-glass-control { transition-duration: .01ms !important; }
            }
            .lg-cta-btn {
                --lg-cta-radius: 18px;
                position: relative;
                isolation: isolate;
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 16px;
                width: 100%;
                min-height: 68px;
                padding: 11px 20px;
                overflow: hidden;
                border: 1px solid rgba(255,255,255,.82);
                border-radius: var(--lg-cta-radius);
                color: #323744;
                background:
                    radial-gradient(125% 150% at 8% -35%, rgba(255,255,255,.98), transparent 58%),
                    linear-gradient(135deg, rgba(255,255,255,.80), rgba(235,239,250,.45) 52%, rgba(255,255,255,.64));
                box-shadow:
                    0 12px 28px rgba(44,54,83,.16),
                    0 2px 5px rgba(38,48,76,.10),
                    inset 0 1.5px 0 rgba(255,255,255,.98),
                    inset 1px 0 0 rgba(255,255,255,.65),
                    inset -1px 0 0 rgba(255,255,255,.52),
                    inset 0 -1px 0 rgba(255,255,255,.72);
                -webkit-backdrop-filter: blur(20px) saturate(1.7);
                backdrop-filter: blur(20px) saturate(1.7);
                font: 700 1.15rem/1.2 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
                cursor: pointer;
                user-select: none;
                -webkit-tap-highlight-color: transparent;
                transition: transform .24s cubic-bezier(.2,.8,.2,1), box-shadow .24s ease, background .24s ease;
            }
            .lg-cta-btn::before {
                content: "";
                position: absolute;
                z-index: -1;
                inset: 5px;
                border: 1px solid rgba(255,255,255,.64);
                border-radius: calc(var(--lg-cta-radius) - 5px);
                box-shadow: inset 0 1px 2px rgba(255,255,255,.75), inset 0 -1px 2px rgba(255,255,255,.35);
                pointer-events: none;
            }
            .lg-cta-btn::after {
                content: "";
                position: absolute;
                z-index: 0;
                inset: -45% -25%;
                border-radius: 50%;
                background: linear-gradient(112deg, transparent 32%, rgba(255,255,255,.54) 48%, rgba(255,255,255,.08) 55%, transparent 68%);
                opacity: .76;
                transform: translateX(-42%) rotate(-7deg);
                transition: transform .55s cubic-bezier(.2,.8,.2,1), opacity .3s ease;
                pointer-events: none;
            }
            .lg-cta-btn .lg-cta-label,
            .lg-cta-btn .lg-cta-icon { position: relative; z-index: 1; }
            .lg-cta-btn .lg-cta-icon {
                display: grid;
                flex: 0 0 40px;
                width: 40px;
                height: 40px;
                place-items: center;
                border: 1px solid rgba(255,255,255,.22);
                border-radius: 50%;
                color: #f7f8fc;
                background: linear-gradient(145deg, #4c5262, #292e3b);
                box-shadow: 0 4px 12px rgba(35,40,55,.25), inset 0 1px 0 rgba(255,255,255,.22);
                transition: transform .24s cubic-bezier(.2,.8,.2,1), box-shadow .24s ease;
            }
            .lg-cta-btn .lg-cta-icon svg { display: block; width: 15px; height: 15px; fill: currentColor; }
            .lg-cta-btn:focus-visible { outline: 3px solid rgba(77,112,230,.8); outline-offset: 3px; }
            .lg-cta-btn:disabled { cursor: wait; opacity: .68; transform: none; }
            @media (hover: hover) and (pointer: fine) {
                .lg-cta-btn:hover:not(:disabled) { transform: translateY(-2px); box-shadow: 0 16px 32px rgba(44,54,83,.19), 0 3px 7px rgba(38,48,76,.10), inset 0 1.5px 0 rgba(255,255,255,.98), inset 0 -1px 0 rgba(255,255,255,.72); }
                .lg-cta-btn:hover:not(:disabled)::after { transform: translateX(14%) rotate(-7deg); opacity: .94; }
                .lg-cta-btn:hover:not(:disabled) .lg-cta-icon { transform: scale(1.08); box-shadow: 0 6px 15px rgba(35,40,55,.3), inset 0 1px 0 rgba(255,255,255,.25); }
            }
            .lg-cta-btn:active:not(:disabled) { transform: scale(.975); }
            .lg-cta-btn:active:not(:disabled) .lg-cta-icon { transform: scale(.94); }
            @media (max-width: 480px) {
                .lg-cta-btn { min-height: 58px; gap: 12px; padding: 9px 15px; border-radius: 16px; font-size: 1.03rem; }
                .lg-cta-btn .lg-cta-icon { flex-basis: 36px; width: 36px; height: 36px; }
            }
            @media (prefers-reduced-motion: reduce) {
                .lg-cta-btn, .lg-cta-btn::after, .lg-cta-btn .lg-cta-icon { transition: none; }
            }
            /* Acabado de la referencia Liquid Glass en todos los botones */
            button.lg-glass-control {
                --lg-glass-trim: 15%;
                position: relative;
                isolation: isolate;
                border: 1px double rgba(51,51,51,.14) !important;
                border-radius: 9999px !important;
                color: #3e3e3e !important;
                background: rgba(255,255,255,.12) !important;
                box-shadow:
                    inset 2px -2px 1px -1px rgba(255,255,255,.96),
                    inset -2px 2px 1px -1px rgba(255,255,255,.96),
                    inset 6px -6px 1px -6px rgba(255,255,255,.72),
                    inset -6px 6px 1px -6px rgba(255,255,255,.72),
                    inset 0 0 2px rgba(0,0,0,.36),
                    0 4px 8px rgba(25,30,45,.20) !important;
                -webkit-backdrop-filter: blur(8px) saturate(1.35) !important;
                backdrop-filter: blur(8px) saturate(1.35) !important;
                -webkit-tap-highlight-color: transparent;
            }
            button.lg-glass-control::before {
                content: "";
                position: absolute;
                z-index: 1;
                top: 35%;
                left: 50%;
                width: calc(100% - 16px);
                height: calc(100% - 16px);
                transform: translateX(-50%);
                border: 1px solid rgba(0,0,0,.36);
                border-radius: inherit;
                filter: blur(5px);
                pointer-events: none;
            }
            button.lg-glass-control::after {
                content: "";
                position: absolute;
                z-index: 2;
                inset: 0;
                border: 1px solid rgba(255,255,255,.34);
                border-radius: inherit;
                background: linear-gradient(45deg,
                    rgba(255,255,255,.72) 0%,
                    transparent var(--lg-glass-trim),
                    transparent calc(100% - var(--lg-glass-trim)),
                    rgba(255,255,255,.72) 100%);
                filter: blur(3px);
                pointer-events: none;
            }
            button.lg-glass-control > *:not(.notif-dot) {
                position: relative;
                z-index: 3;
            }
            button.lg-glass-control > .notif-dot { z-index: 4; }
            html.dark button.lg-glass-control {
                border-color: rgba(255,255,255,.36) !important;
                color: #f4f5f7 !important;
                background: rgba(37,42,54,.42) !important;
                box-shadow:
                    inset 2px -2px 1px -1px rgba(255,255,255,.42),
                    inset -2px 2px 1px -1px rgba(255,255,255,.42),
                    inset 0 0 2px rgba(0,0,0,.45),
                    0 4px 8px rgba(0,0,0,.34) !important;
            }
            html.dark button.lg-glass-control::before { border-color: rgba(255,255,255,.24); }
            @media (hover: hover) and (pointer: fine) {
                button.lg-glass-control:hover:not(:disabled) {
                    filter: brightness(1.04);
                    transform: translateY(-1px);
                }
            }
            button.lg-glass-control:active:not(:disabled) { transform: scale(.97); }
            button.lg-glass-control:disabled {
                opacity: 0.45 !important;
                cursor: not-allowed !important;
                box-shadow: none !important;
                filter: none !important;
                transform: none !important;
            }
            button.lg-glass-control:disabled::before,
            button.lg-glass-control:disabled::after {
                display: none !important;
            }
            @media (max-width: 480px) {
                button.lg-glass-control { -webkit-backdrop-filter: blur(5px) saturate(1.25) !important; backdrop-filter: blur(5px) saturate(1.25) !important; }
            }
            @media (prefers-reduced-motion: reduce) {
                button.lg-glass-control { transition: none !important; }
            }
        `;
        document.head.appendChild(style);
    }

    const applyGlassClass = (root) => {
        root.querySelectorAll('button:not(.lg-glass-control):not(.sg-live-trigger)').forEach((button) => {
            if (button.closest('#settings-modal')) return;
            button.classList.add('lg-glass-control');
        });
    };

    applyGlassClass(document);

    // Botón calcular se mantiene con el mismo estilo y alineación que el resto de botones de acción

    if (!document.body.dataset.liquidGlassObserver) {
        const observer = new MutationObserver((mutations) => {
            mutations.forEach((mutation) => {
                if (mutation.type === 'attributes' && mutation.target instanceof HTMLButtonElement) {
                    if (mutation.target.closest('#settings-modal')) {
                        mutation.target.classList.remove('lg-glass-control');
                        return;
                    }
                    if (!mutation.target.classList.contains('lg-glass-control')) {
                        mutation.target.classList.add('lg-glass-control');
                    }
                    return;
                }

                mutation.addedNodes.forEach((node) => {
                    if (node.nodeType !== Node.ELEMENT_NODE) return;
                    if (node.matches?.('button') && !node.closest('#settings-modal') && !node.classList.contains('lg-glass-control')) {
                        node.classList.add('lg-glass-control');
                    }
                    applyGlassClass(node);
                });
            });
        });
        observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
        document.body.dataset.liquidGlassObserver = 'true';
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLiquidGlassButtons, { once: true });
} else {
    initLiquidGlassButtons();
}

// ============================================
// 📊 INDICADOR DE PROGRESO PDF (0% - 100%)
// ============================================
(function initServigacoPdfProgress() {
    let overlayEl = null;
    let fillEl = null;
    let trackEl = null;
    let percentEl = null;
    let titleEl = null;
    let stageEl = null;
    let iconEl = null;
    let simTimer = null;
    let hideTimer = null;
    let currentPercent = 0;

    function injectStyles() {
        if (document.getElementById('sg-pdf-progress-style')) return;
        const style = document.createElement('style');
        style.id = 'sg-pdf-progress-style';
        style.textContent = `
            #sg-pdf-progress-overlay {
                position: fixed;
                top: 20px;
                right: 20px;
                z-index: 120000;
                width: min(340px, calc(100vw - 24px));
                opacity: 0;
                pointer-events: none;
                transform: translateX(18px);
                transition: opacity 0.22s ease, transform 0.24s cubic-bezier(0.16, 1, 0.3, 1);
                font-family: 'Montserrat', system-ui, -apple-system, sans-serif;
            }
            #sg-pdf-progress-overlay.is-visible {
                opacity: 1;
                transform: translateX(0);
            }
            .sg-pdf-card {
                width: 100%;
                background: #ffffff;
                color: #0f172a;
                border: 1px solid rgba(148, 163, 184, 0.32);
                border-left: 4px solid #2563eb;
                border-radius: 14px;
                padding: 0.85rem 1rem;
                box-shadow: 0 14px 30px -8px rgba(15, 23, 42, 0.22);
                pointer-events: auto;
            }
            html.dark .sg-pdf-card {
                background: #1e293b;
                color: #f8fafc;
                border-color: rgba(148, 163, 184, 0.24);
                border-left-color: #60a5fa;
                box-shadow: 0 16px 34px -8px rgba(0, 0, 0, 0.5);
            }
            .sg-pdf-card.is-done {
                border-left-color: #10b981;
            }
            .sg-pdf-card.is-error {
                border-left-color: #ef4444;
            }
            .sg-pdf-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 0.65rem;
                margin-bottom: 0.55rem;
            }
            .sg-pdf-title-wrap {
                display: flex;
                align-items: center;
                gap: 0.55rem;
                min-width: 0;
            }
            .sg-pdf-icon {
                width: 30px;
                height: 30px;
                border-radius: 8px;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                background: rgba(37, 99, 235, 0.12);
                color: #2563eb;
                flex-shrink: 0;
                font-size: 1rem;
            }
            html.dark .sg-pdf-icon {
                background: rgba(96, 165, 250, 0.16);
                color: #60a5fa;
            }
            .sg-pdf-card.is-done .sg-pdf-icon {
                background: rgba(16, 185, 129, 0.14);
                color: #059669;
            }
            html.dark .sg-pdf-card.is-done .sg-pdf-icon {
                background: rgba(16, 185, 129, 0.2);
                color: #34d399;
            }
            .sg-pdf-card.is-error .sg-pdf-icon {
                background: rgba(239, 68, 68, 0.14);
                color: #dc2626;
            }
            .sg-pdf-title {
                font-size: 0.84rem;
                font-weight: 700;
                line-height: 1.2;
                margin: 0;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .sg-pdf-stage {
                font-size: 0.72rem;
                color: #64748b;
                margin: 0.12rem 0 0 0;
            }
            html.dark .sg-pdf-stage {
                color: #94a3b8;
            }
            .sg-pdf-percent {
                font-size: 0.92rem;
                font-weight: 800;
                font-variant-numeric: tabular-nums;
                color: #2563eb;
                flex-shrink: 0;
            }
            html.dark .sg-pdf-percent {
                color: #60a5fa;
            }
            .sg-pdf-card.is-done .sg-pdf-percent {
                color: #059669;
            }
            html.dark .sg-pdf-card.is-done .sg-pdf-percent {
                color: #34d399;
            }
            .sg-pdf-card.is-error .sg-pdf-percent {
                color: #dc2626;
            }
            .sg-pdf-track {
                width: 100%;
                height: 7px;
                border-radius: 999px;
                background: #e2e8f0;
                overflow: hidden;
            }
            html.dark .sg-pdf-track {
                background: #334155;
            }
            .sg-pdf-fill {
                width: 0%;
                height: 100%;
                border-radius: 999px;
                background: linear-gradient(90deg, #2563eb 0%, #4f46e5 55%, #0ea5e9 100%);
                transition: width 0.2s ease-out, background 0.25s ease;
            }
            .sg-pdf-card.is-done .sg-pdf-fill {
                background: linear-gradient(90deg, #10b981 0%, #059669 100%);
            }
            .sg-pdf-card.is-error .sg-pdf-fill {
                background: linear-gradient(90deg, #ef4444 0%, #dc2626 100%);
            }
            .sg-pdf-card--inline {
                box-shadow: 0 8px 20px -6px rgba(15, 23, 42, 0.12);
            }
            html.dark .sg-pdf-card--inline {
                box-shadow: 0 10px 24px -6px rgba(0, 0, 0, 0.35);
            }
            .sg-pdf-actions {
                display: flex;
                align-items: center;
                gap: 0.5rem;
                flex-shrink: 0;
            }
            @keyframes sgPdfSpin {
                to { transform: rotate(360deg); }
            }
            .sg-pdf-spin {
                display: inline-block;
                animation: sgPdfSpin 1s linear infinite;
            }
        `;
        document.head.appendChild(style);
    }

    function ensureElements() {
        injectStyles();
        if (overlayEl && document.body.contains(overlayEl)) return;

        overlayEl = document.createElement('div');
        overlayEl.id = 'sg-pdf-progress-overlay';
        overlayEl.setAttribute('aria-live', 'polite');
        overlayEl.innerHTML = `
            <div class="sg-pdf-card" role="status" aria-labelledby="sgPdfProgressTitle">
                <div class="sg-pdf-header">
                    <div class="sg-pdf-title-wrap">
                        <span class="sg-pdf-icon" id="sgPdfProgressIcon"><i class="ti ti-loader-2 sg-pdf-spin" aria-hidden="true"></i></span>
                        <div style="min-width: 0;">
                            <p class="sg-pdf-title" id="sgPdfProgressTitle">Generando PDF...</p>
                            <p class="sg-pdf-stage" id="sgPdfProgressStage">Preparando documento...</p>
                        </div>
                    </div>
                    <span class="sg-pdf-percent" id="sgPdfProgressPercent">0%</span>
                </div>
                <div class="sg-pdf-track" id="sgPdfProgressTrack" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
                    <div class="sg-pdf-fill" id="sgPdfProgressFill"></div>
                </div>
            </div>
        `;
        document.body.appendChild(overlayEl);

        fillEl = overlayEl.querySelector('#sgPdfProgressFill');
        trackEl = overlayEl.querySelector('#sgPdfProgressTrack');
        percentEl = overlayEl.querySelector('#sgPdfProgressPercent');
        titleEl = overlayEl.querySelector('#sgPdfProgressTitle');
        stageEl = overlayEl.querySelector('#sgPdfProgressStage');
        iconEl = overlayEl.querySelector('#sgPdfProgressIcon');
    }

    function clearTimers() {
        if (simTimer) {
            clearInterval(simTimer);
            simTimer = null;
        }
        if (hideTimer) {
            clearTimeout(hideTimer);
            hideTimer = null;
        }
    }

    function renderValue(percent, stageText) {
        const clamped = Math.max(0, Math.min(100, Math.round(percent)));
        currentPercent = clamped;
        if (fillEl) fillEl.style.width = `${clamped}%`;
        if (percentEl) percentEl.textContent = `${clamped}%`;
        if (trackEl) trackEl.setAttribute('aria-valuenow', String(clamped));
        if (stageText && stageEl) stageEl.textContent = stageText;
    }

    const ServigacoPdfProgress = {
        start(title = 'Generando PDF...', onProgress) {
            clearTimers();
            ensureElements();
            const card = overlayEl.querySelector('.sg-pdf-card');
            card.classList.remove('is-done', 'is-error');
            titleEl.textContent = title;
            iconEl.innerHTML = `<i class="ti ti-loader-2 sg-pdf-spin" aria-hidden="true"></i>`;
            renderValue(0, 'Preparando documento...');
            overlayEl.classList.add('is-visible');

            requestAnimationFrame(() => {
                if (currentPercent < 8) {
                    renderValue(8, 'Preparando documento...');
                    if (typeof onProgress === 'function') onProgress(8);
                }
            });

            simTimer = setInterval(() => {
                if (currentPercent >= 94) return;
                const targetCap = currentPercent < 68 ? 68 : 94;
                const factor = currentPercent < 68 ? 0.14 : 0.055;
                const step = Math.max(0.5, (targetCap - currentPercent) * factor);
                const next = Math.min(94, currentPercent + step);
                const label = next < 25
                    ? 'Enviando datos al generador...'
                    : next < 75
                        ? 'Renderizando PDF...'
                        : 'Finalizando documento...';
                renderValue(next, label);
                if (typeof onProgress === 'function') onProgress(Math.round(next));
            }, 180);
        },

        set(percent, stageText, onProgress) {
            ensureElements();
            const next = Math.max(currentPercent, Math.min(99, percent));
            renderValue(next, stageText);
            if (typeof onProgress === 'function') onProgress(Math.round(next));
        },

        complete(stageText = '¡PDF listo y descargado!', onProgress) {
            if (simTimer) {
                clearInterval(simTimer);
                simTimer = null;
            }
            ensureElements();
            const card = overlayEl.querySelector('.sg-pdf-card');
            card.classList.remove('is-error');
            card.classList.add('is-done');
            iconEl.innerHTML = `<i class="ti ti-circle-check" aria-hidden="true"></i>`;
            renderValue(100, stageText);
            if (typeof onProgress === 'function') onProgress(100);

            hideTimer = setTimeout(() => {
                overlayEl.classList.remove('is-visible');
            }, 750);
            return Promise.resolve();
        },

        fail(errorText = 'Error al generar el PDF') {
            if (simTimer) {
                clearInterval(simTimer);
                simTimer = null;
            }
            ensureElements();
            const card = overlayEl.querySelector('.sg-pdf-card');
            card.classList.remove('is-done');
            card.classList.add('is-error');
            iconEl.innerHTML = `<i class="ti ti-alert-circle" aria-hidden="true"></i>`;
            stageEl.textContent = errorText;

            hideTimer = setTimeout(() => {
                overlayEl.classList.remove('is-visible');
            }, 900);
        },

        async fetchPdfConProgreso(endpoint, payload, options = {}) {
            const title = options.title || 'Generando PDF...';
            const onProgress = options.onProgress;
            const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 65000;
            const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const timeoutId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
            this.start(title, onProgress);

            try {
                this.set(16, 'Renderizando PDF en el servidor...', onProgress);

                const response = await fetch(endpoint, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                    signal: controller ? controller.signal : undefined
                });

                if (!response.ok) {
                    const contentType = response.headers.get('content-type') || '';
                    if (contentType.includes('application/json')) {
                        const errorData = await response.json().catch(() => ({}));
                        throw new Error(errorData.error || `Error HTTP ${response.status} al generar PDF.`);
                    }
                    throw new Error(`Error ${response.status}: No se pudo generar el PDF en ${endpoint}.`);
                }

                if (simTimer) {
                    clearInterval(simTimer);
                    simTimer = null;
                }

                let pdfBlob;
                const totalBytes = Number(response.headers.get('content-length') || 0);
                if (response.body && typeof response.body.getReader === 'function') {
                    const reader = response.body.getReader();
                    const chunks = [];
                    let received = 0;
                    this.set(Math.max(currentPercent, 86), 'Descargando archivo PDF...', onProgress);

                    while (true) {
                        const { done, value } = await reader.read();
                        if (done) break;
                        if (value) {
                            chunks.push(value);
                            received += value.byteLength;
                            if (totalBytes > 0) {
                                const dlPct = 86 + Math.round((received / totalBytes) * 12);
                                this.set(Math.min(98, dlPct), 'Descargando archivo PDF...', onProgress);
                            }
                        }
                    }
                    pdfBlob = new Blob(chunks, { type: 'application/pdf' });
                } else {
                    this.set(92, 'Descargando archivo PDF...', onProgress);
                    pdfBlob = await response.blob();
                }

                this.set(99, 'Finalizando descarga...', onProgress);
                await this.complete('¡PDF generado (100%)!', onProgress);
                return pdfBlob;
            } catch (error) {
                const msg = error && error.name === 'AbortError'
                    ? 'Tiempo de espera agotado al generar el PDF. Inténtalo de nuevo.'
                    : (error.message || 'Error al generar el PDF');
                this.fail(msg);
                throw (error && error.name === 'AbortError' ? new Error(msg) : error);
            } finally {
                if (timeoutId) clearTimeout(timeoutId);
            }
        }
    };

    if (document.head) {
        injectStyles();
    } else {
        document.addEventListener('DOMContentLoaded', injectStyles, { once: true });
    }

    window.ServigacoPdfProgress = ServigacoPdfProgress;
})();

class ServigacoConverterModal extends HTMLElement {
  connectedCallback() {
    this.innerHTML = `
      <div id="sg-converter-overlay" style="display:none;position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,0.6);backdrop-filter:blur(4px);align-items:center;justify-content:center;padding:16px;">
        <div role="dialog" aria-modal="true" aria-label="Convertidor de Documentos" style="width:100%;max-width:780px;max-height:90vh;overflow-y:auto;border-radius:1rem;background:var(--bg-card,#fff);color:var(--text-primary,#0f172a);border:1px solid var(--border-light,#cbd5e1);box-shadow:0 20px 50px rgba(0,0,0,0.25);padding:24px;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;">
            <h2 style="margin:0;font-size:1.25rem;font-weight:800;">Convertidor de Documentos</h2>
            <button id="sg-conv-close" type="button" aria-label="Cerrar" style="border:none;background:transparent;font-size:1.4rem;cursor:pointer;color:inherit;padding:4px 8px;">&times;</button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;">
            <div style="padding:16px;border-radius:12px;border:1px solid var(--border-light,#cbd5e1);">
              <h3 style="margin:0 0 6px;font-size:1rem;font-weight:700;">Word → PDF</h3>
              <p style="margin:0 0 12px;font-size:0.8rem;opacity:0.75;">Prepara DOCX para imprimir. Hasta 10 archivos y 50 MB en total; la maquetación compleja puede variar.</p>
              <input id="sg-conv-office-files" type="file" multiple accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" style="display:block;width:100%;font-size:0.85rem;margin-bottom:12px;" />
              <button id="sg-conv-office-btn" type="button" style="width:100%;padding:10px 14px;border-radius:10px;border:none;background:#4f46e5;color:#fff;font-weight:600;cursor:pointer;">Preparar vista para PDF</button>
              <div id="sg-conv-office-status" style="margin-top:8px;font-size:0.8rem;"></div>
            </div>
            <div style="padding:16px;border-radius:12px;border:1px solid var(--border-light,#cbd5e1);">
              <h3 style="margin:0 0 6px;font-size:1rem;font-weight:700;">PDF → Imágenes</h3>
              <p style="margin:0 0 12px;font-size:0.8rem;opacity:0.75;">Genera una imagen descargable por página, sin límite de páginas (PDF hasta 50 MB).</p>
              <input id="sg-conv-pdf-file" type="file" accept=".pdf,application/pdf" style="display:block;width:100%;font-size:0.85rem;margin-bottom:10px;" />
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px;">
                <select id="sg-conv-img-fmt" style="padding:6px 8px;border-radius:8px;border:1px solid var(--border-light,#cbd5e1);background:transparent;color:inherit;font-size:0.85rem;">
                  <option value="png">PNG (Sin pérdida)</option>
                  <option value="jpeg">JPG (Liviano)</option>
                </select>
                <select id="sg-conv-img-scale" style="padding:6px 8px;border-radius:8px;border:1px solid var(--border-light,#cbd5e1);background:transparent;color:inherit;font-size:0.85rem;">
                  <option value="2">Alta (2x)</option>
                  <option value="3">Máxima (3x)</option>
                  <option value="1">Estándar (1x)</option>
                </select>
              </div>
              <button id="sg-conv-pdf-btn" type="button" style="width:100%;padding:10px 14px;border-radius:10px;border:none;background:#059669;color:#fff;font-weight:600;cursor:pointer;">Convertir todas las páginas</button>
              <div id="sg-conv-pdf-status" style="margin-top:8px;font-size:0.8rem;"></div>
            </div>
          </div>
          <div id="sg-conv-results" style="margin-top:16px;display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px;"></div>
        </div>
      </div>
    `;

    const overlay = this.querySelector('#sg-converter-overlay');
    const dialog = overlay.querySelector('[role="dialog"]');
    const closeButton = this.querySelector('#sg-conv-close');
    const btnOffice = this.querySelector('#sg-conv-office-btn');
    const officeFiles = this.querySelector('#sg-conv-office-files');
    const officeStatus = this.querySelector('#sg-conv-office-status');
    const btnPdf = this.querySelector('#sg-conv-pdf-btn');
    const pdfFile = this.querySelector('#sg-conv-pdf-file');
    const pdfStatus = this.querySelector('#sg-conv-pdf-status');
    const results = this.querySelector('#sg-conv-results');
    let isProcessing = false;
    this._imageObjectUrls = new Set();

    const setStatus = (element, message, state = 'info') => {
      element.textContent = message;
      element.dataset.state = state;
      element.setAttribute('role', state === 'error' ? 'alert' : 'status');
      element.setAttribute('aria-live', state === 'error' ? 'assertive' : 'polite');
    };
    const setProcessing = (processing) => {
      isProcessing = processing;
      btnOffice.disabled = processing;
      btnPdf.disabled = processing;
      btnOffice.setAttribute('aria-busy', String(processing));
      btnPdf.setAttribute('aria-busy', String(processing));
    };

    const localNote = document.createElement('p');
    localNote.textContent = 'Los archivos se procesan en este navegador; no se envían al servidor. En Word, revisa la vista previa y elige «Guardar como PDF» desde Imprimir.';
    localNote.style.cssText = 'margin:0 0 16px;padding:10px 12px;border-radius:8px;background:var(--bg-subtle,#f1f5f9);font-size:0.875rem;line-height:1.45;';
    dialog.firstElementChild.insertAdjacentElement('afterend', localNote);
    [officeFiles, pdfFile].forEach(input => input.setAttribute('aria-describedby', input === officeFiles ? 'sg-conv-office-status' : 'sg-conv-pdf-status'));
    [officeStatus, pdfStatus].forEach(status => {
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      status.setAttribute('aria-atomic', 'true');
      status.style.cssText = 'min-height:1.4em;margin-top:10px;font-size:0.875rem;line-height:1.45;overflow-wrap:anywhere;';
    });

    const progress = document.createElement('progress');
    progress.max = 1;
    progress.value = 0;
    progress.hidden = true;
    progress.setAttribute('aria-label', 'Progreso de conversión de páginas');
    progress.style.cssText = 'display:block;width:100%;height:8px;margin-top:10px;accent-color:#059669;';
    pdfStatus.insertAdjacentElement('afterend', progress);

    const clearButton = document.createElement('button');
    clearButton.type = 'button';
    clearButton.textContent = 'Limpiar resultados';
    clearButton.hidden = true;
    clearButton.style.cssText = 'margin-top:16px;padding:7px 10px;border:1px solid var(--border-light,#cbd5e1);border-radius:8px;background:transparent;color:inherit;font-size:0.875rem;cursor:pointer;';
    results.insertAdjacentElement('beforebegin', clearButton);
    this.clearResults = () => {
      this._imageObjectUrls.forEach(url => URL.revokeObjectURL(url));
      this._imageObjectUrls.clear();
      results.replaceChildren();
      clearButton.hidden = true;
    };
    clearButton.addEventListener('click', () => {
      this.clearResults();
      setStatus(officeStatus, '');
      setStatus(pdfStatus, '');
      progress.hidden = true;
    });

    dialog.setAttribute('aria-labelledby', 'sg-conv-dialog-title');
    const title = dialog.querySelector('h2');
    title.id = 'sg-conv-dialog-title';
    const previousDescription = dialog.querySelector('p');
    previousDescription.id = 'sg-conv-dialog-description';
    dialog.setAttribute('aria-describedby', 'sg-conv-dialog-description');
    this._onDialogKeydown = event => {
      if (overlay.style.display !== 'flex') return;
      if (event.key === 'Escape') {
        event.preventDefault();
        this.close();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = Array.from(dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href]'));
      if (!focusable.length) return;
      if (event.shiftKey && document.activeElement === focusable[0]) {
        event.preventDefault();
        focusable[focusable.length - 1].focus();
      } else if (!event.shiftKey && document.activeElement === focusable[focusable.length - 1]) {
        event.preventDefault();
        focusable[0].focus();
      }
    };
    this.addEventListener('keydown', this._onDialogKeydown);

    closeButton.onclick = () => this.close();
    overlay.addEventListener('click', (e) => { if (e.target === overlay) this.close(); });

    btnOffice.onclick = async () => {
      if (isProcessing) return;
      const files = Array.from(officeFiles.files || []);
      if (!files.length) { setStatus(officeStatus, 'Selecciona al menos un archivo.'); return; }
      const invalidFile = files.find(file => !/\.docx$/i.test(file.name));
      if (invalidFile) {
        setStatus(officeStatus, `Archivo no compatible: ${invalidFile.name}. Selecciona solo documentos .docx.`, 'error');
        return;
      }
      if (files.length > 10) {
        setStatus(officeStatus, 'Selecciona 10 archivos DOCX o menos.', 'error');
        return;
      }
      if (files.reduce((total, file) => total + file.size, 0) > 50 * 1024 * 1024) {
        setStatus(officeStatus, 'Los archivos seleccionados superan 50 MB en total.', 'error');
        return;
      }

      this.clearResults();
      progress.hidden = true;
      setProcessing(true);
      setStatus(officeStatus, 'Cargando el conversor local...');
      let prepared = 0;
      const failures = [];
      try {
        const mammoth = await window.ensureMammoth();
        for (let i = 0; i < files.length; i++) {
          const file = files[i];
          setStatus(officeStatus, `Preparando ${i + 1} de ${files.length}: ${file.name}`);
          try {
            const { value: bodyHtml } = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
            if (!bodyHtml.trim()) throw new Error('El documento no contiene contenido compatible.');

            const card = document.createElement('article');
            card.className = 'sg-conv-document-card';
            card.style.cssText = 'min-width:0;padding:10px;border:1px solid var(--border-light,#cbd5e1);border-radius:10px;';
            const name = document.createElement('p');
            name.textContent = file.name;
            name.style.cssText = 'margin:8px 0;overflow-wrap:anywhere;font-size:0.875rem;font-weight:600;';
            const frame = document.createElement('iframe');
            frame.title = `Vista imprimible de ${file.name}`;
            frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
            frame.style.cssText = 'display:block;width:100%;height:300px;margin:10px 0;border:1px solid var(--border-light,#cbd5e1);border-radius:6px;background:#fff;';
            const printButton = document.createElement('button');
            printButton.type = 'button';
            printButton.textContent = 'Imprimir / Guardar PDF';
            printButton.disabled = true;
            printButton.style.cssText = 'width:100%;padding:9px 12px;border:0;border-radius:8px;background:#4338ca;color:#fff;font-size:0.9375rem;font-weight:600;cursor:pointer;';
            frame.addEventListener('load', () => { printButton.disabled = false; }, { once: true });
            frame.srcdoc = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
              @page{size:Letter;margin:25.4mm}
              *{box-sizing:border-box}
              body{font-family:Arial,Helvetica,sans-serif;font-size:11pt;line-height:1.5;color:#111;margin:0}
              img{max-width:100%;height:auto}
              table{width:100%;border-collapse:collapse;margin:12px 0}
              th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}
              h1,h2,h3{color:#0f172a;break-after:avoid}
              p,li{orphans:3;widows:3}
              tr,img{break-inside:avoid}
            </style></head><body>${bodyHtml}</body></html>`;
            printButton.addEventListener('click', () => {
              const frameWindow = frame.contentWindow;
              if (!frameWindow) {
                setStatus(officeStatus, `No se pudo abrir la vista de ${file.name}.`, 'error');
                return;
              }
              frameWindow.focus();
              frameWindow.print();
            });
            card.append(name, frame, printButton);
            results.appendChild(card);
            prepared++;
            clearButton.hidden = false;
          } catch (error) {
            console.error(`Error localizando el DOCX ${file.name}:`, error);
            failures.push(`${file.name}: no es un DOCX válido o no pudo leerse.`);
          }
        }

        const summary = failures.length
          ? `Preparados: ${prepared} de ${files.length}. Errores: ${failures.join('; ')}`
          : `${prepared} documento(s) listo(s). Usa «Imprimir / Guardar PDF» en cada vista.`;
        setStatus(officeStatus, summary, failures.length ? 'error' : 'success');
      } catch (error) {
        console.error('No se pudo cargar Mammoth en el navegador:', error);
        setStatus(officeStatus, 'No se pudo cargar el conversor local. Revisa tu conexión e inténtalo otra vez.', 'error');
      } finally {
        setProcessing(false);
      }
    };

    btnPdf.onclick = async () => {
      if (isProcessing) return;
      const file = pdfFile.files?.[0];
      if (!file) { setStatus(pdfStatus, 'Selecciona un archivo PDF.'); return; }
      if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
        setStatus(pdfStatus, 'Selecciona un archivo válido con extensión .pdf.', 'error');
        return;
      }
      if (file.size > 50 * 1024 * 1024) {
        setStatus(pdfStatus, 'El PDF supera el límite permitido de 50 MB.', 'error');
        return;
      }

      this.clearResults();
      setProcessing(true);
      progress.hidden = true;
      progress.value = 0;
      setStatus(pdfStatus, 'Cargando el motor PDF en este navegador...');
      const fmt = this.querySelector('#sg-conv-img-fmt').value;
      const scale = Number(this.querySelector('#sg-conv-img-scale').value) || 2;
      let loadingTask = null;
      let pdf = null;
      let currentPage = 0;
      try {
        const pdfjs = await window.ensurePdfJs();
        loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
        pdf = await loadingTask.promise;
        const total = pdf.numPages;
        progress.max = total;
        progress.value = 0;
        progress.hidden = false;
        const mime = fmt === 'jpeg' ? 'image/jpeg' : 'image/png';
        const ext = fmt === 'jpeg' ? 'jpg' : 'png';
        const baseName = file.name.replace(/\.pdf$/i, '').slice(0, 100).trim() || 'documento';

        for (currentPage = 1; currentPage <= total; currentPage++) {
          setStatus(pdfStatus, `Convirtiendo página ${currentPage} de ${total}...`);
          await new Promise(resolve => requestAnimationFrame(resolve));
          const pdfPage = await pdf.getPage(currentPage);
          const canvas = document.createElement('canvas');
          try {
            const viewport = pdfPage.getViewport({ scale });
            canvas.width = Math.ceil(viewport.width);
            canvas.height = Math.ceil(viewport.height);
            const context = canvas.getContext('2d', { alpha: false });
            if (!context) throw new Error('No se pudo preparar el lienzo de imagen.');
            await pdfPage.render({ canvasContext: context, viewport }).promise;
            const imageBlob = await new Promise((resolve, reject) => {
              canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('No se pudo crear la imagen.')), mime, 0.92);
            });
            const imageUrl = URL.createObjectURL(imageBlob);
            this._imageObjectUrls.add(imageUrl);
            const filename = `${baseName}_pagina_${currentPage}.${ext}`;
            const card = document.createElement('article');
            card.className = 'sg-conv-image-card';
            card.style.cssText = 'min-width:0;padding:10px;border:1px solid var(--border-light,#cbd5e1);border-radius:10px;';
            const image = document.createElement('img');
            image.src = imageUrl;
            image.alt = `Vista previa de la página ${currentPage}`;
            image.loading = 'lazy';
            image.style.cssText = 'display:block;width:100%;max-height:260px;object-fit:contain;border-radius:6px;background:#fff;';
            const name = document.createElement('p');
            name.textContent = filename;
            name.style.cssText = 'margin:8px 0;overflow-wrap:anywhere;font-size:0.875rem;font-weight:600;';
            const download = document.createElement('a');
            download.href = imageUrl;
            download.download = filename;
            download.textContent = 'Descargar imagen';
            download.style.cssText = 'display:block;width:100%;padding:9px 12px;border-radius:8px;background:#047857;color:#fff;text-align:center;text-decoration:none;font-size:0.9375rem;font-weight:600;';
            card.append(image, name, download);
            results.appendChild(card);
            clearButton.hidden = false;
            progress.value = currentPage;
          } finally {
            pdfPage.cleanup();
            canvas.width = 0;
            canvas.height = 0;
          }
        }
        setStatus(pdfStatus, `Listo: se generaron ${total} imágenes en este navegador. Descárgalas individualmente.`, 'success');
      } catch (err) {
        const message = currentPage > 0
          ? `Se detuvo en la página ${currentPage}; las imágenes anteriores siguen disponibles.`
          : 'No se pudo leer el PDF. Verifica que no esté dañado o protegido e inténtalo de nuevo.';
        console.error('Error convirtiendo PDF localmente:', err);
        setStatus(pdfStatus, message, 'error');
      } finally {
        if (pdf) {
          await pdf.destroy().catch(error => console.warn('No se pudo liberar el documento PDF:', error));
        } else if (loadingTask) {
          await loadingTask.destroy().catch(error => console.warn('No se pudo cancelar la carga del PDF:', error));
        }
        setProcessing(false);
      }
    };
  }
  open() {
    const overlay = this.querySelector('#sg-converter-overlay');
    if (overlay) {
      this._previousFocus = document.activeElement;
      overlay.style.display = 'flex';
      this.querySelector('#sg-conv-close').focus();
    }
  }
  close() {
    const overlay = this.querySelector('#sg-converter-overlay');
    if (overlay && overlay.style.display !== 'none') {
      overlay.style.display = 'none';
      if (this._previousFocus && typeof this._previousFocus.focus === 'function') this._previousFocus.focus();
    }
  }
}
customElements.define('servigaco-converter-modal', ServigacoConverterModal);
document.body.insertAdjacentHTML('beforeend', '<servigaco-converter-modal></servigaco-converter-modal>');
