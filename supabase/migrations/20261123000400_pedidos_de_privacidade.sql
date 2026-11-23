-- =============================================================================
-- VMob | Pedidos de privacidade do titular (LGPD, art. 18), 23/11/2026
-- O passageiro pede pelo app uma cópia dos dados ou a exclusão da conta.
-- O pedido fica registrado e auditado; quem atende é a equipe com papel dpo
-- (encarregado de dados) ou admin. O app só registra e mostra a situação.
-- =============================================================================

create table public.privacy_requests (
  id          bigint      generated always as identity primary key,
  user_id     uuid        not null references public.profiles (id),
  kind        text        not null check (kind in ('copia', 'exclusao')),
  status      text        not null default 'aberto'
              check (status in ('aberto', 'em_andamento', 'concluido', 'recusado')),
  note        text        check (length(note) <= 1000),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid        references auth.users (id),
  constraint privacy_requests_resolucao check (
    (status in ('concluido', 'recusado')) = (resolved_at is not null)
  )
);

comment on table public.privacy_requests is
  'Pedidos do titular pela LGPD: cópia dos dados ou exclusão da conta. Atendidos pelo papel dpo.';

-- Um pedido aberto de cada tipo por pessoa.
create unique index privacy_requests_um_aberto
  on public.privacy_requests (user_id, kind)
  where status in ('aberto', 'em_andamento');

create index privacy_requests_status_idx on public.privacy_requests (status, created_at);

alter table public.privacy_requests enable row level security;
revoke all on public.privacy_requests from anon, authenticated;
grant select on public.privacy_requests to authenticated;
grant insert (user_id, kind) on public.privacy_requests to authenticated;
grant update (status, note, resolved_at, resolved_by) on public.privacy_requests to authenticated;

create policy privacy_requests_read on public.privacy_requests
  for select to authenticated
  using (user_id = (select auth.uid())
         or (select private.has_staff_role(array['dpo', 'admin'])));

create policy privacy_requests_insert on public.privacy_requests
  for insert to authenticated
  with check (user_id = (select auth.uid()));

-- Só o encarregado (dpo) ou admin muda a situação.
create policy privacy_requests_resolve on public.privacy_requests
  for update to authenticated
  using ((select private.has_staff_role(array['dpo', 'admin'])))
  with check ((select private.has_staff_role(array['dpo', 'admin'])));

insert into audit.sensitive_columns values
  ('public', 'privacy_requests', 'note', 'Texto livre pode conter dado pessoal');

select audit.enable('public.privacy_requests');
