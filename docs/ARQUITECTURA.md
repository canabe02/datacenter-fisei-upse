# Arquitectura del Data Center Virtualizado — UPSE (FACSISTEL)

**Institución:** Universidad Estatal Península de Santa Elena (UPSE)  
**Facultad:** Facultad de Sistemas y Telecomunicaciones (FACSISTEL)  
**Carrera:** Desarrollo de Software — Quinto Semestre  
**Asignatura:** Administración de Data Center  
**Dominio interno de laboratorio:** `fisei.local` *(conservado como dominio interno técnico del portal y del correo de pruebas)*

---

## 1. Propósito del Sistema y Modelo de Capas

Este proyecto implementa un **Data Center virtualizado de arquitectura multinivel (*n-tier*)** sobre **Oracle VirtualBox** y **Rocky Linux 10.1 Minimal**, diseñado para alojar el **Portal de Servicios Internos** (`portal.fisei.local`). El sistema presenta información académica institucional y permite consultar y filtrar en tiempo real el estado de 5 laboratorios (`LAB-01` a `LAB-05`), aplicando separación de capas, aislamiento de red entre presentación y aplicación, correo interno institucional y monitoreo centralizado.

| Capa | Función Principal | Nodo(s) | Host Físico | Estado Actual |
| :--- | :--- | :--- | :---: | :---: |
| **Presentación y Proxy Inverso** | Entrega de activos estáticos HTML5/CSS3/JS de 4 vistas (`apps/web-portal/`) y enrutamiento selectivo `/api` hacia el backend. | `srv-web-01` | Host 1 | **Base v1 en lab / v2 en repo** |
| **Aplicación (API REST)** | Lógica de negocio, integridad de `LAB-01`–`LAB-05`, telemetría `os`, reservas/tickets y endpoints JSON sin caché (`apps/api-backend/`). | `srv-app-02` | Host 1 | **Base v1 en lab / v2 en repo** |
| **Servicios de Soporte (Correo y Nombres)** | Mensajería interna para `fisei.local` (Postfix + Dovecot) y resolución interna de nombres (`dnsmasq` opcional o `/etc/hosts`). | `srv-mail-03` | Host 2 | **Pendiente — Fase 2** |
| **Monitoreo y Observabilidad** | Supervisión centralizada de CPU, RAM, disco, puertos y alertas (*triggers*) con Zabbix Server + MariaDB y agentes. | `srv-mon-04` | Host 2 | **Pendiente — Fase 3** |

---

## 2. Topología Física y Flujo de Red

La infraestructura del laboratorio se distribuye en **2 equipos físicos (Hosts)** que ejecutan **Oracle VirtualBox**, más una **laptop propia opcional** que puede actuar como host alternativo de contingencia o como equipo cliente de pruebas.

- **Conectividad VirtualBox:** todas las VMs usan **Adaptador Puente** (*Bridged Adapter*) conectado a la subred física de laboratorio `172.19.12.0/24`, con direccionamiento IPv4 estático configurado mediante `nmcli`.
- **Recursos estándar por VM:** `2 vCPU`, `2 GB RAM`, `20 GB disco` sobre **Rocky Linux 10.1 Minimal**.
- **Comunicación inter-host:** al encontrarse ambos Hosts físicos en la misma red de capa 2 (`172.19.12.0/24`) mediante Adaptador Puente, las VMs del **Host 1** y del **Host 2** (así como la laptop cliente) se alcanzan directamente por IP como si estuvieran conectadas al mismo switch del Data Center.

```mermaid
flowchart TB
    subgraph RedLab["Subred Física de Laboratorio — Adaptador Puente 172.19.12.0/24"]
        subgraph Host1["Host Físico 1 (Completado — Fase 1)"]
            Web["srv-web-01 (172.19.12.100)\nApache httpd :80/TCP\nProxy /api + SELinux Enforcing"]
            App["srv-app-02 (172.19.12.101)\nNode.js + Express + PM2 :3000/TCP\nfirewalld rich-rule solo .100"]
        end

        subgraph Host2["Host Físico 2 (Pendiente — Fases 2 y 3)"]
            Mail["srv-mail-03 (172.19.12.102)\nPostfix :25 + Dovecot :143\nDNS dnsmasq opcional / hosts"]
            Mon["srv-mon-04 (172.19.12.103)\nZabbix Server + MariaDB\nWeb :80 / Server :10051"]
        end

        Laptop["Laptop Propia (Opcional)\nCliente de pruebas / Host alternativo"]
    end

    Laptop -->|"HTTP :80/TCP y SSH :22/TCP"| Web
    Laptop -.->|"Bloqueado por firewalld (:3000 denegado)"| App
    Web -->|"ProxyPass /api -> :3000/api\n(SELinux httpd_can_network_connect=1)"| App
    Laptop -.->|"SMTP :25 / IMAP :143 (Fase 2)"| Mail
    Mon -.->|"Zabbix Agent :10050/TCP (Fase 3)"| Web
    Mon -.->|"Zabbix Agent :10050/TCP (Fase 3)"| App
    Mon -.->|"Zabbix Agent :10050/TCP (Fase 3)"| Mail
```

### Flujo de Peticiones HTTP en Fase 1 (Host 1)

1. El cliente (equipo de laboratorio o laptop) accede a `http://portal.fisei.local` o `http://172.19.12.100` en el puerto `80/TCP`.
2. **`srv-web-01` (Apache `httpd`)** entrega las 4 vistas estáticas desde `/var/www/html` (`index.html`, `laboratorios.html`, `estado.html`, `soporte.html`), junto con `styles.css` y `app.js`, sin CDNs externas (operación 100 % offline).
3. `app.js` detecta la vista activa (`data-page`) y consume únicamente rutas relativas (`/api/estado`, `/api/datos`, `/api/reservas`, `/api/tickets`) usando `AbortController` con tiempo límite de **4 segundos**.
4. Apache reenvía únicamente el prefijo `/api` mediante `ProxyPass /api http://172.19.12.101:3000/api` y `ProxyPassReverse /api http://172.19.12.101:3000/api` con `ProxyPreserveHost On` y logs dedicados (`app_error.log` / `app_access.log`). **No se requieren cambios en la configuración del Proxy Inverso para v2**, ya que todos los endpoints nuevos cuelgan de `/api`.
5. **`srv-app-02` (Node.js + Express)** procesa la solicitud, responde JSON con `Cache-Control: no-store` y persiste reservas/tickets en `data/registros.json`.
6. Si `fisei-api` se detiene en `srv-app-02`, Apache sigue sirviendo las 4 vistas estáticas y responde `HTTP 502 Bad Gateway` en `/api/*`; el frontend muestra la alerta de degradación elegante sin romper la interfaz.

---

## 3. Matriz de Servidores

| Host Físico | Hostname | IPv4 Estática | Recursos / SO Base | Rol | Servicios / Rutas Clave | Puertos | Estado |
| :---: | :--- | :---: | :--- | :--- | :--- | :---: | :---: |
| **Host 1** | `srv-web-01` | `172.19.12.100` | 2 vCPU, 2 GB RAM, 20 GB<br>Rocky Linux 10.1 Minimal | Servidor Web y Proxy Inverso | Apache (`httpd`), 4 vistas en `/var/www/html`, Proxy `/api`, `app_error.log` / `app_access.log` | `80/TCP` (HTTP)<br>`22/TCP` (SSH) | **Base v1 en lab / v2 en repo** |
| **Host 1** | `srv-app-02` | `172.19.12.101` | 2 vCPU, 2 GB RAM, 20 GB<br>Rocky Linux 10.1 Minimal | Servidor de Aplicaciones | Node.js + Express (`/opt/fisei-api`), PM2 (`pm2-admin.service`), `/`, `/api`, `/api/estado`, `/api/datos`, `/api/reservas`, `/api/tickets` | `3000/TCP` (solo desde `.100`)<br>`22/TCP` (SSH) | **Base v1 en lab / v2 en repo** |
| **Host 2** | `srv-mail-03` | `172.19.12.102` | 2 vCPU, 2 GB RAM, 20 GB<br>Rocky Linux 10.1 Minimal | Correo Interno y Nombres | Postfix + Dovecot (`fisei.local`: `soporte@`, `coordinacion@`, `estudiante1@`); `dnsmasq` opcional o `/etc/hosts` | `25/TCP` (SMTP)<br>`143/TCP` (IMAP)<br>`53/UDP-TCP` (opc.) | **Pendiente (Fase 2)** |
| **Host 2** | `srv-mon-04` | `172.19.12.103` | 2 vCPU, 2 GB RAM, 20 GB<br>Rocky Linux 10.1 Minimal | Monitoreo Centralizado | Zabbix Server + MariaDB + Frontend Web; Zabbix Agent en `.100`–`.102` | `80/TCP` (Web)<br>`10051/TCP` (Server)<br>`10050/TCP` (Agents) | **Pendiente (Fase 3)** |

---

## 4. Contrato Técnico de Aplicación (v2 Listo en Repositorio / Pendiente en Host 1)

- **Frontend (`apps/web-portal/` — 4 vistas):** HTML5, CSS3 y JavaScript vanilla puro, 100 % offline, rutas relativas (`/api/estado`, `/api/datos`, `/api/reservas`, `/api/tickets`), timeout de `4000 ms` con `AbortController`, bloqueo de controles durante peticiones activas y degradación elegante ante `HTTP 502`, `503`, `504`, `400` y timeout:
  - `index.html`: Portada institucional UPSE–FACSISTEL, 4 tarjetas KPI, accesos rápidos y diagrama visual de los 4 nodos (Host 1 y Host 2).
  - `laboratorios.html`: Buscador en tiempo real, filtro por estado, tarjetas con barras de ocupación, modal de reserva (`POST /api/reservas`) y listado reciente (`GET /api/reservas`).
  - `estado.html`: *Status Page* en vivo (`/api/estado`), barra visual de RAM del nodo, núcleos CPU, estado de los 4 nodos y enlaces relativos a la API.
  - `soporte.html`: Directorio `fisei.local` con botón copiar (compatible HTTP), tarjeta Zabbix y formulario de mesa de ayuda (`POST /api/tickets`) + listado reciente (`GET /api/tickets`).
- **Backend (`apps/api-backend/`):** Express en `0.0.0.0:3000` con `app.disable('x-powered-by')`, `express.json({ limit: '10kb' })`, `Cache-Control: no-store`, validación de integridad del catálogo `LAB-01`–`LAB-05`, middleware `404` (`{ "error": "Ruta no encontrada en SRV-APP" }`), middleware final `413`/`400`/`500` JSON y listeners `uncaughtException` / `unhandledRejection` sin tumbar el proceso:
  - `GET /api/estado`: enriquecido con telemetría del módulo nativo `os` (`memoria_total_mb`, `memoria_libre_mb`, `cpu_nucleos`).
  - `GET/POST /api/reservas`: validación estricta de campos; permite reservas en laboratorios `Disponible` u `Ocupado` (`201`) y rechaza con `HTTP 400` si el laboratorio está en `Mantenimiento` (`LAB-05`).
  - `GET/POST /api/tickets`: validación estricta de categoría, prioridad y longitud de campos (`201` o `400`).
- **Persistencia ligera sin base de datos externa:** `apps/api-backend/data/registros.json` se inicializa automáticamente al arrancar si no existe, almacena hasta **100 registros por colección** (reservas y tickets) mediante escritura atómica (`.tmp` + rename) y está **excluido de Git** en `.gitignore`.

---

## 5. Justificación de Decisiones Arquitectónicas

| Decisión Técnica | Alternativa Básica Evitada | Justificación de Ingeniería |
| :--- | :--- | :--- |
| **Distribución de 4 VMs en 2 Hosts físicos (Adaptador Puente)** | Ejecutar las 4 VMs simultáneamente en un solo PC de laboratorio | Evita saturación de RAM/CPU en un equipo único (4 × 2 GB RAM), reproduce un entorno multi-host real y permite usar una laptop como cliente o host de respaldo. |
| **Aislamiento del puerto `3000/TCP` con `firewalld` *rich-rule*** | Exponer `srv-app-02:3000` a toda la subred `172.19.12.0/24` | Impide saltar el proxy inverso; solo `172.19.12.100` puede consumir el puerto `3000/TCP`. |
| **Enrutamiento selectivo `/api` en Apache** | Hacer `ProxyPass /` enviando todo el sitio hacia Node.js | Permite que el contenido estático siga disponible incluso ante una caída de `srv-app-02` (`HTTP 502`). |
| **SELinux en modo *Enforcing* con `httpd_can_network_connect=1`** | Desactivar SELinux (`disabled` / `permissive`) | Preserva el control de acceso obligatorio (MAC) del kernel, otorgando únicamente el permiso de red requerido por el proxy. |
| **PM2 bajo usuario `admin` (`pm2-admin.service`)** | Ejecutar `node server.js` manualmente o como `root` | Aplica menor privilegio, reinicio automático por límite de memoria (`256M`) y persistencia tras reinicios mediante `systemd`. |
| **Plantillas `.example` sanitizadas en `infrastructure/`** | Versionar archivos `.conf` o `.env` reales con credenciales | Permite compartir configuraciones reproducibles con el equipo e IDEs con IA sin exponer secretos. |

---

## 6. Referencias en el Repositorio

- Guía didáctica AI-Ready para el equipo: [`GUIA_EQUIPO.md`](./GUIA_EQUIPO.md)
- Cronograma, reparto de los 5 integrantes y flujo colaborativo con Pull Requests: [`PLANIFICACION.md`](./PLANIFICACION.md)
- Documento 02 — Diseño Lógico Corregido (base para Word/PDF): [`DISENO_LOGICO_V2.md`](./DISENO_LOGICO_V2.md)
- Hardening (ISO 27001/27002, 20000-1, 27035-1), despliegue y pruebas: [`OPERACION_Y_SEGURIDAD.md`](./OPERACION_Y_SEGURIDAD.md)
- Código fuente y plantillas: [`apps/web-portal/`](../apps/web-portal/), [`apps/api-backend/`](../apps/api-backend/), [`infrastructure/`](../infrastructure/)
