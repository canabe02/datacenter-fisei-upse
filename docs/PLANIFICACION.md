# Planificación, Fases y Organización del Equipo — Data Center UPSE (FACSISTEL)

**Institución:** Universidad Estatal Península de Santa Elena (UPSE)  
**Facultad:** Facultad de Sistemas y Telecomunicaciones (FACSISTEL)  
**Carrera:** Desarrollo de Software — Quinto Semestre  
**Asignatura:** Administración de Data Center  
**Modalidad de ejecución:** Despliegues y pruebas presenciales en el laboratorio sobre **2 Hosts físicos** (+ laptop opcional), con consolidación documental en paralelo.

---

## 1. Cronograma por Fases y Hosts Físicos

| Fase | Host Físico | Alcance Principal | Nodos | Estado Actual |
| :--- | :---: | :--- | :--- | :---: |
| **Fase 1** | **Host 1** | Aprovisionamiento Rocky Linux 10.1 Minimal, red puente `172.19.12.0/24` (`nmcli`), hardening (`admin` + bloqueo `root`), Apache Proxy Inverso `/api` (`srv-web-01`), API Node.js + PM2 (`srv-app-02`), aislamiento `firewalld`, tolerancia `502` y actualización Portal/API v2. | `srv-web-01`, `srv-app-02` | **Base v1 en lab / v2 en repo** *(despliegue v2 pendiente en Host 1)* |
| **Fase 2** | **Host 2** | Servidor de correo interno Postfix (`25/TCP`) + Dovecot (`143/TCP`) para el dominio `fisei.local` y resolución interna de nombres (`dnsmasq` opcional o `/etc/hosts`). | `srv-mail-03` | **Planificada / Pendiente** |
| **Fase 3** | **Host 2** | Servidor de monitoreo centralizado Zabbix Server + MariaDB (`srv-mon-04`) y despliegue de Zabbix Agent (`10050/TCP`) en los demás nodos para CPU, RAM, disco, puertos y alertas (*triggers*). | `srv-mon-04` + agentes en `.100`–`.102` | **Planificada / Pendiente** |
| **Fase 4** | **Host 1 + Host 2 + Laptop** | Pruebas integrales inter-host (portal, correo, caída controlada `502`, bloqueo `:3000` y alertas Zabbix), consolidación documental y defensa académica final. | Todos (`srv-web-01` a `srv-mon-04`) | **Planificada / Pendiente** |

```mermaid
flowchart LR
    F1["Fase 1 — Host 1\nBase v1 Operativa / v2 en Repo\n[DESPLIEGUE v2 PENDIENTE]"]
    F2["Fase 2 — Host 2\nsrv-mail-03 (Correo)\n[PENDIENTE]"]
    F3["Fase 3 — Host 2\nsrv-mon-04 (Zabbix)\n[PENDIENTE]"]
    F4["Fase 4 — Integración\nPruebas + Defensa Final\n[PENDIENTE]"]

    F1 --> F2 --> F3 --> F4
```

---

## 2. Lista de Verificación (*Checklist*) de Entregables por Fase

### Fase 1 — Host 1: Web Proxy y Servidor de Aplicaciones

#### [Completado en Laboratorio — Base v1]
- [x] VMs `srv-web-01` (`172.19.12.100`) y `srv-app-02` (`172.19.12.101`) sobre Rocky Linux 10.1 Minimal (2 vCPU, 2 GB RAM, 20 GB disco) en VirtualBox con Adaptador Puente e IPv4 estática vía `nmcli`.
- [x] Hardening base: usuario `admin` en grupo `wheel` con `sudo`; cuenta `root` bloqueada por SSH (`PermitRootLogin no`) y consola local (`passwd -l root`, estado `L`).
- [x] `srv-web-01`: Apache (`httpd`) en `:80/TCP`, portal base v1 en `/var/www/html`, Proxy Inverso `/api` hacia `172.19.12.101:3000/api` y SELinux *Enforcing* con `httpd_can_network_connect=1`.
- [x] `srv-app-02`: API base v1 Node.js + Express en `/opt/fisei-api`, gestionada con PM2 bajo `admin` (`pm2-admin.service` en `systemd`) y protegida con `firewalld` *rich-rule* permitiendo `3000/TCP` únicamente desde `172.19.12.100`.
- [x] Prueba de degradación elegante base v1 validada (`HTTP 502` manteniendo funcional el portal estático).
- [x] Verificar utilidades básicas (`nano` y `net-tools`) y Snapshot inicial de base v1.

#### [Completado en Repositorio — Portal/API v2]
- [x] Portal v2 modernizado en `apps/web-portal/` con 4 vistas (`index.html`, `laboratorios.html`, `estado.html`, `soporte.html`), barra *sticky*, buscador, modal de reservas y mesa de ayuda 100 % offline.
- [x] API v2 en `apps/api-backend/server.js` con telemetría `os` (`memoria_total_mb`, `memoria_libre_mb`, `cpu_nucleos`), `GET/POST /api/reservas`, `GET/POST /api/tickets` y persistencia ligera en `data/registros.json`.
- [x] Regla `.gitignore` actualizando exclusión de `apps/api-backend/data/` y pruebas automatizadas E2E aprobadas vía proxy inverso simulado.

#### [Pendiente Presencial en Host 1 — Carlos Bernabé]
- [ ] Transferir `apps/api-backend/server.js` a `srv-app-02` (`/opt/fisei-api/`) vía `scp` como `admin` y reiniciar con `pm2 restart fisei-api`.
- [ ] Transferir las 4 vistas (`index.html`, `laboratorios.html`, `estado.html`, `soporte.html`) + `styles.css` + `app.js` a `srv-web-01` (`/tmp/` → `/var/www/html/`, `sudo chown apache:apache /var/www/html/*` y `sudo restorecon -Rv /var/www/html`).
- [ ] Verificar en vivo logs dedicados (`/var/log/httpd/app_error.log`, `/var/log/httpd/app_access.log`), creación automática de `/opt/fisei-api/data/registros.json` y persistencia tras `pm2 restart fisei-api`.
- [ ] Tomar nuevos Snapshots en Oracle VirtualBox etiquetados **`Fase1-Portal-v2-Estable`**.

### Fase 2 — Host 2: Correo Interno y Resolución de Nombres (**Pendiente** — Ver [`HOJA_TECNICA_HOST2.md`](./HOJA_TECNICA_HOST2.md))
- [ ] Aprovisionar `srv-mail-03` (`172.19.12.102`) en Host 2 sobre Rocky Linux 10.1 Minimal (Adaptador Puente, IP estática vía `nmcli`, hardening `admin` + bloqueo `root`, Snapshot `Base-Limpia-Admin`).
- [ ] Configurar Postfix (`25/TCP`) y Dovecot (`143/TCP`) para el dominio interno `fisei.local` tomando como base [`HOJA_TECNICA_HOST2.md`](./HOJA_TECNICA_HOST2.md) y `infrastructure/srv-mail-03/`.
- [ ] Crear y probar los buzones `soporte@fisei.local`, `coordinacion@fisei.local` y `estudiante1@fisei.local` (con `mail` y Thunderbird).
- [ ] Configurar resolución interna de nombres (`portal.fisei.local`, `mail.fisei.local`) mediante `dnsmasq` (opcional) o archivo `/etc/hosts` en los equipos de prueba.
- [ ] Verificar conectividad entre Host 1 y Host 2 y tomar Snapshot **`Fase2-Correo-Operativo`** en VirtualBox.

### Fase 3 — Host 2: Monitoreo Centralizado Zabbix (**Pendiente** — Ver [`HOJA_TECNICA_HOST2.md`](./HOJA_TECNICA_HOST2.md))
- [ ] Aprovisionar `srv-mon-04` (`172.19.12.103`) en Host 2 sobre Rocky Linux 10.1 Minimal con hardening base, IP estática vía `nmcli` y Snapshot `Base-Limpia-Admin`.
- [ ] Instalar Zabbix Server, MariaDB y frontend web accesible en `http://172.19.12.103/zabbix`.
- [ ] Desplegar Zabbix Agent (`10050/TCP`) en `srv-web-01`, `srv-app-02` y `srv-mail-03` siguiendo [`HOJA_TECNICA_HOST2.md`](./HOJA_TECNICA_HOST2.md) y `infrastructure/srv-mon-04/zabbix_agentd.conf.example`, habilitando `10050/TCP` en `firewalld` únicamente desde `172.19.12.103`.
- [ ] Configurar monitoreo de CPU, RAM, disco, puertos (`80`, `25`, `143`), chequeo de API vía Agent local (`127.0.0.1:3000`) / Web Scenario (`/api/estado`) y al menos 2 alertas (*triggers*).
- [ ] Tomar Snapshot **`Fase3-Monitoreo-Operativo`** en VirtualBox.

### Fase 4 — Pruebas Integrales y Defensa Final (**Pendiente**)
- [ ] Ejecutar pruebas completas desde cliente/laptop verificando acceso HTTP a Host 1, bloqueo directo de `:3000`, correo en Host 2 y disparo de alertas en Zabbix al detener `fisei-api`.
- [ ] Consolidar evidencias (capturas limpias y configuraciones sanitizadas) y actualizar la documentación final.
- [ ] Realizar la demostración y defensa en vivo del Data Center.

---

## 3. Matriz de Responsabilidades del Equipo (4 Integrantes)

| Integrante | Rol Principal | Host / Servidor Asignado | Entregables Presenciales y Evidencias |
| :--- | :--- | :--- | :--- |
| **Carlos Bernabé** | Coordinación General, Host 1 y Gestión de GitHub | **Host 1** (`srv-web-01`, `srv-app-02`) + Repositorio GitHub | Despliegue presencial de Portal/API v2 en Host 1 (`scp`, `chown apache:apache`, `restorecon`, `pm2 restart`), verificación de `app_error.log`/`app_access.log` y `data/registros.json`, Snapshot **`Fase1-Portal-v2-Estable`**, gestión exclusiva de commits/pushes en `main` y consolidación documental. |
| **Javer Infante** | Despliegue de Servidor de Correo Interno (Fase 2) | **Host 2** (`srv-mail-03` — `172.19.12.102`) | Instalación y pruebas de Postfix (`:25`) + Dovecot (`:143`) para `fisei.local`, creación y alineación exacta con los 3 buzones publicados en `soporte.html` (`soporte@fisei.local`, `coordinacion@fisei.local`, `estudiante1@fisei.local`), configuración `dnsmasq` opcional / `/etc/hosts` y envío de evidencias a Carlos. |
| **Deivy Prudente** | Despliegue de Monitoreo Zabbix (Fase 3) | **Host 2** (`srv-mon-04` — `172.19.12.103`) + Agentes | Instalación de Zabbix Server + MariaDB, despliegue de Zabbix Agent (`:10050`) en `.100`–`.102`, configuración de triggers/alertas, validación cruzada opcional comparando métricas RAM/CPU de Zabbix contra `estado.html` y envío de evidencias a Carlos. |
| **Cesar Guale** | Pruebas de Cliente / Laptop y Recopilación de Evidencias | **Laptop / Cliente** de pruebas (`172.19.12.0/24`) | *(Tras despliegue v2 de Carlos en Host 1)* Pruebas de las 4 vistas (`index`, `laboratorios`, `estado`, `soporte`), `POST /api/reservas` (`201` en `LAB-01`/`LAB-03` y rechazo `400` en `LAB-05`), persistencia tras `pm2 restart`, `POST /api/tickets`, copia de correos en HTTP, degradación `502`, bloqueo `:3000`, conectividad Host 1 ↔ Host 2 y entrega ordenada de capturas a Carlos. |

---

## 4. Gestión Centralizada del Repositorio (Enfoque AI-Ready)

Para mantener el trabajo ágil y evitar fricción innecesaria con Git durante las sesiones presenciales:

- **Control centralizado de GitHub:** únicamente **Carlos Bernabé** realiza `commit` y `push` hacia el repositorio oficial en `main`. El resto del equipo **no necesita crear ramas ni abrir Pull Requests**.
- **Propósito AI-Ready del repositorio:** el repositorio actúa como **base de conocimiento centralizada y verificada** para que **Javer, Deivy y Cesar** lo abran en modo lectura en su IDE con IA (mediante `git clone` o descargando el ZIP desde GitHub) y puedan:
  1. Entender rápidamente cómo funciona cada servidor y por qué está configurado así.
  2. Pedirle a su IA los comandos paso a paso para sus tareas presenciales en el **Host 2** o en la laptop de pruebas.
  3. Diagnosticar errores de consola/logs en el laboratorio respetando las reglas de seguridad (`admin`, SELinux *Enforcing*, `firewalld`).
- **Entrega de avances a Carlos:** al concluir cada práctica presencial, los integrantes entregan a Carlos sus capturas de pantalla limpias y archivos de configuración **sanitizados** (sin contraseñas ni archivos `.env` reales) para actualizar la documentación y plantillas `.example` del repositorio.

> Para el paso a paso práctico de uso con IA, prompts listos y conexión SSH desde Windows PowerShell, consulta [**`docs/GUIA_EQUIPO.md`**](./GUIA_EQUIPO.md).
