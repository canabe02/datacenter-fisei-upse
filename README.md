# Data Center Virtualizado — FISEI (UPSE)

Proyecto académico de **Administración de Data Center** para la **Facultad de Sistemas e Informática (FISEI)** de la **Universidad Estatal Península de Santa Elena (UPSE)**, desplegado sobre servidores virtuales con **Rocky Linux 10.1 Minimal** en la red interna de laboratorio `172.19.12.0/24`.

## Arquitectura de Servidores

| Nodo | IP Laboratorio | Rol / Servicios | Estado |
| :--- | :---: | :--- | :---: |
| `srv-web-01` | `172.19.12.100` | Apache HTTP Server (`httpd`) — Portal estático (`/var/www/html`) y Proxy Inverso `/api` | Activo |
| `srv-app-02` | `172.19.12.101` | Node.js + Express (puerto `3000`) gestionado con **PM2** — API de Laboratorios FISEI | Activo |
| `srv-mail-03` | `172.19.12.102` | Postfix + Dovecot — Correo institucional interno (`fisei.local`) | Fase planificada |
| `srv-mon-04` | `172.19.12.103` | Zabbix Server — Monitoreo de disponibilidad, recursos y alertas | Fase planificada |

## Estructura del Repositorio

```text
.
├── apps/
│   ├── web-portal/          # Portal institucional estático (HTML5, CSS3, JS vanilla, 100 % offline)
│   └── api-backend/         # API REST resiliente en Node.js + Express (0.0.0.0:3000)
├── infrastructure/
│   ├── srv-web-01/          # Plantilla Apache VirtualHost + ProxyPass (.example)
│   ├── srv-app-02/          # Plantillas PM2 y .env (.example)
│   ├── srv-mail-03/         # Plantillas Postfix y Dovecot — fase planificada (.example)
│   └── srv-mon-04/          # Plantilla Zabbix Agent — fase planificada (.example)
├── docs/                    # Documentación técnica del Data Center en Markdown
├── .gitignore               # Exclusiones de seguridad (node_modules, secretos, notas locales)
└── README.md
```

## Características Principales

### Portal Web (`apps/web-portal/`)
- HTML5, CSS3 y JavaScript vanilla puro (sin frameworks, compiladores ni CDNs externas) listo para copiar a `/var/www/html`.
- Consumo de API estrictamente por rutas relativas (`/api/estado` y `/api/datos`) a través del proxy inverso de Apache.
- Control de timeout de **4 segundos** con `AbortController`, bloqueo de controles ante peticiones activas y degradación elegante ante caídas `HTTP 502` / `503` manteniendo intacto el contenido estático.

### API Backend (`apps/api-backend/`)
- Servidor Express escuchando en `0.0.0.0:3000` con `x-powered-by` deshabilitado, límite JSON de `10kb`, cabeceras `Cache-Control: no-store` y manejadores globales `uncaughtException` / `unhandledRejection`.
- Catálogo de 5 laboratorios FISEI validado al inicio con reglas de integridad de disponibilidad y filtros por estado (`Todos`, `Disponible`, `Ocupado`, `Mantenimiento`).

## Despliegue Rápido (Rocky Linux 10.1 Minimal)

1. **`srv-app-02` (`172.19.12.101`)**:
   ```bash
   cd apps/api-backend
   npm ci --omit=dev
   pm2 start server.js --name fisei-api
   pm2 save
   ```
2. **`srv-web-01` (`172.19.12.100`)**:
   - Copiar `apps/web-portal/*` a `/var/www/html/`.
   - Aplicar la plantilla [portal-fisei.conf.example](infrastructure/srv-web-01/portal-fisei.conf.example) en `/etc/httpd/conf.d/portal-fisei.conf`.
   - Habilitar SELinux para proxy inverso: `sudo setsebool -P httpd_can_network_connect 1` y recargar `httpd`.

## Política de Seguridad del Repositorio
- **Nunca** subir `node_modules/`, archivos `.env` reales, contraseñas, llaves privadas (`*.key`, `*.pem`), logs ni notas locales (`local-notes/`, `PLAN_MEJORA.md`).
- La carpeta `infrastructure/` admite únicamente plantillas `.example` sanitizadas.
