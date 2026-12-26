'use strict';

(function iniciarPortalFISEI() {
  // Rutas estrictamente relativas para transitar siempre por el proxy inverso de Apache
  const API_ESTADO = '/api/estado';
  const API_DATOS = '/api/datos';
  const TIMEOUT_MS = 4000;

  let consultaEstadoEnCurso = false;
  let consultaDatosEnCurso = false;
  let falloEstado = null;
  let falloDatos = null;

  // Referencias del DOM
  const alertaSistema = document.getElementById('alerta-sistema');
  const alertaTitulo = document.getElementById('alerta-titulo');
  const alertaDetalle = document.getElementById('alerta-detalle');

  const btnVerificarEstado = document.getElementById('btn-verificar-estado');
  const estadoIndicador = document.getElementById('estado-indicador');
  const estadoServidorNombre = document.getElementById('estado-servidor-nombre');
  const estadoMemoria = document.getElementById('estado-memoria');
  const estadoUptime = document.getElementById('estado-uptime');
  const estadoServicioTexto = document.getElementById('estado-servicio-texto');
  const estadoTimestamp = document.getElementById('estado-timestamp');

  const filtroEstado = document.getElementById('filtro-estado');
  const btnActualizarDatos = document.getElementById('btn-actualizar-datos');
  const labsResumen = document.getElementById('labs-resumen');
  const labsTimestamp = document.getElementById('labs-timestamp');
  const tablaBody = document.getElementById('tabla-laboratorios-body');

  /**
   * Realiza una petición HTTP GET con AbortController y límite de 4 segundos.
   * Nunca expone páginas HTML crudas de error del proxy ni excepciones de JSON.
   */
  async function fetchJsonConTimeout(url) {
    const controller = new AbortController();
    const temporizador = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const respuesta = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json'
        },
        cache: 'no-store',
        signal: controller.signal
      });

      if (!respuesta.ok) {
        const errorHttp = new Error(`HTTP_${respuesta.status}`);
        errorHttp.status = respuesta.status;

        const tipoContenido = respuesta.headers.get('content-type') || '';
        if (tipoContenido.includes('application/json')) {
          try {
            errorHttp.payload = await respuesta.json();
          } catch (_) {
            errorHttp.payload = null;
          }
        }
        throw errorHttp;
      }

      const tipoContenido = respuesta.headers.get('content-type') || '';
      if (!tipoContenido.includes('application/json')) {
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

  /**
   * Traduce cualquier fallo HTTP o de red a un mensaje institucional claro.
   */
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
          'El servicio backend se encuentra en mantenimiento o sin capacidad temporal. El contenido institucional del portal sigue disponible.'
      };
    }

    if (error && error.status === 504) {
      return {
        titulo: 'Servidor de Aplicaciones (SRV-APP) no respondió a tiempo — Error HTTP 504',
        detalle:
          'El proxy inverso de Apache alcanzó el tiempo límite esperando a srv-app-02. Intenta actualizar nuevamente.'
      };
    }

    if (error && error.status === 400) {
      const detalleApi =
        error.payload && error.payload.error
          ? `${error.payload.error}${
              Array.isArray(error.payload.valores_permitidos)
                ? ` Valores permitidos: ${error.payload.valores_permitidos.join(', ')}.`
                : ''
            }`
          : 'El filtro solicitado no es válido.';
      return {
        titulo: 'Solicitud rechazada por la API — Error HTTP 400',
        detalle: detalleApi
      };
    }

    if (error && typeof error.status === 'number') {
      return {
        titulo: `Incidencia al consultar el Servidor de Aplicaciones (SRV-APP) — Error HTTP ${error.status}`,
        detalle:
          'Se presentó un inconveniente temporal en el servicio de aplicaciones. El portal estático permanece plenamente funcional.'
      };
    }

    return {
      titulo: 'Sin conexión con el Servidor de Aplicaciones (SRV-APP)',
      detalle:
        'No fue posible obtener respuesta válida a través del proxy inverso. Verifica la conectividad interna o contacta a soporte@fisei.local.'
    };
  }

  function actualizarAlertaSistema() {
    const falloActivo = falloEstado || falloDatos;
    if (falloActivo) {
      alertaTitulo.textContent = falloActivo.titulo;
      alertaDetalle.textContent = falloActivo.detalle;
      alertaSistema.classList.remove('hidden');
    } else {
      alertaSistema.classList.add('hidden');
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

  function aplicarEstadoVisualPill(elemento, texto, clase) {
    elemento.textContent = texto;
    elemento.className = `status-pill ${clase}`;
  }

  function claseEstadoLaboratorio(estado) {
    if (estado === 'Disponible') return 'status-ok';
    if (estado === 'Ocupado') return 'status-warn';
    if (estado === 'Mantenimiento') return 'status-error';
    return 'status-neutral';
  }

  function claseBarraLaboratorio(estado) {
    if (estado === 'Disponible') return 'bar-ok';
    if (estado === 'Ocupado') return 'bar-warn';
    return 'bar-maint';
  }

  function renderizarEstadoServidor(datos) {
    const esOperativo = datos && datos.estado === 'Operativo';
    aplicarEstadoVisualPill(
      estadoIndicador,
      datos && datos.estado ? datos.estado : 'Desconocido',
      esOperativo ? 'status-ok' : 'status-warn'
    );

    const servidor = datos && datos.servidor ? datos.servidor : 'srv-app-02';
    const puerto = datos && datos.puerto !== undefined ? datos.puerto : 3000;
    estadoServidorNombre.textContent = `${servidor} : ${puerto}`;

    estadoMemoria.textContent =
      datos && typeof datos.memoria_usada_mb === 'number'
        ? `${datos.memoria_usada_mb} MB`
        : '—';

    estadoUptime.textContent =
      datos && typeof datos.uptime_segundos === 'number'
        ? formatearUptime(datos.uptime_segundos)
        : '—';

    estadoServicioTexto.textContent = `Servicio: ${
      datos && datos.servicio ? datos.servicio : 'API Laboratorios FISEI'
    }`;
    estadoTimestamp.textContent = `Última verificación: ${formatearFechaHora(datos && datos.timestamp)}`;
  }

  function renderizarEstadoServidorCaido() {
    aplicarEstadoVisualPill(estadoIndicador, 'Fuera de servicio', 'status-error');
    estadoServidorNombre.textContent = 'srv-app-02 : 3000';
    estadoMemoria.textContent = 'No disponible';
    estadoUptime.textContent = 'No disponible';
    estadoTimestamp.textContent = `Último intento: ${formatearFechaHora(new Date().toISOString())}`;
  }

  function renderizarMensajeTabla(mensaje) {
    tablaBody.textContent = '';
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 6;
    td.className = 'table-empty';
    td.textContent = mensaje;
    tr.appendChild(td);
    tablaBody.appendChild(tr);
  }

  function renderizarLaboratorios(respuesta) {
    // Soporte defensivo para respuesta estructurada { laboratorios: [...] } o arreglo plano
    const lista = Array.isArray(respuesta)
      ? respuesta
      : respuesta && Array.isArray(respuesta.laboratorios)
        ? respuesta.laboratorios
        : [];

    const filtroActual =
      respuesta && respuesta.filtro ? respuesta.filtro : filtroEstado.value || 'Todos';

    const equiposTotalesDisponibles = lista.reduce(
      (acum, lab) => acum + (Number.isFinite(lab.equipos_disponibles) ? lab.equipos_disponibles : 0),
      0
    );
    const capacidadAcumulada = lista.reduce(
      (acum, lab) => acum + (Number.isFinite(lab.capacidad_total) ? lab.capacidad_total : 0),
      0
    );

    labsResumen.textContent =
      `Mostrando ${lista.length} laboratorio${lista.length === 1 ? '' : 's'} ` +
      `(filtro: ${filtroActual}) · ${equiposTotalesDisponibles} de ${capacidadAcumulada} equipos disponibles`;

    labsTimestamp.textContent =
      respuesta && respuesta.timestamp
        ? `Actualizado: ${formatearFechaHora(respuesta.timestamp)}`
        : '';

    if (lista.length === 0) {
      renderizarMensajeTabla('No se encontraron laboratorios para el filtro seleccionado.');
      return;
    }

    tablaBody.textContent = '';
    const fragmento = document.createDocumentFragment();

    lista.forEach((lab) => {
      const tr = document.createElement('tr');

      const tdCodigo = document.createElement('td');
      tdCodigo.className = 'lab-code';
      tdCodigo.textContent = lab.codigo || '—';

      const tdNombre = document.createElement('td');
      tdNombre.className = 'lab-name';
      tdNombre.textContent = lab.nombre || '—';

      const tdEdificio = document.createElement('td');
      tdEdificio.textContent = lab.edificio || '—';

      const tdSoftware = document.createElement('td');
      tdSoftware.className = 'lab-software';
      tdSoftware.textContent = lab.software_principal || '—';

      const tdEstado = document.createElement('td');
      const pill = document.createElement('span');
      pill.className = `status-pill ${claseEstadoLaboratorio(lab.estado)}`;
      pill.textContent = lab.estado || 'Desconocido';
      tdEstado.appendChild(pill);

      const tdCapacidad = document.createElement('td');
      tdCapacidad.className = 'capacity-cell';

      const disponibles = Number.isFinite(lab.equipos_disponibles) ? lab.equipos_disponibles : 0;
      const capacidad = Number.isFinite(lab.capacidad_total) && lab.capacidad_total > 0 ? lab.capacidad_total : 1;
      const porcentaje = Math.max(0, Math.min(100, Math.round((disponibles / capacidad) * 100)));

      const capHeader = document.createElement('div');
      capHeader.className = 'capacity-header tabular';

      const capRatio = document.createElement('span');
      capRatio.className = 'capacity-ratio';
      capRatio.textContent = `${disponibles} / ${capacidad} disp.`;

      const capPct = document.createElement('span');
      capPct.className = 'capacity-pct';
      capPct.textContent = `${porcentaje}%`;

      capHeader.appendChild(capRatio);
      capHeader.appendChild(capPct);

      const track = document.createElement('div');
      track.className = 'progress-track';
      track.setAttribute('role', 'progressbar');
      track.setAttribute('aria-label', `Disponibilidad de ${lab.codigo || 'laboratorio'}`);
      track.setAttribute('aria-valuemin', '0');
      track.setAttribute('aria-valuemax', String(capacidad));
      track.setAttribute('aria-valuenow', String(disponibles));

      const fill = document.createElement('div');
      fill.className = `progress-fill ${claseBarraLaboratorio(lab.estado)}`;
      fill.style.width = `${porcentaje}%`;

      track.appendChild(fill);
      tdCapacidad.appendChild(capHeader);
      tdCapacidad.appendChild(track);

      tr.appendChild(tdCodigo);
      tr.appendChild(tdNombre);
      tr.appendChild(tdEdificio);
      tr.appendChild(tdSoftware);
      tr.appendChild(tdEstado);
      tr.appendChild(tdCapacidad);

      fragmento.appendChild(tr);
    });

    tablaBody.appendChild(fragmento);
  }

  async function consultarEstadoServidor() {
    if (consultaEstadoEnCurso) return;
    consultaEstadoEnCurso = true;
    btnVerificarEstado.disabled = true;
    btnVerificarEstado.textContent = 'Verificando...';

    try {
      const datos = await fetchJsonConTimeout(API_ESTADO);
      renderizarEstadoServidor(datos);
      falloEstado = null;
      actualizarAlertaSistema();
    } catch (error) {
      falloEstado = construirMensajeFallo(error);
      renderizarEstadoServidorCaido();
      actualizarAlertaSistema();
    } finally {
      consultaEstadoEnCurso = false;
      btnVerificarEstado.disabled = false;
      btnVerificarEstado.textContent = 'Verificar Estado del Servidor';
    }
  }

  async function consultarLaboratorios() {
    if (consultaDatosEnCurso) return;
    consultaDatosEnCurso = true;
    btnActualizarDatos.disabled = true;
    filtroEstado.disabled = true;
    btnActualizarDatos.textContent = 'Actualizando...';

    const estadoSeleccionado = filtroEstado.value || 'Todos';
    const url =
      estadoSeleccionado === 'Todos'
        ? API_DATOS
        : `${API_DATOS}?estado=${encodeURIComponent(estadoSeleccionado)}`;

    try {
      const datos = await fetchJsonConTimeout(url);
      renderizarLaboratorios(datos);
      falloDatos = null;
      actualizarAlertaSistema();
    } catch (error) {
      falloDatos = construirMensajeFallo(error);
      actualizarAlertaSistema();
      labsResumen.textContent = 'Datos dinámicos temporalmente no disponibles.';
      labsTimestamp.textContent = '';
      renderizarMensajeTabla(
        'No es posible mostrar la disponibilidad en vivo mientras SRV-APP esté fuera de servicio.'
      );
    } finally {
      consultaDatosEnCurso = false;
      btnActualizarDatos.disabled = false;
      filtroEstado.disabled = false;
      btnActualizarDatos.textContent = 'Actualizar Datos';
    }
  }

  // Eventos de interacción
  btnVerificarEstado.addEventListener('click', consultarEstadoServidor);
  btnActualizarDatos.addEventListener('click', consultarLaboratorios);
  filtroEstado.addEventListener('change', consultarLaboratorios);

  // Carga inicial al abrir el portal
  document.addEventListener('DOMContentLoaded', () => {
    consultarEstadoServidor();
    consultarLaboratorios();
  });
})();
