# Reglas de negocio

## Jornada y horas-hombre
- Horario de referencia: 08:30–18:00, refrigerio 60 min, lunes a viernes (configurable en `work_calendars`).
- **Modalidad A (tiempo real)**: Iniciar crea un tramo; Pausar lo cierra; Reanudar crea otro tramo. Iniciar otra actividad cierra la anterior (cambio de actividad). El cronómetro se calcula desde la hora de inicio guardada en el servidor, por eso sigue siendo correcto aunque se cierre la app.
- **Modalidad B (cierre del día)**: registro manual con hora de inicio y fin del mismo día. Se rechaza si se superpone con cualquier otro registro del trabajador (evita duplicar lo ya registrado en tiempo real).
- Clasificación de horas: productiva, apoyo, espera, retrabajo, administrativa, capacitación, mantenimiento, orden y limpieza. Las horas productivas manuales requieren actividad.
- **Horas extra**: marca adicional (`is_overtime`) sobre el mismo registro; nunca se suman dos veces.
- Finalizar una actividad registra 100 % de avance **reportado**; el avance **oficial** solo cambia con la aprobación.

## Flujo de aprobación
Estados: Borrador → Enviado → (Validado por supervisor = `en_revision`) → Aprobado / Observado / Rechazado; un reporte observado se corrige y se reenvía como «Corregido».
- Técnico envía su reporte diario (requiere al menos un registro de horas y ningún tramo abierto).
- Supervisor valida u observa (comentario obligatorio para observar).
- Jefe aprueba, observa o rechaza (motivo obligatorio para observar o rechazar). Puede aprobar en lote.
- Configurable: `approval.require_supervisor_review = true` obliga a pasar por el supervisor.
- Nadie revisa ni aprueba su propio reporte. Cada transición queda en `approvals` (usuario, fecha y hora, estado anterior y nuevo, comentario).
- Tras el envío, las horas y avances quedan bloqueados; solo se reabren si el reporte es observado.

## Urgentes
| Prioridad | Significado | 1.ª respuesta | Solución (objetivo inicial) |
|---|---|---|---|
| P1 CRÍTICA | Producción paralizada, actividad crítica bloqueada o seguridad | 15 min | 4 h |
| P2 ALTA | Afectará la producción durante la jornada | 1 h | 8 h |
| P3 MEDIA | Necesidad en las próximas 24 h | 4 h | 24 h |
| P4 BAJA | Preventiva / reposición programable | 24 h | 72 h |

Los tiempos son configurables (Configuración). En la Fase 1 se cuentan en tiempo calendario; el cálculo por horario de atención queda para la Fase 2.
- **Primera respuesta** = primera acción de gestión o comentario de alguien distinto del solicitante. **Solución** = estado «Solucionado» con texto de solución obligatorio.
- Si el urgente bloquea una actividad, esta pasa a «Bloqueada» y se abre una restricción (`work_constraints`); al solucionar se cierra y la actividad vuelve a «Pausada».
- El solicitante confirma la solución o indica que el problema continúa (reabre con motivo).
- Escalamiento: `escalate_overdue_urgents()` notifica al Jefe, al responsable alternativo configurado y al asignado; una sola vez por tipo de vencimiento.
- Las áreas externas (compras, logística, almacén, ingeniería, proveedor) se registran como texto; no tienen cuenta.
- El sistema **no** emite órdenes de compra; solo guarda referencias.
- Las categorías de seguridad muestran la instrucción de detener el trabajo y comunicar por los canales oficiales. La app no sustituye los procedimientos de emergencia.
- Sin conexión el botón de envío se deshabilita: nunca se muestra como recibido algo que no llegó al servidor.

## Avance físico e indicadores
- Avance ponderado = Σ(avance aprobado × ponderación) / Σ ponderaciones. Si las ponderaciones no suman 100 se normalizan y se advierte. Sin ponderaciones → N/D (no se usa promedio simple).
- Desviación = avance aprobado − avance planificado, en puntos porcentuales.
- Toda razón con denominador 0 o con datos faltantes → N/D.
- Fórmulas de productividad, valor ganado (SPI, CPI, SV, CV) y capacidad: Fase 2, según la sección 24 y la 32 del Prompt Maestro.
- La productividad no se mide solo por actividades terminadas y no penaliza las restricciones externas (horas de «espera» separadas).

## Evidencias
- Se guarda la imagen original, la procesada (marca de agua), el usuario, la fecha del dispositivo y la fecha de recepción en el servidor, y el proyecto, tablero y actividad.
- `capture_mode` distingue Cámara de Importada. Nota: en navegadores, «Cámara» indica que se usó el flujo de cámara (`capture="environment"`); algunos navegadores permiten elegir de la galería desde ese flujo.
- GPS solo si el usuario ya concedió el permiso de ubicación; no se pide en segundo plano ni se inventan coordenadas.
- La marca de agua no es una prueba infalsificable.

## Datos técnicos
- Campos técnicos vacíos se muestran como **NO INDICADO**. No se completan con supuestos.
- Datos de demostración: `is_demo = true`, prefijo [DEMO] e insignia visible.
