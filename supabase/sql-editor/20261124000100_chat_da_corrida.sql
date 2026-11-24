-- =============================================================================
-- COLAR NO SQL EDITOR do projeto perrnmuiqrgcsomsebzx (VMob).
-- Migration 20261124000100_chat_da_corrida.sql com trava:
--   recusa se não for o banco da VMob (sem public.rides, audit.log ou city_weather)
--   recusa se já foi aplicada (public.ride_messages já existe).
-- Roda tudo numa transação: se algo falhar, nada fica pela metade.
-- =============================================================================
begin;

do $$
begin
  if to_regclass('public.rides') is null
     or to_regclass('audit.log') is null
     or to_regclass('public.city_weather') is null
     or to_regclass('realtime.messages') is null then
    raise exception 'Banco errado: este SQL é só do projeto perrnmuiqrgcsomsebzx (VMob), com as migrations até 20261123000900.';
  end if;
  if to_regclass('public.ride_messages') is not null then
    raise exception 'Migration 20261124000100_chat_da_corrida já aplicada: public.ride_messages existe.';
  end if;
end;
$$;

-- =============================================================================
-- VMob | Chat da corrida e telefone do motorista (24/11/2026)
-- Decisão de 23/11/2026: o passageiro fala com o motorista por um chat no app
-- (Supabase Realtime) e pelo celular pessoal do motorista, liberado só com a
-- corrida ativa.
--   - Uma porta só: o app grava a mensagem em ride_messages (a RLS barra quem
--     não é da corrida) e o banco espalha pelo canal privado ride:<id>. O app
--     não publica no canal, então ninguém manda mensagem em nome de outro.
--   - Escrever e ouvir o canal: só o passageiro e o motorista da corrida, e só
--     com ela aceita ou em andamento. Ler o histórico: os dois, a qualquer
--     tempo, e a equipe (suporte, dpo, admin) para disputas.
--   - Sem edição nem exclusão pelo usuário: o histórico vale em disputa.
--   - Mensagem rápida guarda o código; o texto é o do servidor.
--   - O celular do motorista sai por public.contato_do_motorista, que só
--     responde ao passageiro com a corrida aceita ou em andamento.
--   - Prazo de guarda das mensagens: em aberto (LGPD pede um prazo definido).
-- =============================================================================

-- Textos das mensagens rápidas (documento de 23/11/2026). As do passageiro
-- ainda não foram definidas.
create function private.texto_da_mensagem_rapida(p_codigo text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_codigo
    when 'chegando'          then 'Estou chegando'
    when 'na_porta'          then 'Estou na porta'
    when 'pode_descer'       then 'Pode descer?'
    when 'a_caminho_destino' then 'Estou a caminho do destino'
  end;
$$;

create table public.ride_messages (
  id          uuid        primary key default gen_random_uuid(),
  ride_id     uuid        not null references public.rides (id),
  sender_id   uuid        not null default auth.uid() references public.profiles (id),
  body        text        not null check (length(btrim(body)) between 1 and 500),
  quick_reply text        check (quick_reply is null or private.texto_da_mensagem_rapida(quick_reply) is not null),
  created_at  timestamptz not null default now()
);

comment on table public.ride_messages is
  'Chat da corrida entre passageiro e motorista. Só inclusão; o histórico fica para disputas.';

create index ride_messages_ride_idx on public.ride_messages (ride_id, created_at);

-- Quem está numa corrida ativa (aceita ou em andamento), como passageiro ou motorista.
create function private.participa_da_corrida_ativa(p_corrida uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.rides r
     where r.id = p_corrida
       and r.status in ('accepted', 'in_progress')
       and (select auth.uid()) in (r.passenger_id, r.driver_id));
$$;

-- Quem é da corrida, em qualquer situação (para ler o histórico).
create function private.participa_da_corrida(p_corrida uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.rides r
     where r.id = p_corrida
       and (select auth.uid()) in (r.passenger_id, r.driver_id));
$$;

-- Mensagem rápida: o texto gravado é sempre o do servidor.
create function private.preparar_mensagem()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.quick_reply is not null then
    new.body := private.texto_da_mensagem_rapida(new.quick_reply);
    if new.body is null then
      raise exception 'mensagem rápida desconhecida' using errcode = 'check_violation';
    end if;
  end if;
  new.body := btrim(new.body);
  new.created_at := now();
  return new;
end;
$$;

create trigger ride_messages_preparar
  before insert on public.ride_messages
  for each row execute function private.preparar_mensagem();

-- Espalha a mensagem gravada no canal privado da corrida.
create function private.espalhar_mensagem()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send(
    jsonb_build_object(
      'id',          new.id,
      'ride_id',     new.ride_id,
      'sender_id',   new.sender_id,
      'body',        new.body,
      'quick_reply', new.quick_reply,
      'created_at',  new.created_at),
    'mensagem',
    'ride:' || new.ride_id::text,
    true);
  return null;
exception when others then
  -- Sem o canal, a mensagem continua gravada e aparece ao recarregar o histórico.
  return null;
end;
$$;

create trigger ride_messages_espalhar
  after insert on public.ride_messages
  for each row execute function private.espalhar_mensagem();

alter table public.ride_messages enable row level security;
revoke all on public.ride_messages from anon, authenticated;
grant select on public.ride_messages to authenticated;
grant insert (ride_id, body, quick_reply) on public.ride_messages to authenticated;

create policy ride_messages_read on public.ride_messages
  for select to authenticated
  using ((select private.participa_da_corrida(ride_id))
         or (select private.has_staff_role(array['support', 'dpo', 'admin'])));

create policy ride_messages_insert on public.ride_messages
  for insert to authenticated
  with check (sender_id = (select auth.uid())
              and (select private.participa_da_corrida_ativa(ride_id)));

insert into audit.sensitive_columns values
  ('public', 'ride_messages', 'body', 'Texto livre pode conter dado pessoal');

select audit.enable('public.ride_messages');

-- -----------------------------------------------------------------------------
-- Canal privado ride:<id> (Realtime Authorization)
-- Ouvir: só os dois da corrida ativa. Ninguém publica pelo app: sem política
-- de insert, só o banco (private.espalhar_mensagem) manda no canal.
-- -----------------------------------------------------------------------------
create function private.pode_ouvir_canal(p_topico text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_topico is null
     or p_topico !~ '^ride:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return private.participa_da_corrida_ativa(substr(p_topico, 6)::uuid);
end;
$$;

create policy vmob_canal_da_corrida_ouvir on realtime.messages
  for select to authenticated
  using (realtime.messages.extension = 'broadcast'
         and (select private.pode_ouvir_canal(realtime.topic())));

-- -----------------------------------------------------------------------------
-- Celular do motorista para o passageiro, só com a corrida ativa.
-- -----------------------------------------------------------------------------
create function public.contato_do_motorista(p_corrida uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r public.rides;
begin
  select * into r from public.rides
   where id = p_corrida and passenger_id = (select auth.uid());
  if not found then
    raise exception 'corrida não encontrada' using errcode = 'no_data_found';
  end if;
  if r.status not in ('accepted', 'in_progress') then
    return null;
  end if;
  return (select p.phone from public.profiles p where p.id = r.driver_id);
end;
$$;

-- -----------------------------------------------------------------------------
-- Privilégios
-- -----------------------------------------------------------------------------
revoke all on function private.texto_da_mensagem_rapida(text) from public;
revoke all on function private.participa_da_corrida_ativa(uuid) from public;
revoke all on function private.participa_da_corrida(uuid) from public;
revoke all on function private.preparar_mensagem() from public;
revoke all on function private.espalhar_mensagem() from public;
revoke all on function private.pode_ouvir_canal(text) from public;
revoke all on function public.contato_do_motorista(uuid) from public, anon;

-- As políticas chamam estas funções com o papel de quem lê ou grava.
grant execute on function private.texto_da_mensagem_rapida(text) to authenticated;
grant execute on function private.participa_da_corrida_ativa(uuid) to authenticated;
grant execute on function private.participa_da_corrida(uuid) to authenticated;
grant execute on function private.pode_ouvir_canal(text) to authenticated;
grant execute on function public.contato_do_motorista(uuid) to authenticated;

commit;
