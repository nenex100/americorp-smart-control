# AMERICORP SMART CONTROL — Fase 0: Diseño y arquitectura

**Electrical Workshop Management System** · AMERICORP GROUP S.A.C. · Taller Eléctrico, Planta Villa El Salvador
Versión del documento: 1.0 · 03/12/2026

Este documento responde a los 17 puntos del primer entregable (sección 48 del Prompt Maestro V4.0).
Los detalles viven en documentos específicos que se enlazan desde aquí.

---

## 1. Resumen de los requerimientos

| Aspecto | Definición |
|---|---|
| Producto | PWA tipo MES ligero para el Taller Eléctrico: proyectos, tableros, actividades, horas-hombre, evidencias, urgentes, calidad, costos e indicadores. |
| Alcance inicial | Solo el Taller Eléctrico de Villa El Salvador. Sin portales de clientes/proveedores/gerencia, sin ERP, planillas, ventas ni WhatsApp. |
| Usuarios | 4 roles: Jefe de Taller (administrador), Supervisor, Técnico, Practicante. Áreas externas (compras, logística, almacén, ingeniería) se registran como responsables **sin cuenta**. |
| Principio UX | El Jefe necesita profundidad; el técnico, rapidez. Registrar trabajo, foto o urgente con pocas interacciones desde el celular. |
| Prioridad máxima | Centro de urgentes y flujo diario de producción (Mi jornada → revisión → aprobación → indicadores). |
| Reglas clave | No inventar datos ni criterios técnicos; indicadores oficiales solo con información aprobada; sin vigilancia permanente; trazabilidad completa; nada de aprobaciones o compras automáticas. |
| Región | Español (es-PE), America/Lima (UTC-5, sin horario de verano), DD/MM/AAAA, PEN/USD. |

## 2. Arquitectura recomendada

**Monolito modular** Next.js (App Router) + Supabase gestionado. Es la opción más simple que cumple seguridad, tiempo real y escalabilidad para 5–50 usuarios, sin servidores propios que mantener.

- **Presentación**: Next.js 16 (React 19, Server Components). La UI no contiene reglas de negocio críticas.
- **Aplicación**: Server Actions + Route Handlers en `src/features/*/actions.ts`. Validan con Zod y llaman a la base de datos **con la sesión del usuario** (nunca con `service_role`).
- **Dominio y autorización**: en PostgreSQL. Row Level Security en todas las tablas y funciones `SECURITY DEFINER` (RPC) para las transiciones críticas: iniciar/pausar/finalizar, enviar/revisar/aprobar reportes, crear/gestionar urgentes. Así la regla se cumple aunque alguien llame a la API directamente.
- **Archivos**: Supabase Storage privado; lectura con URLs firmadas de 10 minutos.
- **Tiempo real**: Supabase Realtime (notificaciones y urgentes).
- **Tareas programadas** (Fase 2): `pg_cron` o Edge Functions programadas para escalamiento de urgentes y reporte semanal (sábado 18:00 Lima = 23:00 UTC).

Detalle: [ARCHITECTURE.md](ARCHITECTURE.md) · Decisiones: [DECISIONS.md](DECISIONS.md)

## 3. Diagrama de arquitectura

```mermaid
flowchart LR
  subgraph Dispositivos
    M[Celular técnico\nPWA] --- D[PC Jefe / Supervisor]
  end
  subgraph Vercel
    P[proxy.ts\nrefresco de sesión] --> RSC[Server Components\npáginas]
    RSC --> SA[Server Actions\nZod + RPC]
    SW[Service Worker\nshell offline]
  end
  subgraph Supabase
    AUTH[Auth\nGoogle OAuth]
    DB[(PostgreSQL\nRLS + RPC + auditoría)]
    ST[(Storage privado\nevidence)]
    RT[Realtime]
    CRON[pg_cron / Edge Functions\nFase 2]
  end
  RES[Resend\ncorreo · Fase 2]
  M & D -->|HTTPS| P
  M -->|subida directa con JWT\nruta = user_id| ST
  SA --> DB
  RSC --> DB
  M & D <-->|websocket| RT
  RT --- DB
  AUTH --- DB
  CRON --> DB
  CRON --> RES
```

## 4. Mapa de módulos

| Módulo | Fase | Estado |
|---|---|---|
| Autenticación Google, registro, aprobación de usuarios, 4 roles | 1 | Implementado |
| Proyectos (ficha, estado + BLOQUEADO, personal, pestañas) | 1 | Implementado (cronograma, materiales, costos, documentos en fases siguientes) |
| Tableros eléctricos (ficha técnica NO INDICADO, actividades, evidencias) | 1 | Implementado (QR y expediente FAT: Fase 4) |
| Actividades y asignaciones (WBS proyecto → tablero → etapa → actividad, 28 etapas) | 1 | Implementado (subactividades/plantillas: Fase 2) |
| Mi jornada: tiempo real + cierre del día + horas por tipo + horas extra | 1 | Implementado |
| Evidencias fotográficas con marca de agua | 1 | Implementado |
| Flujo de aprobación Técnico → Supervisor → Jefe | 1 | Implementado |
| Centro de urgentes (P1–P4, SLA, estados, áreas externas, confirmación, escalamiento) | 1 | Implementado (escalamiento automático requiere programar el job) |
| Notificaciones internas en tiempo real | 1 | Implementado |
| Dashboard básico | 1 | Implementado |
| Auditoría | 1 | Implementado |
| Gantt, Kanban, Curva S, líneas base, restricciones (Pareto), asistencia, productividad, capacidad, push, correo, reportes, exportaciones | 2 | Pendiente |
| Materiales, compras (seguimiento), herramientas, instrumentos, calibraciones, costos, tercerización | 3 | Pendiente |
| Inspecciones, FAT, no conformidades, documentos versionados, QR, liberación, dossier | 4 | Pendiente |
| Offline completo + sincronización, audios, transcripción, asistente IA | 5 | Pendiente |

## 5. Matriz de roles y permisos

Ver [PERMISSIONS.md](PERMISSIONS.md) (matriz completa y dónde se aplica cada regla: UI, servidor y RLS).

## 6. Navegación

- **Jefe de Taller** (menú lateral plegable): Dashboard · Proyectos · Tableros · Planificación (F2) · Producción y aprobaciones · Personal y usuarios · Urgentes · Materiales (F3) · Herramientas (F3) · Calidad y FAT (F4) · Documentación (F4) · Costos (F3) · Reportes (F2) · Auditoría · Configuración.
- **Supervisor**: Dashboard operativo · Proyectos asignados · Planificación (F2) · Actividades y revisión · Mi jornada · Urgentes · Calidad (F4) · Documentación (F4) · Reportes (F2).
- **Técnico / Practicante** (barra inferior móvil de 5 botones): Inicio · Mi jornada · Urgentes · Documentos (F4) · Mi perfil.
- **REPORTAR URGENTE**: botón rojo flotante en móvil y en la cabecera en escritorio, en todas las pantallas operativas.
- Los módulos de fases futuras se muestran **deshabilitados con su fase**, no como botones decorativos.

## 7. Diseño de pantallas principales

| Pantalla | Usuario | Contenido |
|---|---|---|
| Login | Todos | Logo, botón «Continuar con Google», aviso si falta configuración. |
| Registro inicial | Nuevo usuario | Nombre, cargo solicitado (sin opción de Jefe), especialidad, teléfono → «Pendiente de aprobación». |
| Personal y usuarios | Jefe | Solicitudes pendientes primero; por usuario: rol + estado + Aprobar/Guardar (confirmación al otorgar Jefe o revocar). |
| Dashboard | Jefe/Supervisor | 12 KPI con enlace a su detalle; avance planificado vs aprobado por proyecto; horas aprobadas por tipo; actividades en ejecución; urgentes abiertos; próximas entregas; últimas fotos. |
| Proyecto | Jefe/Supervisor | Pestañas: Resumen (avance planificado/reportado/aprobado, desviación en p.p.), Tableros, Actividades (crear y asignar), Personal, Horas-hombre, Urgentes, Fotografías. |
| Tablero | Jefe/Supervisor | Ficha técnica completa con NO INDICADO, avance ponderado, HH planificadas vs reales aprobadas, actividades, evidencias. |
| **Mi jornada** | Técnico/Practicante/Supervisor | Tarjeta «En curso» con cronómetro grande; tarjetas de actividad con Iniciar/Reanudar, Registrar avance, Tomar foto, Bloqueo/urgente, Finalizar; registros del día; registro manual; cierre diario con resumen automático y envío. |
| Reportar urgente | Todos | 5 pasos en una pantalla: categoría (botones grandes), descripción, proyecto/actividad, P1–P4 con su tiempo de respuesta, ¿bloquea? · complementarios plegados. |
| Ficha de urgente | Todos según permiso | Datos, SLA (primera respuesta y solución), gestión (estado, prioridad, área externa, fecha comprometida, referencias de compra, solución), confirmar / «el problema continúa», comentarios, fotos, historial. |
| Aprobaciones | Supervisor/Jefe | Barra de decisión fija + casillas para aprobación masiva; detalle por reporte (horas, avances, resumen, pendientes). |
| Auditoría | Jefe | Tabla con usuario, entidad, acción y cambios campo por campo. |

Estilo: azul corporativo #142E49, azul #2563EB, fondo #F8FAFC, gris #64748B; verde/amarillo/naranja/rojo solo para estados (siempre con texto). Modo claro y oscuro.

## 8. Modelo de base de datos inicial

Fase 1 (32 tablas, 7 migraciones). Detalle y reglas: [DATABASE.md](DATABASE.md).

## 9. Diagrama entidad-relación (Fase 1)

```mermaid
erDiagram
  profiles ||--o{ project_members : "integra"
  profiles ||--o{ task_assignments : "asignado"
  clients ||--o{ projects : ""
  projects ||--o{ panels : "contiene"
  projects ||--o{ project_members : ""
  projects ||--o{ tasks : ""
  panels ||--o{ tasks : ""
  production_stages ||--o{ tasks : "etapa"
  tasks ||--o{ tasks : "subactividad"
  tasks ||--o{ task_assignments : ""
  tasks ||--o{ task_dependencies : ""
  profiles ||--o{ daily_reports : "un reporte por día"
  daily_reports ||--o{ time_entries : ""
  daily_reports ||--o{ progress_records : ""
  tasks ||--o{ time_entries : ""
  tasks ||--o{ progress_records : ""
  daily_reports ||--o{ approvals : "historial"
  projects ||--o{ evidence_files : ""
  tasks ||--o{ evidence_files : ""
  urgent_requests ||--o{ evidence_files : ""
  request_categories ||--o{ urgent_requests : ""
  sla_policies ||--o{ urgent_requests : "prioridad"
  urgent_requests ||--o{ request_status_history : ""
  urgent_requests ||--o{ request_comments : ""
  urgent_requests ||--o{ request_escalations : ""
  urgent_requests ||--o{ work_constraints : "bloqueo"
  tasks ||--o{ work_constraints : ""
  profiles ||--o{ notifications : ""
  roles ||--o{ role_permissions : ""
  permissions ||--o{ role_permissions : ""
```

## 10. Backlog priorizado

Ver [ROADMAP.md](ROADMAP.md) (historias por fase con prioridad MoSCoW).

## 11. Alcance exacto del MVP (Fase 1)

Incluido: Google OAuth · registro y aprobación · 4 roles · proyectos · tableros · actividades y asignaciones · Mi jornada (tiempo real y cierre diario) · horas-hombre por tipo + horas extra · fotos con marca de agua · aprobaciones con revisión intermedia configurable · urgentes completos con SLA y escalamiento · notificaciones internas en tiempo real · dashboard básico · auditoría · PWA instalable con página sin conexión.

Excluido del MVP (fase indicada): push y correo (2), Gantt/Kanban/Curva S (2), exportaciones Excel/PDF (2), materiales/herramientas/costos (3), FAT/calidad/documentos/QR (4), offline con sincronización, audio e IA (5).

## 12. Criterios de aceptación

Los 20 pasos de la sección 47 del Prompt Maestro. Estado de verificación de cada uno: [TESTING.md](TESTING.md).

## 13. Dependencias externas

| Servicio | Uso | Requiere |
|---|---|---|
| Supabase | BD, Auth, Storage, Realtime, cron | Proyecto (región recomendada: São Paulo `sa-east-1`, la más cercana a Lima) |
| Google Cloud | OAuth (Client ID/Secret) | Proyecto Google con pantalla de consentimiento; idealmente Google Workspace de la empresa |
| Vercel | Hosting Next.js | Cuenta/equipo de la empresa |
| GitHub | Repositorio privado, CI | Organización o cuenta autorizada |
| Resend (Fase 2) | Correo | Dominio verificado (SPF/DKIM) |
| Dominio (opcional) | URL corporativa, p. ej. `taller.americorp...` | Acceso al DNS |
| IA / transcripción (Fase 5) | Asistente y voz | Autorización expresa de la empresa para enviar datos |

## 14. Costos estimados (USD/mes, verificados el 03/12/2026)

Precios publicados: Supabase Pro desde **US$ 25/mes** (incluye 100 GB de archivos, 250 GB de transferencia, 8 GB de disco de BD; límite de gasto activado por defecto). Vercel Pro **US$ 20/mes por usuario que despliega** (quienes solo ven son gratis). Resend: gratuito hasta 3 000 correos/mes (100/día); Pro **US$ 20/mes** para 50 000. Fuentes: supabase.com/pricing, vercel.com/pricing, resend.com/pricing. **Vuelva a verificar antes de contratar.**

Supuestos: 6 fotos/técnico/día × 2 archivos (original ≈ 3 MB + procesada ≈ 0,4 MB) × 24 días; 75 % de usuarios son técnicos; retención 24 meses; reportes semanales por correo a 5 destinatarios.

| Escenario | Fotos/mes | Almacenamiento acumulado a 12 meses | Supabase | Vercel | Resend | Dominio | **Total estimado** |
|---|---|---|---|---|---|---|---|
| 5 usuarios | ~0,3 GB | ~4 GB | 25 | 20 | 0 | ~1–2 | **≈ US$ 46** |
| 10 usuarios | ~0,6 GB | ~8 GB | 25 | 20 | 0 | ~1–2 | **≈ US$ 46** |
| 20 usuarios | ~1,2 GB | ~15 GB | 25 | 20 | 0–20 | ~1–2 | **≈ US$ 46–66** |
| 50 usuarios | ~3 GB | ~37 GB | 25–40 (posible instancia mayor) | 20–40 | 20 | ~1–2 | **≈ US$ 66–100** |

- Los planes gratuitos **no** son adecuados para producción: Supabase Free pausa proyectos inactivos y no incluye copias diarias de 7 días.
- Copias de seguridad: Pro incluye copias diarias (7 días). La recuperación a un punto en el tiempo (PITR) es un complemento de pago aparte (verificar precio).
- Transcripción/IA (Fase 5): según proveedor y volumen; presupuestar aparte (típicamente US$ 5–30/mes para este tamaño) y solo con autorización.
- Si se guardan solo las imágenes procesadas (sin original), el almacenamiento baja ~85 %; queda como opción configurable (afecta la trazabilidad).

## 15. Riesgos y medidas de mitigación

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Baja adopción por los técnicos | Alto | Mi jornada y urgente con muy pocos toques; capacitación de 30 min; registro al cierre del día como alternativa. |
| Mala señal en el taller | Alto | Indicador de conexión; nunca mostrar un envío como recibido sin confirmación del servidor; idempotencia (client_id) para reintentos; offline completo en Fase 5. |
| Horas duplicadas o superpuestas | Alto | Restricción de exclusión en PostgreSQL por trabajador; un solo tramo abierto; registro manual que rechaza superposición. |
| Escalada de privilegios | Alto | Rol y estado solo los cambia el Jefe (trigger + RLS); autorización en BD, no solo en la UI; pruebas SQL de aislamiento. |
| Percepción de vigilancia | Medio | Solo se registra lo que el trabajador inicia; GPS solo en la foto, con permiso y nunca en segundo plano; sin rankings públicos. |
| Fotos manipuladas | Medio | Se guarda original + procesada + hora del servidor + usuario; la marca de agua no se presenta como prueba infalible. |
| Tramo olvidado abierto | Medio | Cierre máximo a 16 h y aviso a las 12 h; corrección por registro manual. |
| Dependencia del proveedor (Supabase/Vercel) | Medio | PostgreSQL estándar, migraciones versionadas, código en GitHub de la empresa, procedimiento de respaldo y restauración ([BACKUP.md](BACKUP.md)). |
| Credenciales expuestas | Alto | `.env*` ignorado en git; `service_role` no se usa en la app; secretos solo en Vercel/Supabase. |
| Datos de demostración confundidos con reales | Medio | `is_demo` + prefijo [DEMO] + insignia «DATO DE DEMOSTRACIÓN»; el seed es un archivo aparte que no se ejecuta en producción. |

## 16. Procedimiento de configuración

Paso a paso en [DEPLOYMENT.md](DEPLOYMENT.md): crear Supabase → aplicar migraciones → configurar Google OAuth → variables en Vercel → desplegar → primer ingreso → `bootstrap_first_admin` → aprobar usuarios → programar escalamiento.

## 17. Estructura del repositorio

```
americorp-smart-control/
├── src/
│   ├── app/                  # Rutas (App Router). (app)/ = área autenticada
│   ├── components/{ui,layout}# Componentes reutilizables
│   ├── features/<módulo>/    # Server Actions + formularios por módulo
│   ├── repositories/         # Consultas de lectura (servidor)
│   ├── services/             # Servicios (marca de agua)
│   ├── lib/                  # Supabase, auth, fechas Lima, cálculos (time, metrics)
│   ├── validations/          # Esquemas Zod
│   ├── config/               # Etiquetas, navegación por rol, sitio
│   ├── types/                # Tipos de dominio
│   └── proxy.ts              # Refresco de sesión (antes "middleware")
├── supabase/
│   ├── migrations/           # SQL versionado (esquema, RLS, RPC, datos de referencia)
│   ├── tests/                # Prueba SQL del flujo MVP + stub de auth
│   └── seed_demo.sql         # Datos de demostración (NO producción)
├── tests/{unit,integration,e2e}
├── scripts/                  # test-db.sh, render-icons.mjs
├── docs/                     # Documentación (este archivo y los demás)
├── public/                   # sw.js, iconos
└── .github/workflows/ci.yml
```
