'use strict';

(function iniciarPortalUPSE() {
  // Rutas estrictamente relativas para transitar siempre por el proxy inverso de Apache
  const API = Object.freeze({
    estado: '/api/estado',
    datos: '/api/datos',
    reservas: '/api/reservas',
    tickets: '/api/tickets'
  });
  const TIMEOUT_MS = 4000;

  // Registro de fallos activos por origen para no ocultar alertas de peticiones paralelas
  const fallosActivos = Object.create(null);

  // =========================================================================
  // 1. Cliente HTTP Resiliente (AbortController 4 s + degradación elegante)
  // =========================================================================
  async function requestJson(url, opciones = {}) {
    const controller = new AbortController();
    const temporizador = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const metodo = opciones.method || 'GET';
    const headers = { Accept: 'application/json' };
    let body = undefined;

    if (opciones.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(opciones.body);
    }

    try {
      const respuesta = await fetch(url, {
        method: metodo,
        headers,
        body,
        cache: 'no-store',
        signal: controller.signal
      });

      const tipoContenido = respuesta.headers.get('content-type') || '';
      const esJson = tipoContenido.includes('application/json');

      if (!respuesta.ok) {
        const errorHttp = new Error(`HTTP_${respuesta.status}`);
        errorHttp.status = respuesta.status;
        if (esJson) {
          try {
            errorHttp.payload = await respuesta.json();
          } catch (_) {
            errorHttp.payload = null;
          }
        }
        throw errorHttp;
      }

      if (!esJson) {
        const errorFormato = new Error('RESPUESTA_NO_JSON');
        errorFormato.code = 'NON_JSON';
        throw errorFormato;
      }

      try {
        return await respuesta.json();
      } catch (_) {
        const errorParseo = new Error('JSON_INVALIDO');
        errorParseo.code = 'INVALID_JSON';
        throw errorParseo;
      }
    } finally {
      clearTimeout(temporizador);
    }
  }

  function construirMensajeFallo(error) {
    if (error && error.name === 'AbortError') {
      return {
        titulo: 'Tiempo de espera agotado al consultar SRV-APP (límite 4 segundos)',
        detalle:
          'El Servidor de Aplicaciones (SRV-APP) no respondió dentro del tiempo permitido. El portal estático continúa operativo; intenta nuevamente en unos segundos.'
      };
    }

    if (error && error.status === 502) {
      return {
        titulo: 'Servidor de Aplicaciones (SRV-APP) temporalmente fuera de servicio — Error HTTP 502',
        detalle:
          'El proxy inverso de Apache no recibió respuesta del servicio en srv-app-02. El resto del portal institucional sigue funcionando normalmente.'
      };
    }

    if (error && error.status === 503) {
      return {
        titulo: 'Servidor de Aplicaciones (SRV-APP) temporalmente no disponible — Error HTTP 503',
        detalle:
          'El servicio backend no está disponible temporalmente. El contenido institucional estático permanece funcional.'
      };
    }

    if (error && error.status === 504) {
      return {
        titulo: 'Servidor de Aplicaciones (SRV-APP) no respondió a tiempo — Error HTTP 504',
        detalle: 'El proxy inverso de Apache superó el tiempo límite esperando a srv-app-02.'
      };
    }

    if (error && error.status === 400) {
      let detalle = 'Los datos enviados no son válidos.';
      if (error.payload) {
        if (Array.isArray(error.payload.detalles) && error.payload.detalles.length > 0) {
          detalle = error.payload.detalles.join(' ');
        } else if (error.payload.error) {
          detalle = error.payload.error;
        }
      }
      return {
        titulo: 'Solicitud rechazada por la API — Error HTTP 400',
        detalle
      };
    }

    if (error && typeof error.status === 'number') {
      return {
        titulo: `Incidencia al consultar el Servidor de Aplicaciones (SRV-APP) — Error HTTP ${error.status}`,
        detalle: 'Ocurrió un inconveniente temporal en el servicio. El portal estático sigue disponible.'
      };
    }

    return {
      titulo: 'Sin conexión con el Servidor de Aplicaciones (SRV-APP)',
      detalle: 'No se pudo obtener respuesta válida mediante el proxy inverso. Intenta nuevamente.'
    };
  }

  // =========================================================================
  // 2. Utilidades Compartidas de Interfaz
  // =========================================================================
  function registrarFallo(clave, error) {
    if (error) {
      fallosActivos[clave] = construirMensajeFallo(error);
    } else {
      delete fallosActivos[clave];
    }

    const alertaSistema = document.getElementById('alerta-sistema');
    const alertaTitulo = document.getElementById('alerta-titulo');
    const alertaDetalle = document.getElementById('alerta-detalle');
    if (!alertaSistema || !alertaTitulo || !alertaDetalle) return;

    const claves = Object.keys(fallosActivos);
    if (claves.length > 0) {
      const activo = fallosActivos[claves[0]];
      alertaTitulo.textContent = activo.titulo;
      alertaDetalle.textContent = activo.detalle;
      alertaSistema.classList.remove('hidden');
    } else {
      alertaSistema.classList.add('hidden');
    }
  }

  function mostrarToast(mensaje, tipo = 'info') {
    const contenedor = document.getElementById('toast-container');
    if (!contenedor) return;

    const toast = document.createElement('div');
    toast.className = `toast ${tipo === 'ok' ? 'toast-ok' : tipo === 'error' ? 'toast-error' : ''}`.trim();
    toast.textContent = mensaje;
    contenedor.appendChild(toast);

    setTimeout(() => {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 3600);
  }

  function actualizarBadgeNavbar(estado) {
    const badge = document.getElementById('nav-api-status');
    if (!badge) return;
    const texto = badge.querySelector('.api-badge-text');
    if (!texto) return;

    if (estado === 'ok') {
      badge.className = 'api-badge api-badge-ok';
      texto.textContent = 'API Operativa';
    } else if (estado === 'error') {
      badge.className = 'api-badge api-badge-error';
      texto.textContent = 'SRV-APP Fuera de Línea';
    } else {
      badge.className = 'api-badge api-badge-neutral';
      texto.textContent = 'Verificando API...';
    }
  }

  function formatearUptime(segundos) {
    const total = Number.isFinite(segundos) && segundos >= 0 ? Math.floor(segundos) : 0;
    const horas = Math.floor(total / 3600);
    const minutos = Math.floor((total % 3600) / 60);
    const segs = total % 60;
    return `${total} s (${horas}h ${minutos}m ${segs}s)`;
  }

  function formatearFechaHora(isoString) {
    if (!isoString) return '—';
    const fecha = new Date(isoString);
    if (Number.isNaN(fecha.getTime())) return isoString;
    return fecha.toLocaleString('es-EC', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }

  function claseEstadoLab(estado) {
    if (estado === 'Disponible') return 'status-ok';
    if (estado === 'Ocupado') return 'status-warn';
    if (estado === 'Mantenimiento') return 'status-error';
    return 'status-neutral';
  }

  function claseBarraLab(estado) {
    if (estado === 'Disponible') return 'bar-ok';
    if (estado === 'Ocupado') return 'bar-warn';
    return 'bar-maint';
  }

  function clasePrioridad(prioridad) {
    if (prioridad === 'Alta') return 'status-error';
    if (prioridad === 'Media') return 'status-warn';
    return 'status-ok';
  }

  async function copiarAlPortapapeles(texto) {
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(texto);
        return true;
      } catch (_) {
        // Continuar al fallback HTTP
      }
    }

    if (typeof document === 'undefined' || !document.body) return false;
    const area = document.createElement('textarea');
    area.value = texto;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    let copiado = false;
    try {
      copiado = Boolean(document.execCommand && document.execCommand('copy'));
    } catch (_) {
      copiado = false;
    }
    document.body.removeChild(area);
    return copiado;
  }

  function inicializarMenuMovil() {
    const btnToggle = document.getElementById('btn-nav-toggle');
    const navMenu = document.getElementById('nav-menu');
    if (!btnToggle || !navMenu) return;

    btnToggle.addEventListener('click', () => {
      const abierto = navMenu.classList.toggle('open');
      btnToggle.setAttribute('aria-expanded', String(abierto));
    });
  }

  async function consultarSaludNavbar() {
    try {
      const datos = await requestJson(API.estado);
      actualizarBadgeNavbar(datos && datos.estado === 'Operativo' ? 'ok' : 'error');
      return datos;
    } catch (_) {
      actualizarBadgeNavbar('error');
      return null;
    }
  }

  // =========================================================================
  // 3. Vista: Inicio (index.html)
  // =========================================================================
  function initInicio() {
    const kpiLabs = document.getElementById('kpi-labs-disponibles');
    const kpiLabsDetalle = document.getElementById('kpi-labs-detalle');
    const kpiEquipos = document.getElementById('kpi-equipos-disponibles');
    const kpiEquiposDetalle = document.getElementById('kpi-equipos-detalle');
    const kpiApiEstado = document.getElementById('kpi-api-estado');
    const kpiApiDetalle = document.getElementById('kpi-api-detalle');
    const kpiRamUptime = document.getElementById('kpi-ram-uptime');
    const kpiRamDetalle = document.getElementById('kpi-ram-detalle');
    const nodoAppBadge = document.getElementById('nodo-app-badge');
    const btnRefrescar = document.getElementById('btn-refrescar-resumen');

    let cargando = false;

    async function cargarResumen() {
      if (cargando) return;
      cargando = true;
      if (btnRefrescar) {
        btnRefrescar.disabled = true;
        btnRefrescar.textContent = 'Actualizando...';
      }

      const tareaEstado = requestJson(API.estado)
        .then((estado) => {
          registrarFallo('inicio_estado', null);
          actualizarBadgeNavbar('ok');
          if (kpiApiEstado) {
            kpiApiEstado.textContent = estado.estado || 'Operativo';
            kpiApiEstado.className = 'status-pill status-ok';
          }
          if (nodoAppBadge) {
            nodoAppBadge.textContent = 'Operativo';
            nodoAppBadge.className = 'status-pill status-ok';
          }
          if (kpiApiDetalle) {
            kpiApiDetalle.textContent = `${estado.servidor || 'srv-app-02'} : ${estado.puerto || 3000} · ${estado.cpu_nucleos || '—'} vCPU`;
          }
          if (kpiRamUptime) {
            kpiRamUptime.textContent = `${estado.memoria_usada_mb ?? '—'} MB`;
          }
          if (kpiRamDetalle) {
            kpiRamDetalle.textContent = `Uptime: ${formatearUptime(estado.uptime_segundos)}`;
          }
        })
        .catch((err) => {
          registrarFallo('inicio_estado', err);
          actualizarBadgeNavbar('error');
          if (kpiApiEstado) {
            kpiApiEstado.textContent = 'Fuera de servicio';
            kpiApiEstado.className = 'status-pill status-error';
          }
          if (nodoAppBadge) {
            nodoAppBadge.textContent = 'Fuera de servicio';
            nodoAppBadge.className = 'status-pill status-error';
          }
          if (kpiRamUptime) kpiRamUptime.textContent = 'No disponible';
          if (kpiRamDetalle) kpiRamDetalle.textContent = 'Portal estático operativo';
        });

      const tareaDatos = requestJson(API.datos)
        .then((resp) => {
          registrarFallo('inicio_datos', null);
          const lista = Array.isArray(resp) ? resp : (resp && Array.isArray(resp.laboratorios) ? resp.laboratorios : []);
          const disponibles = lista.filter((l) => l.estado === 'Disponible').length;
          const equiposDisp = lista.reduce((a, l) => a + (Number.isFinite(l.equipos_disponibles) ? l.equipos_disponibles : 0), 0);
          const equiposCap = lista.reduce((a, l) => a + (Number.isFinite(l.capacidad_total) ? l.capacidad_total : 0), 0);

          if (kpiLabs) kpiLabs.textContent = `${disponibles} / ${lista.length}`;
          if (kpiLabsDetalle) {
            const ocupados = lista.filter((l) => l.estado === 'Ocupado').length;
            const mant = lista.filter((l) => l.estado === 'Mantenimiento').length;
            kpiLabsDetalle.textContent = `${ocupados} ocupado · ${mant} en mantenimiento`;
          }
          if (kpiEquipos) kpiEquipos.textContent = `${equiposDisp} / ${equiposCap}`;
          if (kpiEquiposDetalle) {
            const pct = equiposCap > 0 ? Math.round((equiposDisp / equiposCap) * 100) : 0;
            kpiEquiposDetalle.textContent = `${pct}% de capacidad disponible ahora`;
          }
        })
        .catch((err) => {
          registrarFallo('inicio_datos', err);
          if (kpiLabs) kpiLabs.textContent = '—';
          if (kpiLabsDetalle) kpiLabsDetalle.textContent = 'Catálogo temporalmente no disponible';
          if (kpiEquipos) kpiEquipos.textContent = '—';
          if (kpiEquiposDetalle) kpiEquiposDetalle.textContent = 'Esperando reconexión con SRV-APP';
        });

      await Promise.all([tareaEstado, tareaDatos]);

      cargando = false;
      if (btnRefrescar) {
        btnRefrescar.disabled = false;
        btnRefrescar.textContent = 'Actualizar Resumen';
      }
    }

    if (btnRefrescar) {
      btnRefrescar.addEventListener('click', cargarResumen);
    }
    cargarResumen();
  }

  // =========================================================================
  // 4. Vista: Laboratorios y Reservas (laboratorios.html)
  // =========================================================================
  function initLaboratorios() {
    const buscador = document.getElementById('buscador-labs');
    const filtroEstado = document.getElementById('filtro-estado');
    const btnActualizar = document.getElementById('btn-actualizar-datos');
    const labsResumen = document.getElementById('labs-resumen');
    const labsTimestamp = document.getElementById('labs-timestamp');
    const labsGrid = document.getElementById('labs-grid');

    const reservasResumen = document.getElementById('reservas-resumen');
    const reservasLista = document.getElementById('reservas-lista');
    const btnActualizarReservas = document.getElementById('btn-actualizar-reservas');

    const modal = document.getElementById('modal-reserva');
    const btnAbrirModal = document.getElementById('btn-abrir-modal-reserva');
    const btnCerrarModal = document.getElementById('btn-cerrar-modal-reserva');
    const btnCancelarModal = document.getElementById('btn-cancelar-reserva');
    const formReserva = document.getElementById('form-reserva');
    const resLaboratorio = document.getElementById('res-laboratorio');
    const resFecha = document.getElementById('res-fecha');
    const resError = document.getElementById('res-error');
    const btnEnviarReserva = document.getElementById('btn-enviar-reserva');

    let laboratoriosActuales = [];
    let filtroAplicado = 'Todos';
    let timestampLabs = '';
    let consultaDatosEnCurso = false;
    let consultaReservasEnCurso = false;
    let envioReservaEnCurso = false;

    if (resFecha && !resFecha.value) {
      resFecha.value = new Date().toISOString().slice(0, 10);
    }

    function abrirModal(codigoPreseleccionado) {
      if (!modal) return;
      if (codigoPreseleccionado && resLaboratorio) {
        resLaboratorio.value = codigoPreseleccionado;
      }
      if (resError) {
        resError.classList.add('hidden');
        resError.textContent = '';
      }
      modal.classList.remove('hidden');
    }

    function cerrarModal() {
      if (!modal) return;
      modal.classList.add('hidden');
    }

    function renderizarTarjetasLaboratorios() {
      if (!labsGrid) return;
      const termino = buscador ? buscador.value.trim().toLowerCase() : '';
      const filtrados = laboratoriosActuales.filter((lab) => {
        if (!termino) return true;
        const texto = `${lab.codigo} ${lab.nombre} ${lab.edificio} ${lab.software_principal}`.toLowerCase();
        return texto.includes(termino);
      });

      const dispTotal = filtrados.reduce((a, l) => a + (Number.isFinite(l.equipos_disponibles) ? l.equipos_disponibles : 0), 0);
      const capTotal = filtrados.reduce((a, l) => a + (Number.isFinite(l.capacidad_total) ? l.capacidad_total : 0), 0);

      if (labsResumen) {
        labsResumen.textContent =
          `Mostrando ${filtrados.length} laboratorio${filtrados.length === 1 ? '' : 's'} ` +
          `(estado: ${filtroAplicado}${termino ? `, búsqueda: "${termino}"` : ''}) · ${dispTotal} de ${capTotal} equipos disponibles`;
      }
      if (labsTimestamp) {
        labsTimestamp.textContent = timestampLabs ? `Actualizado: ${formatearFechaHora(timestampLabs)}` : '';
      }

      labsGrid.textContent = '';
      if (filtrados.length === 0) {
        const vacio = document.createElement('article');
        vacio.className = 'card empty-card';
        const p = document.createElement('p');
        p.className = 'meta-text';
        p.textContent = 'No se encontraron laboratorios que coincidan con el filtro o búsqueda actual.';
        vacio.appendChild(p);
        labsGrid.appendChild(vacio);
        return;
      }

      const frag = document.createDocumentFragment();
      filtrados.forEach((lab) => {
        const card = document.createElement('article');
        card.className = 'card lab-card';

        const top = document.createElement('div');
        top.className = 'lab-card-top';

        const titleWrap = document.createElement('div');
        const codeTag = document.createElement('span');
        codeTag.className = 'lab-code-tag';
        codeTag.textContent = lab.codigo || '—';

        const h3 = document.createElement('h3');
        h3.textContent = lab.nombre || '—';

        const building = document.createElement('p');
        building.className = 'lab-building';
        building.textContent = lab.edificio || '—';

        titleWrap.appendChild(codeTag);
        titleWrap.appendChild(h3);
        titleWrap.appendChild(building);

        const pill = document.createElement('span');
        pill.className = `status-pill ${claseEstadoLab(lab.estado)}`;
        pill.textContent = lab.estado || 'Desconocido';

        top.appendChild(titleWrap);
        top.appendChild(pill);

        const chipsWrap = document.createElement('div');
        chipsWrap.className = 'software-chips';
        const softwareItems = String(lab.software_principal || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        softwareItems.forEach((sw) => {
          const chip = document.createElement('span');
          chip.className = 'chip';
          chip.textContent = sw;
          chipsWrap.appendChild(chip);
        });

        const disponibles = Number.isFinite(lab.equipos_disponibles) ? lab.equipos_disponibles : 0;
        const capacidad = Number.isFinite(lab.capacidad_total) && lab.capacidad_total > 0 ? lab.capacidad_total : 1;
        const pct = Math.max(0, Math.min(100, Math.round((disponibles / capacidad) * 100)));

        const capBlock = document.createElement('div');
        capBlock.className = 'lab-capacity-block';

        const capHead = document.createElement('div');
        capHead.className = 'capacity-header tabular';
        const ratio = document.createElement('span');
        ratio.className = 'capacity-ratio';
        ratio.textContent = `${disponibles} / ${capacidad} equipos disponibles`;
        const pctEl = document.createElement('span');
        pctEl.className = 'meta-text';
        pctEl.textContent = `${pct}%`;
        capHead.appendChild(ratio);
        capHead.appendChild(pctEl);

        const track = document.createElement('div');
        track.className = 'progress-track';
        track.setAttribute('role', 'progressbar');
        track.setAttribute('aria-label', `Disponibilidad de ${lab.codigo}`);
        track.setAttribute('aria-valuemin', '0');
        track.setAttribute('aria-valuemax', String(capacidad));
        track.setAttribute('aria-valuenow', String(disponibles));

        const fill = document.createElement('div');
        fill.className = `progress-fill ${claseBarraLab(lab.estado)}`;
        fill.style.width = `${pct}%`;
        track.appendChild(fill);

        capBlock.appendChild(capHead);
        capBlock.appendChild(track);

        const footer = document.createElement('div');
        footer.className = 'lab-card-footer';

        const nota = document.createElement('span');
        nota.className = 'meta-text';
        nota.textContent =
          lab.estado === 'Mantenimiento'
            ? 'No admite reservas durante mantenimiento'
            : lab.estado === 'Ocupado'
              ? 'Admite reserva para franjas futuras'
              : 'Listo para uso o reserva';

        const btnReservar = document.createElement('button');
        btnReservar.type = 'button';
        btnReservar.className = 'btn btn-secondary btn-sm';
        btnReservar.textContent = 'Reservar';
        if (lab.estado === 'Mantenimiento') {
          btnReservar.disabled = true;
        } else {
          btnReservar.addEventListener('click', () => abrirModal(lab.codigo));
        }

        footer.appendChild(nota);
        footer.appendChild(btnReservar);

        card.appendChild(top);
        card.appendChild(chipsWrap);
        card.appendChild(capBlock);
        card.appendChild(footer);
        frag.appendChild(card);
      });

      labsGrid.appendChild(frag);
    }

    async function cargarLaboratorios() {
      if (consultaDatosEnCurso) return;
      consultaDatosEnCurso = true;
      if (btnActualizar) {
        btnActualizar.disabled = true;
        btnActualizar.textContent = 'Actualizando...';
      }
      if (filtroEstado) filtroEstado.disabled = true;

      const estadoSel = filtroEstado ? filtroEstado.value : 'Todos';
      const url = estadoSel === 'Todos' ? API.datos : `${API.datos}?estado=${encodeURIComponent(estadoSel)}`;

      try {
        const resp = await requestJson(url);
        laboratoriosActuales = Array.isArray(resp) ? resp : (resp && Array.isArray(resp.laboratorios) ? resp.laboratorios : []);
        filtroAplicado = (resp && resp.filtro) || estadoSel;
        timestampLabs = (resp && resp.timestamp) || '';
        registrarFallo('labs_datos', null);
        actualizarBadgeNavbar('ok');
        renderizarTarjetasLaboratorios();
      } catch (err) {
        registrarFallo('labs_datos', err);
        actualizarBadgeNavbar('error');
        if (labsResumen) labsResumen.textContent = 'Catálogo temporalmente no disponible.';
        if (labsGrid) {
          labsGrid.textContent = '';
          const vacio = document.createElement('article');
          vacio.className = 'card empty-card';
          const p = document.createElement('p');
          p.className = 'meta-text';
          p.textContent = 'No es posible mostrar los laboratorios mientras SRV-APP esté fuera de servicio.';
          vacio.appendChild(p);
          labsGrid.appendChild(vacio);
        }
      } finally {
        consultaDatosEnCurso = false;
        if (btnActualizar) {
          btnActualizar.disabled = false;
          btnActualizar.textContent = 'Actualizar Datos';
        }
        if (filtroEstado) filtroEstado.disabled = false;
      }
    }

    function renderizarReservas(lista) {
      if (!reservasLista) return;
      if (reservasResumen) {
        reservasResumen.textContent =
          lista.length === 0
            ? 'Aún no existen solicitudes de reserva registradas.'
            : `${lista.length} solicitud${lista.length === 1 ? '' : 'es'} registrada${lista.length === 1 ? '' : 's'} en srv-app-02.`;
      }

      reservasLista.textContent = '';
      if (lista.length === 0) {
        const vacio = document.createElement('article');
        vacio.className = 'card empty-card';
        const p = document.createElement('p');
        p.className = 'meta-text';
        p.textContent = 'No hay reservas recientes. Usa "+ Nueva Solicitud de Reserva" para crear la primera.';
        vacio.appendChild(p);
        reservasLista.appendChild(vacio);
        return;
      }

      const frag = document.createDocumentFragment();
      lista.forEach((r) => {
        const card = document.createElement('article');
        card.className = 'card record-card';

        const top = document.createElement('div');
        top.className = 'record-top';

        const left = document.createElement('div');
        const idSpan = document.createElement('span');
        idSpan.className = 'record-id';
        idSpan.textContent = `${r.id} · ${r.laboratorio_codigo}`;
        const h3 = document.createElement('h3');
        h3.textContent = r.laboratorio_nombre || r.laboratorio_codigo;
        left.appendChild(idSpan);
        left.appendChild(h3);

        const pill = document.createElement('span');
        pill.className = 'status-pill status-ok';
        pill.textContent = r.estado_solicitud || 'Registrada';

        top.appendChild(left);
        top.appendChild(pill);

        const motivo = document.createElement('p');
        motivo.textContent = r.motivo || '';

        const meta = document.createElement('div');
        meta.className = 'record-meta tabular';
        meta.textContent = `${r.solicitante} (${r.correo}) · Fecha: ${r.fecha} · Horario: ${r.horario}`;

        card.appendChild(top);
        card.appendChild(motivo);
        card.appendChild(meta);
        frag.appendChild(card);
      });
      reservasLista.appendChild(frag);
    }

    async function cargarReservas() {
      if (consultaReservasEnCurso) return;
      consultaReservasEnCurso = true;
      if (btnActualizarReservas) {
        btnActualizarReservas.disabled = true;
        btnActualizarReservas.textContent = 'Actualizando...';
      }

      try {
        const resp = await requestJson(API.reservas);
        const lista = resp && Array.isArray(resp.reservas) ? resp.reservas : [];
        registrarFallo('labs_reservas', null);
        renderizarReservas(lista);
      } catch (err) {
        registrarFallo('labs_reservas', err);
        if (reservasResumen) reservasResumen.textContent = 'Reservas temporalmente no disponibles.';
      } finally {
        consultaReservasEnCurso = false;
        if (btnActualizarReservas) {
          btnActualizarReservas.disabled = false;
          btnActualizarReservas.textContent = 'Actualizar Reservas';
        }
      }
    }

    async function enviarReserva(evento) {
      evento.preventDefault();
      if (envioReservaEnCurso || !formReserva) return;

      const payload = {
        laboratorio_codigo: document.getElementById('res-laboratorio').value,
        solicitante: document.getElementById('res-solicitante').value.trim(),
        correo: document.getElementById('res-correo').value.trim(),
        fecha: document.getElementById('res-fecha').value,
        horario: document.getElementById('res-horario').value,
        motivo: document.getElementById('res-motivo').value.trim()
      };

      if (resError) {
        resError.classList.add('hidden');
        resError.textContent = '';
      }

      envioReservaEnCurso = true;
      if (btnEnviarReserva) {
        btnEnviarReserva.disabled = true;
        btnEnviarReserva.textContent = 'Registrando...';
      }

      try {
        const resp = await requestJson(API.reservas, { method: 'POST', body: payload });
        formReserva.reset();
        if (resFecha) resFecha.value = new Date().toISOString().slice(0, 10);
        cerrarModal();
        mostrarToast(resp.mensaje || 'Reserva registrada correctamente.', 'ok');
        await cargarReservas();
      } catch (err) {
        const aviso = construirMensajeFallo(err);
        if (err && err.status === 400 && resError) {
          resError.textContent = aviso.detalle;
          resError.classList.remove('hidden');
        } else {
          registrarFallo('labs_post_reserva', err);
          mostrarToast(aviso.titulo, 'error');
        }
      } finally {
        envioReservaEnCurso = false;
        if (btnEnviarReserva) {
          btnEnviarReserva.disabled = false;
          btnEnviarReserva.textContent = 'Registrar Reserva';
        }
      }
    }

    if (buscador) buscador.addEventListener('input', renderizarTarjetasLaboratorios);
    if (filtroEstado) filtroEstado.addEventListener('change', cargarLaboratorios);
    if (btnActualizar) btnActualizar.addEventListener('click', cargarLaboratorios);
    if (btnActualizarReservas) btnActualizarReservas.addEventListener('click', cargarReservas);
    if (btnAbrirModal) btnAbrirModal.addEventListener('click', () => abrirModal('LAB-01'));
    if (btnCerrarModal) btnCerrarModal.addEventListener('click', cerrarModal);
    if (btnCancelarModal) btnCancelarModal.addEventListener('click', cerrarModal);
    if (formReserva) formReserva.addEventListener('submit', enviarReserva);

    cargarLaboratorios();
    cargarReservas();
  }

  // =========================================================================
  // 5. Vista: Estado del Sistema (estado.html)
  // =========================================================================
  function initEstado() {
    const btnVerificar = document.getElementById('btn-verificar-estado');
    const indicador = document.getElementById('estado-indicador');
    const servidorNombre = document.getElementById('estado-servidor-nombre');
    const uptimeEl = document.getElementById('estado-uptime');
    const cpuEl = document.getElementById('estado-cpu');
    const memProcesoEl = document.getElementById('estado-memoria-proceso');
    const ramTexto = document.getElementById('estado-ram-texto');
    const ramPctEl = document.getElementById('estado-ram-pct');
    const ramBarra = document.getElementById('estado-ram-barra');
    const ramTrack = document.getElementById('estado-ram-track');
    const servicioTexto = document.getElementById('estado-servicio-texto');
    const timestampEl = document.getElementById('estado-timestamp');
    const nodeAppBadge = document.getElementById('status-node-app');

    let enCurso = false;

    async function consultarEstado() {
      if (enCurso) return;
      enCurso = true;
      if (btnVerificar) {
        btnVerificar.disabled = true;
        btnVerificar.textContent = 'Verificando...';
      }

      try {
        const datos = await requestJson(API.estado);
        registrarFallo('status_estado', null);
        actualizarBadgeNavbar('ok');

        if (indicador) {
          indicador.textContent = datos.estado || 'Operativo';
          indicador.className = 'status-pill status-ok';
        }
        if (nodeAppBadge) {
          nodeAppBadge.textContent = 'Operativo';
          nodeAppBadge.className = 'status-pill status-ok';
        }
        if (servidorNombre) {
          servidorNombre.textContent = `${datos.servidor || 'srv-app-02'} : ${datos.puerto ?? 3000}`;
        }
        if (uptimeEl) uptimeEl.textContent = formatearUptime(datos.uptime_segundos);
        if (cpuEl) cpuEl.textContent = `${datos.cpu_nucleos ?? '—'} núcleos`;
        if (memProcesoEl) memProcesoEl.textContent = `${datos.memoria_usada_mb ?? '—'} MB`;
        if (servicioTexto) servicioTexto.textContent = `Servicio: ${datos.servicio || 'API Laboratorios FISEI'}`;
        if (timestampEl) timestampEl.textContent = `Última verificación: ${formatearFechaHora(datos.timestamp)}`;

        const totalMb = Number(datos.memoria_total_mb) || 0;
        const libreMb = Number(datos.memoria_libre_mb) || 0;
        const usadaSistemaMb = Math.max(0, totalMb - libreMb);
        const pctRam = totalMb > 0 ? Math.min(100, Math.round((usadaSistemaMb / totalMb) * 100)) : 0;

        if (ramTexto) {
          ramTexto.textContent = totalMb > 0 ? `${usadaSistemaMb} MB usados / ${totalMb} MB totales (${libreMb} MB libres)` : '—';
        }
        if (ramPctEl) ramPctEl.textContent = `Uso de RAM del sistema: ${pctRam}%`;
        if (ramBarra) ramBarra.style.width = `${pctRam}%`;
        if (ramTrack) ramTrack.setAttribute('aria-valuenow', String(pctRam));
      } catch (err) {
        registrarFallo('status_estado', err);
        actualizarBadgeNavbar('error');
        if (indicador) {
          indicador.textContent = 'Fuera de servicio';
          indicador.className = 'status-pill status-error';
        }
        if (nodeAppBadge) {
          nodeAppBadge.textContent = 'Fuera de servicio';
          nodeAppBadge.className = 'status-pill status-error';
        }
        if (servidorNombre) servidorNombre.textContent = 'srv-app-02 : 3000';
        if (uptimeEl) uptimeEl.textContent = 'No disponible';
        if (cpuEl) cpuEl.textContent = 'No disponible';
        if (memProcesoEl) memProcesoEl.textContent = 'No disponible';
        if (ramTexto) ramTexto.textContent = 'No disponible';
        if (ramPctEl) ramPctEl.textContent = 'Uso de RAM del sistema: no disponible';
        if (ramBarra) ramBarra.style.width = '0%';
        if (timestampEl) timestampEl.textContent = `Último intento: ${formatearFechaHora(new Date().toISOString())}`;
      } finally {
        enCurso = false;
        if (btnVerificar) {
          btnVerificar.disabled = false;
          btnVerificar.textContent = 'Verificar Estado del Servidor';
        }
      }
    }

    if (btnVerificar) btnVerificar.addEventListener('click', consultarEstado);
    consultarEstado();
  }

  // =========================================================================
  // 6. Vista: Soporte y Mesa de Ayuda (soporte.html)
  // =========================================================================
  function initSoporte() {
    const formTicket = document.getElementById('form-ticket');
    const tktError = document.getElementById('tkt-error');
    const btnEnviarTicket = document.getElementById('btn-enviar-ticket');
    const ticketsResumen = document.getElementById('tickets-resumen');
    const ticketsLista = document.getElementById('tickets-lista');
    const btnActualizarTickets = document.getElementById('btn-actualizar-tickets');

    let consultaTicketsEnCurso = false;
    let envioTicketEnCurso = false;

    // Botones de copiar correo con fallback HTTP
    const botonesCopiar = document.querySelectorAll('.btn-copy-email');
    botonesCopiar.forEach((btn) => {
      btn.addEventListener('click', async () => {
        const correo = btn.getAttribute('data-copy');
        if (!correo) return;
        const ok = await copiarAlPortapapeles(correo);
        mostrarToast(
          ok ? `Correo copiado: ${correo}` : `No se pudo copiar automáticamente: ${correo}`,
          ok ? 'ok' : 'info'
        );
      });
    });

    function renderizarTickets(lista) {
      if (!ticketsLista) return;
      if (ticketsResumen) {
        ticketsResumen.textContent =
          lista.length === 0
            ? 'Aún no existen tickets registrados.'
            : `${lista.length} ticket${lista.length === 1 ? '' : 's'} registrado${lista.length === 1 ? '' : 's'} en srv-app-02.`;
      }

      ticketsLista.textContent = '';
      if (lista.length === 0) {
        const vacio = document.createElement('article');
        vacio.className = 'card empty-card';
        const p = document.createElement('p');
        p.className = 'meta-text';
        p.textContent = 'No hay tickets recientes. Utiliza el formulario superior para registrar una incidencia.';
        vacio.appendChild(p);
        ticketsLista.appendChild(vacio);
        return;
      }

      const frag = document.createDocumentFragment();
      lista.forEach((t) => {
        const card = document.createElement('article');
        card.className = 'card record-card';

        const top = document.createElement('div');
        top.className = 'record-top';

        const left = document.createElement('div');
        const idSpan = document.createElement('span');
        idSpan.className = 'record-id';
        idSpan.textContent = `${t.id} · ${t.categoria}`;
        const h3 = document.createElement('h3');
        h3.textContent = t.asunto || 'Sin asunto';
        left.appendChild(idSpan);
        left.appendChild(h3);

        const pill = document.createElement('span');
        pill.className = `status-pill ${clasePrioridad(t.prioridad)}`;
        pill.textContent = `${t.prioridad} · ${t.estado || 'Abierto'}`;

        top.appendChild(left);
        top.appendChild(pill);

        const desc = document.createElement('p');
        desc.textContent = t.descripcion || '';

        const meta = document.createElement('div');
        meta.className = 'record-meta tabular';
        meta.textContent = `${t.solicitante} (${t.correo}) · ${formatearFechaHora(t.creado_en)}`;

        card.appendChild(top);
        card.appendChild(desc);
        card.appendChild(meta);
        frag.appendChild(card);
      });
      ticketsLista.appendChild(frag);
    }

    async function cargarTickets() {
      if (consultaTicketsEnCurso) return;
      consultaTicketsEnCurso = true;
      if (btnActualizarTickets) {
        btnActualizarTickets.disabled = true;
        btnActualizarTickets.textContent = 'Actualizando...';
      }

      try {
        const resp = await requestJson(API.tickets);
        const lista = resp && Array.isArray(resp.tickets) ? resp.tickets : [];
        registrarFallo('soporte_tickets', null);
        actualizarBadgeNavbar('ok');
        renderizarTickets(lista);
      } catch (err) {
        registrarFallo('soporte_tickets', err);
        actualizarBadgeNavbar('error');
        if (ticketsResumen) ticketsResumen.textContent = 'Tickets temporalmente no disponibles.';
      } finally {
        consultaTicketsEnCurso = false;
        if (btnActualizarTickets) {
          btnActualizarTickets.disabled = false;
          btnActualizarTickets.textContent = 'Actualizar Tickets';
        }
      }
    }

    async function enviarTicket(evento) {
      evento.preventDefault();
      if (envioTicketEnCurso || !formTicket) return;

      const payload = {
        solicitante: document.getElementById('tkt-solicitante').value.trim(),
        correo: document.getElementById('tkt-correo').value.trim(),
        categoria: document.getElementById('tkt-categoria').value,
        prioridad: document.getElementById('tkt-prioridad').value,
        asunto: document.getElementById('tkt-asunto').value.trim(),
        descripcion: document.getElementById('tkt-descripcion').value.trim()
      };

      if (tktError) {
        tktError.classList.add('hidden');
        tktError.textContent = '';
      }

      envioTicketEnCurso = true;
      if (btnEnviarTicket) {
        btnEnviarTicket.disabled = true;
        btnEnviarTicket.textContent = 'Enviando...';
      }

      try {
        const resp = await requestJson(API.tickets, { method: 'POST', body: payload });
        formTicket.reset();
        mostrarToast(resp.mensaje || 'Ticket enviado correctamente.', 'ok');
        await cargarTickets();
      } catch (err) {
        const aviso = construirMensajeFallo(err);
        if (err && err.status === 400 && tktError) {
          tktError.textContent = aviso.detalle;
          tktError.classList.remove('hidden');
        } else {
          registrarFallo('soporte_post_ticket', err);
          mostrarToast(aviso.titulo, 'error');
        }
      } finally {
        envioTicketEnCurso = false;
        if (btnEnviarTicket) {
          btnEnviarTicket.disabled = false;
          btnEnviarTicket.textContent = 'Enviar Ticket de Soporte';
        }
      }
    }

    if (formTicket) formTicket.addEventListener('submit', enviarTicket);
    if (btnActualizarTickets) btnActualizarTickets.addEventListener('click', cargarTickets);

    consultarSaludNavbar();
    cargarTickets();
  }

  // =========================================================================
  // 7. Arranque Modular según Vista Activa
  // =========================================================================
  document.addEventListener('DOMContentLoaded', () => {
    inicializarMenuMovil();
    const pagina = document.body ? document.body.getAttribute('data-page') : '';

    if (pagina === 'inicio') {
      initInicio();
    } else if (pagina === 'laboratorios') {
      initLaboratorios();
    } else if (pagina === 'estado') {
      initEstado();
    } else if (pagina === 'soporte') {
      initSoporte();
    } else {
      consultarSaludNavbar();
    }
  });
})();
