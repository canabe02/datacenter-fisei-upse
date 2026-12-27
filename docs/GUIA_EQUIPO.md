# Guía Práctica del Equipo (AI-Ready) — Data Center UPSE (FACSISTEL)

Bienvenido a la guía rápida del proyecto de **Administración de Data Center** (**UPSE — FACSISTEL — Desarrollo de Software, 5.º semestre**).

Este documento está escrito en lenguaje sencillo para que los **5 integrantes oficiales** (**Carlos Daniel Bernabé Borbor, Javier Alonso Infante Lozano, Deivy Anthony Prudente Merejildo, Jeremy Shair Quimi Alava y Cesar David Guale Neira**) puedan entender el sistema en minutos, usar este repositorio junto con su **IDE con IA** durante las prácticas presenciales en el laboratorio y entregar evidencias limpias sin complicaciones con Git.

> **Aviso importante de estado (v1 vs v2):** La **versión v2 del Portal (4 vistas) y de la API (reservas y tickets)** ya está lista y validada en este repositorio, pero **Carlos la desplegará presencialmente en el Host 1 al llegar al laboratorio**. Hasta que eso ocurra, las VMs del Host 1 siguen ejecutando la versión base v1; no intenten desplegar v2 por su cuenta ni asuman que `/api/reservas` o `laboratorios.html` ya están activos en `172.19.12.100` antes de ese despliegue.

---

## 1. ¿Qué estamos construyendo? (Explicación con analogías simples)

Imagina nuestro Data Center como un **edificio universitario con 4 oficinas especializadas** que trabajan conectadas dentro de la red interna `172.19.12.0/24` (bajo el dominio interno de laboratorio `fisei.local`). Como 4 servidores juntos consumirían mucha memoria en una sola PC, los repartimos en **2 computadoras físicas del laboratorio (Host 1 y Host 2)**, con la opción de usar una **laptop propia** como cliente de pruebas (o host de respaldo):

| Oficina (Servidor VM) | IP | Host Físico | Analogía Sencilla | Estado |
| :--- | :---: | :---: | :--- | :---: |
| **`srv-web-01`**<br>*(Apache Proxy Inverso)* | `172.19.12.100` | **Host 1** | **La recepción del edificio:** atiende a todos los visitantes por la puerta principal (`:80`) con **4 secciones web modernas** (`Inicio`, `Laboratorios`, `Estado` y `Soporte`). Entrega las páginas estáticas y, cuando alguien pide datos dinámicos (`/api`), consulta internamente a la oficina de atrás. | **Base v1 en lab / v2 en repo** |
| **`srv-app-02`**<br>*(Node.js + Express + PM2)* | `172.19.12.101` | **Host 1** | **La oficina interna de registros:** guarda el catálogo real de los 5 laboratorios (`LAB-01` a `LAB-05`), las solicitudes de reserva, los tickets de soporte y las métricas de RAM/CPU en el puerto `:3000`. Su puerta tiene llave (`firewalld`) y **solo deja entrar a la recepción** (`srv-web-01`). | **Base v1 en lab / v2 en repo** |
| **`srv-mail-03`**<br>*(Postfix + Dovecot)* | `172.19.12.102` | **Host 2** | **La oficina de correo interno:** reparte y guarda los correos internos de `fisei.local` (`soporte@`, `coordinacion@`, `estudiante1@`) y ayuda opcionalmente a traducir nombres (`dnsmasq` o `/etc/hosts`). | **Por hacer (Fase 2)** |
| **`srv-mon-04`**<br>*(Zabbix Server + MariaDB)* | `172.19.12.103` | **Host 2** | **La sala de cámaras y alarmas 24/7:** vigila CPU, RAM, disco y si las demás oficinas están abiertas; si alguna se cae, dispara una alerta inmediata. | **Por hacer (Fase 3)** |

> **¿Por qué esto es importante?** Si la oficina de registros (`srv-app-02`) se apaga por mantenimiento, la recepción (`srv-web-01`) **no cierra el edificio**: sigue mostrando la información institucional y avisa educadamente con una alerta (`Error HTTP 502`) que la consulta de laboratorios está temporalmente fuera de servicio.

---

## 2. Cómo usar este repositorio con tu IDE con IA y contribuir con Pull Requests

**Flujo colaborativo del equipo:** Todos los integrantes pueden revisar y leer este repositorio libremente. Si tienes sugerencias, correcciones o mejoras desde tu PC personal, crea una rama, abre un **Pull Request (PR)** hacia `main` y avisa en el grupo para revisión e integración.

> **Nota práctica en el laboratorio:** En las PCs físicas del laboratorio **no es necesario iniciar sesión en cuentas personales de GitHub**; simplemente descarga el ZIP o clona el repositorio público en modo lectura, ábrelo en **Antigravity IDE** (u otro IDE con IA) y administra las VMs mediante **SSH desde Windows PowerShell del host**.

### Paso 1: Obtener el repositorio (elige una de las 2 opciones)

- **Opción A — Sin instalar Git ni iniciar sesión (ideal en las PCs del laboratorio):**
  1. Entra en el navegador del host a `https://github.com/canabe02/datacenter-fisei-upse`.
  2. Haz clic en el botón verde **Code → Download ZIP**.
  3. Descomprime el ZIP en `C:\Lab_DataCenter\` y abre esa carpeta en **Antigravity IDE** (o el IDE con IA disponible en el equipo).

- **Opción B — Con Git instalado (clonado público en lectura o para abrir PR desde tu PC personal):**
  ```powershell
  git clone https://github.com/canabe02/datacenter-fisei-upse.git
  ```
  *(Al ser repositorio público no pide credenciales para clonar ni leer. Si deseas proponer mejoras desde tu PC personal con tu cuenta de GitHub, hazlo en una rama nueva y abre un **Pull Request** hacia `main` avisando en el grupo.)*

> **Guía paso a paso para el Host 2:** Si te corresponde desplegar `srv-mail-03` o `srv-mon-04`, sigue directamente los comandos listos de [**`docs/HOJA_TECNICA_HOST2.md`**](./HOJA_TECNICA_HOST2.md).

### Paso 2: Usa estos 3 prompts listos en tu IDE con IA

Copia y pega el prompt que necesites en el chat de tu IDE con IA (con la carpeta del proyecto abierta):

#### Prompt 1 — Entender todo el proyecto en lenguaje sencillo
```text
Lee los archivos en docs/ y revisa la estructura de apps/ e infrastructure/. Explícame en lenguaje sencillo y sin tecnicismos innecesarios cómo funciona este Data Center (Host 1 y Host 2), qué ya está terminado en la Fase 1 y qué parte nos falta completar en el laboratorio.
```

#### Prompt 2 — Pedir los comandos paso a paso para tu servidor en el Host 2
```text
Actúa como instructor de Linux en Rocky Linux 10.1 Minimal. Revisa docs/ARQUITECTURA.md, docs/OPERACION_Y_SEGURIDAD.md y las plantillas en infrastructure/. Dame una guía paso a paso con comandos listos para copiar y pegar por SSH usando el usuario admin y sudo para desplegar [ELIGE: srv-mail-03 (172.19.12.102) / srv-mon-04 (172.19.12.103)] en el Host 2, respetando SELinux Enforcing, root bloqueado y firewalld.
```

#### Prompt 3 — Diagnosticar un error en vivo en el laboratorio
```text
Estoy trabajando presencialmente en el laboratorio de Data Center (Rocky Linux 10.1 Minimal, red 172.19.12.0/24, usuario admin con sudo, SELinux Enforcing). Revisa docs/OPERACION_Y_SEGURIDAD.md y ayúdame a diagnosticar este error sin desactivar SELinux ni habilitar root. Aquí está el comando que ejecuté y la salida que obtuve:

[PEGA AQUÍ TU COMANDO Y EL MENSAJE DE ERROR O LOG]
```

---

## 3. Guía Rápida de Conexión SSH desde Windows PowerShell

La ventana directa de VirtualBox no permite copiar y pegar cómodamente. Para trabajar más rápido y sin errores de escritura, conéctate a las VMs desde **Windows PowerShell** (en el mismo Host o desde tu laptop conectada a `172.19.12.0/24`):

```powershell
# Host 1 (Fase 1 — Operativo)
ssh admin@172.19.12.100   # srv-web-01 (Apache + Proxy Inverso)
ssh admin@172.19.12.101   # srv-app-02 (Node.js + Express + PM2)

# Host 2 (Fases 2 y 3 — Cuando las VMs estén creadas)
ssh admin@172.19.12.102   # srv-mail-03 (Postfix + Dovecot)
ssh admin@172.19.12.103   # srv-mon-04 (Zabbix Server + MariaDB)
```

**Consejos rápidos en PowerShell:**
- La primera vez que te conectes a una VM preguntará `Are you sure you want to continue connecting (yes/no)?` → escribe `yes` y presiona Enter.
- Para **pegar** un comando copiado desde tu IDE con IA dentro de PowerShell, haz **clic derecho** en la ventana de PowerShell (o `Ctrl + Shift + V` en Windows Terminal).
- Si necesitas subir un archivo de prueba a una VM, súbelo siempre a `/tmp/` (nunca directo a `/etc/` o `/var/www/html/`):
  ```powershell
  scp archivo_local.conf admin@172.19.12.102:/tmp/
  ```
  Luego, dentro de la sesión SSH, muévelo con `sudo mv /tmp/archivo_local.conf ...`.

---

## 4. Reparto Práctico Presencial (5 Integrantes) y Entregables para Carlos

| Integrante | Responsabilidad Presencial | Tareas Clave en Laboratorio | Qué entregar a Carlos (sin contraseñas) |
| :--- | :--- | :--- | :--- |
| **Carlos Daniel Bernabé Borbor** | **Coordinación Técnica, Host 1 y Repositorio** | **Pendiente al llegar al lab:** desplegar Portal/API v2 en Host 1 (`scp` `server.js` + `pm2 restart fisei-api`; `scp` 4 vistas + `styles.css` + `app.js` con `chown apache:apache` y `restorecon -Rv`), verificar `app_error.log`/`app_access.log`, `/opt/fisei-api/data/registros.json` y tomar Snapshots `Fase1-Portal-v2-Estable`. | Consolidación técnica, revisión de **Pull Requests (PR)** e integración ordenada en `main` (`apps/`, `infrastructure/*.example`, `docs/`). |
| **Javier Alonso Infante Lozano** | **Correo Interno en Host 2 (`srv-mail-03`)** | Seguir [**`HOJA_TECNICA_HOST2.md`**](./HOJA_TECNICA_HOST2.md) (Secciones 2 y 3): crear VM `.102` (Rocky Linux 10.1, Adaptador Puente, `nmcli`, `admin` + bloqueo `root`, Snapshot `Base-Limpia-Admin`), configurar Postfix (`:25`) + Dovecot (`:143`) para `fisei.local` con los 3 buzones de `soporte.html` (`soporte@`, `coordinacion@`, `estudiante1@`), probar con `mail` y Thunderbird (`dnsmasq` opcional o `/etc/hosts`) y tomar Snapshot `Fase2-Correo-Operativo`. | 1. Captura de `systemctl status postfix dovecot` activos.<br>2. Captura de envío/recepción interna (consola + Thunderbird).<br>3. Captura de `firewall-cmd --list-all` y `passwd -S root` (`L`).<br>4. Archivos de configuración **sanitizados** (sin claves) para actualizar `.example`. |
| **Deivy Anthony Prudente Merejildo** | **Monitoreo Zabbix en Host 2 (`srv-mon-04`)** | Seguir [**`HOJA_TECNICA_HOST2.md`**](./HOJA_TECNICA_HOST2.md) (Secciones 2 y 4): crear VM `.103` (Rocky Linux 10.1, `admin` + bloqueo `root`, Snapshot `Base-Limpia-Admin`), instalar Zabbix Server + MariaDB, desplegar Zabbix Agent (`:10050`) en `.100`, `.101` y `.102`, configurar triggers/alertas (respetando el firewall de `:3000` en `.101`), validar opcionalmente RAM/CPU contra `estado.html` y tomar Snapshot `Fase3-Monitoreo-Operativo`. | 1. Captura del dashboard web `http://172.19.12.103/zabbix` mostrando los 4 hosts en verde.<br>2. Captura de alertas disparadas durante las pruebas de caída.<br>3. Captura de `firewall-cmd --list-all` en `.103` y agentes.<br>4. Plantilla `zabbix_agentd.conf` sanitizada (sin PSK/claves). |
| **Jeremy Shair Quimi Alava** | **Seguridad, Respaldos e Incidentes (Transversal)** | 1. **Verificación transversal de hardening (4 nodos):** ejecutar en `.100`–`.103` `sudo passwd -S root` (`L`), `sudo sshd -T \| grep permitrootlogin` (`no`), `getenforce` (`Enforcing`) y `sudo firewall-cmd --list-all`.<br>2. **Respaldo y prueba de restauración:** crear respaldo local `tar -czf ~/backup_fisei_$(date +%F).tar.gz /var/www/html /etc/httpd/conf.d/portal-fisei.conf` (en `srv-web-01`), eliminar/renombrar un archivo de prueba, restaurarlo desde el `.tar.gz` y confirmar que el portal sigue cargando sin errores.<br>3. **3 caídas controladas (con Deivy y Carlos):** ejecutar y cronometrar la detención y recuperación de Apache (`httpd`), API (`fisei-api`) y Postfix (`postfix`). | 1. Capturas de hardening verificado en los 4 nodos (`root L`, `Enforcing`, `firewalld`).<br>2. Captura del respaldo `.tar.gz` y de la restauración exitosa del archivo de prueba (sin subir el `.tar.gz` a GitHub).<br>3. Tabla diligenciada de incidentes (causa, hora de detección en Zabbix, acción y tiempo de recuperación). |
| **Cesar David Guale Neira** | **Pruebas de Cliente, Diagramas y Documentación Final** | *(Tras despliegue v2 de Carlos en Host 1)* Probar las 4 vistas (`index.html`, `laboratorios.html`, `estado.html`, `soporte.html`), `POST /api/reservas` (`201` en `LAB-01`/`LAB-03` y rechazo `400` en `LAB-05`), persistencia tras `pm2 restart`, `POST /api/tickets`, botón copiar correo en HTTP, alerta `HTTP 502`, bloqueo directo de `:3000`; actualizar diagramas **Draw.io** y maquetar **Documento 02** (desde [`DISENO_LOGICO_V2.md`](./DISENO_LOGICO_V2.md)), **Informe Técnico Final** y **diapositivas**. | 1. Capturas de las 4 vistas operativas, reserva `201`, rechazo `400` (`LAB-05`), ticket `201`, alerta `502` y bloqueo `:3000`.<br>2. Diagramas Draw.io actualizados (2 Hosts físicos + `172.19.12.0/24`).<br>3. Entregables maquetados (Documento 02 PDF, Informe Técnico Final y diapositivas). |

> **Recordatorio de seguridad al compartir evidencias:** antes de enviar cualquier captura o archivo de texto a Carlos, verifica que **no muestre contraseñas reales, tokens ni llaves privadas**.
