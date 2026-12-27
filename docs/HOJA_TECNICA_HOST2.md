# Hoja Técnica de Despliegue — Host 2 (`srv-mail-03` y `srv-mon-04`)

**Institución:** Universidad Estatal Península de Santa Elena (UPSE)  
**Facultad:** Facultad de Sistemas y Telecomunicaciones (FACSISTEL)  
**Carrera:** Desarrollo de Software — Quinto Semestre  
**Asignatura:** Administración de Data Center  
**Responsables en Host 2:** **Javier Alonso Infante Lozano** (`srv-mail-03`) y **Deivy Anthony Prudente Merejildo** (`srv-mon-04`)

Esta hoja técnica está estructurada para desplegar presencialmente el **Host 2** en el laboratorio siguiendo exactamente el mismo estándar de seguridad del Host 1 (`admin` + `wheel`, `root` bloqueado en SSH y consola local, SELinux *Enforcing* y `firewalld`).

---

## 1. Flujo de Trabajo en el Host 2 del Laboratorio (Sin Cuentas Personales)

En los equipos físicos del laboratorio **no hay cuentas personales abiertas ni es necesario iniciar sesión en GitHub**. El flujo operativo es:

1. **Obtener el repositorio en modo lectura (sin cuenta de GitHub):**
   - **Opción rápida (ZIP):** Abrir `https://github.com/canabe02/datacenter-fisei-upse` en el navegador del Host 2 → **Code → Download ZIP** → descomprimir en `C:\Lab_DataCenter\`.
   - **Opción Git (si está instalado):**
     ```powershell
     git clone https://github.com/canabe02/datacenter-fisei-upse.git
     ```
     *(Al ser un repositorio público, no solicita credenciales).*
2. **Abrir en IDE con agente de IA:** Abrir la carpeta descargada en **Antigravity IDE** (o el IDE con agente de IA disponible en el equipo) para que la IA lea `docs/` e `infrastructure/` y los asista ante errores o verificaciones.
3. **Administrar las VMs por SSH desde Windows (no desde la consola pequeña de VirtualBox):**
   - En VirtualBox solo se realiza la instalación inicial de Rocky Linux 10.1 Minimal y la configuración de IP estática.
   - A partir de ese punto, todo el trabajo se ejecuta en **Windows PowerShell / Terminal** (o la terminal integrada del IDE) conectado por SSH (`ssh admin@172.19.12.102` y `ssh admin@172.19.12.103`), lo que permite copiar y pegar comandos sin errores de tipeo.
4. **Contribuciones y cierre de sesión:** En las PCs físicas del laboratorio no es necesario iniciar sesión ni hacer `git push` directo; guarden sus capturas y configuraciones sanitizadas (sin contraseñas) para pasarlas a **Carlos Bernabé**, o propongan mejoras posteriores desde su equipo personal abriendo un **Pull Request (PR)** desde su rama y avisando en el grupo para revisión e integración en `main`.

---

## 2. Preparación Base Común en Host 2 (Para Ambas VMs)

| Parámetro | `srv-mail-03` (Javier Alonso Infante Lozano) | `srv-mon-04` (Deivy Anthony Prudente Merejildo) |
| :--- | :--- | :--- |
| **SO Base** | Rocky Linux 10.1 Minimal (64-bit) | Rocky Linux 10.1 Minimal (64-bit) |
| **Hardware VM** | 2 vCPU, 2 GB RAM, 20 GB VDI | 2 vCPU, 2 GB RAM *(3–4 GB si el host lo permite)*, 20 GB VDI |
| **Red VirtualBox** | Adaptador Puente (*Bridged*) | Adaptador Puente (*Bridged*) |
| **Hostname** | `srv-mail-03` | `srv-mon-04` |
| **IP Estática** | `172.19.12.102/24` | `172.19.12.103/24` |

### Pasos iniciales obligatorios en cada VM recién instalada

1. Durante el instalador gráfico de Rocky Linux, crear el usuario **`admin`** marcando **privilegios administrativos (`wheel`)** y dejar la cuenta `root` deshabilitada (o bloquearla inmediatamente al entrar).
2. Configurar hostname e IP estática con `nmcli` (reemplazando `<CONEXION>` y `<GATEWAY>` según la red del laboratorio):
   ```bash
   sudo hostnamectl set-hostname srv-mail-03   # o srv-mon-04
   nmcli con show
   sudo nmcli con mod "<CONEXION>" ipv4.addresses 172.19.12.102/24 ipv4.gateway <GATEWAY> ipv4.dns 8.8.8.8 ipv4.method manual
   sudo nmcli con up "<CONEXION>"
   ```
   *(Para `srv-mon-04`, usar `172.19.12.103/24`).*
3. **Cambiar a Windows PowerShell en el Host 2** y conectarse por SSH:
   ```powershell
   ssh admin@172.19.12.102   # o ssh admin@172.19.12.103
   ```
4. **Hardening base y utilidades** (dentro de la sesión SSH como `admin`):
   ```bash
   sudo dnf install -y nano net-tools
   echo "PermitRootLogin no" | sudo tee /etc/ssh/sshd_config.d/01-permitrootlogin.conf
   sudo systemctl restart sshd
   sudo passwd -l root
   sudo sshd -T | grep permitrootlogin && sudo passwd -S root
   ```
   *(Debe devolver `permitrootlogin no` y `root L ...`).*
5. Verificar conectividad con Host 1 (`ping -c 3 172.19.12.100` y `ping -c 3 172.19.12.101`) y tomar un **Snapshot base** en Oracle VirtualBox etiquetado **`Base-Limpia-Admin`**.

---

## 3. Nodo 3: `srv-mail-03` (`172.19.12.102`) — Javier Alonso Infante Lozano

**Objetivo:** Correo interno para el dominio `fisei.local` con **Postfix (SMTP `25/TCP`)** y **Dovecot (IMAP `143/TCP`)**, alineado con las 3 cuentas publicadas en `soporte.html` (`soporte@fisei.local`, `coordinacion@fisei.local`, `estudiante1@fisei.local`), sin *open relay* ni envío externo.

### Paso 1: Instalar Postfix, Dovecot y cliente de prueba
```bash
sudo dnf install -y postfix dovecot s-nail
```

### Paso 2: Configurar resolución interna y cuentas de correo
1. Agregar el dominio local en `/etc/hosts` de `srv-mail-03`:
   ```bash
   echo "172.19.12.102 mail.fisei.local srv-mail-03 fisei.local" | sudo tee -a /etc/hosts
   ```
2. Crear los 3 usuarios internos (sin acceso SSH, solo buzón) y asignarles contraseña de prueba en laboratorio:
   ```bash
   for u in soporte coordinacion estudiante1; do
     sudo useradd -m -s /sbin/nologin "$u"
     sudo passwd "$u"
   done
   ```

### Paso 3: Configurar Postfix (`/etc/postfix/main.cf`)
Aplicar los parámetros clave con `postconf` (evita errores de tipeo):
```bash
sudo postconf -e "myhostname = mail.fisei.local"
sudo postconf -e "mydomain = fisei.local"
sudo postconf -e "myorigin = \$mydomain"
sudo postconf -e "inet_interfaces = all"
sudo postconf -e "inet_protocols = ipv4"
sudo postconf -e "mydestination = \$myhostname, localhost.\$mydomain, localhost, \$mydomain"
sudo postconf -e "mynetworks = 127.0.0.0/8, 172.19.12.0/24"
sudo postconf -e "home_mailbox = Maildir/"
sudo postconf -e "smtpd_relay_restrictions = permit_mynetworks, reject_unauth_destination"
sudo postfix check
```
*(La directiva `smtpd_relay_restrictions` garantiza que **no exista relay abierto** fuera de `172.19.12.0/24`).*

### Paso 4: Configurar Dovecot (IMAP + Maildir)
1. Habilitar protocolo IMAP en `/etc/dovecot/dovecot.conf`:
   ```bash
   sudo sed -i 's/^#protocols =.*/protocols = imap/' /etc/dovecot/dovecot.conf
   ```
2. Configurar buzón `Maildir` en `/etc/dovecot/conf.d/10-mail.conf`:
   ```bash
   sudo sed -i 's|^#mail_location =.*|mail_location = maildir:~/Maildir|' /etc/dovecot/conf.d/10-mail.conf
   ```
3. Permitir autenticación en texto plano y TLS opcional dentro de la red privada de laboratorio (necesario en Rocky Linux 10 para conectar Thunderbird por IMAP `143` sin TLS):
   ```bash
   sudo sed -i 's/^#disable_plaintext_auth =.*/disable_plaintext_auth = no/' /etc/dovecot/conf.d/10-auth.conf
   sudo sed -i 's/^ssl =.*/ssl = yes/' /etc/dovecot/conf.d/10-ssl.conf
   ```
4. Validar sintaxis de Dovecot:
   ```bash
   sudo doveconf -n
   ```

### Paso 5: Habilitar servicios y Firewall
```bash
sudo systemctl enable --now postfix dovecot
sudo firewall-cmd --permanent --add-service=smtp
sudo firewall-cmd --permanent --add-service=imap
sudo firewall-cmd --reload
sudo ss -tulpn | grep -E ':25|:143'
```

### Paso 6: Pruebas y Evidencias Obligatorias
- **Envío interno por consola:**
  ```bash
  echo "Prueba de correo interno FACSISTEL" | mail -s "Verificacion SMTP" -r soporte@fisei.local coordinacion@fisei.local
  sudo ls -la /home/coordinacion/Maildir/new/
  ```
- **Prueba de cliente (Thunderbird desde Windows del Host 2 o laptop cliente):** Configurar `soporte@fisei.local` y `coordinacion@fisei.local` apuntando a `172.19.12.102` (IMAP `143` sin TLS / SMTP `25` sin TLS), enviar un mensaje y verificar recepción.
- **Registros (logs):** Capturar `sudo journalctl -u postfix -u dovecot -n 30 --no-pager` (o `/var/log/maillog`).
- **Snapshot en VirtualBox:** Tomar **`Fase2-Correo-Operativo`**.

---

## 4. Nodo 4: `srv-mon-04` (`172.19.12.103`) — Deivy Anthony Prudente Merejildo

**Objetivo:** Instalar **Zabbix Server + Interfaz Web + MariaDB**, desplegar **Zabbix Agent (`10050/TCP`)** en los demás servidores, monitorear CPU, RAM, disco, HTTP, API y correo, y configurar **al menos 2 disparadores (*triggers*)** demostrando detección y recuperación.

### Paso 1: Instalar y preparar MariaDB
```bash
sudo dnf install -y mariadb-server
sudo systemctl enable --now mariadb
sudo mysql_secure_installation
```

Crear la base de datos y usuario de Zabbix (reemplaza `<CLAVE_ZABBIX>` por una contraseña fuerte de laboratorio y anótala localmente, **nunca en GitHub**):
```bash
sudo mysql -u root -p -e "
CREATE DATABASE zabbix CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;
CREATE USER 'zabbix'@'localhost' IDENTIFIED BY '<CLAVE_ZABBIX>';
GRANT ALL PRIVILEGES ON zabbix.* TO 'zabbix'@'localhost';
SET GLOBAL log_bin_trust_function_creators = 1;
FLUSH PRIVILEGES;"
```

### Paso 2: Instalar Zabbix Server, Frontend Apache/PHP y Agente local
1. Agregar el repositorio oficial de Zabbix para **EL10 (Rocky Linux 10)** desde `repo.zabbix.com` *(si el enlace de versión menor cambia, el agente de IA del IDE puede verificar el `.rpm` exacto de Zabbix 7.x para `el10`)*:
   ```bash
   sudo rpm -Uvh https://repo.zabbix.com/zabbix/7.0/release/rocky/10/noarch/zabbix-release-latest-7.0.el10.noarch.rpm
   sudo dnf clean all
   sudo dnf install -y zabbix-server-mysql zabbix-web-mysql zabbix-apache-conf zabbix-sql-scripts zabbix-selinux-policy zabbix-agent
   ```
2. Importar el esquema inicial de la base de datos:
   ```bash
   zcat /usr/share/zabbix-sql-scripts/mysql/server.sql.gz | mysql --default-character-set=utf8mb4 -u zabbix -p zabbix
   sudo mysql -u root -p -e "SET GLOBAL log_bin_trust_function_creators = 0;"
   ```
3. Configurar la contraseña en `/etc/zabbix/zabbix_server.conf`:
   ```bash
   sudo sed -i 's/^# DBPassword=.*/DBPassword=<CLAVE_ZABBIX>/' /etc/zabbix/zabbix_server.conf
   ```

### Paso 3: Habilitar servicios, SELinux y Firewall
```bash
sudo setsebool -P httpd_can_connect_zabbix on
sudo setsebool -P httpd_can_network_connect_db on
sudo systemctl enable --now zabbix-server zabbix-agent httpd php-fpm
sudo firewall-cmd --permanent --add-service=http
sudo firewall-cmd --permanent --add-port=10051/tcp
sudo firewall-cmd --reload
```
- Abrir en el navegador del Host 2: `http://172.19.12.103/zabbix` y completar el asistente web (cambiar inmediatamente la contraseña inicial por defecto de la cuenta `Admin` de Zabbix).

### Paso 4: Instalar Zabbix Agent en los otros 3 servidores
En **`srv-web-01` (`.100`)**, **`srv-app-02` (`.101`)** y **`srv-mail-03` (`.102`)**, ejecutar por SSH como `admin`:
```bash
sudo rpm -Uvh https://repo.zabbix.com/zabbix/7.0/release/rocky/10/noarch/zabbix-release-latest-7.0.el10.noarch.rpm
sudo dnf install -y zabbix-agent
sudo sed -i 's/^Server=.*/Server=172.19.12.103/' /etc/zabbix/zabbix_agentd.conf
sudo sed -i 's/^ServerActive=.*/ServerActive=172.19.12.103/' /etc/zabbix/zabbix_agentd.conf
sudo sed -i "s/^Hostname=.*/Hostname=$(hostname -s)/" /etc/zabbix/zabbix_agentd.conf
sudo systemctl enable --now zabbix-agent
sudo firewall-cmd --permanent --add-rich-rule='rule family="ipv4" source address="172.19.12.103" port port="10050" protocol="tcp" accept'
sudo firewall-cmd --reload
```

### Paso 5: Configurar Hosts, Triggers y Pruebas de Caída Controlada
En la interfaz web de Zabbix (`http://172.19.12.103/zabbix`):

1. **Registrar los 4 hosts** (`srv-web-01`, `srv-app-02`, `srv-mail-03`, `srv-mon-04`) con la plantilla *Linux by Zabbix agent* (CPU, RAM, disco y disponibilidad).
2. **Agregar ítems de servicios clave (respetando el aislamiento de red):**
   - **Apache (`srv-web-01`):** *Simple check* `net.tcp.service[http,172.19.12.100,80]`.
   - **API Node.js (`srv-app-02` — sin abrir el puerto `3000/TCP` en `firewalld`):**
     - **Zabbix Agent local en `srv-app-02`:** ítem `net.tcp.service[tcp,127.0.0.1,3000]` (el agente consulta `127.0.0.1:3000` internamente y reporta a `.103` por `10050/TCP`, manteniendo intacta la *rich-rule* que solo autoriza `172.19.12.100` en `:3000`).
     - **Web Scenario en Zabbix:** chequeo HTTP hacia `http://172.19.12.100/api/estado` (valida de extremo a extremo Apache + ProxyPass + Node.js).
   - **Postfix (`srv-mail-03`):** *Simple check* `net.tcp.service[smtp,172.19.12.102,25]`.
   - *(Opcional)* Comparar el uso de RAM y CPU reportado por Zabbix para `srv-app-02` contra la vista `estado.html` del portal.
3. **Configurar al menos 2 Triggers explícitos** (por ejemplo: *"Servicio HTTP Apache caído en srv-web-01"*, *"API Node.js caída en srv-app-02"* y/o *"Servicio SMTP Postfix caído en srv-mail-03"*).
4. **Prueba integrada de caídas controladas (Jeremy, Deivy y Carlos, con evidencias de Cesar):** detener uno a la vez Apache (`sudo systemctl stop httpd`), la API (`pm2 stop fisei-api`) y Postfix (`sudo systemctl stop postfix`), capturar la alerta en Zabbix, restablecer cada servicio y registrar la evidencia:

| Servicio Detenido | Nodo | Causa Simulada | Hora de Detección | Acción Correctiva | Tiempo de Recuperación |
| :--- | :---: | :--- | :---: | :--- | :---: |
| Apache (`httpd`) | `srv-web-01` | `systemctl stop httpd` | `[Anotar]` | `systemctl start httpd` | `[Anotar]` |
| API Node.js (`fisei-api`) | `srv-app-02` | `pm2 stop fisei-api` | `[Anotar]` | `pm2 start fisei-api` | `[Anotar]` |
| Postfix (`postfix`) | `srv-mail-03` | `systemctl stop postfix` | `[Anotar]` | `systemctl start postfix` | `[Anotar]` |

5. **Snapshot en VirtualBox:** Tomar **`Fase3-Monitoreo-Operativo`**.
