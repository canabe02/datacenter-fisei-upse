# Operación, Seguridad y Respuesta a Incidentes — Data Center UPSE (FACSISTEL)

**Institución:** Universidad Estatal Península de Santa Elena (UPSE)  
**Facultad:** Facultad de Sistemas y Telecomunicaciones (FACSISTEL)  
**Carrera:** Desarrollo de Software — Quinto Semestre  
**Asignatura:** Administración de Data Center  
**Dominio interno de laboratorio:** `fisei.local`

---

## 1. Alineación con Estándares Internacionales

Las prácticas de endurecimiento, disponibilidad y diagnóstico aplicadas en los servidores del **Host 1** y planificadas para el **Host 2** se alinean con tres normas internacionales:

| Norma | Enfoque Aplicado | Controles Concretos en el Data Center |
| :--- | :--- | :--- |
| **ISO/IEC 27001 / 27002** | Control de accesos, seguridad de red y endurecimiento (*hardening*) | Principio de menor privilegio (`admin` en grupo `wheel` con `sudo`), bloqueo total de `root` por SSH y consola local, SELinux en modo *Enforcing*, segmentación de puertos con `firewalld` (*rich-rules*), cabeceras HTTP endurecidas (`x-powered-by` desactivado, límite JSON `10kb`) y repositorio libre de secretos. |
| **ISO/IEC 20000-1** | Gestión y disponibilidad del servicio de TI | Persistencia y autorrecuperación con PM2 + `systemd` (`pm2-admin.service`), separación entre capa estática y dinámica con degradación elegante ante `HTTP 502` y timeout de `4 s`, y Snapshots preventivos en Oracle VirtualBox al cierre de cada fase estable. |
| **ISO/IEC 27035-1** | Detección, diagnóstico y respuesta ante incidentes | Logs dedicados de Apache (`app_error.log`, `app_access.log`), registros con marca de tiempo ISO-8601 en Node.js/PM2, auditoría del sistema mediante `journalctl` y monitoreo/alertamiento centralizado planificado en Zabbix (`srv-mon-04`). |

---

## 2. Políticas de Acceso y Hardening (Aplicadas en Fase 1 — Host 1)

### 2.1 Cuentas Administrativas y Bloqueo de `root` (ISO/IEC 27001/27002)
- **Usuario administrativo estándar:** todas las tareas en las VMs se ejecutan con el usuario **`admin`** (miembro del grupo `wheel` con acceso a `sudo`).
- **Bloqueo total de `root`:**
  - Bloqueado en SSH mediante `PermitRootLogin no` en `/etc/ssh/sshd_config`.
  - Bloqueado en consola local mediante `sudo passwd -l root` (comprobable con `sudo passwd -S root`, que debe mostrar estado **`L`**).
- **Red estática en VirtualBox:** todas las VMs operan con **Adaptador Puente** en la subred de laboratorio `172.19.12.0/24` y dirección IPv4 estática configurada con `nmcli`.

### 2.2 SELinux en Modo *Enforcing* (`srv-web-01`)
- SELinux permanece estrictamente en modo **`Enforcing`** (`getenforce`).
- Para autorizar la comunicación saliente del proxy inverso de Apache hacia `172.19.12.101:3000` sin desactivar SELinux, se aplica únicamente el booleano persistente:
  ```bash
  sudo setsebool -P httpd_can_network_connect 1
  ```
- Después de actualizar el contenido en `/var/www/html`, siempre se restauran los contextos SELinux con `sudo restorecon -Rv /var/www/html`.

### 2.3 Aislamiento de Red con `firewalld`
- **`srv-web-01` (`172.19.12.100`, Host 1):** permite `http` (`80/TCP`) y `ssh` (`22/TCP`).
- **`srv-app-02` (`172.19.12.101`, Host 1):** el puerto `3000/TCP` **permanece cerrado para la subred general** y solo acepta tráfico desde `172.19.12.100` mediante *rich-rule*:
  ```bash
  sudo firewall-cmd --permanent --add-rich-rule='rule family="ipv4" source address="172.19.12.100" port port="3000" protocol="tcp" accept'
  sudo firewall-cmd --reload
  ```
- **Regla preventiva para Host 2 (Fases 2 y 3):** aplicar el mismo estándar (`admin` + bloqueo `root` + SELinux *Enforcing* + apertura mínima en `firewalld`: `25/TCP` y `143/TCP` en `srv-mail-03`; `80/TCP` y `10051/TCP` en `srv-mon-04`; `10050/TCP` en agentes únicamente desde `172.19.12.103`).
- **Snapshots preventivos (ISO/IEC 20000-1):** tomar un Snapshot etiquetado en Oracle VirtualBox al cierre de cada fase estable antes de aplicar nuevos cambios.

---

## 3. Guía de Despliegue Seguro con el Usuario `admin`

Al estar `root` bloqueado, los archivos se transfieren desde PowerShell (u otro equipo cliente) a `/tmp/` usando `scp` con `admin`, y luego se mueven con `sudo` a su destino final.

### 3.1 Despliegue del Portal Web en `srv-web-01` (`172.19.12.100`)
1. **Copiar archivos estáticos hacia `/tmp/`:**
   ```bash
   scp apps/web-portal/index.html apps/web-portal/styles.css apps/web-portal/app.js admin@172.19.12.100:/tmp/
   ```
2. **Publicar en `/var/www/html`, restaurar SELinux y recargar Apache:**
   ```bash
   sudo mv /tmp/index.html /tmp/styles.css /tmp/app.js /var/www/html/
   sudo chown root:root /var/www/html/index.html /var/www/html/styles.css /var/www/html/app.js
   sudo chmod 644 /var/www/html/index.html /var/www/html/styles.css /var/www/html/app.js
   sudo restorecon -Rv /var/www/html
   sudo httpd -t
   sudo systemctl reload httpd
   ```

### 3.2 Despliegue de la API en `srv-app-02` (`172.19.12.101`)
1. **Copiar archivos de la API hacia `/tmp/`:**
   ```bash
   scp apps/api-backend/package.json apps/api-backend/package-lock.json apps/api-backend/server.js admin@172.19.12.101:/tmp/
   ```
2. **Instalar dependencias y reiniciar con PM2 bajo `admin`:**
   ```bash
   sudo mkdir -p /opt/fisei-api
   sudo mv /tmp/package.json /tmp/package-lock.json /tmp/server.js /opt/fisei-api/
   sudo chown -R admin:admin /opt/fisei-api
   cd /opt/fisei-api
   npm ci --omit=dev
   pm2 restart fisei-api || pm2 start server.js --name fisei-api
   pm2 save
   sudo systemctl status pm2-admin.service --no-pager
   ```

---

## 4. Ubicación de Logs Críticos y Diagnóstico (ISO/IEC 27035-1)

| Host / Nodo | Componente | Ruta o Comando | Propósito en Diagnóstico |
| :--- | :--- | :--- | :--- |
| Host 1 — `srv-web-01` | Errores de proxy / aplicación | `/var/log/httpd/app_error.log` | Identificar errores `502`/`503`, timeouts hacia `172.19.12.101:3000` o fallos de configuración. |
| Host 1 — `srv-web-01` | Accesos HTTP al portal | `/var/log/httpd/app_access.log` | Auditar códigos HTTP (`200`, `400`, `404`, `502`) y rutas `/api/*`. |
| Host 1 — `srv-web-01` | Servicio `httpd` y SELinux | `sudo journalctl -u httpd -n 50`<br>`sudo ausearch -m avc -ts recent` | Confirmar recargas limpias y descartar bloqueos AVC de SELinux. |
| Host 1 — `srv-app-02` | Logs de la API (`fisei-api`) | `pm2 logs fisei-api --lines 50` | Revisar arranque, `[INTEGRIDAD]`, `[HTTP-ERROR]`, `uncaughtException` y `unhandledRejection`. |
| Host 1 — `srv-app-02` | Arranque automático PM2 | `sudo journalctl -u pm2-admin.service -n 50` | Validar inicio automático tras reinicios del servidor. |
| Host 2 — `srv-mail-03` *(Fase 2)* | Correo interno | `sudo journalctl -u postfix -u dovecot` | Diagnóstico de colas SMTP e inicios de sesión IMAP. |
| Host 2 — `srv-mon-04` *(Fase 3)* | Zabbix Server / Agents | `/var/log/zabbix/zabbix_server.log`<br>`/var/log/zabbix/zabbix_agentd.log` | Correlación de métricas y alertas de disponibilidad. |

---

## 5. Procedimientos de Verificación Operativa

### 5.1 Conectividad Inter-Host (`Host 1 ↔ Host 2 ↔ Laptop Cliente`)
Al trabajar con **2 Hosts físicos** en Adaptador Puente (`172.19.12.0/24`), validar siempre antes de las pruebas de aplicación:
```bash
# Desde la laptop cliente o desde Host 2 hacia Host 1
ping -c 3 172.19.12.100
ping -c 3 172.19.12.101

# Cuando Host 2 esté activo (Fases 2 y 3), validar desde Host 1 hacia Host 2
ping -c 3 172.19.12.102
ping -c 3 172.19.12.103
```

### 5.2 Pruebas de Endpoints a través de Apache (`srv-web-01`)
```bash
# Salud de la API (esperado: HTTP 200, Cache-Control: no-store, sin X-Powered-By)
curl -i http://172.19.12.100/api/estado

# Catálogo completo y filtro válido
curl -s http://172.19.12.100/api/datos
curl -s "http://172.19.12.100/api/datos?estado=Disponible"

# Errores controlados (HTTP 400 y HTTP 404)
curl -i "http://172.19.12.100/api/datos?estado=Invalido"
curl -i http://172.19.12.100/api/ruta-inexistente
```

### 5.3 Verificación del Bloqueo Directo del Puerto `3000/TCP`
1. **Desde la laptop cliente o desde Host 2 (debe estar bloqueado por `firewalld`):**
   ```bash
   curl --max-time 4 http://172.19.12.101:3000/api/estado
   ```
   *Resultado esperado:* conexión rechazada o tiempo agotado (`No route to host` / `Connection timed out`).
2. **Desde `srv-web-01` (`172.19.12.100`, único origen permitido):**
   ```bash
   curl -s http://172.19.12.101:3000/api/estado
   ```
   *Resultado esperado:* JSON válido con `"estado":"Operativo"` y `"servidor":"srv-app-02"`.

### 5.4 Prueba de Caída Controlada (`HTTP 502 Bad Gateway`)
1. En `srv-app-02`, detener temporalmente el servicio:
   ```bash
   pm2 stop fisei-api
   ```
2. Abrir `http://172.19.12.100/` (o `http://portal.fisei.local`) desde la laptop cliente:
   - El portal estático permanece completamente legible y operativo.
   - En pantalla se muestra la alerta clara: `Servidor de Aplicaciones (SRV-APP) temporalmente fuera de servicio — Error HTTP 502`.
   - En `srv-web-01`, verificar el registro en `/var/log/httpd/app_error.log` y `/var/log/httpd/app_access.log`.
3. Restaurar el servicio en `srv-app-02` y confirmar recuperación automática en el portal:
   ```bash
   pm2 start fisei-api
   pm2 status
   ```

### 5.5 Verificación Rápida de Hardening Base
```bash
sudo passwd -S root                     # Debe indicar estado 'L' (locked)
sudo sshd -T | grep -i permitrootlogin  # Debe mostrar 'permitrootlogin no'
getenforce                              # Debe mostrar 'Enforcing'
getsebool httpd_can_network_connect     # En srv-web-01: debe mostrar 'on'
sudo firewall-cmd --list-all            # Confirmar puertos mínimos y rich-rules
```
