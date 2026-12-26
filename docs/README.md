# Documentación Técnica — Data Center UPSE (FACSISTEL)

Índice de la documentación formal del proyecto académico de **Administración de Data Center** (**Universidad Estatal Península de Santa Elena — Facultad de Sistemas y Telecomunicaciones, FACSISTEL — Carrera de Desarrollo de Software, 5.º semestre**). El dominio interno de laboratorio se conserva como **`fisei.local`**.

> **Gestión del repositorio:** Centralizada por **Carlos Bernabé** (único responsable de commits y pushes en GitHub). Esta carpeta funciona como base de conocimiento **AI-Ready** para todo el equipo (**Carlos Bernabé, Javer Infante, Deivy Prudente y Cesar Guale**).

## Documentos Disponibles

| Documento | Audiencia / Propósito | Contenido Principal |
| :--- | :--- | :--- |
| [**GUIA_EQUIPO.md**](./GUIA_EQUIPO.md) | **Punto de inicio para el equipo e IDEs con IA** | Explicación con analogías simples, cómo abrir el repo en laboratorio sin cuentas personales (**Code → Download ZIP** o `git clone`), **3 prompts listos para IA**, conexión SSH desde Windows PowerShell y reparto presencial de los 4 integrantes con lista de evidencias para Carlos. |
| [**HOJA_TECNICA_HOST2.md**](./HOJA_TECNICA_HOST2.md) | **Despliegue presencial Host 2 (`srv-mail-03` y `srv-mon-04`)** | Comandos exactos listos para copiar/pegar por SSH en Rocky Linux 10.1 Minimal: preparación base (`admin`, `nmcli`, bloqueo `root`), Postfix + Dovecot + `s-nail` (Javer), MariaDB + Zabbix 7.x + Agentes + Triggers (Deivy) y Snapshots de cierre. |
| [**ARQUITECTURA.md**](./ARQUITECTURA.md) | **Arquitectura física y lógica** | Distribución de las 4 VMs en **2 Hosts físicos** (+ laptop opcional) sobre VirtualBox en `172.19.12.0/24`, diagrama Mermaid, matriz de servidores, contrato de aplicación y justificación de decisiones técnicas. |
| [**PLANIFICACION.md**](./PLANIFICACION.md) | **Seguimiento de fases y tareas** | Cronograma por Host y fase (Fase 1 completada con verificaciones menores de cierre; Fases 2–4 pendientes), checklists detallados, matriz de los 4 integrantes y modelo de gestión centralizada sin flujos complejos de Git. |
| [**OPERACION_Y_SEGURIDAD.md**](./OPERACION_Y_SEGURIDAD.md) | **Manual operativo y normativa** | Alineación con **ISO/IEC 27001/27002**, **ISO/IEC 20000-1** e **ISO/IEC 27035-1**, hardening (`admin`, bloqueo `root`, SELinux *Enforcing*, `firewalld`), despliegue seguro con `scp`/`sudo`, logs críticos y pruebas de verificación (`curl`, inter-host, `:3000` y `HTTP 502`). |

## Navegación Relacionada
- [README principal del repositorio](../README.md)
- [Portal web estático (`apps/web-portal/`)](../apps/web-portal/)
- [API Backend Node.js + Express (`apps/api-backend/`)](../apps/api-backend/)
- [Plantillas sanitizadas de infraestructura (`infrastructure/`)](../infrastructure/)
