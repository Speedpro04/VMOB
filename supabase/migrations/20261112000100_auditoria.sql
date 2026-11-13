-- =============================================================================
-- VMob | Trilha de auditoria
-- Controles ISO/IEC 27001:2022 atendidos em parte: 5.28 (evidências), 8.15
-- (registro de eventos), 8.16 (monitoramento), 8.17 (sincronização de relógio),
-- 5.33 (proteção de registros). Detalhes em docs/backend/controles-iso.md.
--
-- Como funciona
--   1. Um trigger em cada tabela de negócio grava INSERT, UPDATE e DELETE em
--      audit.log, com quem fez (JWT do Supabase), de onde (IP), quando (relógio
--      do servidor), o antes, o depois e o motivo opcional.
--   2. audit.log não aceita UPDATE, DELETE nem TRUNCATE. A única alteração
--      permitida é o selo, feito uma vez por audit.seal().
--   3. audit.seal() encadeia as linhas já confirmadas num hash SHA-256 (cada
--      linha carrega o hash da anterior). Qualquer edição posterior quebra a
--      corrente, e audit.verify_chain() aponta onde.
--   4. audit.checkpoints guarda o último hash de cada selagem. Exportar esses
--      checkpoints para fora do banco (armazenamento WORM) é o que impede que
--      alguém com acesso de superusuário reescreva a corrente inteira.
--
-- O selo é assíncrono de propósito: encadear dentro do trigger obrigaria todas
-- as transações de escrita do sistema a esperarem umas pelas outras.
-- =============================================================================

create schema if not exists private;
create schema if not exists audit;

revoke all on schema private from public;
revoke all on schema audit from public;

-- Perfil de leitura para auditor interno ou externo. Não faz login; é
-- concedido a um usuário de banco nominal na hora da auditoria.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'vmob_auditor') then
    create role vmob_auditor nologin;
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- Colunas com dado pessoal (LGPD): o log registra que mudaram, nunca o valor.
-- -----------------------------------------------------------------------------
create table audit.sensitive_columns (
  table_schema text not null,
  table_name   text not null,
  column_name  text not null,
  reason       text not null,
  primary key (table_schema, table_name, column_name)
);

comment on table audit.sensitive_columns is
  'Colunas mascaradas no audit.log. O valor real fica só na tabela de origem.';

-- -----------------------------------------------------------------------------
-- Registro
-- -----------------------------------------------------------------------------
create table audit.log (
  id              bigint generated always as identity primary key,
  occurred_at     timestamptz not null default clock_timestamp(),
  tx_id           bigint      not null default txid_current(),
  table_schema    text        not null,
  table_name      text        not null,
  operation       text        not null
                  check (operation in ('INSERT', 'UPDATE', 'DELETE', 'EVENT')),
  record_id       text,
  old_data        jsonb,
  new_data        jsonb,
  changed_columns text[],
  actor_id        uuid,
  actor_role      text,
  db_user         text        not null default current_user,
  client_ip       inet,
  request_id      text,
  reason          text,
  -- Selo (preenchido uma única vez por audit.seal)
  seal_seq        bigint unique,
  prev_hash       bytea,
  row_hash        bytea,
  sealed_at       timestamptz
);

comment on table audit.log is
  'Trilha de auditoria append-only e encadeada por hash. Nunca altere à mão.';

create index log_record_idx   on audit.log (table_schema, table_name, record_id);
create index log_actor_idx    on audit.log (actor_id, occurred_at);
create index log_unsealed_idx on audit.log (id) where seal_seq is null;
create index log_time_brin    on audit.log using brin (occurred_at);

create table audit.checkpoints (
  seal_seq    bigint      primary key,
  row_hash    bytea       not null,
  created_at  timestamptz not null default clock_timestamp(),
  exported_at timestamptz
);

comment on table audit.checkpoints is
  'Último hash de cada selagem. Exporte para armazenamento externo imutável.';

-- -----------------------------------------------------------------------------
-- Contexto da requisição (PostgREST do Supabase preenche request.jwt.claims e
-- request.headers). O backend pode informar o motivo com
--   select set_config('vmob.audit_reason', 'chamado 123', true);
-- -----------------------------------------------------------------------------
create function audit.current_context(
  out actor_id   uuid,
  out actor_role text,
  out client_ip  inet,
  out request_id text,
  out reason     text
)
language plpgsql
stable
set search_path = ''
as $$
declare
  claims  jsonb;
  headers jsonb;
  ip_text text;
begin
  begin
    claims := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
  exception when others then
    claims := null;
  end;
  begin
    headers := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    headers := null;
  end;

  begin
    actor_id := nullif(claims ->> 'sub', '')::uuid;
  exception when others then
    actor_id := null;
  end;
  actor_role := coalesce(claims ->> 'role', current_user);

  ip_text := trim(split_part(coalesce(headers ->> 'cf-connecting-ip',
                                      headers ->> 'x-forwarded-for', ''), ',', 1));
  begin
    client_ip := nullif(ip_text, '')::inet;
  exception when others then
    client_ip := null;
  end;

  request_id := coalesce(headers ->> 'x-request-id', headers ->> 'cf-ray',
                         nullif(current_setting('vmob.request_id', true), ''));
  reason := nullif(current_setting('vmob.audit_reason', true), '');
end;
$$;

-- -----------------------------------------------------------------------------
-- Mascara dado pessoal
-- -----------------------------------------------------------------------------
create function audit.redact(p_schema text, p_table text, p_row jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  col text;
begin
  if p_row is null then
    return null;
  end if;
  for col in
    select s.column_name
    from audit.sensitive_columns s
    where s.table_schema = p_schema and s.table_name = p_table
  loop
    if p_row ? col and p_row -> col <> 'null'::jsonb then
      p_row := jsonb_set(p_row, array[col], '"[dado pessoal]"'::jsonb);
    end if;
  end loop;
  return p_row;
end;
$$;

-- -----------------------------------------------------------------------------
-- Trigger genérico de captura. Argumento opcional: nome da coluna-chave.
-- -----------------------------------------------------------------------------
create function audit.capture()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ctx      record;
  key_col  text := coalesce(tg_argv[0], 'id');
  old_row  jsonb;
  new_row  jsonb;
  changed  text[];
begin
  if tg_op in ('UPDATE', 'DELETE') then
    old_row := to_jsonb(old);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    new_row := to_jsonb(new);
  end if;

  if tg_op = 'UPDATE' then
    select array_agg(n.key order by n.key)
      into changed
      from jsonb_each(new_row) n
     where n.value is distinct from old_row -> n.key;
    if changed is null then
      return new; -- nada mudou de fato
    end if;
  end if;

  select * into ctx from audit.current_context();

  insert into audit.log (
    table_schema, table_name, operation, record_id,
    old_data, new_data, changed_columns,
    actor_id, actor_role, client_ip, request_id, reason
  ) values (
    tg_table_schema, tg_table_name, tg_op,
    coalesce(new_row, old_row) ->> key_col,
    audit.redact(tg_table_schema, tg_table_name, old_row),
    audit.redact(tg_table_schema, tg_table_name, new_row),
    changed,
    ctx.actor_id, ctx.actor_role, ctx.client_ip, ctx.request_id, ctx.reason
  );

  return coalesce(new, old);
end;
$$;

-- Liga a auditoria numa tabela.
create function audit.enable(p_table regclass, p_key_column text default 'id')
returns void
language plpgsql
set search_path = ''
as $$
begin
  execute format('drop trigger if exists zz_audit on %s', p_table);
  execute format(
    'create trigger zz_audit after insert or update or delete on %s '
    'for each row execute function audit.capture(%L)',
    p_table, p_key_column);
end;
$$;

-- Evento de aplicação (login recusado, exportação de dados, acesso de suporte).
create function audit.log_event(
  p_event   text,
  p_details jsonb default '{}'::jsonb,
  p_subject text default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  ctx    record;
  new_id bigint;
begin
  if p_event is null or length(p_event) = 0 then
    raise exception 'evento sem nome';
  end if;
  select * into ctx from audit.current_context();
  insert into audit.log (
    table_schema, table_name, operation, record_id, new_data,
    actor_id, actor_role, client_ip, request_id, reason
  ) values (
    'app', p_event, 'EVENT', p_subject, p_details,
    ctx.actor_id, ctx.actor_role, ctx.client_ip, ctx.request_id, ctx.reason
  )
  returning id into new_id;
  return new_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Imutabilidade
-- -----------------------------------------------------------------------------
create function audit.protect_log()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE'
     and current_setting('vmob.audit_sealing', true) = 'on'
     and old.seal_seq is null
     and new.seal_seq is not null
     and (to_jsonb(new) - array['seal_seq', 'prev_hash', 'row_hash', 'sealed_at'])
       = (to_jsonb(old) - array['seal_seq', 'prev_hash', 'row_hash', 'sealed_at'])
  then
    return new;
  end if;
  raise exception 'audit.log é somente inclusão (% recusado)', tg_op
    using errcode = 'insufficient_privilege';
end;
$$;

create trigger protect_log_rows
  before update or delete on audit.log
  for each row execute function audit.protect_log();

create function audit.forbid_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '%.% é somente inclusão (% recusado)',
    tg_table_schema, tg_table_name, tg_op
    using errcode = 'insufficient_privilege';
end;
$$;

-- Checkpoint: a única mudança aceita é marcar que foi exportado.
create function audit.protect_checkpoint()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE'
     and old.exported_at is null and new.exported_at is not null
     and new.seal_seq = old.seal_seq and new.row_hash = old.row_hash
     and new.created_at = old.created_at
  then
    return new;
  end if;
  raise exception 'audit.checkpoints é somente inclusão (% recusado)', tg_op
    using errcode = 'insufficient_privilege';
end;
$$;

create trigger protect_log_truncate
  before truncate on audit.log
  for each statement execute function audit.forbid_change();

create trigger protect_checkpoints
  before update or delete on audit.checkpoints
  for each row execute function audit.protect_checkpoint();

create trigger protect_checkpoints_truncate
  before truncate on audit.checkpoints
  for each statement execute function audit.forbid_change();

-- -----------------------------------------------------------------------------
-- Selo encadeado
-- -----------------------------------------------------------------------------
create function audit.row_digest(r audit.log, p_seq bigint, p_prev bytea)
returns bytea
language sql
immutable
set search_path = ''
as $$
  select sha256(convert_to(concat_ws('|',
    r.id,
    to_char(r.occurred_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    r.tx_id,
    r.table_schema,
    r.table_name,
    r.operation,
    coalesce(r.record_id, ''),
    coalesce(r.old_data::text, ''),
    coalesce(r.new_data::text, ''),
    coalesce(array_to_string(r.changed_columns, ','), ''),
    coalesce(r.actor_id::text, ''),
    coalesce(r.actor_role, ''),
    r.db_user,
    coalesce(host(r.client_ip), ''),
    coalesce(r.request_id, ''),
    coalesce(r.reason, ''),
    p_seq,
    coalesce(encode(p_prev, 'hex'), 'genesis')
  ), 'UTF8'));
$$;

create function audit.seal(p_batch integer default 5000)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  last_seq  bigint;
  last_hash bytea;
  r         audit.log;
  h         bytea;
  n         integer := 0;
begin
  -- Um selador por vez.
  perform pg_advisory_xact_lock(hashtext('vmob.audit.seal'));

  select l.seal_seq, l.row_hash
    into last_seq, last_hash
    from audit.log l
   where l.seal_seq is not null
   order by l.seal_seq desc
   limit 1;
  last_seq := coalesce(last_seq, 0);

  perform set_config('vmob.audit_sealing', 'on', true);

  -- Só enxerga linhas já confirmadas; as de transações em andamento entram no
  -- próximo selo, com número de sequência maior.
  for r in
    select * from audit.log l
     where l.seal_seq is null
     order by l.id
     limit p_batch
  loop
    last_seq := last_seq + 1;
    h := audit.row_digest(r, last_seq, last_hash);
    update audit.log
       set seal_seq = last_seq, prev_hash = last_hash, row_hash = h,
           sealed_at = clock_timestamp()
     where id = r.id;
    last_hash := h;
    n := n + 1;
  end loop;

  perform set_config('vmob.audit_sealing', 'off', true);

  if n > 0 then
    insert into audit.checkpoints (seal_seq, row_hash) values (last_seq, last_hash);
  end if;
  return n;
end;
$$;

-- Recalcula a corrente. Sem linhas no resultado = íntegra.
create function audit.verify_chain(p_from bigint default 1)
returns table (seal_seq bigint, problem text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r         audit.log;
  prev      bytea;
  expected  bigint := p_from;
begin
  if p_from > 1 then
    select l.row_hash into prev from audit.log l where l.seal_seq = p_from - 1;
  end if;

  for r in
    select * from audit.log l where l.seal_seq >= p_from order by l.seal_seq
  loop
    if r.seal_seq <> expected then
      seal_seq := expected;
      problem := 'linha ausente na sequência';
      return next;
      expected := r.seal_seq;
    end if;
    if r.prev_hash is distinct from prev then
      seal_seq := r.seal_seq;
      problem := 'prev_hash não confere com a linha anterior';
      return next;
    end if;
    if r.row_hash is distinct from audit.row_digest(r, r.seal_seq, r.prev_hash) then
      seal_seq := r.seal_seq;
      problem := 'conteúdo alterado depois do selo';
      return next;
    end if;
    prev := r.row_hash;
    expected := expected + 1;
  end loop;

  -- O último checkpoint precisa bater com a corrente.
  return query
    select c.seal_seq, 'checkpoint diverge da corrente'::text
      from audit.checkpoints c
      left join audit.log l on l.seal_seq = c.seal_seq
     where c.seal_seq >= p_from
       and l.row_hash is distinct from c.row_hash;
end;
$$;

-- -----------------------------------------------------------------------------
-- Privilégios: ninguém do lado do app escreve ou lê o schema audit direto.
-- -----------------------------------------------------------------------------
revoke all on all tables    in schema audit from public;
revoke all on all functions in schema audit from public;

do $$
declare
  r text;
begin
  foreach r in array array['anon', 'authenticated', 'service_role'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on schema audit from %I', r);
      execute format('revoke all on all tables in schema audit from %I', r);
      execute format('revoke all on all functions in schema audit from %I', r);
    end if;
  end loop;
  -- O backend (FastAPI, n8n) registra eventos e roda o selo.
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant usage on schema audit to service_role;
    grant execute on function audit.log_event(text, jsonb, text) to service_role;
    grant execute on function audit.seal(integer) to service_role;
  end if;
end $$;

grant usage on schema audit to vmob_auditor;
grant select on audit.log, audit.checkpoints, audit.sensitive_columns to vmob_auditor;
grant execute on function audit.verify_chain(bigint) to vmob_auditor;
