-- =============================================================================
-- COLAR NO SQL EDITOR do projeto perrnmuiqrgcsomsebzx (VMob), DEPOIS de:
--   1. aplicar 20261129000100_painel_operacional.sql;
--   2. criar a conta em Authentication > Users > Add user (e-mail e senha,
--      com "Auto Confirm User" marcado). A senha fica só com você; não entra aqui.
-- Dá à conta o papel admin da equipe, que libera o painel operacional.
-- Recusa banco errado, painel não aplicado e conta inexistente. Rodar de novo não duplica.
-- =============================================================================
begin;

do $$
declare
  conta uuid;
begin
  if to_regclass('public.driver_applications') is null or to_regclass('audit.log') is null then
    raise exception 'Banco errado: este SQL é só do projeto perrnmuiqrgcsomsebzx (VMob).';
  end if;
  if to_regprocedure('public.sou_da_equipe()') is null then
    raise exception 'Aplique antes a migration 20261129000100_painel_operacional.';
  end if;

  select id into conta from auth.users where lower(email) = lower('axushub50@gmail.com');
  if conta is null then
    raise exception 'A conta axushub50@gmail.com ainda não existe. Crie em Authentication > Users > Add user.';
  end if;

  insert into public.staff (user_id, role, granted_by)
  values (conta, 'admin', conta)
  on conflict (user_id, role) do update set revoked_at = null;

  raise notice 'Pronto: axushub50@gmail.com tem acesso ao painel (admin).';
end;
$$;

commit;

-- Conferir:
-- select u.email, s.role, s.granted_at, s.revoked_at
--   from public.staff s join auth.users u on u.id = s.user_id;
