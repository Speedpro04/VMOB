-- =============================================================================
-- VMob | Armazenamento privado dos documentos do cadastro (22/11/2026)
-- Bucket "documentos-parceiros": CNH, CRLV e certidão de antecedentes.
--   - privado: nada de link público; o app lê por URL assinada;
--   - cada parceiro só envia e lê arquivos da própria pasta (<uid>/...);
--   - a equipe (support, ops, admin, dpo) lê para analisar o cadastro;
--   - ninguém apaga pelo app: o histórico fica para auditoria.
-- Só roda onde existe o Storage do Supabase; nos testes locais (PGlite) é pulada.
-- =============================================================================
do $migration$
begin
  if not exists (select 1 from pg_namespace where nspname = 'storage') then
    raise notice 'storage indisponível: bucket de documentos não criado neste banco';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('documentos-parceiros', 'documentos-parceiros', false, 10485760,
          array['image/jpeg', 'image/png', 'image/heic', 'image/webp', 'application/pdf'])
  on conflict (id) do update
    set public = false,
        file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;

  execute $p$
    create policy documentos_parceiros_envio on storage.objects
      for insert to authenticated
      with check (
        bucket_id = 'documentos-parceiros'
        and (storage.foldername(name))[1] = (select auth.uid())::text
      )
  $p$;

  execute $p$
    create policy documentos_parceiros_leitura on storage.objects
      for select to authenticated
      using (
        bucket_id = 'documentos-parceiros'
        and ((storage.foldername(name))[1] = (select auth.uid())::text
             or (select private.has_staff_role(array['support', 'ops', 'admin', 'dpo'])))
      )
  $p$;
end
$migration$;
