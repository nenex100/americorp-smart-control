-- Datos de referencia (NO son datos de demostración). Configurables desde la app o SQL.

insert into roles(code, name, description) values
 ('jefe','Jefe de Taller','Administrador principal del taller'),
 ('supervisor','Supervisor','Gestiona proyectos y personal asignados'),
 ('tecnico','Técnico','Ejecuta y registra trabajos'),
 ('practicante','Practicante','Ejecuta trabajos asignados bajo supervisión');

insert into permissions(code, description) values
 ('users.manage','Aprobar usuarios, asignar roles y revocar accesos'),
 ('projects.create','Crear y editar proyectos y tableros'),
 ('projects.view_all','Ver todos los proyectos'),
 ('tasks.assign','Crear y asignar actividades en proyectos gestionados'),
 ('work.register','Registrar horas, avances y evidencias propias'),
 ('reports.review','Revisar/observar reportes diarios (nivel intermedio)'),
 ('reports.approve','Aprobación definitiva de reportes'),
 ('urgent.create','Reportar urgentes'),
 ('urgent.manage','Gestionar urgentes (asignar, solucionar, cerrar)'),
 ('dashboard.full','Dashboard ejecutivo completo'),
 ('dashboard.team','Dashboard operativo del equipo'),
 ('costs.view','Ver costos (Fase 3)'),
 ('audit.view','Consultar auditoría'),
 ('settings.manage','Configuración del sistema');

insert into role_permissions(role, permission)
select 'jefe', code from permissions;
insert into role_permissions(role, permission) values
 ('supervisor','tasks.assign'),('supervisor','work.register'),('supervisor','reports.review'),
 ('supervisor','urgent.create'),('supervisor','urgent.manage'),('supervisor','dashboard.team'),
 ('tecnico','work.register'),('tecnico','urgent.create'),
 ('practicante','work.register'),('practicante','urgent.create');

insert into production_stages(id, name, sort_order) values
 (1,'Revisión de ingeniería',1),(2,'Revisión de materiales',2),(3,'Recepción de gabinete',3),
 (4,'Inspección de gabinete',4),(5,'Recepción de equipos',5),(6,'Mecanizado',6),(7,'Montaje',7),
 (8,'Instalación de canaletas',8),(9,'Instalación de rieles DIN',9),(10,'Fabricación de barras',10),
 (11,'Cableado de fuerza',11),(12,'Cableado de control',12),(13,'Rotulado',13),
 (14,'Inspección visual',14),(15,'Verificación de torque',15),(16,'Pruebas de continuidad',16),
 (17,'Pruebas de aislamiento',17),(18,'Verificación de puesta a tierra',18),(19,'Energización',19),
 (20,'Configuración de equipos',20),(21,'Pruebas funcionales',21),(22,'Pruebas FAT',22),
 (23,'Levantamiento de observaciones',23),(24,'Limpieza y acabados',24),(25,'Documentación',25),
 (26,'Liberación',26),(27,'Embalaje',27),(28,'Despacho',28);

insert into request_categories(name, is_safety, sort_order) values
 ('Equipos eléctricos faltantes',false,1),('Consumibles',false,2),('Materiales',false,3),
 ('Herramientas',false,4),('Instrumentos de medición',false,5),('EPP',false,6),
 ('Planos eléctricos',false,7),('Planos mecánicos',false,8),('Errores de ingeniería',false,9),
 ('Información técnica faltante',false,10),('Apoyo de personal',false,11),('Soporte técnico',false,12),
 ('Infraestructura',false,13),('Falta de energía',false,14),('Fallas de equipos',false,15),
 ('Material defectuoso',false,16),('Problemas de calidad',false,17),('Problemas de seguridad',true,18),
 ('Logística',false,19),('Otros',false,99);

insert into sla_policies(priority, label, description, first_response_minutes, resolution_minutes) values
 ('P1','CRÍTICA','Producción paralizada, actividad crítica bloqueada o condición de seguridad',15,240),
 ('P2','ALTA','Afectará la producción durante la jornada',60,480),
 ('P3','MEDIA','Necesidad durante las próximas 24 horas',240,1440),
 ('P4','BAJA','Solicitud preventiva o reposición programable',1440,4320);

insert into panel_types(name) values
 ('Tablero de fuerza'),('Tablero de control'),('Tablero de fuerza y control'),
 ('Tablero de automatización'),('Centro de control de motores (CCM)'),('Tablero de distribución'),
 ('Tablero de variadores'),('Otro');

insert into work_calendars(name, is_default) values ('Taller Villa El Salvador', true);

insert into system_settings(key, value, description) values
 ('approval.require_supervisor_review','false','Si es true, el Jefe solo aprueba reportes validados por un supervisor'),
 ('urgent.escalation_user_id','""','Responsable alternativo para escalamientos (uuid de perfil)'),
 ('evidence.max_image_px','1920','Lado mayor de la imagen procesada (px)'),
 ('evidence.jpeg_quality','0.82','Calidad JPEG de la imagen procesada'),
 ('site.name','"Planta Villa El Salvador"','Sede mostrada en marca de agua');

-- Realtime para notificaciones y urgentes (si la publicación existe — Supabase)
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table notifications, urgent_requests, time_entries;
  end if;
end $$;
