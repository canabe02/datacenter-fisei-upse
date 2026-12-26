'use strict';

const express = require('express');

const HOST = '0.0.0.0';
const PORT = Number(process.env.PORT) || 3000;
const SERVIDOR_ID = 'srv-app-02';
const NOMBRE_SERVICIO = 'API Laboratorios FISEI';

const ESTADOS_VALIDOS = Object.freeze(['Disponible', 'Ocupado', 'Mantenimiento']);
const FILTROS_VALIDOS = Object.freeze([...ESTADOS_VALIDOS, 'Todos']);

function marcaTiempo() {
  return new Date().toISOString();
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

// Catálogo inicial de 5 laboratorios de la Facultad de Sistemas e Informática (FISEI — UPSE)
const CATALOGO_INICIAL = [
  {
    id: 1,
    codigo: 'LAB-01',
    nombre: 'Laboratorio de Desarrollo de Software',
    edificio: 'Bloque FISEI — Planta Baja',
    capacidad_total: 30,
    equipos_disponibles: 24,
    software_principal: 'VS Code, Node.js, Git, PostgreSQL, Docker',
    estado: 'Disponible'
  },
  {
    id: 2,
    codigo: 'LAB-02',
    nombre: 'Laboratorio de Redes y Telecomunicaciones',
    edificio: 'Bloque FISEI — Piso 1',
    capacidad_total: 28,
    equipos_disponibles: 16,
    software_principal: 'Cisco Packet Tracer, Wireshark, GNS3, PuTTY',
    estado: 'Disponible'
  },
  {
    id: 3,
    codigo: 'LAB-03',
    nombre: 'Laboratorio de Bases de Datos y Analítica',
    edificio: 'Bloque FISEI — Piso 1',
    capacidad_total: 32,
    equipos_disponibles: 0,
    software_principal: 'MySQL Workbench, pgAdmin, Python, Power BI',
    estado: 'Ocupado'
  },
  {
    id: 4,
    codigo: 'LAB-04',
    nombre: 'Laboratorio de Infraestructura y Virtualización',
    edificio: 'Bloque FISEI — Piso 2',
    capacidad_total: 24,
    equipos_disponibles: 18,
    software_principal: 'VirtualBox, Rocky Linux, Apache HTTP, Zabbix Agent',
    estado: 'Disponible'
  },
  {
    id: 5,
    codigo: 'LAB-05',
    nombre: 'Laboratorio de Ciberseguridad y Sistemas Operativos',
    edificio: 'Bloque FISEI — Piso 2',
    capacidad_total: 20,
    equipos_disponibles: 0,
    software_principal: 'Kali Linux, Nmap, OpenSSL, Bash, Metasploit',
    estado: 'Mantenimiento'
  }
];

// Validación obligatoria de integridad al iniciar el servidor
const LABORATORIOS = validarYNormalizarLaboratorios(CATALOGO_INICIAL);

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
    rutas_disponibles: ['/api/estado', '/api/datos'],
    timestamp: marcaTiempo()
  });
}

app.get('/', responderBienvenida);
app.get('/api', responderBienvenida);

// Estado operativo del servidor de aplicaciones
app.get('/api/estado', (req, res) => {
  res.status(200).json({
    servicio: NOMBRE_SERVICIO,
    estado: 'Operativo',
    servidor: SERVIDOR_ID,
    puerto: PORT,
    uptime_segundos: Math.floor(process.uptime()),
    memoria_usada_mb: Math.round(process.memoryUsage().rss / 1024 / 1024),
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
  ESTADOS_VALIDOS,
  FILTROS_VALIDOS,
  LABORATORIOS,
  validarYNormalizarLaboratorios
};
