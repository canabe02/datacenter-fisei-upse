# Documento 02 — Diseño Lógico Previo al Laboratorio (Versión Corregida v2)

---

## 1. Portada y Metadatos Institucionales

| Campo | Detalle |
| :--- | :--- |
| **Institución** | Universidad Estatal Península de Santa Elena (UPSE) |
| **Facultad** | Facultad de Sistemas y Telecomunicaciones (FACSISTEL) |
| **Carrera** | Desarrollo de Software — Quinto Semestre |
| **Asignatura** | Administración de Data Center |
| **Docente** | Ing. Carolina Lituma |
| **Proyecto** | Data Center Virtualizado Multinivel (*n-tier*) — Portal de Servicios Internos |
| **Dominio interno de laboratorio** | `fisei.local` *(conservado como dominio interno técnico del portal y correo)* |
| **Versión del documento** | v2.0 — Diseño lógico corregido y alineado a laboratorio (`172.19.12.0/24`) |

### Autores (Equipo Oficial — 5 Integrantes)
1. **Carlos Daniel Bernabé Borbor** — Coordinación técnica, mantenimiento del repositorio y revisión de Pull Requests en `main`, Host 1 (`srv-web-01` y `srv-app-02`, despliegue presencial Portal/API v2) y consolidación técnica.
2. **Javier Alonso Infante Lozano** — Host 2: Servidor de Correo Interno (`srv-mail-03`, `172.19.12.102`, Postfix + Dovecot + pruebas Thunderbird; `dnsmasq` opcional o `/etc/hosts`).
3. **Deivy Anthony Prudente Merejildo** — Host 2: Servidor de Monitoreo (`srv-mon-04`, `172.19.12.103`, Zabbix Server + MariaDB + Zabbix Agents + triggers).
4. **Jeremy Shair Quimi Alava** — Seguridad, Respaldos e Incidentes: verificación transversal de hardening (`admin`, bloqueo `root`, SELinux *Enforcing*, `firewalld`), respaldo de configuraciones/portal + prueba de restauración de archivo, y ejecución/registro de las 3 caídas controladas junto a Deivy y Carlos.
5. **Cesar David Guale Neira** — Pruebas funcionales desde cliente/laptop (4 vistas del Portal v2, reservas `201`/`400`, tickets, degradación `502`, bloqueo puerto `3000`), actualización de diagramas Draw.io y maquetación de Documento 02, Informe Técnico Final y diapositivas.

---

## 2. Resumen Ejecutivo y Alcance Técnico (Portal/API v2)

El presente diseño lógico define la arquitectura, direccionamiento, dimensionamiento (*sizing*), controles de seguridad y pruebas de validación del **Data Center Virtualizado UPSE (FACSISTEL)** sobre **Oracle VirtualBox** y **Rocky Linux 10.1 Minimal**.

### Alcance Funcional Actualizado (v2)
- **Portal Web Institucional (`apps/web-portal/` en `srv-web-01`):** 4 vistas independientes en HTML5, CSS3 y JavaScript Vanilla puro (sin frameworks, sin compiladores y 100 % offline sin CDNs externas), con barra de navegación *sticky* compartida, rutas estrictamente relativas (`/api/...`), `AbortController` de 4 segundos y degradación elegante ante `HTTP 502` / `503`:
  1. `index.html`: Portada institucional UPSE–FACSISTEL, 4 tarjetas KPI en vivo, accesos rápidos y diagrama visual de los 4 nodos distribuidos en Host 1 y Host 2.
  2. `laboratorios.html`: Buscador en tiempo real, filtros por estado (`Todos`, `Disponible`, `Ocupado`, `Mantenimiento`), tarjetas con barras de ocupación (`LAB-01` a `LAB-05`), modal de solicitud de reserva (`POST /api/reservas`) y listado de reservas recientes (`GET /api/reservas`).
  3. `estado.html`: *Status Page* técnica en vivo con telemetría desde `/api/estado` (hostname, puerto, uptime, núcleos CPU y barra visual de uso de RAM), estado de los 4 nodos y enlaces relativos a la API.
  4. `soporte.html`: Directorio de correos internos (`soporte@fisei.local`, `coordinacion@fisei.local`, `estudiante1@fisei.local`) con botón de copiar compatible con HTTP, tarjeta informativa de Zabbix y formulario de mesa de ayuda (`POST /api/tickets`) + listado de tickets recientes (`GET /api/tickets`).
- **API Backend Resiliente (`apps/api-backend/` en `srv-app-02`):** Node.js + Express (`0.0.0.0:3000`) gestionado con **PM2** bajo `admin` (`pm2-admin.service`), con:
  - `GET /` y `GET /api`: confirmación operativa de `srv-app-02`.
  - `GET /api/estado`: telemetría enriquecida con el módulo nativo `os` (`memoria_total_mb`, `memoria_libre_mb`, `cpu_nucleos`), además de `uptime_segundos` y `memoria_usada_mb`.
  - `GET /api/datos?estado=...`: catálogo validado de 5 laboratorios (`LAB-01`–`LAB-05`) con integridad forzada al arranque.
  - `GET/POST /api/reservas`: admite solicitudes en laboratorios `Disponible` u `Ocupado` (`HTTP 201`) y rechaza con `HTTP 400` cualquier intento sobre laboratorios en `Mantenimiento` (`LAB-05`).
  - `GET/POST /api/tickets`: registro validado de incidencias de mesa de ayuda (`HTTP 201` / `HTTP 400`).
  - **Persistencia ligera:** almacén JSON local auto-inicializable en `/opt/fisei-api/data/registros.json` (máximo 100 registros por colección, escritura atómica con `.tmp`, sin base de datos externa y excluido de Git mediante `.gitignore`).

---

## 3. Topología Física, Lógica y Direccionamiento Real

El laboratorio opera en la subred **`172.19.12.0/24`** mediante **Adaptador Puente (*Bridged Adapter*)** en Oracle VirtualBox, con direccionamiento IPv4 estático configurado con `nmcli`. Las 4 máquinas virtuales se distribuyen en **2 equipos físicos (Host 1 y Host 2)**, complementados por el SO anfitrión o una laptop propia en la misma subred como cliente de pruebas.

```mermaid
flowchart TB
    subgraph RedLab["Subred Física de Laboratorio — Adaptador Puente 172.19.12.0/24"]
        subgraph Host1["Host Físico 1 — Capa Web y Aplicación (Fase 1)"]
            Web["srv-web-01\n172.19.12.100/24\nApache httpd :80/TCP + Proxy /api\nSELinux Enforcing"]
            App["srv-app-02\n172.19.12.101/24\nNode.js + Express + PM2 :3000/TCP\nfirewalld solo .100"]
        end

        subgraph Host2["Host Físico 2 — Correo y Monitoreo (Fases 2 y 3)"]
            Mail["srv-mail-03\n172.19.12.102/24\nPostfix :25 + Dovecot :143\n/etc/hosts + dnsmasq opcional"]
            Mon["srv-mon-04\n172.19.12.103/24\nZabbix Server + MariaDB\nWeb :80 / Server :10051"]
        end

        Cliente["Cliente de Pruebas\n(SO anfitrión o laptop en 172.19.12.0/24)"]
    end

    Cliente -->|"HTTP :80/TCP y SSH :22/TCP"| Web
    Cliente -.->|"Bloqueado por firewalld (:3000/TCP)"| App
    Web -->|"ProxyPass /api -> :3000/api"| App
    Cliente -->|"SMTP :25 / IMAP :143 (Thunderbird)"| Mail
    Mon -->|"Zabbix Agent :10050/TCP (incluye check local :3000)"| App
    Mon -->|"Zabbix Agent :10050/TCP"| Web
    Mon -->|"Zabbix Agent :10050/TCP"| Mail
    Mon -->|"Web Scenario HTTP :80 (/api/estado)"| Web
```

### Matriz de Direccionamiento IPv4 Estático (`172.19.12.0/24`)

| Host Físico | Hostname | IPv4 Estática | Máscara | Método Config. | Rol Principal | Estado Actual |
| :---: | :--- | :---: | :---: | :---: | :--- | :---: |
| **Host 1** | `srv-web-01` | `172.19.12.100` | `/24` | `nmcli` | Servidor Web Apache + Proxy Inverso `/api` | Base v1 en lab / v2 en repo |
| **Host 1** | `srv-app-02` | `172.19.12.101` | `/24` | `nmcli` | API Node.js + Express + PM2 (`fisei-api`) | Base v1 en lab / v2 en repo |
| **Host 2** | `srv-mail-03` | `172.19.12.102` | `/24` | `nmcli` | Correo Interno Postfix + Dovecot (`fisei.local`) | Planificado (Fase 2) |
| **Host 2** | `srv-mon-04` | `172.19.12.103` | `/24` | `nmcli` | Monitoreo Centralizado Zabbix + MariaDB | Planificado (Fase 3) |
| **Cliente** | Anfitrión / Laptop | DHCP o estática `.100–.254` | `/24` | Red puente | Navegador, PowerShell SSH, `curl`, Thunderbird | Operativo en sesión |

---

## 4. Dimensionamiento Real (*Sizing*) y Capacidad de Hosts

### 4.1 Dimensionamiento por Máquina Virtual (Rocky Linux 10.1 Minimal)

| VM | Host | SO Base | vCPU | RAM Asignada | Disco VDI | Justificación de Carga |
| :--- | :---: | :--- | :---: | :---: | :---: | :--- |
| `srv-web-01` | Host 1 | Rocky Linux 10.1 Minimal | 2 vCPU | 2 GB | 20 GB | Servicio estático ligero + proxy inverso Apache (`httpd`) con bajo consumo de memoria. |
| `srv-app-02` | Host 1 | Rocky Linux 10.1 Minimal | 2 vCPU | 2 GB | 20 GB | Proceso único Node.js gestionado por PM2 (`max_memory_restart: 256M`) y persistencia JSON ligera. |
| `srv-mail-03` | Host 2 | Rocky Linux 10.1 Minimal | 2 vCPU | 2 GB | 20 GB | Postfix + Dovecot para 3 buzones internos y volumen académico controlado (`Maildir`). |
| `srv-mon-04` | Host 2 | Rocky Linux 10.1 Minimal | 2 vCPU | 2–4 GB | 20 GB | Ejecuta Zabbix Server, MariaDB y frontend PHP/Apache; 3–4 GB recomendados si el Host 2 dispone de margen. |

### 4.2 Capacidad de los Equipos Anfitriones (Host 1 y Host 2)

| Equipo Anfitrión | VMs Alojadas | Recursos Asignados a VMs | Reserva Mínima para SO Anfitrión | Capacidad Recomendada del Host |
| :--- | :--- | :--- | :--- | :--- |
| **Host 1** | `srv-web-01` + `srv-app-02` | 4 vCPU, 4 GB RAM, 40 GB disco | ≥ 2 núcleos físicos, ≥ 4 GB RAM, ≥ 20 GB libres (Windows + VirtualBox + IDE) | ≥ 4 núcleos / 8 hilos, ≥ 8 GB RAM (óptimo 16 GB), ≥ 60 GB SSD libres |
| **Host 2** | `srv-mail-03` + `srv-mon-04` | 4 vCPU, 4–6 GB RAM, 40 GB disco | ≥ 2 núcleos físicos, ≥ 4 GB RAM, ≥ 20 GB libres (Windows + VirtualBox + Thunderbird/Navegador) | ≥ 4 núcleos / 8 hilos, ≥ 8–12 GB RAM (óptimo 16 GB), ≥ 60 GB SSD libres |

**Justificación técnica del dimensionamiento (hasta 50 usuarios concurrentes simulados):**
- La separación física en **2 Hosts** evita la sobreasignación de RAM y CPU que ocurriría al ejecutar las 4 VMs simultáneamente en una sola computadora de laboratorio.
- Para una carga académica de **hasta 50 usuarios concurrentes simulados**, Apache sirviendo archivos estáticos sin compiladores y Node.js atendiendo respuestas JSON ligeras (`< 10 KB` por petición, con límite `express.json({ limit: '10kb' })`) operan con amplio margen dentro de **2 vCPU y 2 GB de RAM por nodo**, manteniendo la reserva estable del sistema operativo anfitrión.

---

## 5. Resolución de Nombres Interna

- **Base operativa obligatoria (`/etc/hosts`):** todas las VMs y el equipo cliente de pruebas mantienen entradas estáticas en `/etc/hosts` (o `C:\Windows\System32\drivers\etc\hosts` en Windows) mapeando:
  - `172.19.12.100  portal.fisei.local srv-web-01`
  - `172.19.12.101  srv-app-02`
  - `172.19.12.102  mail.fisei.local srv-mail-03 fisei.local`
  - `172.19.12.103  srv-mon-04`
- **Opción ampliada (`dnsmasq` en `srv-mail-03`):** de forma opcional durante la Fase 2, `srv-mail-03` puede habilitar `dnsmasq` (`53/UDP-TCP`) como servidor DNS interno para resolver el dominio `fisei.local` sin editar `/etc/hosts` en cada cliente.

---

## 6. Seguridad, Hardening y Matriz de Firewall Real

Alineado con **ISO/IEC 27001/27002** (control de accesos y hardening), **ISO/IEC 20000-1** (disponibilidad del servicio) e **ISO/IEC 27035-1** (diagnóstico y respuesta a incidentes):

1. **Control de cuentas y menor privilegio (en los 4 nodos):**
   - Administración exclusiva mediante el usuario **`admin`** (grupo `wheel` con `sudo`).
   - Cuenta **`root` bloqueada** tanto por SSH (`PermitRootLogin no`) como en consola local (`passwd -l root`, verificable con estado `L`).
2. **SELinux en modo *Enforcing*:**
   - En `srv-web-01`: booleano persistente `httpd_can_network_connect=1` y restauración de contextos (`restorecon -Rv /var/www/html`).
   - En `srv-mon-04`: booleanos `httpd_can_connect_zabbix=on` y `httpd_can_network_connect_db=on`.
3. **Protección de capa de aplicación:**
   - Apache sirve los 6 archivos de Portal v2 con `chown apache:apache` y enruta únicamente `/api` hacia `172.19.12.101:3000/api` (sin requerir cambios para las rutas v2).
   - `srv-app-02` desactiva `X-Powered-By`, aplica `Cache-Control: no-store`, limita JSON a `10kb` y ejecuta PM2 bajo `admin:admin` en `/opt/fisei-api` para escribir `data/registros.json` sin `root`.
   - `srv-mail-03` bloquea *open relay* mediante `mynetworks = 127.0.0.0/8, 172.19.12.0/24` y `smtpd_relay_restrictions = permit_mynetworks, reject_unauth_destination`.

### Matriz de Reglas `firewalld` por Nodo

| Nodo Destino | Puerto / Servicio | Origen Autorizado | Acción | Propósito |
| :--- | :---: | :--- | :---: | :--- |
| Todos (`.100`–`.103`) | `22/TCP` (`ssh`) | Subred `172.19.12.0/24` | Permitir | Administración remota segura solo como `admin`. |
| `srv-web-01` (`.100`) | `80/TCP` (`http`) | Subred `172.19.12.0/24` | Permitir | Acceso al portal de 4 vistas y proxy `/api`. |
| `srv-app-02` (`.101`) | `3000/TCP` | **Únicamente `172.19.12.100`** (*rich-rule*) | Permitir | Aislamiento total de la API; bloqueado para el resto de la red. |
| `srv-mail-03` (`.102`) | `25/TCP` (`smtp`), `143/TCP` (`imap`) | Subred `172.19.12.0/24` | Permitir | Envío/recepción de correo interno `fisei.local`. |
| `srv-mon-04` (`.103`) | `80/TCP` (`http`), `10051/TCP` | Subred `172.19.12.0/24` | Permitir | Frontend web Zabbix y recepción de métricas activas. |
| `.100`, `.101`, `.102` | `10050/TCP` (Zabbix Agent) | **Únicamente `172.19.12.103`** (*rich-rule*) | Permitir | Consulta pasiva de métricas y chequeo local de `:3000` en `.101`. |

> **Monitoreo seguro del puerto `3000/TCP` sin romper el aislamiento:** `srv-mon-04` (`.103`) **no** requiere acceso directo al puerto `3000/TCP` de `srv-app-02`. El monitoreo de la API se ejecuta mediante: (1) **Zabbix Agent local en `srv-app-02`** (`net.tcp.service[tcp,127.0.0.1,3000]` reportado por `10050/TCP`) y/o (2) **Web Scenario** desde Zabbix hacia `http://172.19.12.100/api/estado`.

---

## 7. Estrategia de Disponibilidad, Respaldos y Respuesta a Incidentes

1. **Snapshots en Oracle VirtualBox (puntos de recuperación por hito):**
   - `Base-Limpia-Admin` — tras instalación base, IP estática `nmcli` y hardening (`admin` + bloqueo `root`).
   - `Fase1-Portal-v2-Estable` — tras despliegue y verificación de Portal/API v2 en Host 1.
   - `Fase2-Correo-Operativo` — tras validación de Postfix + Dovecot + Thunderbird en `srv-mail-03`.
   - `Fase3-Monitoreo-Operativo` — tras validación de Zabbix Server + agentes + triggers en `srv-mon-04`.
2. **Respaldo de configuraciones/portal y prueba de restauración:**
   - Empaquetado preventivo (`tar -czf`) de `/var/www/html`, `/etc/httpd/conf.d/portal-fisei.conf` y `/opt/fisei-api/data/registros.json` en directorio local de `admin` (nunca en GitHub), validado mediante prueba controlada de eliminación y restauración de un archivo de prueba.
3. **Tolerancia a fallos y Triggers Zabbix:**
   - Degradación elegante verificada en el portal ante caída de `fisei-api` (`HTTP 502 Bad Gateway`) y timeout de `4 s`.
   - Ejecución y documentación de **3 caídas controladas** (Apache `httpd`, API `fisei-api` y Postfix `postfix`) verificando alerta en Zabbix, acción correctiva y tiempo de recuperación.

---

## 8. Lista de Verificación Previa y de Validación en Laboratorio

- [x] Arquitectura multinivel y distribución física en 2 Hosts (`172.19.12.0/24`) documentadas.
- [x] Dimensionamiento real (2 vCPU / 2 GB RAM / 20 GB disco; 2–4 GB en `srv-mon-04`) y reserva de hosts validados para hasta 50 usuarios concurrentes simulados.
- [x] Portal v2 (4 vistas) y API v2 (`/api/estado`, `/api/datos`, `/api/reservas`, `/api/tickets`, `data/registros.json`) implementados y probados en repositorio.
- [ ] Portal/API v2 desplegados en Host 1 (`srv-web-01` y `srv-app-02`) con Snapshot `Fase1-Portal-v2-Estable`.
- [ ] Correo interno `fisei.local` (`srv-mail-03`) operativo y probado con Thunderbird (`Fase2-Correo-Operativo`).
- [ ] Monitoreo Zabbix (`srv-mon-04`) con 4 hosts, monitoreo seguro de `:3000` y ≥ 2 triggers activos (`Fase3-Monitoreo-Operativo`).
- [ ] Hardening transversal verificado en los 4 nodos, prueba de respaldo/restauración completada y 3 caídas controladas documentadas.
- [ ] Diseño revisado y aprobado por la docente.

**Resultado de revisión docente:** `Aprobado / Requiere ajustes`
