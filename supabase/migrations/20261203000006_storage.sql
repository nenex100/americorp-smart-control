-- Almacenamiento privado de evidencias. Ruta obligatoria: {user_id}/{yyyy}/{mm}/{uuid}-{original|processed}.jpg
-- Lectura mediante URLs firmadas generadas en el servidor tras validar acceso a la fila evidence_files.

do $$ begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('evidence', 'evidence', false, 26214400,
            array['image/jpeg','image/png','image/webp','audio/webm','audio/mp4','audio/mpeg','application/pdf'])
    on conflict (id) do nothing;

    execute $p$
      create policy evidence_upload_own on storage.objects for insert to authenticated
      with check (bucket_id = 'evidence' and public.is_active_user()
                  and (storage.foldername(name))[1] = auth.uid()::text)
    $p$;
    -- Lectura: dueño del archivo, o quien pueda leer la fila evidence_files asociada (RLS)
    execute $p$
      create policy evidence_read on storage.objects for select to authenticated
      using (bucket_id = 'evidence' and (
        (storage.foldername(name))[1] = auth.uid()::text
        or exists (select 1 from public.evidence_files e
                   where e.original_path = name or e.processed_path = name)))
    $p$;
    -- Sin políticas de UPDATE/DELETE: las evidencias no se sobrescriben ni eliminan desde la app.
  end if;
end $$;
