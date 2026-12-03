# AMERICORP SMART CONTROL
**Electrical Workshop Management System** — AMERICORP GROUP S.A.C. · Taller Eléctrico, Planta Villa El Salvador (Lima, Perú)

PWA para gestionar la producción del taller eléctrico: proyectos, tableros, actividades, horas-hombre, evidencias fotográficas, urgentes, aprobaciones e indicadores.

**Estado:** Fase 1 (MVP) implementada y probada localmente; falta conectarla a Supabase y validarla en producción. Adelantado de la Fase 2: exportaciones Excel/CSV, Kanban de actividades y restricciones con Pareto. Ver [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md).

## Stack
Next.js 16 (App Router, React 19, TypeScript estricto) · Tailwind CSS 4 · Lucide · Recharts · Zod · Supabase (PostgreSQL con RLS, Auth con Google, Storage, Realtime) · Vitest · Playwright · Vercel.

## Inicio rápido
```bash
npm ci
cp .env.example .env.local   # completar con los datos de su proyecto Supabase
npm run dev
```
Configuración completa (Supabase, Google OAuth, primer administrador, Vercel): [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Scripts
| Comando | Qué hace |
|---|---|
| `npm run dev` / `build` / `start` | Desarrollo, compilación y servidor de producción |
| `npm run typecheck` · `npm run lint` | TypeScript y ESLint |
| `npm test` | Pruebas unitarias (Vitest) |
| `npm run test:db` | Migraciones + flujo MVP en PostgreSQL local (requiere `PGHOST`/`PGUSER`) |
| `npm run test:e2e` | Prueba de humo con Playwright (con la app en ejecución, `BASE_URL`) |

## Documentación
| Documento | Contenido |
|---|---|
| [docs/FASE0_DISENO.md](docs/FASE0_DISENO.md) | Entregable de la Fase 0: requerimientos, arquitectura, diagramas, pantallas, costos y riesgos |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Capas, flujo de una acción, sesión, PWA |
| [docs/DATABASE.md](docs/DATABASE.md) | Migraciones, reglas en BD, RPC |
| [docs/PERMISSIONS.md](docs/PERMISSIONS.md) | Matriz de roles y permisos |
| [docs/BUSINESS_RULES.md](docs/BUSINESS_RULES.md) | Jornada, aprobaciones, urgentes, indicadores |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Fases y backlog |
| [docs/TESTING.md](docs/TESTING.md) | Pruebas ejecutadas y flujo de aceptación |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Instalación y despliegue |
| [docs/BACKUP.md](docs/BACKUP.md) | Respaldo y restauración |
| [docs/DECISIONS.md](docs/DECISIONS.md) · [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md) | Decisiones y limitaciones |

## Manuales
- **Técnico / practicante:** Inicio → *Mi jornada* → **Iniciar** la actividad → **Tomar foto** / **Registrar avance** → **Pausar** o **Finalizar** → al final del día, revise el *Cierre diario* y pulse **Enviar reporte**. Si le falta algo: botón rojo **REPORTAR URGENTE** (5 pasos). Cuando le avisen que está solucionado, entre al urgente y pulse **Confirmar solución** o **El problema continúa**.
- **Supervisor:** *Actividades y revisión* → marque los reportes → **Validar** u **Observar** (con comentario). Cree y asigne actividades desde el proyecto → pestaña *Actividades*. Gestione los urgentes de sus proyectos.
- **Jefe de Taller:** apruebe cuentas en *Personal y usuarios*; cree proyectos y tableros; apruebe reportes (en lote); gestione urgentes (recibido → asignado → solucionado); ajuste los SLA y las categorías en *Configuración*; consulte *Auditoría*.
- **Kanban (Jefe/Supervisor):** proyecto → *Actividades* → *Kanban*: arrastre la tarjeta o use «Mover a». Para bloquear, elija la causa. «En progreso» lo inicia el trabajador desde *Mi jornada*.
- **Exportar:** botones **Excel** / **CSV** en *Urgentes* (con los filtros aplicados), *Producción y aprobaciones* (reportes y horas aprobadas de los últimos 31 días) y en el proyecto (actividades y horas).
- **Restricciones:** menú *Restricciones* → Pareto de causas (eventos u horas bloqueadas), bloqueos abiertos y horas de espera aprobadas.

## Seguridad
No suba `.env*` al repositorio. La app usa solo la clave pública (anon) de Supabase; toda la autorización ocurre en PostgreSQL (RLS). No use `service_role` en el frontend.

## Datos de demostración
`supabase/seed_demo.sql` crea los proyectos [DEMO] NEXA, FAMESA, TÍA MARÍA y MARSA, marcados como demostración. No lo ejecute en producción.
