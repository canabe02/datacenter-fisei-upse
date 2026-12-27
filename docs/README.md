# Documentación Técnica — Data Center UPSE (FACSISTEL)

Índice de la documentación formal del proyecto académico de **Administración de Data Center** (**Universidad Estatal Península de Santa Elena — Facultad de Sistemas y Telecomunicaciones, FACSISTEL — Carrera de Desarrollo de Software, 5.º semestre**). El dominio interno de laboratorio se conserva como **`fisei.local`**.

> **Colaboración en el repositorio:** Abierto para lectura y revisión de los **5 integrantes oficiales** (**Carlos Daniel Bernabé Borbor, Javier Alonso Infante Lozano, Deivy Anthony Prudente Merejildo, Jeremy Shair Quimi Alava y Cesar David Guale Neira**). Para proponer mejoras, abre un **Pull Request (PR)** desde tu rama y avisa en el grupo para revisión e integración en `main` *(en las PCs del laboratorio sin cuentas personales, usa Download ZIP o clonado público en lectura)*.

## Documentos Disponibles

| Documento | Audiencia / Propósito | Contenido Principal |
| :--- | :--- | :--- |
| [**GUIA_EQUIPO.md**](./GUIA_EQUIPO.md) | **Punto de inicio para el equipo e IDEs con IA** | Explicación con analogías simples, cómo abrir el repo en laboratorio sin cuentas personales (**Code → Download ZIP** o `git clone`), **3 prompts listos para IA**, conexión SSH desde Windows PowerShell y reparto presencial de los **5 integrantes** con lista de evidencias para Carlos. |
| [**HOJA_TECNICA_HOST2.md**](./HOJA_TECNICA_HOST2.md) | **Despliegue presencial Host 2 (`srv-mail-03` y `srv-mon-04`)** | Comandos exactos listos para copiar/pegar por SSH en Rocky Linux 10.1 Minimal: preparación base (`admin`, `nmcli`, bloqueo `root`), Postfix + Dovecot + `s-nail` (Javier), MariaDB + Zabbix 7.x + Agentes + Triggers (Deivy) y Snapshots de cierre. |
| [**DISENO_LOGICO_V2.md**](./DISENO_LOGICO_V2.md) | **Documento 02 — Diseño Lógico Corregido (Word/PDF)** | Base formal actualizada para la Ing. Carolina Lituma: metadatos de los 5 autores, topología real `172.19.12.0/24`, *sizing* corregido y capacidad de Hosts 1 y 2, alcance Portal/API v2, matriz `firewalld`, Snapshots y lista de verificación docente. |
| [**ARQUITECTURA.md**](./ARQUITECTURA.md) | **Arquitectura física y lógica** | Distribución de las 4 VMs en **2 Hosts físicos** (+ laptop opcional) sobre VirtualBox en `172.19.12.0/24`, diagrama Mermaid, matriz de servidores, contrato de aplicación y justificación de decisiones técnicas. |
| [**PLANIFICACION.md**](./PLANIFICACION.md) | **Seguimiento de fases y tareas** | Cronograma por Host y fase (Fase 1 base v1 operativa / v2 lista en repo; Fases 2–4 pendientes), checklists detallados, matriz de los **5 integrantes** y flujo colaborativo con **Pull Requests (PR)** hacia `main`. |
| [**OPERACION_Y_SEGURIDAD.md**](./OPERACION_Y_SEGURIDAD.md) | **Manual operativo y normativa** | Alineación con **ISO/IEC 27001/27002**, **ISO/IEC 20000-1** e **ISO/IEC 27035-1**, hardening (`admin`, bloqueo `root`, SELinux *Enforcing*, `firewalld`), despliegue seguro con `scp`/`sudo`, logs críticos y pruebas de verificación (`curl`, inter-host, `:3000` y `HTTP 502`). |

## Navegación Relacionada
- [README principal del repositorio](../README.md)
- [Portal web estático (`apps/web-portal/`)](../apps/web-portal/)
- [API Backend Node.js + Express (`apps/api-backend/`)](../apps/api-backend/)
- [Plantillas sanitizadas de infraestructura (`infrastructure/`)](../infrastructure/)
