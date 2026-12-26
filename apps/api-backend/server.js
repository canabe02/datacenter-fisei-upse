'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const express = require('express');

const HOST = '0.0.0.0';
const PORT = Number(process.env.PORT) || 3000;
const SERVIDOR_ID = 'srv-app-02';
const NOMBRE_SERVICIO = 'API Laboratorios FISEI';

const ESTADOS_VALIDOS = Object.freeze(['Disponible', 'Ocupado', 'Mantenimiento']);
const FILTROS_VALIDOS = Object.freeze([...ESTADOS_VALIDOS, 'Todos']);

const CATEGORIAS_TICKET = Object.freeze([
  'Laboratorio',
  'Red / Conectividad',
  'Correo Institucional',
  'Acceso / Cuenta',
  'Otro'
]);
const PRIORIDADES_TICKET = Object.freeze(['Baja', 'Media', 'Alta']);
const MAX_REGISTROS_POR_COLECCION = 100;

const DATA_FILE = process.env.DATA_FILE
  ? path.resolve(process.env.DATA_FILE)
  : path.join(__dirname, 'data', 'registros.json');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FECHA_ISO_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function marcaTiempo() {
  return new Date().toISOString();
}

function esFechaCalendarioValida(fechaStr) {
  if (typeof fechaStr !== 'string' || !FECHA_ISO_REGEX.test(fechaStr)) {
    return false;
  }
  const [anio, mes, dia] = fechaStr.split('-').map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    fecha.getUTCFullYear() === anio &&
    fecha.getUTCMonth() === mes - 1 &&
    fecha.getUTCDate() === dia
  );
}

function limpiarTexto(valor) {
  return typeof valor === 'string' ? valor.trim() : '';
}

function generarCodigoRegistro(prefijo, listaExistente) {
  const siguiente = (Array.isArray(listaExistente) ? listaExistente.length : 0) + 1;
  const sufijoTiempo = String(Date.now()).slice(-4);
  return `${prefijo}-${String(siguiente).padStart(3, '0')}${sufijoTiempo}`;
}

/**
 * Inicializa el almacén JSON ligero si no existe o se encuentra dañado.
 */
function asegurarAlmacenDatos(rutaArchivo = DATA_FILE) {
  const dir = path.dirname(rutaArchivo);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(rutaArchivo)) {
    const estructuraInicial = { reservas: [], tickets: [] };
    fs.writeFileSync(rutaArchivo, JSON.stringify(estructuraInicial, null, 2), 'utf8');
    return estructuraInicial;
  }
  try {
    const contenido = fs.readFileSync(rutaArchivo, 'utf8').trim();
    if (!contenido) {
      const vacio = { reservas: [], tickets: [] };
      fs.writeFileSync(rutaArchivo, JSON.stringify(vacio, null, 2), 'utf8');
      return vacio;
    }
    const parsed = JSON.parse(contenido);
    return {
      reservas: Array.isArray(parsed.reservas) ? parsed.reservas : [],
      tickets: Array.isArray(parsed.tickets) ? parsed.tickets : []
    };
  } catch (err) {
    console.warn(
      `[${marcaTiempo()}] [DATA] Archivo ${rutaArchivo} inválido; reinicializando almacén limpio.`,
      err.message
    );
    const reiniciado = { reservas: [], tickets: [] };
    fs.writeFileSync(rutaArchivo, JSON.stringify(reiniciado, null, 2), 'utf8');
    return reiniciado;
  }
}

function guardarAlmacenDatos(datos, rutaArchivo = DATA_FILE) {
  const dir = path.dirname(rutaArchivo);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const normalizado = {
    reservas: Array.isArray(datos.reservas)
      ? datos.reservas.slice(0, MAX_REGISTROS_POR_COLECCION)
      : [],
    tickets: Array.isArray(datos.tickets)
      ? datos.tickets.slice(0, MAX_REGISTROS_POR_COLECCION)
      : []
  };
  const archivoTemp = `${rutaArchivo}.tmp`;
  fs.writeFileSync(archivoTemp, JSON.stringify(normalizado, null, 2), 'utf8');
  fs.renameSync(archivoTemp, rutaArchivo);
}

/**
 * Valida y normaliza el catálogo inicial de laboratorios aplicando
 * las reglas de negocio obligatorias de FISEI — UPSE.
 *
 * Reglas:
 * - Solo se permiten los estados: "Disponible", "Ocupado" y "Mantenimiento".
 * - capacidad_total debe ser un entero positivo.
 * - Si el estado es "Ocupado" o "Mantenimiento", equipos_disponibles se fuerza a 0.
 * - Si el estado es "Disponible", equipos_disponibles debe ser > 0 y <= capacidad_total.
 */
function validarYNormalizarLaboratorios(catalogo) {
  if (!Array.isArray(catalogo) || catalogo.length === 0) {
    throw new Error('El catálogo de laboratorios debe ser un arreglo no vacío.');
  }

  return Object.freeze(
    catalogo.map((lab, indice) => {
      if (!lab || typeof lab !== 'object') {
        throw new Error(`Registro de laboratorio inválido en el índice ${indice}.`);
      }

      const etiqueta = lab.codigo || `índice ${indice}`;

      if (!ESTADOS_VALIDOS.includes(lab.estado)) {
        throw new Error(
          `Estado inválido "${lab.estado}" en ${etiqueta}. Estados permitidos: ${ESTADOS_VALIDOS.join(', ')}.`
        );
      }

      if (!Number.isInteger(lab.capacidad_total) || lab.capacidad_total <= 0) {
        throw new Error(
          `capacidad_total inválida (${lab.capacidad_total}) en ${etiqueta}. Debe ser un entero mayor a 0.`
        );
      }

      let equiposDisponibles = lab.equipos_disponibles;

      if (lab.estado === 'Ocupado' || lab.estado === 'Mantenimiento') {
        if (equiposDisponibles !== 0) {
          console.warn(
            `[${marcaTiempo()}] [INTEGRIDAD] ${etiqueta} en estado "${lab.estado}" tenía equipos_disponibles=${equiposDisponibles}; forzado automáticamente a 0.`
          );
        }
        equiposDisponibles = 0;
      } else {
        if (
          !Number.isInteger(equiposDisponibles) ||
          equiposDisponibles <= 0 ||
          equiposDisponibles > lab.capacidad_total
        ) {
          throw new Error(
            `equipos_disponibles inválido (${equiposDisponibles}) en ${etiqueta} con estado "Disponible". Debe ser un entero entre 1 y ${lab.capacidad_total}.`
          );
        }
      }

      return Object.freeze({
        id: lab.id,
        codigo: lab.codigo,
        nombre: lab.nombre,
        edificio: lab.edificio,
        capacidad_total: lab.capacidad_total,
        equipos_disponibles: equiposDisponibles,
        software_principal: lab.software_principal,
        estado: lab.estado
      });
    })
  );
}

// Catálogo inicial de 5 laboratorios (UPSE — FACSISTEL, dominio interno fisei.local)
const CATALOGO_INICIAL = [
  {
    id: 1,
    codigo: 'LAB-01',
    nombre: 'Laboratorio de Desarrollo de Software',
    edificio: 'Bloque FACSISTEL — Planta Baja',
    capacidad_total: 30,
    equipos_disponibles: 24,
    software_principal: 'VS Code, Node.js, Git, PostgreSQL, Docker',
    estado: 'Disponible'
  },
  {
    id: 2,
    codigo: 'LAB-02',
    nombre: 'Laboratorio de Redes y Telecomunicaciones',
    edificio: 'Bloque FACSISTEL — Piso 1',
    capacidad_total: 28,
    equipos_disponibles: 16,
    software_principal: 'Cisco Packet Tracer, Wireshark, GNS3, PuTTY',
    estado: 'Disponible'
  },
  {
    id: 3,
    codigo: 'LAB-03',
    nombre: 'Laboratorio de Bases de Datos y Analítica',
    edificio: 'Bloque FACSISTEL — Piso 1',
    capacidad_total: 32,
    equipos_disponibles: 0,
    software_principal: 'MySQL Workbench, pgAdmin, Python, Power BI',
    estado: 'Ocupado'
  },
  {
    id: 4,
    codigo: 'LAB-04',
    nombre: 'Laboratorio de Infraestructura y Virtualización',
    edificio: 'Bloque FACSISTEL — Piso 2',
    capacidad_total: 24,
    equipos_disponibles: 18,
    software_principal: 'VirtualBox, Rocky Linux, Apache HTTP, Zabbix Agent',
    estado: 'Disponible'
  },
  {
    id: 5,
    codigo: 'LAB-05',
    nombre: 'Laboratorio de Ciberseguridad y Sistemas Operativos',
    edificio: 'Bloque FACSISTEL — Piso 2',
    capacidad_total: 20,
    equipos_disponibles: 0,
    software_principal: 'Kali Linux, Nmap, OpenSSL, Bash, Metasploit',
    estado: 'Mantenimiento'
  }
];

// Validación obligatoria de integridad al iniciar el servidor
const LABORATORIOS = validarYNormalizarLaboratorios(CATALOGO_INICIAL);

// Inicializar almacén ligero de reservas y tickets al arrancar
asegurarAlmacenDatos();

const app = express();

// Protección y estabilidad del servidor
app.disable('x-powered-by');
app.use(express.json({ limit: '10kb' }));

// Evitar caché en navegadores y proxies intermedios para todas las respuestas
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// Ruta de bienvenida: GET / y GET /api
function responderBienvenida(req, res) {
  res.status(200).json({
    mensaje: `Bienvenido a la ${NOMBRE_SERVICIO} — UPSE. Servidor ${SERVIDOR_ID} operativo.`,
    servicio: NOMBRE_SERVICIO,
    servidor: SERVIDOR_ID,
    estado: 'Operativo',
    rutas_disponibles: ['/api/estado', '/api/datos', '/api/reservas', '/api/tickets'],
    timestamp: marcaTiempo()
  });
}

app.get('/', responderBienvenida);
app.get('/api', responderBienvenida);

// Estado operativo y telemetría nativa (os) del servidor de aplicaciones
app.get('/api/estado', (req, res) => {
  res.status(200).json({
    servicio: NOMBRE_SERVICIO,
    estado: 'Operativo',
    servidor: SERVIDOR_ID,
    puerto: PORT,
    uptime_segundos: Math.floor(process.uptime()),
    memoria_usada_mb: Math.round(process.memoryUsage().rss / 1024 / 1024),
    memoria_total_mb: Math.round(os.totalmem() / 1024 / 1024),
    memoria_libre_mb: Math.round(os.freemem() / 1024 / 1024),
    cpu_nucleos: os.cpus().length,
    timestamp: marcaTiempo()
  });
});

// Catálogo de laboratorios con filtro opcional ?estado=
app.get('/api/datos', (req, res) => {
  const { estado } = req.query;

  if (estado !== undefined) {
    const esCadena = typeof estado === 'string';
    const valorNormalizado = esCadena ? estado.trim() : '';

    if (!esCadena || !FILTROS_VALIDOS.includes(valorNormalizado)) {
      return res.status(400).json({
        error: "Parámetro de consulta 'estado' no válido.",
        valor_recibido: estado,
        valores_permitidos: FILTROS_VALIDOS
      });
    }

    const resultados =
      valorNormalizado === 'Todos'
        ? LABORATORIOS
        : LABORATORIOS.filter((lab) => lab.estado === valorNormalizado);

    return res.status(200).json({
      servidor: SERVIDOR_ID,
      filtro: valorNormalizado,
      total: resultados.length,
      timestamp: marcaTiempo(),
      laboratorios: resultados
    });
  }

  return res.status(200).json({
    servidor: SERVIDOR_ID,
    filtro: 'Todos',
    total: LABORATORIOS.length,
    timestamp: marcaTiempo(),
    laboratorios: LABORATORIOS
  });
});

// Listado de solicitudes de reserva de laboratorios
app.get('/api/reservas', (req, res, next) => {
  try {
    const almacen = asegurarAlmacenDatos();
    return res.status(200).json({
      servidor: SERVIDOR_ID,
      total: almacen.reservas.length,
      timestamp: marcaTiempo(),
      reservas: almacen.reservas
    });
  } catch (err) {
    return next(err);
  }
});

// Registro de solicitud de reserva de laboratorio
app.post('/api/reservas', (req, res, next) => {
  try {
    const cuerpo = req.body && typeof req.body === 'object' ? req.body : {};
    const laboratorioCodigo = limpiarTexto(cuerpo.laboratorio_codigo).toUpperCase();
    const solicitante = limpiarTexto(cuerpo.solicitante);
    const correo = limpiarTexto(cuerpo.correo).toLowerCase();
    const fecha = limpiarTexto(cuerpo.fecha);
    const horario = limpiarTexto(cuerpo.horario);
    const motivo = limpiarTexto(cuerpo.motivo);

    const detalles = [];
    const labEncontrado = LABORATORIOS.find((l) => l.codigo === laboratorioCodigo);

    if (!labEncontrado) {
      detalles.push(
        `laboratorio_codigo debe corresponder a un laboratorio válido (${LABORATORIOS.map((l) => l.codigo).join(', ')}).`
      );
    } else if (labEncontrado.estado === 'Mantenimiento') {
      detalles.push(
        `El laboratorio ${labEncontrado.codigo} (${labEncontrado.nombre}) se encuentra en Mantenimiento y no admite reservas.`
      );
    }

    if (solicitante.length < 3 || solicitante.length > 80) {
      detalles.push('solicitante debe tener entre 3 y 80 caracteres.');
    }

    if (!EMAIL_REGEX.test(correo) || correo.length > 100) {
      detalles.push('correo debe tener un formato de correo electrónico válido.');
    }

    if (!esFechaCalendarioValida(fecha)) {
      detalles.push('fecha debe ser una fecha válida con formato YYYY-MM-DD.');
    }

    if (horario.length < 3 || horario.length > 40) {
      detalles.push('horario debe especificar una franja horaria entre 3 y 40 caracteres.');
    }

    if (motivo.length < 5 || motivo.length > 240) {
      detalles.push('motivo debe tener entre 5 y 240 caracteres.');
    }

    if (detalles.length > 0) {
      return res.status(400).json({
        error: 'Datos de solicitud de reserva no válidos.',
        detalles
      });
    }

    const almacen = asegurarAlmacenDatos();
    const nuevaReserva = {
      id: generarCodigoRegistro('RES', almacen.reservas),
      laboratorio_codigo: labEncontrado.codigo,
      laboratorio_nombre: labEncontrado.nombre,
      solicitante,
      correo,
      fecha,
      horario,
      motivo,
      estado_solicitud: 'Registrada',
      creado_en: marcaTiempo()
    };

    almacen.reservas.unshift(nuevaReserva);
    guardarAlmacenDatos(almacen);

    return res.status(201).json({
      mensaje: `Solicitud de reserva ${nuevaReserva.id} registrada correctamente.`,
      reserva: nuevaReserva
    });
  } catch (err) {
    return next(err);
  }
});

// Listado de tickets de mesa de ayuda
app.get('/api/tickets', (req, res, next) => {
  try {
    const almacen = asegurarAlmacenDatos();
    return res.status(200).json({
      servidor: SERVIDOR_ID,
      total: almacen.tickets.length,
      timestamp: marcaTiempo(),
      tickets: almacen.tickets
    });
  } catch (err) {
    return next(err);
  }
});

// Registro de ticket de mesa de ayuda
app.post('/api/tickets', (req, res, next) => {
  try {
    const cuerpo = req.body && typeof req.body === 'object' ? req.body : {};
    const solicitante = limpiarTexto(cuerpo.solicitante);
    const correo = limpiarTexto(cuerpo.correo).toLowerCase();
    const categoria = limpiarTexto(cuerpo.categoria);
    const prioridad = limpiarTexto(cuerpo.prioridad);
    const asunto = limpiarTexto(cuerpo.asunto);
    const descripcion = limpiarTexto(cuerpo.descripcion);

    const detalles = [];

    if (solicitante.length < 3 || solicitante.length > 80) {
      detalles.push('solicitante debe tener entre 3 y 80 caracteres.');
    }

    if (!EMAIL_REGEX.test(correo) || correo.length > 100) {
      detalles.push('correo debe tener un formato de correo electrónico válido.');
    }

    if (!CATEGORIAS_TICKET.includes(categoria)) {
      detalles.push(`categoria inválida. Valores permitidos: ${CATEGORIAS_TICKET.join(', ')}.`);
    }

    if (!PRIORIDADES_TICKET.includes(prioridad)) {
      detalles.push(`prioridad inválida. Valores permitidos: ${PRIORIDADES_TICKET.join(', ')}.`);
    }

    if (asunto.length < 5 || asunto.length > 120) {
      detalles.push('asunto debe tener entre 5 y 120 caracteres.');
    }

    if (descripcion.length < 10 || descripcion.length > 500) {
      detalles.push('descripcion debe tener entre 10 y 500 caracteres.');
    }

    if (detalles.length > 0) {
      return res.status(400).json({
        error: 'Datos de ticket de soporte no válidos.',
        detalles
      });
    }

    const almacen = asegurarAlmacenDatos();
    const nuevoTicket = {
      id: generarCodigoRegistro('TKT', almacen.tickets),
      solicitante,
      correo,
      categoria,
      prioridad,
      asunto,
      descripcion,
      estado: 'Abierto',
      creado_en: marcaTiempo()
    };

    almacen.tickets.unshift(nuevoTicket);
    guardarAlmacenDatos(almacen);

    return res.status(201).json({
      mensaje: `Ticket de soporte ${nuevoTicket.id} registrado correctamente.`,
      ticket: nuevoTicket
    });
  } catch (err) {
    return next(err);
  }
});

// Middleware para rutas no encontradas (HTTP 404)
app.use((req, res) => {
  res.status(404).json({
    error: 'Ruta no encontrada en SRV-APP'
  });
});

// Middleware final de captura de errores
app.use((err, req, res, next) => {
  console.error(`[${marcaTiempo()}] [HTTP-ERROR] ${req.method} ${req.originalUrl}:`, err);

  if (res.headersSent) {
    return next(err);
  }

  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({
      error: 'El tamaño de la petición JSON supera el límite permitido de 10kb en SRV-APP.'
    });
  }

  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'El cuerpo de la petición no contiene un JSON válido.'
    });
  }

  return res.status(500).json({
    error: 'Error interno del servidor en SRV-APP',
    servidor: SERVIDOR_ID,
    timestamp: marcaTiempo()
  });
});

// Manejadores globales para registrar fallos críticos sin tumbar el servidor
process.on('uncaughtException', (err) => {
  console.error(`[${marcaTiempo()}] [uncaughtException] Error no capturado en ${SERVIDOR_ID}:`, err);
});

process.on('unhandledRejection', (reason) => {
  console.error(`[${marcaTiempo()}] [unhandledRejection] Promesa rechazada sin manejar en ${SERVIDOR_ID}:`, reason);
});

if (require.main === module) {
  app.listen(PORT, HOST, () => {
    console.log(
      `[${marcaTiempo()}] [STARTUP] ${NOMBRE_SERVICIO} (${SERVIDOR_ID}) escuchando en http://${HOST}:${PORT} — ${LABORATORIOS.length} laboratorios validados.`
    );
  });
}

module.exports = {
  app,
  CATALOGO_INICIAL,
  CATEGORIAS_TICKET,
  DATA_FILE,
  ESTADOS_VALIDOS,
  FILTROS_VALIDOS,
  LABORATORIOS,
  PRIORIDADES_TICKET,
  asegurarAlmacenDatos,
  validarYNormalizarLaboratorios
};
