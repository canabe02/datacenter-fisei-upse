# Data Center Virtualizado — UPSE (FACSISTEL)

Proyecto académico de **Administración de Data Center** — **Universidad Estatal Península de Santa Elena (UPSE)**, **Facultad de Sistemas y Telecomunicaciones (FACSISTEL)**, **Carrera de Desarrollo de Software (5.º semestre)**.

Despliega un Data Center virtualizado multinivel (*n-tier*) sobre **Oracle VirtualBox** y **Rocky Linux 10.1 Minimal** en la subred de laboratorio `172.19.12.0/24` (Adaptador Puente con IPv4 estática mediante `nmcli`), conservando **`fisei.local`** como nombre de dominio interno de laboratorio.

> **Estado Actual del Proyecto:** **Portal/API v2 listo y validado en repositorio; despliegue presencial en Host 1 pendiente para la próxima sesión de laboratorio** (actualmente `srv-web-01` y `srv-app-02` ejecutan la versión base v1 en el laboratorio).
>
> **Base de conocimiento colaborativa y AI-Ready:** Todo el equipo oficial de 5 integrantes (**Carlos Daniel Bernabé Borbor**, **Javier Alonso Infante Lozano**, **Deivy Anthony Prudente Merejildo**, **Jeremy Shair Quimi Alava** y **Cesar David Guale Neira**) puede revisar y consultar libremente este repositorio en su IDE con IA. Para proponer sugerencias o mejoras, basta con abrir un **Pull Request (PR)** desde una rama propia y avisar en el grupo para revisión e integración en `main` *(en las PCs físicas del laboratorio sin cuentas personales pueden descargar el ZIP o clonar en modo lectura sin iniciar sesión)*.
> - **Punto de inicio para el equipo e IA:** [`docs/GUIA_EQUIPO.md`](docs/GUIA_EQUIPO.md)
> - **Índice completo de documentación técnica:** [`docs/README.md`](docs/README.md)

## Distribución Física y Servidores Virtuales

El laboratorio utiliza **2 equipos físicos (Hosts)** para alojar las 4 máquinas virtuales (2 vCPU, 2 GB RAM, 20 GB disco cada una), más una **laptop propia opcional** como host alternativo o cliente de pruebas en `172.19.12.0/24`.

| Host Físico | Nodo | IP Laboratorio | Rol / Servicios | Estado |
| :--- | :--- | :---: | :--- | :---: |
| **Host 1** | `srv-web-01` | `172.19.12.100` | Apache HTTP Server (`httpd`, `:80`) — Portal estático de 4 vistas en `/var/www/html` (`index.html`, `laboratorios.html`, `estado.html`, `soporte.html`), Proxy Inverso `/api`, logs dedicados y SELinux *Enforcing* | **Base v1 en lab / v2 lista en repo** |
| **Host 1** | `srv-app-02` | `172.19.12.101` | Node.js + Express (`:3000`) con **PM2** bajo `admin` (`pm2-admin.service`), telemetría `os`, `/api/reservas`, `/api/tickets` (persistencia ligera JSON) + `firewalld` rich-rule solo desde `.100` | **Base v1 en lab / v2 lista en repo** |
| **Host 2** | `srv-mail-03` | `172.19.12.102` | Postfix (`:25`) + Dovecot (`:143`) para `fisei.local`; DNS `dnsmasq` opcional o `/etc/hosts` | **Pendiente (Fase 2)** |
| **Host 2** | `srv-mon-04` | `172.19.12.103` | Zabbix Server + MariaDB y despliegue de Zabbix Agent (`:10050`) en los demás nodos | **Pendiente (Fase 3)** |

## Estructura del Repositorio

```text
.
├── apps/
│   ├── web-portal/          # Portal v2 de 4 vistas (index, laboratorios, estado, soporte) 100 % offline
│   └── api-backend/         # API REST resiliente Node.js + Express (0.0.0.0:3000, telemetría os, reservas y tickets)
├── infrastructure/
│   ├── srv-web-01/          # Plantilla Apache VirtualHost + ProxyPass + logs dedicados (.example)
│   ├── srv-app-02/          # Plantillas PM2 y .env (.example)
│   ├── srv-mail-03/         # Plantillas Postfix y Dovecot — fase planificada (.example)
│   └── srv-mon-04/         # Plantilla Zabbix Agent — fase planificada (.example)
├── docs/
│   ├── README.md            # Índice navegable de la documentación
│   ├── GUIA_EQUIPO.md       # Guía didáctica AI-Ready, prompts, SSH en PowerShell y reparto presencial (5 integrantes)
│   ├── HOJA_TECNICA_HOST2.md # Comandos exactos para despliegue de srv-mail-03 y srv-mon-04 en Host 2
│   ├── DISENO_LOGICO_V2.md  # Documento 02 — Diseño Lógico Corregido listo para Word/PDF
│   ├── ARQUITECTURA.md      # Topología de 2 Hosts físicos, flujo de red y decisiones técnicas
│   ├── PLANIFICACION.md     # Fases, checklists, reparto de los 5 integrantes y flujo con Pull Requests
│   └── OPERACION_Y_SEGURIDAD.md # Hardening (ISO 27001/27002, 20000-1, 27035-1), despliegue y pruebas
├── .gitignore               # Exclusiones de seguridad (node_modules, data/, secretos, notas locales)
└── README.md
```

## Características Principales (Portal y API v2 en Repositorio)

- **Portal Web (`apps/web-portal/`):** 4 vistas independientes (`index.html`, `laboratorios.html`, `estado.html`, `soporte.html`) en HTML5, CSS3 y JavaScript vanilla puro (sin frameworks, compiladores ni CDNs externas), barra *sticky* compartida, consumo exclusivo por rutas relativas (`/api/...`), timeout de **4 segundos** con `AbortController` y degradación elegante ante `HTTP 502` / `503`.
- **API Backend (`apps/api-backend/`):** Express en `0.0.0.0:3000` con `x-powered-by` deshabilitado, límite JSON `10kb`, `Cache-Control: no-store`, validación de integridad del catálogo `LAB-01`–`LAB-05`, telemetría del nodo con `os` (`memoria_total_mb`, `memoria_libre_mb`, `cpu_nucleos`), endpoints `GET/POST /api/reservas` y `GET/POST /api/tickets` con persistencia ligera en `data/registros.json` (excluido de Git) y manejadores globales `uncaughtException` / `unhandledRejection`.
- **Hardening base:** administración únicamente con `admin` (grupo `wheel` + `sudo`), cuenta `root` bloqueada por SSH y consola local, SELinux *Enforcing* (`httpd_can_network_connect=1`) y `firewalld` con *rich-rule* aislando el puerto `3000/TCP`.

## Política de Seguridad del Repositorio
- **Nunca** subir `node_modules/`, archivos `.env` reales, contraseñas, llaves privadas (`*.key`, `*.pem`), logs ni borradores locales (`local-notes/`, `PLAN_MEJORA.md`).
- La carpeta `infrastructure/` admite únicamente plantillas `.example` sanitizadas.
