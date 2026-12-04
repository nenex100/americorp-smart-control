-- Nuevo rol Gerencia (consulta de toda la información, solo lectura).
-- Va en una migración propia: PostgreSQL no permite usar un valor nuevo de un enum en la misma
-- transacción en que se agrega. Ejecutar sola, antes de …11_gerencia_correo_corporativo.sql.
alter type app_role add value if not exists 'gerencia';
