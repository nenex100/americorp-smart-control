# Problemas conocidos y limitaciones

| # | Descripción | Impacto | Plan |
|---|---|---|---|
| K-01 | No se ha probado contra un Supabase real (OAuth, Storage, Realtime). La BD se validó en PostgreSQL 16 con un stub de `auth`. | Pueden aparecer ajustes menores de configuración | Ejecutar el flujo manual de TESTING.md al configurar el proyecto |
| K-02 | El cliente Supabase no está tipado (`Database` genérico); los tipos de dominio son manuales. | Menor seguridad de tipos en consultas | Generar con `supabase gen types typescript` y tipar los clientes |
| K-03 | SLA en tiempo calendario, no en horario de atención. | Un P3 creado a las 17:50 vence de madrugada | Fase 2 con `work_calendars` y `holidays` |
| K-04 | El escalamiento automático requiere programar `escalate_overdue_urgents()` (pg_cron). | Sin el job no hay aviso de vencimiento | Paso 7 de DEPLOYMENT.md |
| K-05 | Sin modo offline: sin conexión no se envían registros, fotos ni urgentes (se avisa claramente). | Mala señal impide registrar | Fase 5 (IndexedDB + sincronización) |
| K-06 | «Cámara» vs «Importada» depende del flujo usado; algunos navegadores permiten elegir de la galería desde el flujo de cámara. | Clasificación no infalible | Documentado; evaluar `getUserMedia` en Fase 5 |
| K-07 | Un tramo olvidado se cierra a las 16 h; la corrección es manual. | Horas sobreestimadas si nadie lo corrige | Aviso a las 12 h; corrección por el supervisor en Fase 2 |
| K-08 | Sin foto de perfil, audio ni transcripción. | — | Fases 2 y 5 |
| K-09 | Sin plantillas de proyecto, subactividades en UI, dependencias en UI ni consolidación de urgentes duplicados (existe la vista `v_urgent_possible_duplicates`). | — | Fase 2 |
| K-10 | La URL firmada de una foto expira a los 10 min; recargue la página para renovarla. | Menor | — |
| K-11 | Notificaciones solo internas (sin push ni correo). | El técnico debe tener la app abierta para recibir alertas | Fase 2 |
| K-12 | Tras revocar un acceso, la sesión sigue abierta, pero RLS ya no devuelve datos ni permite cambios. En un dispositivo sin conexión no aplica (no hay datos locales en la Fase 1). | Menor | Fase 5: borrar datos locales al revocar |
| K-13 | Exportaciones limitadas a 20 000 filas por archivo; la exportación PDF aún no existe. | Periodos muy largos deben dividirse | Fase 2 (PDF con el reporte semanal) |
| K-14 | Un Jefe/Supervisor aún puede cambiar `tasks.status` con un UPDATE directo (la política RLS lo permite); la app usa siempre `set_task_status`. | Bajo: solo roles de gestión | Restringir columnas de `tasks` en una migración posterior |
| K-15 | Kanban y Pareto verificados con datos de prueba en una página temporal y en SQL, pero no contra un Supabase real. | — | Validar en el flujo de aceptación |
| K-16 | El servicio de correo por defecto de Supabase solo envía a miembros del equipo de Supabase: sin SMTP propio no llegan las confirmaciones a los correos corporativos ni a los trabajadores. | Bloquea la verificación de Jefe/Gerencia | Configurar SMTP (DEPLOYMENT §2.6) |
| K-17 | No hay «olvidé mi contraseña» en la app; el restablecimiento se hace desde Supabase (Authentication → Users). | Menor | Con SMTP propio, agregar recuperación |
| K-18 | Ingreso con Microsoft (Entra ID) no implementado; los correos corporativos usan correo y contraseña con confirmación. | — | Opcional: proveedor Azure en Supabase |
