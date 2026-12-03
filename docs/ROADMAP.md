# Roadmap y backlog priorizado

Regla: no se avanza a una fase si los criterios esenciales de la actual no se cumplen. Prioridad MoSCoW: **M** imprescindible · **S** debería · **C** podría.

## Fase 0 — Arquitectura ✅
Documento [FASE0_DISENO.md](FASE0_DISENO.md).

## Fase 1 — MVP operativo 🟡 (código completo; falta verificación con Supabase real)
| ID | Historia | Prioridad | Estado |
|---|---|---|---|
| F1-01 | Ingreso con Google y registro inicial | M | Hecho |
| F1-02 | Aprobación de usuarios, roles, suspensión y revocación | M | Hecho |
| F1-03 | Proyectos con estado + BLOQUEADO y personal | M | Hecho |
| F1-04 | Tableros con ficha técnica (NO INDICADO) | M | Hecho |
| F1-05 | Actividades con etapa, ponderación y asignación (responsable + apoyo) | M | Hecho |
| F1-06 | Mi jornada en tiempo real con cronómetro persistente | M | Hecho |
| F1-07 | Registro al cierre del día sin superposición | M | Hecho |
| F1-08 | Fotos con marca de agua (original + procesada + metadatos) | M | Hecho |
| F1-09 | Reporte diario y flujo de aprobación (individual y masivo) | M | Hecho |
| F1-10 | Urgentes P1–P4 con SLA, gestión, áreas externas, confirmación, reapertura | M | Hecho |
| F1-11 | Escalamiento de urgentes vencidos | M | Hecho (requiere programar el job) |
| F1-12 | Notificaciones internas en tiempo real | M | Hecho |
| F1-13 | Dashboard básico | M | Hecho |
| F1-14 | Auditoría | M | Hecho |
| F1-15 | PWA instalable + página sin conexión | S | Hecho |
| F1-16 | Verificación del flujo de aceptación en Supabase real (escritorio + celular) | M | **Pendiente** |

## Fase 2 — Planificación y productividad
Hecho (bloque 1, 03/12/2026): Kanban, restricciones con Pareto y horas de espera, exportaciones XLSX/CSV. Falta del bloque M: Gantt, líneas base, Curva S, asistencia, horas extra, push, correo, reporte semanal, PDF.

M: Gantt, Kanban, líneas base y reprogramaciones justificadas, Curva S, restricciones con horas perdidas y Pareto, asistencia, horas extra (solicitud/aprobación), indicadores de productividad (sección 24), notificaciones push (VAPID + SW), correos con Resend, reporte semanal automático (sábado 18:00 Lima), exportaciones XLSX/PDF/CSV, SLA por horario de atención, tipos generados de Supabase.
S: simulador de capacidad, detección de sobreasignación, plantillas de proyecto, subactividades y dependencias en UI, consolidación de urgentes duplicados, foto de perfil.
C: calendario, ruta crítica.

## Fase 3 — Recursos y costos
M: BOM por proyecto/tablero con importación de Excel validada, seguimiento de compras (referencias, sin emitir OC), herramientas con préstamos, instrumentos y calibraciones con alertas, costos (presupuesto/comprometido/real/proyectado, IGV, tipo de cambio, tarifas).
S: comparador interno vs tercerización, márgenes estimados.

## Fase 4 — Calidad y documentación
M: checklists de inspección, protocolos FAT (5 hojas, plantillas editables), bloqueo de aprobación con instrumento no calibrado, no conformidades, liberación con bloqueos, repositorio documental versionado, QR por tablero, dossier, exportación de protocolos.

## Fase 5 — PWA avanzada e IA
M: offline con IndexedDB, cola de sincronización idempotente, detección de conflictos y sincronización manual; audios; transcripción con corrección por el usuario.
S: asistente con datos autorizados (hechos / estimaciones / recomendaciones separados), análisis de desviaciones.
