-- =============================================================================
-- VMob | Agenda o selo da trilha de auditoria a cada minuto (pg_cron).
-- Se o pg_cron não estiver disponível, o backend precisa chamar audit.seal().
-- =============================================================================
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('vmob-audit-seal', '* * * * *', 'select audit.seal()');
  else
    raise notice 'pg_cron indisponível: agende audit.seal() fora do banco';
  end if;
end $$;
