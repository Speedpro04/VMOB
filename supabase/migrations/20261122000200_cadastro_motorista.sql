-- =============================================================================
-- VMob | Cadastro do motorista (22/11/2026)
-- Ficha de cadastro preenchida no VMob Driver e analisada pela equipe.
-- Base legal citada no PRD (13.1, Lei 13.640/2018): CNH B ou superior com
-- atividade remunerada (EAR), certidão negativa de antecedentes e CRLV em dia.
-- EM ABERTO no PRD e por isso fora das regras daqui: lista final de documentos
-- por cidade, idade máxima do veículo, seguro APP e inscrição no INSS.
--
-- Fluxo:  rascunho -> enviado -> aprovado | recusado -> (corrige) -> enviado
--   - o motorista só edita a própria ficha em rascunho ou recusada;
--   - envio e análise passam por funções, que validam tudo no servidor;
--   - na aprovação, os dados vão para public.profiles e o parceiro fica ativo
--     (o teto por cidade e geral continua valendo, pelo trigger de profiles).
-- Cidade bloqueada pode receber cadastro: a frota fica pronta para a liberação.
-- =============================================================================

-- CPF com dígitos verificadores.
create function private.cpf_valido(p_cpf text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  d   int[];
  s   int;
  dv1 int;
  dv2 int;
begin
  if p_cpf is null or p_cpf !~ '^[0-9]{11}$' or p_cpf ~ '^(.)\1{10}$' then
    return false;
  end if;
  d := array(select substr(p_cpf, i, 1)::int from generate_series(1, 11) i);
  s := 0;
  for i in 1..9 loop s := s + d[i] * (11 - i); end loop;
  dv1 := case when s % 11 < 2 then 0 else 11 - s % 11 end;
  s := 0;
  for i in 1..10 loop s := s + d[i] * (12 - i); end loop;
  dv2 := case when s % 11 < 2 then 0 else 11 - s % 11 end;
  return d[10] = dv1 and d[11] = dv2;
end;
$$;

create table public.driver_applications (
  partner_id        uuid        primary key references public.profiles (id),
  status            text        not null default 'draft'
                    check (status in ('draft', 'submitted', 'approved', 'rejected')),

  -- Seus dados
  full_name         text        check (length(btrim(full_name)) between 3 and 120),
  cpf               text        check (cpf is null or private.cpf_valido(cpf)),
  phone             text        check (phone ~ '^\+55[1-9]{2}9[0-9]{8}$'),
  city_id           smallint    references public.cities (id),

  -- CNH
  cnh_number        text        check (cnh_number ~ '^[0-9]{11}$'),
  cnh_category      text        check (cnh_category in ('B', 'C', 'D', 'E', 'AB', 'AC', 'AD', 'AE')),
  cnh_expires_on    date,
  cnh_paid_activity boolean,
  cnh_file          text,

  -- Veículo (placa no padrão antigo ou Mercosul, sem hífen)
  vehicle_plate     text        check (vehicle_plate ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
  vehicle_model     text        check (length(btrim(vehicle_model)) between 2 and 60),
  vehicle_color     text        check (length(btrim(vehicle_color)) between 3 and 30),
  vehicle_year      smallint    check (vehicle_year between 1980 and 2100),
  crlv_file         text,

  -- Antecedentes
  background_file   text,

  -- Análise
  submitted_at      timestamptz,
  reviewed_at       timestamptz,
  reviewed_by       uuid        references auth.users (id),
  review_note       text        check (length(review_note) <= 500),

  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),

  constraint driver_applications_rejection_note
    check (status <> 'rejected' or coalesce(btrim(review_note), '') <> '')
);

comment on table public.driver_applications is
  'Ficha de cadastro do motorista. Editável pelo próprio motorista só em rascunho ou recusada; '
  'envio por public.submit_driver_application e análise por public.review_driver_application.';

create unique index driver_applications_cpf_idx on public.driver_applications (cpf) where cpf is not null;
create unique index driver_applications_plate_idx on public.driver_applications (vehicle_plate)
  where vehicle_plate is not null and status <> 'rejected';
create index driver_applications_queue_idx on public.driver_applications (status, submitted_at)
  where status = 'submitted';

create trigger driver_applications_touch
  before update on public.driver_applications
  for each row execute function private.touch_updated_at();

-- Arquivo só na pasta do próprio motorista no armazenamento (ver migration de storage).
create function private.driver_application_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(new.cnh_file, '') <> '' and split_part(new.cnh_file, '/', 1) <> new.partner_id::text
     or coalesce(new.crlv_file, '') <> '' and split_part(new.crlv_file, '/', 1) <> new.partner_id::text
     or coalesce(new.background_file, '') <> '' and split_part(new.background_file, '/', 1) <> new.partner_id::text then
    raise exception 'documento fora da pasta do motorista' using errcode = 'check_violation';
  end if;
  -- Editar uma ficha recusada a devolve ao rascunho.
  if tg_op = 'UPDATE' and old.status = 'rejected' and new.status = 'rejected'
     and current_user = 'authenticated' then
    new.status := 'draft';
  end if;
  return new;
end;
$$;

create trigger driver_applications_rules
  before insert or update on public.driver_applications
  for each row execute function private.driver_application_rules();

-- -----------------------------------------------------------------------------
-- Envio para análise
-- -----------------------------------------------------------------------------
create function public.submit_driver_application()
returns public.driver_applications
language plpgsql
security definer
set search_path = ''
as $$
declare
  ficha  public.driver_applications;
  faltam text[] := '{}';
begin
  select * into ficha from public.driver_applications
   where partner_id = (select auth.uid())
   for update;
  if not found then
    raise exception 'ficha de cadastro não encontrada' using errcode = 'no_data_found';
  end if;
  if ficha.status not in ('draft', 'rejected') then
    raise exception 'a ficha já foi enviada' using errcode = 'check_violation';
  end if;

  if ficha.full_name is null then faltam := array_append(faltam, 'nome'); end if;
  if ficha.cpf is null then faltam := array_append(faltam, 'CPF'); end if;
  if ficha.phone is null then faltam := array_append(faltam, 'celular'); end if;
  if ficha.city_id is null then faltam := array_append(faltam, 'cidade'); end if;
  if ficha.cnh_number is null or ficha.cnh_category is null or ficha.cnh_expires_on is null
     or ficha.cnh_file is null then
    faltam := array_append(faltam, 'CNH');
  end if;
  if ficha.vehicle_plate is null or ficha.vehicle_model is null or ficha.vehicle_color is null
     or ficha.vehicle_year is null or ficha.crlv_file is null then
    faltam := array_append(faltam, 'veículo');
  end if;
  if ficha.background_file is null then faltam := array_append(faltam, 'antecedentes'); end if;
  if cardinality(faltam) > 0 then
    raise exception 'cadastro incompleto: %', array_to_string(faltam, ', ')
      using errcode = 'check_violation';
  end if;

  if ficha.cnh_paid_activity is not true then
    raise exception 'a CNH precisa ter a observação de atividade remunerada (EAR)'
      using errcode = 'check_violation';
  end if;
  if ficha.cnh_expires_on < current_date then
    raise exception 'a CNH está vencida' using errcode = 'check_violation';
  end if;

  update public.driver_applications
     set status = 'submitted', submitted_at = now(), reviewed_at = null, reviewed_by = null
   where partner_id = ficha.partner_id
  returning * into ficha;
  return ficha;
end;
$$;

-- -----------------------------------------------------------------------------
-- Análise pela equipe (painel administrativo)
-- -----------------------------------------------------------------------------
create function public.review_driver_application(p_partner_id uuid, p_approve boolean, p_note text default null)
returns public.driver_applications
language plpgsql
security definer
set search_path = ''
as $$
declare
  ficha public.driver_applications;
begin
  if not private.has_staff_role(array['ops', 'admin']) then
    raise exception 'só a equipe com papel ops ou admin analisa cadastro'
      using errcode = 'insufficient_privilege';
  end if;

  select * into ficha from public.driver_applications where partner_id = p_partner_id for update;
  if not found then
    raise exception 'ficha de cadastro não encontrada' using errcode = 'no_data_found';
  end if;
  if ficha.status <> 'submitted' then
    raise exception 'só ficha enviada pode ser analisada' using errcode = 'check_violation';
  end if;
  if not p_approve and coalesce(btrim(p_note), '') = '' then
    raise exception 'recusa exige motivo para o motorista' using errcode = 'check_violation';
  end if;

  perform set_config('vmob.audit_reason',
    case when p_approve then 'cadastro de motorista aprovado' else 'cadastro de motorista recusado' end, true);

  if p_approve then
    -- Ativa o parceiro. O trigger de profiles impõe o teto geral e a cota da cidade.
    update public.profiles
       set kind = 'driver', status = 'active', city_id = ficha.city_id,
           cpf = ficha.cpf, full_name = ficha.full_name, phone = ficha.phone
     where id = ficha.partner_id;
  end if;

  update public.driver_applications
     set status = case when p_approve then 'approved' else 'rejected' end,
         reviewed_at = now(), reviewed_by = (select auth.uid()),
         review_note = nullif(btrim(p_note), '')
   where partner_id = ficha.partner_id
  returning * into ficha;
  return ficha;
end;
$$;

-- -----------------------------------------------------------------------------
-- RLS e privilégios mínimos
-- -----------------------------------------------------------------------------
alter table public.driver_applications enable row level security;
revoke all on public.driver_applications from anon, authenticated;

grant select on public.driver_applications to authenticated;
-- O motorista escreve só os campos da ficha; status e análise ficam com as funções.
grant insert (partner_id, full_name, cpf, phone, city_id,
              cnh_number, cnh_category, cnh_expires_on, cnh_paid_activity, cnh_file,
              vehicle_plate, vehicle_model, vehicle_color, vehicle_year, crlv_file,
              background_file)
  on public.driver_applications to authenticated;
grant update (full_name, cpf, phone, city_id,
              cnh_number, cnh_category, cnh_expires_on, cnh_paid_activity, cnh_file,
              vehicle_plate, vehicle_model, vehicle_color, vehicle_year, crlv_file,
              background_file)
  on public.driver_applications to authenticated;

create policy driver_applications_read on public.driver_applications
  for select to authenticated
  using (partner_id = (select auth.uid())
         or (select private.has_staff_role(array['support', 'ops', 'admin', 'dpo'])));

create policy driver_applications_insert_self on public.driver_applications
  for insert to authenticated
  with check (partner_id = (select auth.uid()));

create policy driver_applications_update_self on public.driver_applications
  for update to authenticated
  using (partner_id = (select auth.uid()) and status in ('draft', 'rejected'))
  with check (partner_id = (select auth.uid()) and status in ('draft', 'rejected'));

revoke all on function public.submit_driver_application() from public, anon;
grant execute on function public.submit_driver_application() to authenticated;
revoke all on function public.review_driver_application(uuid, boolean, text) from public, anon;
grant execute on function public.review_driver_application(uuid, boolean, text) to authenticated;
-- A checagem de CPF roda com o papel de quem grava: só calcula dígitos, não lê dados.
revoke all on function private.cpf_valido(text) from public;
grant execute on function private.cpf_valido(text) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Auditoria e dado pessoal (LGPD)
-- -----------------------------------------------------------------------------
insert into audit.sensitive_columns values
  ('public', 'driver_applications', 'full_name',       'LGPD: identificação'),
  ('public', 'driver_applications', 'cpf',             'LGPD: documento pessoal'),
  ('public', 'driver_applications', 'phone',           'LGPD: contato pessoal'),
  ('public', 'driver_applications', 'cnh_number',      'LGPD: documento pessoal'),
  ('public', 'driver_applications', 'vehicle_plate',   'LGPD: identifica o titular do veículo'),
  ('public', 'driver_applications', 'cnh_file',        'Caminho de documento pessoal'),
  ('public', 'driver_applications', 'crlv_file',       'Caminho de documento pessoal'),
  ('public', 'driver_applications', 'background_file', 'Caminho de documento pessoal'),
  ('public', 'driver_applications', 'review_note',     'Texto livre pode conter dado pessoal');

select audit.enable('public.driver_applications', 'partner_id');
